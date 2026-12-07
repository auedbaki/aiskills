<script setup lang="ts">
// Shows a lift result honestly: a number only when the confidence interval excludes zero.
const props = defineProps<{
  lift: { lift: number; low: number; high: number; significant: boolean; n: number } | null
  size?: 'sm' | 'lg'
}>()
const pts = computed(() => (props.lift ? Math.round(props.lift.lift * 100) : 0))
</script>

<template>
  <span v-if="!lift" class="num text-muted" :class="size === 'lg' ? 'text-2xl' : 'text-sm'">untested</span>
  <span
    v-else-if="!lift.significant"
    class="num text-muted"
    :class="size === 'lg' ? 'text-2xl' : 'text-sm'"
    :title="`95% CI ${Math.round(lift.low * 100)} to ${Math.round(lift.high * 100)} points, n=${lift.n}`"
  >no clear change</span>
  <span
    v-else
    class="num font-semibold"
    :class="[pts > 0 ? 'text-lab' : 'text-warn', size === 'lg' ? 'text-4xl' : 'text-sm']"
    :title="`95% CI ${Math.round(lift.low * 100)} to ${Math.round(lift.high * 100)} points, n=${lift.n}`"
  >{{ pts > 0 ? '+' : '' }}{{ pts }}<span class="text-[0.6em] font-normal"> pts</span></span>
</template>
