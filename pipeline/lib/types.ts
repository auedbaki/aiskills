export interface Skill {
  id: string // owner--repo--name, URL-safe and stable
  name: string
  description: string
  repo: string // owner/repo
  creator: string // owner
  trusted: boolean // from sources.yaml
  path: string // path of SKILL.md inside the repo
  dir: string // folder that holds SKILL.md ('' for repo root)
  branch: string
  sha: string // git blob sha of SKILL.md, used as cache key
  files: string[] // all files in the skill folder, relative to dir
  stars: number
  pushedAt: string
  license: string | null
  url: string
  discoveredAt: string
}

export interface StaticCheck {
  id: string
  label: string
  pass: boolean
  detail?: string
}

export interface StaticResult {
  skillId: string
  sha: string
  score: number // 0..100
  checks: StaticCheck[]
  // high = risky pattern; limit = too big to review automatically (not a risk claim); medium = note
  flags: { severity: 'high' | 'medium' | 'limit'; file: string; reason: string }[]
  executable: boolean // false = never run in evals
}

export interface RunRecord {
  category: string
  agent: 'claude' | 'gemini'
  tier: 'trigger' | 'lift'
  condition: string // 'baseline' or a skill id
  skillSha?: string
  taskId: string
  trial: number
  pass: boolean
  costUsd: number
  durationMs: number
  model: string
  cliVersion: string
  at: string
  error?: string
}

export interface CategoryResult {
  category: string
  agent: 'claude' | 'gemini'
  model: string
  cliVersion: string
  methodVersion: number
  updatedAt: string
  baseline: { passRate: number; n: number } | null
  skills: Record<
    string,
    {
      sha: string
      trigger?: { rate: number; n: number }
      lift?: { passRate: number; n: number; lift: number; low: number; high: number; significant: boolean }
    }
  >
}
