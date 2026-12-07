<script setup lang="ts">
defineProps<{
  skill: {
    id: string
    name: string
    description: string
    creator: string
    trusted: boolean
    stars: number
    staticScore: number | null
    executable: boolean
    review: string | null
    indexable: boolean
    url?: string
    lift: { lift: number; low: number; high: number; significant: boolean; n: number } | null
    trigger: { rate: number; n: number } | null
  }
  rank?: number
}>()
</script>

<template>
  <NuxtLink :to="skill.indexable ? `/skill/${skill.id}` : skill.url" :external="!skill.indexable" :target="skill.indexable ? undefined : '_blank'" :rel="skill.indexable ? undefined : 'nofollow noopener'" class="group grid grid-cols-[2rem_1fr_auto] md:grid-cols-[2rem_1fr_7rem_7rem_6rem] gap-4 items-baseline py-4 border-b border-rule hover:bg-white/60 px-2 -mx-2">
    <span class="num text-sm text-muted">{{ rank ?? '' }}</span>
    <div class="min-w-0">
      <div class="flex items-baseline gap-2 flex-wrap">
        <span class="font-medium group-hover:underline">{{ skill.name }}</span>
        <span class="text-sm text-muted">by {{ skill.creator }}</span>
        <span v-if="skill.trusted" class="eyebrow !text-lab">verified creator</span>
        <span v-if="skill.review === 'high'" class="eyebrow !text-warn">review before use</span>
      </div>
      <p class="text-sm text-muted mt-1 line-clamp-2">{{ skill.description }}</p>
    </div>
    <div class="hidden md:block text-right">
      <div class="eyebrow">trigger</div>
      <span class="num text-sm">{{ skill.trigger ? Math.round(skill.trigger.rate * 100) + '%' : '—' }}</span>
    </div>
    <div class="text-right">
      <div class="eyebrow">lift</div>
      <LiftValue :lift="skill.lift" />
    </div>
    <div class="hidden md:block text-right">
      <div class="eyebrow">quality</div>
      <span class="num text-sm">{{ skill.staticScore ?? '—' }}</span>
    </div>
  </NuxtLink>
</template>
