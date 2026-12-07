// Single place for everything that changes over time (model IDs, budgets, limits).
// Changing MODEL or the Claude Code version invalidates cached eval results on purpose.

export const config = {
  site: 'https://aiskills.auedbaki.com',

  // Which agent CLI runs the evals. Results are stored per agent + model and never mixed.
  agent: (process.env.EVAL_AGENT ?? 'gemini') as 'claude' | 'gemini',
  models: {
    claude: process.env.CLAUDE_EVAL_MODEL || 'claude-sonnet-5-5',
    // Flash-Lite: larger free-tier quota. Change via repo variable GEMINI_EVAL_MODEL (results are kept per model).
    gemini: process.env.GEMINI_EVAL_MODEL || 'gemini-3.5-flash-lite',
  },
  // Gemini CLI reports tokens, not dollars. USD per million tokens, used only for the budget counter.
  // Defaults are deliberately high (budget trips early rather than late). On the free tier real spend is $0.
  // Set the real paid price with repo variables GEMINI_PRICE_IN / GEMINI_PRICE_OUT.
  geminiPrice: {
    inputPerM: Number(process.env.GEMINI_PRICE_IN ?? 1),
    outputPerM: Number(process.env.GEMINI_PRICE_OUT ?? 6),
  },

  budget: {
    perRunUsd: Number(process.env.MAX_USD_PER_RUN ?? 10),
    perMonthUsd: Number(process.env.MAX_USD_PER_MONTH ?? 60),
  },

  eval: {
    // Bump when the measuring method changes: cached results from older methods are re-measured.
    methodVersion: 2,
    // Trigger test ends once the skill loads, or after this many tool calls without loading it.
    triggerMaxToolCalls: 10,
    // Charged for runs that end without reporting usage (stopped early or timed out). Deliberately high.
    unreportedRunUsd: Number(process.env.UNREPORTED_RUN_USD ?? 0.1),
    trials: Number(process.env.TRIALS ?? 3),
    liftTopN: Number(process.env.LIFT_TOP_N ?? 5),
    // Lift tests only for skills that loaded on at least this share of the category's trigger prompts.
    minTriggerRateForLift: 0.4,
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
