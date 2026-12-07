export interface Category {
  id: string
  title: string
  description: string
  status: 'active' | 'planned'
  match: { keywords: string[]; include?: string[]; exclude?: string[] }
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Whole-word keyword match on name + description ("excel" must not match "excellence"). */
export function inCategory(c: Category, s: { id: string; name: string; description: string }) {
  if ((c.match.exclude ?? []).includes(s.id)) return false
  if ((c.match.include ?? []).includes(s.id)) return true
  const text = `${s.name.replace(/-/g, ' ')} ${s.description}`.toLowerCase()
  return c.match.keywords.some((k) => new RegExp(`(^|[^a-z0-9])${esc(k.toLowerCase())}($|[^a-z0-9])`).test(text))
}
