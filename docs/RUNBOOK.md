# Runbook (autopilot)

## Schedule

| Job | When | Workflow | LLM cost |
|---|---|---|---|
| Discover + static scan + deploy | Daily 03:00 UTC | `.github/workflows/daily.yml` | None |
| Trigger tests on new/changed skills | Weekly, Monday | `.github/workflows/eval.yml` (tier=trigger) | Low, capped |
| Lift tests, top N per category | Monthly, 1st | `.github/workflows/eval.yml` (tier=lift) | Capped by `MAX_USD_PER_MONTH` |
| Health check | Weekly, Sunday | `.github/workflows/health.yml` | None |

Every job opens a GitHub issue on failure. That issue list is the only thing a human needs to watch.

## Secrets (GitHub repo → Settings → Secrets)

| Secret | What | Notes |
|---|---|---|
| `GEMINI_API_KEY` | Eval key (default agent: Gemini CLI) | Dedicated key, separate Google Cloud project with a spend cap. Never the key used for personal tools. Rotate every 90 days. |
| `ANTHROPIC_API_KEY` | Eval key for Claude Code (not set yet) | **Dedicated workspace, hard spend limit.** Never a personal key. Rotate every 90 days. |
| `CLOUDFLARE_API_TOKEN` | Worker deploy | Created from the "Edit Cloudflare Workers" template, limited to this account and the auedbaki.com zone. |
| `CLOUDFLARE_ACCOUNT_ID` | Worker deploy | Not secret, stored as a secret for convenience. |

## Budgets (repo → Settings → Variables)

| Variable | Default |
|---|---|
| `MAX_USD_PER_RUN` | 10 |
| `MAX_USD_PER_MONTH` | 60 |
| `LIFT_TOP_N` | 5 (per category) |
| `TRIALS` | 3 |
| `EVAL_AGENT` | gemini (scheduled runs) |
| `GEMINI_PRICE_IN` / `GEMINI_PRICE_OUT` | 1 / 6 USD per million tokens. Deliberately high, only feeds the budget counter. Set real paid prices if billing is on. |

Tune after the first real run: measure cost for 1 skill × 1 category before raising anything.

## Local commands

```bash
npm run discover        # fetch skills from sources.yaml + GitHub topics → data/skills.json
npm run scan            # static checks → data/static.json
npm run eval -- --tier trigger --category spreadsheets --dry-run
npm run build:data      # merge everything → public/api/*.json, badges
npm run dev             # site at localhost:3000
npm run generate        # static site → .output/public
```

## Adding a category
1. `benchmarks/<category>/category.yaml` — name, description, which skills belong (match rules).
2. `benchmarks/<category>/tasks/*.yaml` — prompt, fixture folder, verifier command.
3. `benchmarks/<category>/triggers.yaml` — prompts that should make a relevant skill fire.
4. Run `npm run eval -- --tier lift --category <category> --dry-run` locally, then once for real with one skill.

## When an issue opens
- **"Anomaly: baseline moved"** — usually a model or CLI update. Check `data/runs/` for the version change, re-run the baseline, then close.
- **"Budget reached"** — expected near month end. Nothing to do unless it happens early.
- **"Data shrank"** — GitHub API or a source repo changed. Look at the discover log.

## Launch checklist (one-time, needs the owner)

1. [x] GitHub repo `auedbaki/aiskills` created (public) and pushed.
2. [x] Labels `autopilot` and `retest` created. Workflows are **disabled** until secrets exist (otherwise they fail nightly).
3. [x] `GEMINI_API_KEY` set; evals run on Gemini CLI first.
3b. [ ] Anthropic Console (later, for Claude Code results): new workspace "aiskills-eval", monthly spend limit (start $60), create key → repo secret `ANTHROPIC_API_KEY`.
4. [x] Cloudflare: site deployed as a static-assets Worker `aiskills` (Cloudflare now steers new Pages projects to Workers). Custom domain `aiskills.auedbaki.com` attached; Cloudflare manages its DNS record, which overrides the `*.auedbaki.com` wildcard (Vercel) for this name only. Config: `wrangler.jsonc`.
   - [x] `CLOUDFLARE_ACCOUNT_ID` secret set.
   - [x] `CLOUDFLARE_API_TOKEN` secret set ("Edit Cloudflare Workers" template, auedbaki.com zone).
5. [x] `daily` and `health` enabled; first daily run deployed and committed data. `eval` stays disabled until the Anthropic key exists: `gh workflow enable eval.yml`.
6. [x] First trigger tests ran on Gemini CLI (gemini-3.5-flash-lite, free tier). Free quota allows about 14 agent runs/day, so the daily trigger job finishes the 19 spreadsheet skills in about a week, then lift (monthly, 1st) needs about two weeks of quota. Turning on billing for the key's project removes the wait.
   Previously: run `eval` manually with tier=trigger, category=spreadsheets. Check `data/spend.json` and the runs log: confirm cost per run and that skill loading is detected.
7. [x] 9 spreadsheet tasks written, each verifier proven with a good and a bad reference solution (`benchmarks/spreadsheets/verify/selftest.py`).
8. [ ] Run tier=lift once by hand (9 tasks × 3 trials × (baseline + up to 5 skills) = up to 162 agent runs; the budget cap stops it early if needed).
9. [ ] Only then: launch post ("We tested N spreadsheet skills: X did nothing") on Show HN, r/ClaudeAI, X.

## Not yet verified (check during steps 6–7)
- Real `claude -p` stream-json parsing and skill-load detection (`skillWasLoaded` in `pipeline/eval.ts`). Built from the documented format; no paid run done yet.
- `npx skills add <repo> --skill <name>` install line on skill pages: confirm the flag with the current skills CLI.
