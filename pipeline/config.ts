// Single place for everything that changes over time (model IDs, budgets, limits).
// Changing MODEL or the Claude Code version invalidates cached eval results on purpose.

export const config = {
  site: 'https://aiskills.auedbaki.com',

  // Model the evals run on. Results are always stored with this ID and never mixed across models.
  model: process.env.EVAL_MODEL ?? 'claude-sonnet-5-5',

  budget: {
    perRunUsd: Number(process.env.MAX_USD_PER_RUN ?? 10),
    perMonthUsd: Number(process.env.MAX_USD_PER_MONTH ?? 60),
  },

  eval: {
    trials: Number(process.env.TRIALS ?? 3),
    liftTopN: Number(process.env.LIFT_TOP_N ?? 5),
    // Lift tests only for skills that loaded on at least this share of the category's trigger prompts.
    minTriggerRateForLift: 0.4,
    triggerMaxTurns: 3,
    liftMaxTurns: 30,
    timeoutSec: 600,
    // Baseline pass rate moving more than this between runs = hold results, open an issue.
    anomalyThreshold: 0.2,
  },

  discover: {
    topics: ['agent-skills', 'claude-skills', 'claude-code-skills', 'agentskills'],
    minStarsForTopicRepos: 50,
    topicReposPerTopic: 30,
    maxSkillsPerRepo: 150,
  },

  // Deploy is blocked if the skill count drops below this fraction of the previous run.
  shrinkGuard: 0.7,
} as const
