export default defineEventHandler(() => {
  const skills = data.skills.map(summary)
  const tested = skills.filter((s) => s.lift || s.trigger)
  const byLift = tested.filter((s) => s.lift).sort((a, b) => b.lift!.lift - a.lift!.lift)
  const noEffect = byLift.filter((s) => !s.lift!.significant).length

  const creators = Object.entries(
    data.skills.reduce<Record<string, { count: number; trusted: boolean }>>((acc, s) => {
      acc[s.creator] ??= { count: 0, trusted: s.trusted }
      acc[s.creator]!.count++
      return acc
    }, {}),
  )
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => Number(b.trusted) - Number(a.trusted) || b.count - a.count)

  return {
    meta: data.meta,
    categories: data.categories,
    topLift: byLift.slice(0, 10),
    noEffect,
    liftTested: byLift.length,
    // Untested catalog, ranked by static quality then stars.
    // Max 2 per creator so one big repo does not fill the page.
    topListed: skills
      .filter((s) => s.trusted)
      .sort((a, b) => (b.staticScore ?? 0) - (a.staticScore ?? 0) || b.stars - a.stars)
      .filter((s, _, all) => all.filter((x) => x.creator === s.creator).indexOf(s) < 2)
      .slice(0, 24),
    creators,
  }
})
