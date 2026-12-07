const SITE = 'https://aiskills.auedbaki.com'

export default defineEventHandler((event) => {
  const urls = [
    '/',
    '/methodology',
    ...data.categories.map((c) => `/category/${c.id}`),
    // Only pages with real value go in the sitemap (see indexable()).
    ...data.skills.filter(indexable).map((s) => `/skill/${s.id}`),
  ]
  setHeader(event, 'content-type', 'application/xml')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${data.meta.updatedAt.slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>`
})
