import { createHash } from 'node:crypto'
// Discover skills: trusted repos from sources.yaml + popular repos from GitHub topics.
// Uses only repo + git tree APIs (work with the default Actions GITHUB_TOKEN; no code search).
import matter from 'gray-matter'
import { config } from './config.ts'
import { gh, raw } from './lib/github.ts'
import { p, pool, readJson, readYaml, writeJson } from './lib/io.ts'
import type { Skill } from './lib/types.ts'

interface RepoInfo {
  full_name: string
  stargazers_count: number
  pushed_at: string
  default_branch: string
  license: { spdx_id: string } | null
  fork: boolean
  archived: boolean
}

const sources = readYaml<{ repos: string[]; block: string[] }>(p('sources.yaml'))
const blocked = new Set((sources.block ?? []).map((r) => r.toLowerCase()))
const previous = new Map(readJson<Skill[]>(p('data/skills.json'), []).map((s) => [s.id, s]))

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function topicRepos(): Promise<string[]> {
  const found: string[] = []
  for (const topic of config.discover.topics) {
    const q = encodeURIComponent(`topic:${topic} stars:>=${config.discover.minStarsForTopicRepos} fork:false archived:false`)
    const res = await gh<{ items: { full_name: string }[] }>(
      `/search/repositories?q=${q}&sort=stars&per_page=${config.discover.topicReposPerTopic}`,
    )
    found.push(...(res?.items ?? []).map((r) => r.full_name))
  }
  return found
}

async function skillsInRepo(repoName: string, trusted: boolean): Promise<Skill[]> {
  const repo = await gh<RepoInfo>(`/repos/${repoName}`)
  if (!repo) {
    console.warn(`missing repo: ${repoName}`)
    return []
  }
  if (repo.archived) return []

  const branch = repo.default_branch
  const tree = await gh<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>(
    `/repos/${repo.full_name}/git/trees/${branch}?recursive=1`,
  )
  if (!tree) return []
  if (tree.truncated) console.warn(`tree truncated for ${repo.full_name}, some skills may be missed`)

  const blobs = tree.tree.filter((t) => t.type === 'blob')
  const skillFiles = blobs
    .filter((t) => t.path === 'SKILL.md' || t.path.endsWith('/SKILL.md'))
    // Skip vendored copies and test fixtures.
    .filter((t) => !/(^|\/)(node_modules|vendor|test|tests|fixtures|examples?)\//.test(t.path))
    .slice(0, config.discover.maxSkillsPerRepo)

  const built = await pool(skillFiles, 8, async (file): Promise<Skill | null> => {
    const dir = file.path === 'SKILL.md' ? '' : file.path.slice(0, -'/SKILL.md'.length)
    const fallbackName = dir.split('/').pop() || repo.full_name.split('/')[1]!
    const id = `${slug(repo.full_name.replace('/', '--'))}--${slug(fallbackName)}`

    // Unchanged since last run: reuse, no download.
    const prev = previous.get(id)
    let name: string, description: string
    if (prev && prev.sha === file.sha) {
      ;({ name, description } = prev)
    } else {
      const text = await raw(repo.full_name, branch, file.path)
      if (!text) return null
      let fm: Record<string, unknown> = {}
      try {
        fm = matter(text).data
      } catch {
        // Broken frontmatter is reported by the static scan, not dropped here.
      }
      name = typeof fm.name === 'string' ? fm.name : fallbackName
      description = typeof fm.description === 'string' ? fm.description.trim() : ''
    }

    const prefix = dir ? `${dir}/` : ''
    return {
      id,
      name,
      description,
      repo: repo.full_name,
      creator: repo.full_name.split('/')[0]!,
      trusted,
      path: file.path,
      dir,
      branch,
      sha: file.sha,
      files: blobs
        .filter((b) => b.path.startsWith(prefix))
        .map((b) => b.path.slice(prefix.length))
        .slice(0, 200),
      stars: repo.stargazers_count,
      pushedAt: repo.pushed_at,
      license: repo.license?.spdx_id ?? null,
      url: `https://github.com/${repo.full_name}/tree/${branch}/${dir}`,
      discoveredAt: prev?.discoveredAt ?? new Date().toISOString(),
    }
  })
  return built.filter((x): x is Skill => x !== null)
}

async function main() {
  const trusted = new Set(sources.repos.map((r) => r.toLowerCase()))
  const community = (await topicRepos()).filter((r) => !trusted.has(r.toLowerCase()))
  const repos = [...new Set([...sources.repos, ...community])].filter((r) => !blocked.has(r.toLowerCase()))

  const perRepo = await pool(repos, 4, async (repo) => {
    try {
      const skills = await skillsInRepo(repo, trusted.has(repo.toLowerCase()))
      console.log(`${repo}: ${skills.length}`)
      return skills
    } catch (e) {
      // One broken repo must not kill the daily run.
      console.error(`failed ${repo}: ${(e as Error).message}`)
      return []
    }
  })
  const all = perRepo.flat()

  // Two folders with the same leaf name in one repo: use the full folder path so IDs stay stable.
  const counts = new Map<string, number>()
  for (const s of all) counts.set(s.id, (counts.get(s.id) ?? 0) + 1)
  for (const s of all) {
    if (counts.get(s.id)! > 1) s.id = `${slug(s.repo.replace('/', '--'))}--${slug(s.dir || 'root')}`
  }
  // Still colliding (folder names that slug the same): add a short hash of the exact path.
  const again = new Map<string, number>()
  for (const s of all) again.set(s.id, (again.get(s.id) ?? 0) + 1)
  for (const s of all) {
    if (again.get(s.id)! > 1) s.id = `${s.id}-${createHash('sha1').update(s.path).digest('hex').slice(0, 6)}`
  }

  all.sort((a, b) => b.stars - a.stars || a.id.localeCompare(b.id))
  writeJson(p('data/skills.json'), all)
  console.log(`discovered ${all.length} skills from ${repos.length} repos`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
