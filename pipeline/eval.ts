// Eval runner.
//   tier=trigger: does the agent load the skill for a relevant request? (cheap)
//   tier=lift:    same tasks with and without the skill, scored by a verifier script. (expensive)
//
// Real runs only inside a sandbox (CI container, AISKILLS_SANDBOX=1). Locally use --dry-run.
// Exit codes: 0 ok (also: quota hit after progress, finished skills saved), 1 error, 3 anomaly (results held),
// 4 budget reached (partial results saved), 5 agent failing with no progress (real breakage).
import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { config } from './config.ts'
import { raw } from './lib/github.ts'
import { p, readJson, readYaml, writeJson } from './lib/io.ts'
import { lift } from './lib/stats.ts'
import { inCategory, type Category } from './lib/category.ts'
import { agents, type Agent, type RunOpts } from './lib/agents.ts'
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
class AgentFailing extends Error {}

// Agent/API errors (bad model, quota, auth) must never be scored as "skill did not load" or "task failed".
// Timeouts are different: the agent ran and was too slow, which is a real failure.
let runs = 0
let infraErrors = 0
let firstInfraError = ''
const isInfraError = (e?: string) => !!e && e !== 'timeout'
function trackRun(error?: string) {
  runs++
  if (isInfraError(error)) {
    infraErrors++
    firstInfraError ||= error!
  }
  // Fail fast once enough runs exist to judge: more than 20% broken means results would be junk.
  if (runs >= 5 && infraErrors / runs > 0.2) {
    throw new AgentFailing(`agent runs failing (${infraErrors}/${runs}). First error: ${firstInfraError}`)
  }
}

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

// ---------- agent ----------
const agent: Agent = agents[config.agent]
if (!agent) throw new Error(`unknown EVAL_AGENT ${config.agent}`)
const cliVersion = dryRun ? 'dry-run' : agent.version()

/** One isolated run: fresh work dir (task fixture) + fresh home (agent config), skill installed where the agent looks. */
async function isolatedRun(prompt: string, skill: Skill | null, fixture: string | null, opts: RunOpts) {
  const work = mkdtempSync(join(tmpdir(), 'aiskills-run-'))
  const home = mkdtempSync(join(tmpdir(), 'aiskills-home-'))
  if (fixture) cpSync(fixture, work, { recursive: true })
  if (skill) await installSkill(skill, agent.skillsDir(work, home))
  const r = await agent.run(work, home, prompt, opts)
  rmSync(home, { recursive: true, force: true })
  return { r, work }
}

// ---------- helpers ----------
async function installSkill(s: Skill, skillsDir: string) {
  const target = join(skillsDir, s.name)
  for (const f of s.files) {
    const content = await raw(s.repo, s.branch, s.dir ? `${s.dir}/${f}` : f)
    if (content === null) continue
    mkdirSync(dirname(join(target, f)), { recursive: true })
    writeFileSync(join(target, f), content)
  }
}

// Verifiers live outside the work dir (BENCH_DIR) so the agent cannot read or edit them.
function verify(cmd: string, cwd: string, benchDir: string, timeoutSec: number) {
  try {
    execSync(cmd, { cwd, stdio: 'pipe', timeout: timeoutSec * 1000, env: { ...process.env, ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', BENCH_DIR: benchDir } })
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
    if (!process.env[agent.keyEnv]) throw new Error(`${agent.keyEnv} missing (use the dedicated eval key).`)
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
    if (e instanceof AgentFailing) {
      // Skills finished before the failure are already saved; the unfinished one is discarded.
      // Free-tier quota running out mid-batch is expected: stop quietly, the next scheduled run resumes.
      const progressed = runs - infraErrors
      console.warn(`${e.message}. ${progressed > 0 ? 'Finished skills saved; next run resumes.' : 'No progress at all.'}`)
      process.exit(progressed > 0 ? 0 : 5)
    }
    throw e
  }
  console.log(`done. spent this run: $${runSpent.toFixed(2)}`)
  if (anomaly) process.exit(3)
}

async function runCategory(cat: Category, skills: Skill[], stat: Record<string, StaticResult>): Promise<boolean> {
  const dir = p('benchmarks', cat.id)
  const resultFile = p('data/results', `${cat.id}.${agent.id}.json`)
  const prev = readJson<CategoryResult | null>(resultFile, null)
  const sameVersion = prev?.model === agent.model && prev?.cliVersion === cliVersion && prev?.methodVersion === config.eval.methodVersion
  const result: CategoryResult = sameVersion
    ? structuredClone(prev!)
    : { category: cat.id, agent: agent.id, model: agent.model, cliVersion, methodVersion: config.eval.methodVersion, updatedAt: '', baseline: null, skills: {} }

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
  console.log(`[${cat.id}] agent=${agent.id} model=${agent.model} tier=${tier} members=${list.length} todo=${todo.length} runs=${planned}`)
  if (dryRun) {
    for (const s of todo) console.log(`  - ${s.id} (static ${stat[s.id]?.score})`)
    return false
  }
  if (!todo.length) return false

  const runsFile = p('data/runs', `${cat.id}-${agent.id}-${month}.jsonl`)
  mkdirSync(dirname(runsFile), { recursive: true })
  const log = (r: RunRecord) => appendFileSync(runsFile, JSON.stringify(r) + '\n')
  const base = { category: cat.id, agent: agent.id, tier, model: agent.model, cliVersion }

  const save = () => {
    result.updatedAt = new Date().toISOString()
    writeJson(resultFile, result)
  }

  if (tier === 'trigger') {
    for (const s of todo) {
      let hits = 0
      let counted = 0
      for (const [i, prompt] of prompts.entries()) {
        if (remaining() < 0.5) {
          save()
          throw new BudgetReached()
        }
        // Stop as soon as the question is answered: Gemini's plan mode is not truly read-only, so an
        // unbounded trigger run would do the whole task (slow, costly, and beside the point).
        const { r, work } = await isolatedRun(prompt, s, null, {
          maxUsd: 0.5,
          timeoutSec: 180,
          readOnly: true,
          stopWhen: (run) => agent.loaded(s.name, run) || run.toolUses.length >= config.eval.triggerMaxToolCalls,
        })
        rmSync(work, { recursive: true, force: true })
        charge(r.costUsd)
        const pass = agent.loaded(s.name, r)
        console.log(`  ${s.id} prompt ${i}: ${r.error ? 'ERROR ' + r.error.slice(0, 120) : pass ? 'loaded' : 'not loaded'} (tools: ${r.toolUses.map((t) => t.name).join(',') || 'none'}, $${r.costUsd.toFixed(4)})`)
        trackRun(r.error)
        if (isInfraError(r.error)) {
          log({ ...base, tier, condition: s.id, skillSha: s.sha, taskId: `trigger-${i}`, trial: 0, pass: false, costUsd: r.costUsd, durationMs: r.durationMs, at: new Date().toISOString(), error: r.error })
          continue // not counted either way
        }
        counted++
        if (pass) hits++
        log({ ...base, tier, condition: s.id, skillSha: s.sha, taskId: `trigger-${i}`, trial: 0, pass, costUsd: r.costUsd, durationMs: r.durationMs, at: new Date().toISOString(), error: r.error })
      }
      if (counted === 0) continue // every run for this skill errored: record nothing
      result.skills[s.id] = { ...result.skills[s.id], sha: s.sha, trigger: { rate: hits / counted, n: counted } }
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
    const timeoutSec = task.timeoutSec ?? config.eval.timeoutSec
    const fixture = task.fixture ? join(dir, 'fixtures', task.fixture) : null
    const { r, work } = await isolatedRun(task.prompt, condition, fixture, { maxUsd: Math.min(3, remaining()), timeoutSec })
    charge(r.costUsd)
    const pass = !r.error && verify(task.verify, work, dir, 120)
    console.log(`  ${condition?.id ?? 'baseline'} ${task.id} #${trial}: ${r.error ? 'ERROR ' + r.error.slice(0, 120) : pass ? 'pass' : 'fail'} ($${r.costUsd.toFixed(4)}, ${Math.round(r.durationMs / 1000)}s)`)
    trackRun(r.error)
    rmSync(work, { recursive: true, force: true })
    log({ ...base, tier, condition: condition?.id ?? 'baseline', skillSha: condition?.sha, taskId: task.id, trial, pass, costUsd: r.costUsd, durationMs: r.durationMs, at: new Date().toISOString(), error: r.error })
    return isInfraError(r.error) ? null : pass // null = not counted
  }

  // Baseline is re-run every batch so model drift is not mistaken for skill lift.
  let basePass = 0
  let baseN = 0
  for (const task of tasks) for (let t = 0; t < config.eval.trials; t++) {
    const ok = await runTask(null, task, t)
    if (ok === null) continue
    if (ok) basePass++
    baseN++
  }
  if (baseN === 0) throw new Error('baseline produced no countable runs')
  const newBase = { passRate: basePass / baseN, n: baseN }
  const anomaly = !!result.baseline && Math.abs(newBase.passRate - result.baseline.passRate) > config.eval.anomalyThreshold
  result.baseline = newBase

  for (const s of todo) {
    let pass = 0
    let n = 0
    for (const task of tasks) for (let t = 0; t < config.eval.trials; t++) {
      const ok = await runTask(s, task, t)
      if (ok === null) continue
      if (ok) pass++
      n++
    }
    if (n === 0) continue
    const l = lift(pass, n, basePass, baseN)
    result.skills[s.id] = { ...result.skills[s.id], sha: s.sha, lift: { passRate: pass / n, n, ...l } }
    if (!anomaly) save()
  }

  if (anomaly) {
    // Hold: write next to the published file, never over it. A human (or a Claude routine) reviews.
    writeJson(p('data/results', `${cat.id}.${agent.id}.pending.json`), { ...result, updatedAt: new Date().toISOString() })
    console.warn(`[${cat.id}] ANOMALY: baseline moved more than ${config.eval.anomalyThreshold * 100} points. Results held.`)
    return true
  }
  return false
}

main().catch((e) => {
  console.error(e.message ?? e)
  process.exit(1)
})
