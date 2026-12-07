<script setup lang="ts">
useSeoMeta({
  title: 'Methodology: how we test AI agent skills | AI Skills Lab',
  description: 'How AI Skills Lab measures whether an agent skill helps: trigger tests, paired with/without runs, script verifiers and confidence intervals.',
})
</script>

<template>
  <article class="mx-auto max-w-3xl px-5 pt-14 leading-relaxed">
    <p class="eyebrow">Methodology</p>
    <h1 class="font-serif text-4xl md:text-5xl mt-2">How we test</h1>
    <p class="mt-6 text-lg text-muted">
      A skill is a folder of instructions an agent can load. Popular is not the same as useful:
      published research found most skills give no measurable gain. So we measure.
    </p>

    <h2 class="font-serif text-2xl mt-12">1. Static checks (every skill, daily)</h2>
    <p class="mt-3">
      No AI involved. Valid SKILL.md header, a description that says when to use the skill, size, license,
      recent maintenance, and a scan of bundled scripts for risky patterns (piping downloads into a shell,
      reading credential folders, prompt-injection phrases). A skill with a high-severity flag is never run.
    </p>

    <h2 class="font-serif text-2xl mt-10">2. Trigger test</h2>
    <p class="mt-3">
      A skill that never loads cannot help. We send a set of realistic requests for the category and record
      whether the agent loads the skill. Only the skill under test is installed.
    </p>

    <h2 class="font-serif text-2xl mt-10">3. Lift test</h2>
    <p class="mt-3">
      Every skill in a category runs on the <strong>same task set</strong>, so results are comparable head to head.
      Each task runs several times with the skill and several times without it (the baseline). A script, not
      an AI judge, checks the output: for spreadsheets it opens the file, recalculates formulas and compares values.
      Verifier scripts are kept outside the agent's working folder so they cannot be read or edited.
    </p>
    <p class="mt-3">
      <strong>Lift</strong> is the skill's pass rate minus the baseline pass rate, in percentage points, with a 95%
      confidence interval (Wilson / Newcombe). If the interval includes zero we show <em>no clear change</em>, not a number.
    </p>

    <h2 class="font-serif text-2xl mt-10">Fairness rules</h2>
    <ul class="mt-3 list-disc pl-5 space-y-2">
      <li>Tasks are written per category, never generated from a skill's own text.</li>
      <li>The baseline is re-run in every batch, so model updates are not mistaken for skill lift.</li>
      <li>Model ID and agent version are recorded with every result. Results from different versions are never mixed.</li>
      <li>A skill is re-tested when its SKILL.md changes.</li>
      <li>We link to the source and never re-host skill content.</li>
      <li>We do not sell skills and do not accept payment to change results.</li>
    </ul>

    <h2 class="font-serif text-2xl mt-10">Limits</h2>
    <p class="mt-3">
      A task set covers part of what a skill does, so a skill can be useful in ways we do not measure. Lift is
      measured on one agent and model at a time (Gemini CLI first, Claude Code next), and results from different
      agents are shown separately. Small samples give wide intervals; we would rather say
      "no clear change" than overstate a result.
    </p>

    <p class="mt-10 text-sm text-muted">
      Creator and think a result is wrong?
      <a href="https://github.com/auedbaki/aiskills/issues/new?template=retest.yml" class="underline">Request a re-test</a>.
    </p>
  </article>
</template>
