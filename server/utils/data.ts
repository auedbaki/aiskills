// Server-only access to the generated data. Pages fetch slices through /api/site/* so that each
// prerendered page carries only its own data, not the whole catalog.
import site from '../../data/site.json'

export type SiteData = typeof site
export type SiteSkill = SiteData['skills'][number]
export const data = site as SiteData

export function liftOf(s: SiteSkill) {
  return s.tested
    .map((t) => t.lift)
    .filter((l): l is NonNullable<typeof l> => !!l)
    .sort((a, b) => b.lift - a.lift)[0] ?? null
}

export function summary(s: SiteSkill) {
  return {
    id: s.id,
    indexable: indexable(s),
    url: s.url,
    name: s.name,
    description: s.description.length > 180 ? s.description.slice(0, 177) + '…' : s.description,
    creator: s.creator,
    trusted: s.trusted,
    stars: s.stars,
    staticScore: s.staticScore,
    executable: s.executable,
    // 'high' = risky pattern found, 'limit' = too big for automated review (neutral), null = clean
    review: s.flags.some((f) => f.severity === 'high') ? 'high' : s.flags.some((f) => f.severity === 'limit') ? 'limit' : null,
    categories: s.categories,
    lift: liftOf(s),
    trigger: s.tested.find((t) => t.trigger)?.trigger ?? null,
  }
}

/**
 * Thousands of near-identical listing pages is what Google's scaled-content policy punishes.
 * Index only skills with real value: tested by us, or from a trusted creator.
 */
export function indexable(s: SiteSkill) {
  return s.trusted || s.tested.length > 0
}
