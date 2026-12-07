import { execSync } from 'node:child_process'

function token(): string | undefined {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  try {
    return execSync('gh auth token', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || undefined
  } catch {
    return undefined
  }
}

const TOKEN = token()

export async function gh<T>(path: string): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://api.github.com${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'aiskills-bot',
        ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
      },
    })
    if (res.status === 404 || res.status === 409) return null // missing or empty repo
    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000
      const wait = Math.min(Math.max(reset - Date.now(), 5_000), 60_000)
      console.warn(`rate limited on ${path}, waiting ${Math.round(wait / 1000)}s`)
      await new Promise((r) => setTimeout(r, wait))
      continue
    }
    if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}`)
    return (await res.json()) as T
  }
  throw new Error(`GitHub rate limit not cleared for ${path}`)
}

export async function raw(repo: string, branch: string, path: string): Promise<string | null> {
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/${branch}/${encodeURI(path)}`, {
    headers: { 'User-Agent': 'aiskills-bot' },
  })
  if (!res.ok) return null
  return res.text()
}
