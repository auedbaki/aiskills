// Static checks, no LLM. Runs on every discovered skill daily; cached by SKILL.md sha.
// Decides `executable`: a skill with any high-severity flag is never run in evals.
import matter from 'gray-matter'
import { raw } from './lib/github.ts'
import { p, pool, readJson, writeJson } from './lib/io.ts'
import type { Skill, StaticCheck, StaticResult } from './lib/types.ts'

const SCRIPT_EXT = /(?<!\.d)\.(sh|bash|zsh|py|js|mjs|cjs|ts|rb|ps1)$/i
const MAX_SCRIPT_FILES = 15
const MAX_SCRIPT_BYTES = 200_000

// Patterns are deliberately conservative: a flag means "do not execute", not "malicious".
const HIGH: [RegExp, string][] = [
  [/(curl|wget)[^\n|]*\|\s*(ba|z)?sh\b/i, 'pipes a download into a shell'],
  [/base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh/i, 'decodes and runs hidden code'],
  [/\brm\s+-rf\s+(\/|~|\$HOME)(\s|$)/, 'deletes home or root'],
  [/(~|\$HOME)\/\.(ssh|aws|gnupg|config\/gh)\b/, 'reads credential folders'],
  [/ignore (all )?(previous|prior) instructions/i, 'prompt-injection phrase'],
]
const MEDIUM: [RegExp, string][] = [
  [/\beval\s*\(/, 'uses eval'],
  [/\b(requests|urllib|fetch|axios|http\.client)\b[^\n]*https?:\/\//, 'makes network calls'],
  [/\bsudo\b/, 'uses sudo'],
  [/\bchmod\s+\+?7/, 'makes files world-writable/executable'],
]
// Only checked in scripts: docs often mention env var names legitimately.
const SCRIPT_HIGH: [RegExp, string][] = [
  [/(ANTHROPIC|OPENAI|GITHUB|AWS)_[A-Z_]*(KEY|TOKEN|SECRET)/, 'reads API secrets'],
]

function check(id: string, label: string, pass: boolean, detail?: string): StaticCheck {
  return { id, label, pass, ...(detail ? { detail } : {}) }
}

async function scanSkill(s: Skill): Promise<StaticResult> {
  const text = (await raw(s.repo, s.branch, s.path)) ?? ''
  let fm: Record<string, unknown> = {}
  let body = text
  let fmOk = true
  try {
    const parsed = matter(text)
    fm = parsed.data
    body = parsed.content
  } catch {
    fmOk = false
  }
  const name = typeof fm.name === 'string' ? fm.name : ''
  const desc = typeof fm.description === 'string' ? fm.description : ''
  const lines = body.split('\n').length
  const daysSincePush = (Date.now() - Date.parse(s.pushedAt)) / 86_400_000

  const checks: StaticCheck[] = [
    check('frontmatter', 'Valid frontmatter with name and description', fmOk && !!name && !!desc),
    check('name', 'Name is lowercase-hyphen, max 64 chars', /^[a-z0-9-]{1,64}$/.test(name), name || undefined),
    check('desc-length', 'Description is 50 to 1024 chars', desc.length >= 50 && desc.length <= 1024, `${desc.length} chars`),
    // The description is what the agent reads to decide whether to load the skill.
    check('desc-trigger', 'Description says when to use it', /\b(use (when|this|for|it)|when (the )?user|triggers?)\b/i.test(desc)),
    check('size', 'SKILL.md under 500 lines', lines <= 500, `${lines} lines`),
    // License can live at repo level or inside the skill folder (anthropics/skills does the latter).
    check(
      'license',
      'Has a license',
      (!!s.license && s.license !== 'NOASSERTION') || s.files.some((f) => /^licen[cs]e(\.(md|txt))?$/i.test(f)),
      s.license && s.license !== 'NOASSERTION' ? s.license : s.files.some((f) => /^licen[cs]e/i.test(f)) ? 'in skill folder' : 'none',
    ),
    check('maintained', 'Repo updated in the last 180 days', daysSincePush <= 180, `${Math.round(daysSincePush)} days ago`),
  ]

  const flags: StaticResult['flags'] = []
  const scan = (file: string, content: string, isScript = true) => {
    for (const [re, reason] of isScript ? [...HIGH, ...SCRIPT_HIGH] : HIGH) if (re.test(content)) flags.push({ severity: 'high', file, reason })
    for (const [re, reason] of MEDIUM) if (re.test(content)) flags.push({ severity: 'medium', file, reason })
  }
  scan('SKILL.md', text, false)

  const scripts = s.files.filter((f) => SCRIPT_EXT.test(f))
  if (scripts.length > MAX_SCRIPT_FILES) {
    flags.push({ severity: 'limit', file: '(skill)', reason: `ships ${scripts.length} scripts, more than we review automatically` })
  }
  for (const f of scripts.slice(0, MAX_SCRIPT_FILES)) {
    const content = await raw(s.repo, s.branch, s.dir ? `${s.dir}/${f}` : f)
    if (content === null) continue
    if (content.length > MAX_SCRIPT_BYTES) {
      flags.push({ severity: 'limit', file: f, reason: 'script larger than we review automatically' })
      continue
    }
    scan(f, content)
  }

  const passed = checks.filter((c) => c.pass).length
  const penalty = flags.filter((f) => f.severity === 'medium').length * 5
  const score = Math.max(0, Math.round((passed / checks.length) * 100) - penalty)

  return {
    skillId: s.id,
    sha: s.sha,
    score,
    checks,
    flags,
    executable: fmOk && !flags.some((f) => f.severity === 'high' || f.severity === 'limit'),
  }
}

async function main() {
  const skills = readJson<Skill[]>(p('data/skills.json'), [])
  const prev = readJson<Record<string, StaticResult>>(p('data/static.json'), {})
  const out: Record<string, StaticResult> = {}
  let fresh = 0

  await pool(skills, 8, async (s) => {
    // 'maintained' depends on time, so cached results are re-scanned weekly anyway.
    const cached = prev[s.id]
    const stale = !cached || cached.sha !== s.sha || new Date().getUTCDay() === 1
    if (!stale) {
      out[s.id] = cached
      return
    }
    try {
      out[s.id] = await scanSkill(s)
      fresh++
    } catch (e) {
      console.error(`scan failed ${s.id}: ${(e as Error).message}`)
      if (cached) out[s.id] = cached
    }
  })

  writeJson(p('data/static.json'), out)
  const flagged = Object.values(out).filter((r) => !r.executable).length
  console.log(`scanned ${fresh} new/changed, ${Object.keys(out).length} total, ${flagged} not executable`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
