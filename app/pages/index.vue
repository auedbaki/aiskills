<script setup lang="ts">
const { data } = await useFetch('/api/site/home')
useSeoMeta({
  title: 'AI Skills Lab: do agent skills actually work?',
  ogTitle: 'Do AI agent skills actually work? We test them.',
  description: 'Independent tests of AI agent skills. Same tasks, with and without the skill, scored by scripts. Results for Claude Code, with Codex and Gemini next.',
})
</script>

<template>
  <div v-if="data" class="mx-auto max-w-6xl px-5">
    <!-- Hero -->
    <section class="pt-16 pb-12 grid md:grid-cols-[1.4fr_1fr] gap-10 items-end border-b border-rule">
      <div>
        <p class="eyebrow mb-4">Independent lab · updated {{ data.meta.updatedAt.slice(0, 10) }}</p>
        <h1 class="font-serif text-5xl md:text-6xl leading-[1.05] tracking-tight">
          Do AI skills<br />actually work?<br /><span class="text-lab">We test them.</span>
        </h1>
        <p class="mt-6 text-lg text-muted max-w-xl">
          Install counts tell you what is popular. We run the same tasks with and without each skill,
          check the output with a script, and publish the difference.
        </p>
      </div>
      <dl class="grid grid-cols-3 gap-4 md:gap-6">
        <div>
          <dt class="eyebrow">skills tracked</dt>
          <dd class="num text-3xl mt-1">{{ data.meta.skills.toLocaleString() }}</dd>
        </div>
        <div>
          <dt class="eyebrow">creators</dt>
          <dd class="num text-3xl mt-1">{{ data.meta.creators }}</dd>
        </div>
        <div>
          <dt class="eyebrow">tested</dt>
          <dd class="num text-3xl mt-1">{{ data.meta.tested }}</dd>
        </div>
      </dl>
    </section>

    <!-- Headline finding, only once there is data -->
    <section v-if="data.liftTested" class="py-10 border-b border-rule">
      <p class="font-serif text-2xl md:text-3xl max-w-3xl">
        Of {{ data.liftTested }} skills we lift-tested,
        <span class="text-warn">{{ data.noEffect }} made no measurable difference</span>.
      </p>
    </section>

    <!-- Categories -->
    <section class="py-12">
      <h2 class="eyebrow mb-5">Test categories</h2>
      <div class="grid md:grid-cols-3 gap-4">
        <NuxtLink
          v-for="c in data.categories"
          :key="c.id"
          :to="`/category/${c.id}`"
          class="block border border-rule bg-white/50 p-5 hover:border-ink transition-colors"
        >
          <div class="flex items-center justify-between">
            <span class="eyebrow" :class="c.status === 'active' ? '!text-lab' : ''">{{ c.status === 'active' ? 'testing' : 'coming next' }}</span>
            <span class="num text-sm text-muted">{{ c.members }} skills</span>
          </div>
          <h3 class="font-serif text-xl mt-3">{{ c.title }}</h3>
          <p class="text-sm text-muted mt-1">{{ c.description }}</p>
        </NuxtLink>
      </div>
    </section>

    <!-- Top lift -->
    <section v-if="data.topLift.length" class="py-6">
      <h2 class="eyebrow mb-2">Biggest measured lift</h2>
      <SkillRow v-for="(s, i) in data.topLift" :key="s.id" :skill="s" :rank="i + 1" />
    </section>

    <!-- Verified creators catalog (until test data exists this is the main list) -->
    <section class="py-6">
      <div class="flex items-baseline justify-between mb-2">
        <h2 class="eyebrow">From verified creators</h2>
        <span class="text-sm text-muted">ranked by static quality checks</span>
      </div>
      <SkillRow v-for="(s, i) in data.topListed" :key="s.id" :skill="s" :rank="i + 1" />
    </section>

    <section class="py-10">
      <h2 class="eyebrow mb-4">Creators we track</h2>
      <div class="flex flex-wrap gap-2">
        <span
          v-for="c in data.creators.slice(0, 40)"
          :key="c.name"
          class="text-sm border border-rule px-2.5 py-1"
          :class="c.trusted ? 'bg-lab-soft border-lab/30' : 'bg-white/40'"
        >{{ c.name }} <span class="num text-muted">{{ c.count }}</span></span>
      </div>
    </section>
  </div>
</template>
