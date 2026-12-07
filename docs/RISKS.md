# Risks and early issues

Ordered by how likely they are to hurt. Each has a mitigation that is built into the pipeline, not left as a todo.

## 1. Running untrusted skills can leak the API key (HIGH)
Skills can ship scripts. In a lift test the agent may run them, and anything running in the container can read environment variables, including the Anthropic API key.

- Use a **dedicated API key in its own Anthropic workspace with a hard monthly spend limit.** Never reuse a personal key.
- Run every eval in a throwaway Docker container (GitHub Actions runner is also ephemeral). No other secrets mounted.
- Static scan runs first. Skills flagged high severity are **never executed**, only listed as "not tested: flagged".
- v1 only runs skills whose scripts pass the scan, and restricts agent tools with `--allowedTools`.
- Rotate the eval key every 90 days (calendar reminder in RUNBOOK).

## 2. Eval cost runs away (HIGH)
- `MAX_USD_PER_RUN` and `MAX_USD_PER_MONTH` enforced in `pipeline/eval.ts` from the real `total_cost_usd` reported by Claude Code.
- Cheap tiers first (static, trigger), lift tests only for top N per category.
- Cache: a skill is re-tested only when its content hash, the model or the CLI version changes.
- Workspace spend limit at Anthropic is the last line of defence.

## 3. Results are noisy or unfair (MEDIUM-HIGH)
LLM runs are non-deterministic; one lucky run can make a skill look great.
- Several trials per task, Wilson confidence interval, "no measurable difference" when it crosses zero.
- Baseline (no skill) is re-run with every batch, so model drift does not show up as skill lift.
- Record model ID and CLI version with every result. Results from different versions are not mixed.
- Task sets are written per *category*, never generated from the skill's own text (that would bias toward the skill).
- Anomaly gate: if a category's baseline pass rate moves more than 20 points between runs, results are held and a GitHub issue is opened instead of publishing.

## 4. Creators dispute results (MEDIUM)
- Methodology, prompts and verifiers are public.
- "Request re-test" issue template. Neutral wording, no "bad skill" labels, only numbers.
- We never re-host skill content: link to source, quote the description only.

## 5. Distribution does not happen on autopilot (MEDIUM)
SEO takes 3–6 months to start. A new subdomain has no authority.
- One manual launch push by the owner is needed (Show HN, r/ClaudeAI, X) with the first report.
- Badges and the JSON API are the long-term automated growth loop.
- Subdomain: `aiskills.auedbaki.com` shares little authority with the root. Fine for now; a dedicated domain can be 301-redirected later without losing much.

## 6. Silent breakage on autopilot (MEDIUM)
GitHub API changes, Claude Code CLI flags change, a model gets deprecated.
- Every workflow failure opens a GitHub issue (assigned to the repo owner) instead of failing quietly.
- Deploy is blocked if the generated data is smaller than the previous deploy by more than 30%.
- The model ID lives in one config file (`pipeline/config.ts`).
- Weekly health job: checks the site is up, data is fresh (< 8 days), and spend is under budget.

## 7. Competitor adds the same metric (LOW-MEDIUM)
skills.sh or NVIDIA could add "lift". Moat: neutrality (we do not sell skills), cross-creator head-to-head, history over time, and later cross-agent results (Claude vs Codex vs Gemini on the same skill).

## 8. Rate limits on discovery (LOW)
GitHub code search needs a user token and has tight limits. We avoid it: discovery uses repo topic search plus the git tree API on known repos, which work with the default Actions `GITHUB_TOKEN`.
