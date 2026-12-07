// Eval runner.
//   tier=trigger: does the agent load the skill for a relevant request? (cheap)
//   tier=lift:    same tasks with and without the skill, scored by a verifier script. (expensive)
//
// Real runs only inside a sandbox (CI container, AISKILLS_SANDBOX=1). Locally use --dry-run.
// Exit codes: 0 ok, 1 error, 3 anomaly (results held), 4 budget reached (partial results saved).
import { spawn, execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { config } from './config.ts'
import { raw } from './lib/github.ts'
import { p, readJson, readYaml, writeJson } from './lib/io.ts'
import { lift } from './lib/stats.ts'
import { inCategory, type Category } from './lib/category.ts'
import type { CategoryResult, RunRecord, Skill, StaticResult } from './lib/types.ts'

interface Task {
  id: string
  prompt: string
  fixture?: string // folder under benchmarks/<cat>/fixtures
  verify: string // shell command run in the work dir, exit 0 = pass
  timeoutSec?: number
}

const { values: args } = parseArgs({
  options: {
    tier: { type: 'string', default: 'trigger' },
    category: { type: 'string' },
    skill: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
  },
})
const tier = args.tier as 'trigger' | 'lift'
const dryRun = args['dry-run']!

class BudgetReached extends Error {}

// ---------- budget ----------
const month = new Date().toISOString().slice(0, 7)
const spendFile = p('data/spend.json')
const spend = readJson<Record<string, number>>(spendFile, {})
let runSpent = 0
function charge(usd: number) {
  runSpent += usd
  spend[month] = (spend[month] ?? 0) + usd
  writeJson(spendFile, spend)
}
function remaining() {
  return Math.min(config.budget.perRunUsd - runSpent, config.budget.perMonthUsd - (spend[month] ?? 0))
}

// ---------- claude ----------
const cliVersion = dryRun ? 'dry-run' : execSync('claude --version').toString().trim()

interface ClaudeResult {
  costUsd: number
  durationMs: number
  toolUses: { name: string; input: unknown }[]
  error?: string
}

function runClaude(cwd: string, prompt: string, opts: { maxUsd: number; timeoutSec: number; tools?: string[] }): Promise<ClaudeResult> {
  // Fresh config dir per run: no user skills, plugins, memory or OAuth login leak in.
  const configDir = mkdtempSync(join(tmpdir(), 'aiskills-cfg-'))
  const argv = [
    '-p', prompt,
    '--output-format', 'stream-json', '--verbose',
    '--model', config.model,
    '--max-budget-usd', opts.maxUsd.toFixed(2),
    '--setting-sources', 'project',
    '--strict-mcp-config',
    ...(opts.tools ? ['--allowedTools', ...opts.tools] : ['--permission-mode', 'bypassPermissions']),
  ]
  const env = {
    PATH: process.env.PATH!,
    HOME: configDir,
    CLAUDE_CONFIG_DIR: configDir,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
    IS_SANDBOX: '1',
    DISABLE_TELEMETRY: '1',
    DISABLE_AUTOUPDATER: '1',
  }

  return new Promise((resolve) => {
    const started = Date.now()
    const child = spawn('claude', argv, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    const toolUses: ClaudeResult['toolUses'] = []
    let costUsd = 0
    let buf = ''
    let stderr = ''
    let error: string | undefined

    const timer = setTimeout(() => {
      error = 'timeout'
      child.kill('SIGKILL')
    }, opts.timeoutSec * 1000)

    child.stdout.on('data', (chunk) => {
      buf += chunk
      let nl
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        try {
          const msg = JSON.parse(line)
          if (msg.type === 'assistant') {
            for (const c of msg.message?.content ?? []) if (c.type === 'tool_use') toolUses.push({ name: c.name, input: c.input })
          }
          if (msg.type === 'result') {
            costUsd = msg.total_cost_usd ?? 0
            if (msg.is_error) error = msg.subtype ?? 'error'
          }
        } catch {
          // non-JSON line, ignore
        }
      }
    })
    child.stderr.on('data', (c) => (stderr += c))
    child.on('close', (code) => {
      clearTimeout(timer)
      rmSync(configDir, { recursive: true, force: true })
      if (code !== 0 && !error) error = `exit ${code}: ${stderr.slice(0, 300)}`
      resolve({ costUsd, durationMs: Date.now() - started, toolUses, error })
    })
  })
}

// ---------- helpers ----------
async function installSkill(s: Skill, workdir: string) {
  const target = join(workdir, '.claude', 'skills', s.name)
  for (const f of s.files) {
    const content = await raw(s.repo, s.branch, s.dir ? `${s.dir}/${f}` : f)
    if (content === null) continue
    mkdirSync(dirname(join(target, f)), { recursive: true })
    writeFileSync(join(target, f), content)
  }
}

function skillWasLoaded(s: Skill, r: ClaudeResult) {
  return r.toolUses.some((t) => {
    const input = JSON.stringify(t.input ?? '')
    return (t.name === 'Skill' && input.includes(s.name)) || (t.name === 'Read' && input.includes(`skills/${s.name}/SKILL.md`))
  })
}

// Verifiers live outside the work dir (BENCH_DIR) so the agent cannot read or edit them.
function verify(cmd: string, cwd: string, benchDir: string, timeoutSec: number) {
  try {
    execSync(cmd, { cwd, stdio: 'pipe', timeout: timeoutSec * 1000, env: { ...process.env, ANTHROPIC_API_KEY: '', BENCH_DIR: benchDir } })
    return true
  } catch {
    return false
  }
}

function members(cat: Category, skills: Skill[], stat: Record<string, StaticResult>) {
  return skills
    .filter((s) => inCategory(cat, s))
    .filter((s) => stat[s.id]?.executable)
    .filter((s) => !args.skill || s.id === args.skill)
    .sort((a, b) => (stat[b.id]?.score ?? 0) - (stat[a.id]?.score ?? 0) || b.stars - a.stars)
}

// ---------- main ----------
async function main() {
  if (!dryRun) {
    if (process.env.AISKILLS_SANDBOX !== '1') throw new Error('Real runs execute untrusted skills. Run in CI (AISKILLS_SANDBOX=1) or use --dry-run.')
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY missing (use the dedicated eval key).')
  }

  const skills = readJson<Skill[]>(p('data/skills.json'), [])
  const stat = readJson<Record<string, StaticResult>>(p('data/static.json'), {})
  const catDirs = readdirSync(p('benchmarks')).filter((d) => existsSync(p('benchmarks', d, 'category.yaml')))
  const cats = catDirs
    .map((d) => readYaml<Category>(p('benchmarks', d, 'category.yaml')))
    .filter((c) => c.status === 'active' && (!args.category || c.id === args.category))

  let anomaly = false
  try {
    for (const cat of cats) anomaly = (await runCategory(cat, skills, stat)) || anomaly
  } catch (e) {
    if (e instanceof BudgetReached) {
      console.warn(`budget reached: run $${runSpent.toFixed(2)}, month $${(spend[month] ?? 0).toFixed(2)}`)
      process.exit(4)
    }
    throw e
  }
  console.log(`done. spent this run: $${runSpent.toFixed(2)}`)
  if (anomaly) process.exit(3)
}

async function runCategory(cat: Category, skills: Skill[], stat: Record<string, StaticResult>): Promise<boolean> {
  const dir = p('benchmarks', cat.id)
  const resultFile = p('data/results', `${cat.id}.json`)
  const prev = readJson<CategoryResult | null>(resultFile, null)
  const sameVersion = prev?.model === config.model && prev?.cliVersion === cliVersion
  const result: CategoryResult = sameVersion
    ? structuredClone(prev!)
    : { category: cat.id, model: config.model, cliVersion, updatedAt: '', baseline: null, skills: {} }

  let list = members(cat, skills, stat)
  if (tier === 'lift') {
    // Only skills that actually load for this category's requests are worth the expensive test.
    // This also drops keyword false positives automatically.
    list = list
      .filter((s) => {
        const r = result.skills[s.id]
        return r?.sha === s.sha && (r.trigger?.rate ?? 0) >= config.eval.minTriggerRateForLift
      })
      .sort((a, b) => (result.skills[b.id]!.trigger!.rate - result.skills[a.id]!.trigger!.rate) || b.stars - a.stars)
      .slice(0, config.eval.liftTopN)
  }
  // Cache: skip skills already measured on this sha + model + CLI version.
  const todo = list.filter((s) => {
    const r = result.skills[s.id]
    return !(r && r.sha === s.sha && (tier === 'trigger' ? r.trigger : r.lift))
  })

  const prompts = tier === 'trigger' ? readYaml<{ prompts: string[] }>(join(dir, 'triggers.yaml')).prompts : []
  const tasks =
    tier === 'lift'
      ? readdirSync(join(dir, 'tasks')).filter((f) => f.endsWith('.yaml')).map((f) => readYaml<Task>(join(dir, 'tasks', f)))
      : []

  const planned = tier === 'trigger' ? todo.length * prompts.length : (todo.length + 1) * tasks.length * config.eval.trials
  console.log(`[${cat.id}] tier=${tier} members=${list.length} todo=${todo.length} runs=${planned}`)
  if (dryRun) {
    for (const s of todo) console.log(`  - ${s.id} (static ${stat[s.id]?.score})`)
    return false
  }
  if (!todo.length) return false

  const runsFile = p('data/runs', `${cat.id}-${month}.jsonl`)
  mkdirSync(dirname(runsFile), { recursive: true })
  const log = (r: RunRecord) => appendFileSync(runsFile, JSON.stringify(r) + '\n')
  const base = { category: cat.id, tier, model: config.model, cliVersion }

  const save = () => {
    result.updatedAt = new Date().toISOString()
    writeJson(resultFile, result)
  }

  if (tier === 'trigger') {
    for (const s of todo) {
      let hits = 0
      for (const [i, prompt] of prompts.entries()) {
        if (remaining() < 0.5) {
          save()
          throw new BudgetReached()
        }
        const work = mkdtempSync(join(tmpdir(), 'aiskills-run-'))
        await installSkill(s, work)
        const r = await runClaude(work, prompt, { maxUsd: 0.5, timeoutSec: 120, tools: ['Skill', 'Read', 'Glob'] })
        rmSync(work, { recursive: true, force: true })
        charge(r.costUsd)
        const pass = skillWasLoaded(s, r)
        if (pass) hits++
        log({ ...base, tier, condition: s.id, skillSha: s.sha, taskId: `trigger-${i}`, trial: 0, pass, costUsd: r.costUsd, durationMs: r.durationMs, at: new Date().toISOString(), error: r.error })
      }
      result.skills[s.id] = { ...result.skills[s.id], sha: s.sha, trigger: { rate: hits / prompts.length, n: prompts.length } }
      save()
    }
    return false
  }

  // ----- lift -----
  const runTask = async (condition: Skill | null, task: Task, trial: number) => {
    if (remaining() < 1) {
      save()
      throw new BudgetReached()
    }
    const work = mkdtempSync(join(tmpdir(), 'aiskills-run-'))
    if (task.fixture) cpSync(join(dir, 'fixtures', task.fixture), work, { recursive: true })
    if (condition) await installSkill(condition, work)
    const timeoutSec = task.timeoutSec ?? config.eval.timeoutSec
    const r = await runClaude(work, task.prompt, { maxUsd: Math.min(3, remaining()), timeoutSec })
    charge(r.costUsd)
    const pass = !r.error && verify(task.verify, work, dir, 120)
    rmSync(work, { recursive: true, force: true })
    log({ ...base, tier, condition: condition?.id ?? 'baseline', skillSha: condition?.sha, taskId: task.id, trial, pass, costUsd: r.costUsd, durationMs: r.durationMs, at: new Date().toISOString(), error: r.error })
    return pass
  }

  // Baseline is re-run every batch so model drift is not mistaken for skill lift.
  let basePass = 0
  let baseN = 0
  for (const task of tasks) for (let t = 0; t < config.eval.trials; t++) {
    if (await runTask(null, task, t)) basePass++
    baseN++
  }
  const newBase = { passRate: basePass / baseN, n: baseN }
  const anomaly = !!result.baseline && Math.abs(newBase.passRate - result.baseline.passRate) > config.eval.anomalyThreshold
  result.baseline = newBase

  for (const s of todo) {
    let pass = 0
    let n = 0
    for (const task of tasks) for (let t = 0; t < config.eval.trials; t++) {
      if (await runTask(s, task, t)) pass++
      n++
    }
    const l = lift(pass, n, basePass, baseN)
    result.skills[s.id] = { ...result.skills[s.id], sha: s.sha, lift: { passRate: pass / n, n, ...l } }
    if (!anomaly) save()
  }

  if (anomaly) {
    // Hold: write next to the published file, never over it. A human (or a Claude routine) reviews.
    writeJson(p('data/results', `${cat.id}.pending.json`), { ...result, updatedAt: new Date().toISOString() })
    console.warn(`[${cat.id}] ANOMALY: baseline moved more than ${config.eval.anomalyThreshold * 100} points. Results held.`)
    return true
  }
  return false
}

main().catch((e) => {
  console.error(e.message ?? e)
  process.exit(1)
})
