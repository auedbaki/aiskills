<script setup lang="ts">
const route = useRoute()
const { data } = await useFetch(`/api/site/category/${route.params.id}`)
if (!data.value) throw createError({ statusCode: 404, statusMessage: 'Category not found', fatal: true })

const c = computed(() => data.value!.category)
// Most recent run across agents is shown in the header.
const run = computed(() => [...c.value.runs].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0] ?? null)
useSeoMeta({
  title: () => `Best ${c.value.title} skills for AI agents, tested | AI Skills Lab`,
  description: () => `${data.value!.skills.length} ${c.value.title} skills for Claude Code and other agents, ranked by measured lift on the same task set.`,
})
</script>

<template>
  <div v-if="data" class="mx-auto max-w-6xl px-5 pt-14">
    <p class="eyebrow">Category</p>
    <h1 class="font-serif text-4xl md:text-5xl mt-2">{{ c.title }}</h1>
    <p class="text-muted mt-3 max-w-2xl">{{ c.description }}</p>

    <div class="mt-8 grid sm:grid-cols-4 gap-4 border-y border-rule py-5">
      <div>
        <div class="eyebrow">status</div>
        <div class="mt-1" :class="c.status === 'active' ? 'text-lab' : 'text-muted'">{{ c.status === 'active' ? 'Testing' : 'Coming next' }}</div>
      </div>
      <div>
        <div class="eyebrow">baseline pass rate</div>
        <div class="num mt-1">{{ run?.baseline ? Math.round(run.baseline.passRate * 100) + '%' : '—' }}</div>
      </div>
      <div>
        <div class="eyebrow">tested on</div>
        <div class="num text-sm mt-1">{{ run ? (run.agent === 'gemini' ? 'Gemini CLI' : 'Claude Code') + ' · ' + run.model : '—' }}</div>
      </div>
      <div>
        <div class="eyebrow">last run</div>
        <div class="num text-sm mt-1">{{ run?.updatedAt?.slice(0, 10) ?? 'not yet' }}</div>
      </div>
    </div>

    <p v-if="!run" class="mt-6 text-sm text-muted border-l-2 border-rule pl-3">
      No test results yet for this category. The list below is ranked by static quality checks and GitHub stars.
      <NuxtLink to="/methodology" class="underline">How testing works</NuxtLink>
    </p>

    <section class="mt-6">
      <SkillRow v-for="(s, i) in data.skills" :key="s.id" :skill="s" :rank="i + 1" />
      <p v-if="!data.skills.length" class="py-10 text-muted">No skills in this category yet.</p>
    </section>
  </div>
</template>
