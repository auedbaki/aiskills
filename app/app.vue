<template>
  <div class="min-h-screen flex flex-col">
    <header class="border-b border-rule">
      <nav class="mx-auto max-w-6xl px-5 h-14 flex items-center gap-6 text-sm">
        <NuxtLink to="/" class="font-serif text-lg font-semibold tracking-tight">
          AI Skills <span class="text-lab">Lab</span>
        </NuxtLink>
        <div class="ml-auto flex items-center gap-5 text-muted">
          <NuxtLink to="/category/spreadsheets" class="hover:text-ink">Results</NuxtLink>
          <NuxtLink to="/methodology" class="hover:text-ink">Methodology</NuxtLink>
          <a href="/api/skills.json" class="hover:text-ink">API</a>
        </div>
      </nav>
    </header>

    <main class="flex-1">
      <NuxtPage />
    </main>

    <footer class="border-t border-rule mt-20">
      <div class="mx-auto max-w-6xl px-5 py-8 text-sm text-muted flex flex-wrap gap-x-6 gap-y-2">
        <span>Independent. We do not sell skills.</span>
        <NuxtLink to="/methodology" class="hover:text-ink">How we test</NuxtLink>
        <a href="https://github.com/auedbaki/aiskills/issues/new?template=retest.yml" class="hover:text-ink">Request a re-test</a>
        <span class="ml-auto">aiskills.auedbaki.com</span>
      </div>
    </footer>
  </div>
</template>
