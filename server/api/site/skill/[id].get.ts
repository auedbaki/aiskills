export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  const s = data.skills.find((x) => x.id === id)
  if (!s || !indexable(s)) throw createError({ statusCode: 404, statusMessage: 'Skill not found' })
  const related = data.skills
    .filter((x) => x.id !== s.id && x.categories.some((c) => s.categories.includes(c)))
    .slice(0, 6)
    .map(summary)
  const sameCreator = data.skills.filter((x) => x.creator === s.creator && x.id !== s.id).slice(0, 8).map(summary)
  return {
    skill: s,
    lift: liftOf(s),
    categories: data.categories.filter((c) => s.categories.includes(c.id)),
    related,
    sameCreator,
    model: data.meta.model,
    queued: data.categories.some((c) => c.status === 'active' && s.categories.includes(c.id)),
  }
})
