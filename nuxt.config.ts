import tailwindcss from '@tailwindcss/vite'
import { existsSync, readFileSync } from 'node:fs'

// Explicit route list (no crawling) so exactly these pages exist.
const site = existsSync('data/site.json') ? JSON.parse(readFileSync('data/site.json', 'utf8')) : { skills: [], categories: [] }
const dataRoutes = [
  ...site.categories.map((c: { id: string }) => `/category/${c.id}`),
  // Pages only for trusted or tested skills (quality over bulk, and Cloudflare's 20k static-asset file limit).
  ...site.skills
    .filter((s: { trusted: boolean; tested: unknown[] }) => s.trusted || s.tested.length)
    .map((s: { id: string }) => `/skill/${s.id}`),
]

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },

  // Fully static: every page is prerendered from data/site.json at build time.
  nitro: {
    prerender: { crawlLinks: false, routes: ['/', '/methodology', '/sitemap.xml', ...dataRoutes], failOnError: true },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'AI Skills Lab: do agent skills actually work?',
      meta: [
        { name: 'description', content: 'Independent tests of AI agent skills for Claude Code, Codex and Gemini. We run the same tasks with and without each skill and publish the results.' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { property: 'og:site_name', content: 'AI Skills Lab' },
      ],
      link: [
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'alternate', type: 'application/json', href: '/api/skills.json', title: 'All skills (JSON)' },
      ],
    },
  },
})
