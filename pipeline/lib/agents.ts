// Agent adapters. Each agent runs headless in a throwaway HOME so no user config, skills,
// memory or logins leak in, and gets only its own API key.
import { spawn, execSync } from 'node:child_process'
import { join } from 'node:path'
import { config } from '../config.ts'

export interface AgentRun {
  costUsd: number
  durationMs: number
  toolUses: { name: string; input: unknown }[]
  error?: string
}

export interface RunOpts {
  maxUsd: number
  timeoutSec: number
  /** Trigger tests: read-only, the agent only needs to decide whether to load a skill. */
  readOnly?: boolean
  /** Checked after every tool call; returning true ends the run early (not an error). */
  stopWhen?: (r: AgentRun) => boolean
}

export interface Agent {
  id: 'claude' | 'gemini'
  model: string
  keyEnv: string
  version(): string
  /** Folder that skills must be copied into so this agent discovers them. */
  skillsDir(work: string, home: string): string
  run(work: string, home: string, prompt: string, opts: RunOpts): Promise<AgentRun>
  loaded(skillName: string, r: AgentRun): boolean
}

/** Spawn a CLI that prints JSON lines; `onEvent` gets each parsed line. */
function runJsonl(
  cmd: string,
  argv: string[],
  cwd: string,
  env: Record<string, string>,
  timeoutSec: number,
  onEvent: (msg: any, acc: AgentRun) => void,
  stopWhen?: (r: AgentRun) => boolean,
): Promise<AgentRun> {
  return new Promise((resolve) => {
    const started = Date.now()
    const acc: AgentRun = { costUsd: 0, durationMs: 0, toolUses: [] }
    const child = spawn(cmd, argv, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let buf = ''
    let stderr = ''
    let stopped = false
    const timer = setTimeout(() => {
      acc.error = 'timeout'
      child.kill('SIGKILL')
    }, timeoutSec * 1000)
    child.stdout.on('data', (chunk) => {
      buf += chunk
      let nl
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        try {
          onEvent(JSON.parse(line), acc)
        } catch {
          // non-JSON line
        }
        if (!stopped && stopWhen?.(acc)) {
          stopped = true
          child.kill('SIGTERM')
        }
      }
    })
    child.stderr.on('data', (c) => (stderr += c))
    child.on('close', (code) => {
      clearTimeout(timer)
      // We ended it on purpose: whatever "cancelled" error the CLI printed is not a failure.
      if (stopped) delete acc.error
      else if (code !== 0 && !acc.error) acc.error = `exit ${code}: ${stderr.slice(-300)}`
      // Runs we end early (or that time out) never report usage. Charge an estimate so budgets still hold.
      if (acc.costUsd === 0 && (stopped || acc.error === 'timeout')) acc.costUsd = config.eval.unreportedRunUsd
      acc.durationMs = Date.now() - started
      resolve(acc)
    })
  })
}

const baseEnv = (home: string) => ({ PATH: process.env.PATH!, HOME: home, LANG: 'C.UTF-8' })

export const claude: Agent = {
  id: 'claude',
  model: config.models.claude,
  keyEnv: 'ANTHROPIC_API_KEY',
  version: () => execSync('claude --version').toString().trim(),
  skillsDir: (work) => join(work, '.claude', 'skills'),
  run(work, home, prompt, opts) {
    const argv = [
      '-p', prompt,
      '--output-format', 'stream-json', '--verbose',
      '--model', this.model,
      '--max-budget-usd', opts.maxUsd.toFixed(2),
      '--setting-sources', 'project',
      '--strict-mcp-config',
      ...(opts.readOnly ? ['--allowedTools', 'Skill', 'Read', 'Glob'] : ['--permission-mode', 'bypassPermissions']),
    ]
    const env = {
      ...baseEnv(home),
      CLAUDE_CONFIG_DIR: home,
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? '',
      IS_SANDBOX: '1',
      DISABLE_TELEMETRY: '1',
      DISABLE_AUTOUPDATER: '1',
    }
    return runJsonl('claude', argv, work, env, opts.timeoutSec, (msg, acc) => {
      if (msg.type === 'assistant') {
        for (const c of msg.message?.content ?? []) if (c.type === 'tool_use') acc.toolUses.push({ name: c.name, input: c.input })
      }
      if (msg.type === 'result') {
        acc.costUsd = msg.total_cost_usd ?? 0
        if (msg.is_error) acc.error = msg.subtype ?? 'error'
      }
    }, opts.stopWhen)
  },
  loaded: (name, r) =>
    r.toolUses.some((t) => {
      const input = JSON.stringify(t.input ?? '')
      return (t.name === 'Skill' && input.includes(name)) || (t.name === 'Read' && input.includes(`skills/${name}/SKILL.md`))
    }),
}

export const gemini: Agent = {
  id: 'gemini',
  model: config.models.gemini,
  keyEnv: 'GEMINI_API_KEY',
  version: () => execSync('gemini --version').toString().trim(),
  // Gemini CLI ignores project skills in untrusted folders, so install at user level
  // inside the throwaway home (GEMINI_CLI_HOME). Always discovered, still isolated per run.
  skillsDir: (_work, home) => join(home, '.gemini', 'skills'),
  run(work, home, prompt, opts) {
    const argv = [
      '-p', prompt,
      '-o', 'stream-json',
      '-m', this.model, // pinned: otherwise the CLI routes between models and results are not comparable
      '--approval-mode', opts.readOnly ? 'plan' : 'yolo',
    ]
    const env = {
      ...baseEnv(home),
      GEMINI_CLI_HOME: home,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? '',
      GEMINI_CLI_NO_RELAUNCH: '1',
      // Headless runs refuse untrusted folders. The work dir is our own throwaway temp dir.
      GEMINI_CLI_TRUST_WORKSPACE: 'true',
    }
    return runJsonl('gemini', argv, work, env, opts.timeoutSec, (msg, acc) => {
      if (msg.type === 'tool_use') acc.toolUses.push({ name: msg.tool_name, input: msg.parameters })
      if (msg.type === 'result') {
        // Gemini CLI reports tokens, not dollars. Price per million tokens comes from config.
        const s = msg.stats ?? {}
        acc.costUsd =
          ((s.input_tokens ?? 0) * config.geminiPrice.inputPerM + (s.output_tokens ?? 0) * config.geminiPrice.outputPerM) / 1e6
        if (msg.status === 'error') acc.error = msg.error?.message?.slice(0, 300) ?? 'error'
      }
      if (msg.type === 'error' && !acc.error) acc.error = String(msg.message ?? 'error').slice(0, 300)
    }, opts.stopWhen)
  },
  loaded: (name, r) =>
    r.toolUses.some((t) => {
      const input = (t.input ?? {}) as Record<string, unknown>
      return (
        (t.name === 'activate_skill' && input.name === name) ||
        (t.name === 'read_file' && JSON.stringify(input).includes(`skills/${name}/SKILL.md`))
      )
    }),
}

export const agents = { claude, gemini }
