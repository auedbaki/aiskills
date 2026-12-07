<script setup lang="ts">
const route = useRoute()
const { data } = await useFetch(`/api/site/skill/${route.params.id}`)
if (!data.value) throw createError({ statusCode: 404, statusMessage: 'Skill not found', fatal: true })

const s = computed(() => data.value!.skill)
const site = 'https://aiskills.auedbaki.com'
const badgeMd = computed(() => `[![aiskills](${site}/badges/${s.value.id}.svg)](${site}/skill/${s.value.id})`)

// Install commands per agent. Paths follow each agent's documented skills folder.
const folder = computed(() => s.value.dir || '.')
const installs = computed(() => [
  { agent: 'Any agent (skills CLI)', cmd: `npx skills add ${s.value.repo} --skill ${s.value.name}` },
  { agent: 'Claude Code', cmd: `npx degit ${s.value.repo}/${folder.value} .claude/skills/${s.value.name}` },
  { agent: 'Codex CLI', cmd: `npx degit ${s.value.repo}/${folder.value} .agents/skills/${s.value.name}` },
  { agent: 'Gemini CLI', cmd: `npx degit ${s.value.repo}/${folder.value} .gemini/skills/${s.value.name}` },
])

useSeoMeta({
  title: () => `${s.value.name} by ${s.value.creator}: does it work? | AI Skills Lab`,
  description: () => s.value.description.slice(0, 155),
})

const copied = ref('')
function copy(text: string) {
  navigator.clipboard?.writeText(text)
  copied.value = text
  setTimeout(() => (copied.value = ''), 1500)
}
</script>

<template>
  <div v-if="data" class="mx-auto max-w-6xl px-5 pt-14">
    <p class="eyebrow">
      <NuxtLink v-for="c in data.categories" :key="c.id" :to="`/category/${c.id}`" class="hover:text-ink mr-3">{{ c.title }}</NuxtLink>
      <span v-if="!data.categories.length">Skill</span>
    </p>
    <div class="mt-2 grid md:grid-cols-[1fr_16rem] gap-10">
      <div>
        <h1 class="font-serif text-4xl md:text-5xl break-words">{{ s.name }}</h1>
        <p class="mt-2 text-muted">
          by <span class="text-ink">{{ s.creator }}</span>
          <span v-if="s.trusted" class="eyebrow !text-lab ml-2">verified creator</span>
          · <a :href="s.url" class="underline" rel="nofollow noopener" target="_blank">source on GitHub</a>
          · <span class="num">★ {{ s.stars.toLocaleString() }}</span>
        </p>
        <p class="mt-6 text-lg leading-relaxed max-w-2xl">{{ s.description || 'No description provided.' }}</p>
      </div>

      <aside class="border border-rule bg-white/60 p-5 self-start">
        <div class="eyebrow">measured lift</div>
        <div class="mt-2"><LiftValue :lift="data.lift" size="lg" /></div>
        <p v-if="data.lift" class="text-xs text-muted mt-2 num">
          95% CI {{ Math.round(data.lift.low * 100) }} to {{ Math.round(data.lift.high * 100) }} pts · n={{ data.lift.n }}
        </p>
        <p v-else class="text-xs text-muted mt-2">
          {{ !s.executable ? 'Not run: did not pass automated review (see notes below).' : data.queued ? 'Queued for the next test run.' : 'Not in a tested category yet.' }}
        </p>
        <div class="eyebrow mt-5">quality checks</div>
        <div class="num text-2xl mt-1">{{ s.staticScore ?? '—' }}<span class="text-sm text-muted">/100</span></div>
      </aside>
    </div>

    <!-- Test results per category -->
    <section v-if="s.tested.length" class="mt-12">
      <h2 class="eyebrow mb-3">Test results</h2>
      <div v-for="t in s.tested" :key="t.category + t.agent" class="grid sm:grid-cols-4 gap-4 border-y border-rule py-4">
        <div>
          <div class="eyebrow">category</div>
          <NuxtLink :to="`/category/${t.category}`" class="underline">{{ t.category }}</NuxtLink>
        </div>
        <div>
          <div class="eyebrow">tested on</div>
          <span class="num text-sm">{{ t.agent === 'gemini' ? 'Gemini CLI' : 'Claude Code' }} · {{ t.model }}</span>
        </div>
        <div>
          <div class="eyebrow">loads when relevant</div>
          <span class="num">{{ t.trigger ? Math.round(t.trigger.rate * 100) + '% of ' + t.trigger.n + ' prompts' : '—' }}</span>
        </div>
        <div>
          <div class="eyebrow">task pass rate</div>
          <span class="num">{{ t.lift ? Math.round(t.lift.passRate * 100) + '%' : '—' }}</span>
        </div>
      </div>
      <p class="text-xs text-muted mt-2">Results are per agent and model, never mixed. <NuxtLink to="/methodology" class="underline">Methodology</NuxtLink></p>
    </section>

    <!-- Static checks -->
    <section class="mt-12 grid md:grid-cols-2 gap-10">
      <div>
        <h2 class="eyebrow mb-3">Static checks</h2>
        <ul class="divide-y divide-rule border-y border-rule">
          <li v-for="c in s.checks" :key="c.id" class="py-2.5 flex gap-3 text-sm">
            <span :class="c.pass ? 'text-lab' : 'text-warn'" class="num w-4">{{ c.pass ? '✓' : '✗' }}</span>
            <span class="flex-1">{{ c.label }}</span>
            <span v-if="c.detail" class="num text-muted text-xs">{{ c.detail }}</span>
          </li>
        </ul>
        <div v-if="s.flags.length" class="mt-4">
          <h3 class="eyebrow mb-2">Automated review notes</h3>
          <ul class="text-sm space-y-1">
            <li v-for="(f, i) in s.flags" :key="i">
              <span class="num text-xs uppercase" :class="f.severity === 'high' ? 'text-warn' : 'text-muted'">{{ f.severity === 'limit' ? 'not reviewed' : f.severity === 'high' ? 'check' : 'note' }}</span>
              <span class="num text-xs text-muted mx-2">{{ f.file }}</span>{{ f.reason }}
            </li>
          </ul>
          <p class="text-xs text-muted mt-2">These come from pattern matching, not a human audit. A note does not mean the skill is malicious. Read the source before installing anything that ships scripts.</p>
        </div>
      </div>

      <div>
        <h2 class="eyebrow mb-3">Install</h2>
        <div v-for="i in installs" :key="i.agent" class="mb-3">
          <div class="text-sm mb-1">{{ i.agent }}</div>
          <button class="w-full text-left num text-xs bg-ink text-paper px-3 py-2.5 overflow-x-auto whitespace-nowrap" @click="copy(i.cmd)">
            {{ copied === i.cmd ? 'copied' : i.cmd }}
          </button>
        </div>
        <p class="text-xs text-muted">Commands copy the folder from GitHub. Review files before running a skill that ships scripts.</p>

        <h2 class="eyebrow mt-8 mb-3">Badge for your README</h2>
        <img :src="`/badges/${s.id}.svg`" :alt="`aiskills badge for ${s.name}`" class="mb-2" />
        <button class="w-full text-left num text-xs border border-rule bg-white/60 px-3 py-2.5 overflow-x-auto whitespace-nowrap" @click="copy(badgeMd)">
          {{ copied === badgeMd ? 'copied' : badgeMd }}
        </button>
      </div>
    </section>

    <section v-if="data.related.length" class="mt-14">
      <h2 class="eyebrow mb-2">Alternatives in the same category</h2>
      <SkillRow v-for="r in data.related" :key="r.id" :skill="r" />
    </section>
    <section v-if="data.sameCreator.length" class="mt-10">
      <h2 class="eyebrow mb-2">More from {{ s.creator }}</h2>
      <SkillRow v-for="r in data.sameCreator" :key="r.id" :skill="r" />
    </section>
  </div>
</template>
