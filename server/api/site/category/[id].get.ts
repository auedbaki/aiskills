export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  const category = data.categories.find((c) => c.id === id)
  if (!category) throw createError({ statusCode: 404, statusMessage: 'Category not found' })
  const skills = data.skills
    .filter((s) => s.categories.includes(category.id))
    .map(summary)
    .sort(
      (a, b) =>
        (b.lift?.lift ?? -2) - (a.lift?.lift ?? -2) ||
        (b.trigger?.rate ?? -1) - (a.trigger?.rate ?? -1) ||
        (b.staticScore ?? 0) - (a.staticScore ?? 0) ||
        b.stars - a.stars,
    )
  return { category, skills }
})
