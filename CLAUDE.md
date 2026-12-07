# AI Skills Lab (aiskills.auedbaki.com)

Independent lab that tests whether AI agent skills actually work. Read `docs/DECISION.md` (why), `docs/RISKS.md` (what can go wrong), `docs/RUNBOOK.md` (autopilot ops) before changing anything.

## Shape
- `pipeline/` — TypeScript scripts run by CI: `discover` → `scan` → `eval` → `build-data`. Config in `pipeline/config.ts` (model, budgets).
- `benchmarks/<category>/` — `category.yaml`, `triggers.yaml`, `tasks/*.yaml`, `fixtures/`, `verify/` (verifiers stay outside the agent's work dir).
- `data/` — generated, committed by the bot. `site.json` is what the site reads. Do not hand-edit except `results/*.pending.json` review.
- `app/` + `server/` — Nuxt 4 static site. Pages fetch slices via `/api/site/*` so each prerendered page carries only its own data.
- `.github/workflows/` — `daily` (no LLM), `eval` (capped spend), `health`.

## Rules
- Never run `npm run eval` without `--dry-run` outside CI. Real evals execute untrusted code.
- Never weaken: budget caps, the anomaly gate, the shrink guard, the "high flag = never execute" rule, pages only for trusted or tested skills.
- Lift is shown as a number only when the 95% interval excludes zero.
- Task sets are written per category, never derived from a skill's own text.
- Git: The owner commits and pushes; Claude only when asked. The CI bot commits `data/` only.
