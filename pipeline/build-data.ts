// Merge skills + static scan + eval results into what the site and public API use.
// Fails (blocks deploy) if the data shrank suspiciously.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { config } from './config.ts'
import { p, readJson, readYaml, writeJson } from './lib/io.ts'
import { inCategory, type Category } from './lib/category.ts'
import type { CategoryResult, Skill, StaticResult } from './lib/types.ts'


const skills = readJson<Skill[]>(p('data/skills.json'), [])
const stat = readJson<Record<string, StaticResult>>(p('data/static.json'), {})
const prevMeta = readJson<{ skills: number } | null>(p('public/api/meta.json'), null)

if (prevMeta && skills.length < prevMeta.skills * config.shrinkGuard) {
  console.error(`DATA SHRANK: ${skills.length} skills vs ${prevMeta.skills} last time. Not building. Check discover logs.`)
  process.exit(2)
}

const categories = readdirSync(p('benchmarks'))
  .filter((d) => existsSync(p('benchmarks', d, 'category.yaml')))
  .map((d) => readYaml<Category>(p('benchmarks', d, 'category.yaml')))

// One result file per category per agent: data/results/<category>.<agent>.json (".pending" = held, not published).
const results: Record<string, CategoryResult[]> = {}
const resultFiles = existsSync(p('data/results')) ? readdirSync(p('data/results')) : []
for (const c of categories) {
  results[c.id] = resultFiles
    .filter((f) => f.startsWith(`${c.id}.`) && f.endsWith('.json') && !f.includes('.pending.'))
    .map((f) => readJson<CategoryResult>(p('data/results', f), null as never))
    .filter(Boolean)
}

function categoriesOf(s: Skill) {
  return categories.filter((c) => inCategory(c, s)).map((c) => c.id)
}

const site = skills.map((s) => {
  const st = stat[s.id]
  const cats = categoriesOf(s)
  // Only results measured on the current version of the skill count.
  const tested = cats.flatMap((c) =>
    (results[c] ?? [])
      .map((run) => ({ run, r: run.skills[s.id] }))
      .filter((x) => x.r && x.r.sha === s.sha)
      .map((x) => ({
        category: c,
        agent: x.run.agent,
        model: x.run.model,
        trigger: x.r!.trigger ?? null,
        lift: x.r!.lift ?? null,
      })),
  )
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    repo: s.repo,
    creator: s.creator,
    trusted: s.trusted,
    dir: s.dir,
    url: s.url,
    stars: s.stars,
    pushedAt: s.pushedAt,
    license: s.license,
    hasScripts: s.files.some((f) => /\.(sh|py|js|mjs|ts|rb)$/.test(f)),
    staticScore: st?.score ?? null,
    checks: st?.checks ?? [],
    flags: st?.flags ?? [],
    executable: st?.executable ?? false,
    categories: cats,
    tested,
  }
})

const meta = {
  updatedAt: new Date().toISOString(),
  skills: site.length,
  creators: new Set(site.map((s) => s.creator)).size,
  tested: site.filter((s) => s.tested.length).length,
  agents: [...new Set(Object.values(results).flat().map((r) => `${r.agent} · ${r.model}`))],
}

const out = {
  meta,
  categories: categories.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    status: c.status,
    members: site.filter((s) => s.categories.includes(c.id)).length,
    runs: (results[c.id] ?? []).map((r) => ({
      agent: r.agent,
      model: r.model,
      cliVersion: r.cliVersion,
      baseline: r.baseline,
      updatedAt: r.updatedAt,
    })),
  })),
  skills: site,
}

writeJson(p('data/site.json'), out)
writeJson(p('public/api/meta.json'), meta)
writeJson(p('public/api/skills.json'), out)

// ---------- badges ----------
// Static SVG per skill: creators paste it in their README → backlink.
function badge(label: string, value: string, color: string) {
  const w1 = 6 * label.length + 12
  const w2 = 6 * value.length + 12
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w1 + w2}" height="20" role="img" aria-label="${label}: ${value}"><title>${label}: ${value}</title><rect width="${w1}" height="20" fill="#1f2937"/><rect x="${w1}" width="${w2}" height="20" fill="${color}"/><g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" text-anchor="middle"><text x="${w1 / 2}" y="14">${label}</text><text x="${w1 + w2 / 2}" y="14">${value}</text></g></svg>`
}
const badgeDir = p('public/badges')
rmSync(badgeDir, { recursive: true, force: true })
mkdirSync(badgeDir, { recursive: true })
// Badges only for skills that get a page (trusted or tested); keeps the deploy under host file limits.
for (const s of site.filter((x) => x.trusted || x.tested.length)) {
  const best = s.tested.map((t) => t.lift).filter((l) => l !== null).sort((a, b) => b!.lift - a!.lift)[0]
  let svg: string
  if (best) {
    const pts = Math.round(best.lift * 100)
    svg = best.significant
      ? badge('aiskills lift', `${pts > 0 ? '+' : ''}${pts}%`, pts > 0 ? '#15803d' : '#b91c1c')
      : badge('aiskills lift', 'no clear change', '#6b7280')
  } else {
    svg = badge('aiskills', s.staticScore === null ? 'listed' : `quality ${s.staticScore}`, '#2563eb')
  }
  writeFileSync(p('public/badges', `${s.id}.svg`), svg)
}

console.log(`built: ${meta.skills} skills, ${meta.creators} creators, ${meta.tested} tested`)
