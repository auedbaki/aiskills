# Decision: what aiskills.auedbaki.com is

**Date:** 2026-12-07
**Status:** Decided. Revisit after the 30-day launch check (see "Kill / pivot criteria").

## One line

**An independent lab that tests whether AI agent skills actually work, and publishes the results.**
Tagline: *"Do AI skills actually work? We test them."*

## Why this, and not a directory

| Option | Verdict | Reason |
|---|---|---|
| Big skills directory/registry | Rejected | skills.sh (~1M skills), SkillsMP, SkillMD, ClawHub, Agensi. Bulk listing is a race we lose. |
| Security scanner | Rejected | Snyk, Socket SkillGuard, NVIDIA SkillSpector, Cisco skill-scanner and ~5 OSS tools. We *use* them, we do not compete. |
| Profession skills for non-coders (e.g. Indian CAs) | Deferred | Real gap, but it fails on autopilot: correctness of tax/legal output needs a human expert, rules change every budget/GST notification (stale = liability), and distribution runs through WhatsApp/LinkedIn communities that cannot be automated without spamming. Revisit once there is revenue to pay a domain reviewer. |
| **Independent skill effectiveness testing** | **Chosen** | Leaderboards rank by *installs* (popularity). Research shows most skills add nothing (SWE-Skills-Bench: 39 of 49 skills gave no pass-rate gain). Benchmarks today are academic papers or vendor-owned (NVIDIA tests only its own catalog). Nobody publishes a neutral, readable, continuously updated "does it work" score across creators and agents. |

## Why it fits autopilot

1. **Output is data, not opinion.** Every page is generated from measured results, so the content is unique by construction (protects against Google's scaled-content policy, which hits AI-written directory pages).
2. **Verification is mechanical.** We only test categories where a script can check the result (file contents, tests pass, SQL result). No human judge needed.
3. **Cost is metered and capped.** Every run records `total_cost_usd`; the runner stops at a budget.
4. **The news writes itself.** "We tested the 50 most-installed skills. X% did nothing." is a launch post, a monthly report, and a reel, all from the same data.

## What we measure (two tiers, cheap to expensive)

| Tier | Question | Cost | Coverage |
|---|---|---|---|
| **Static** | Valid SKILL.md? Description quality? Scripts flagged by scanners? License? Maintained? | Free (no LLM) | Every discovered skill |
| **Trigger test** | When a user asks a relevant question, does the agent even load the skill? (Bad descriptions mean skills never fire.) | 1 short agent turn per prompt | Every skill in a tested category |
| **Lift test** | Same tasks run with and without the skill, scored by a verifier script, several trials, confidence interval. Skills in the same category are run on the **same task set**, so they are ranked head-to-head. | Many agent runs | Top N per category |

Honesty rules: show "no measurable difference" when the confidence interval crosses zero. Publish the methodology, task prompts and verifiers. Creators can request a re-test via a GitHub issue.

## Narrow start (v1 scope)

- **Agent:** Claude Code only (headless `claude -p`). Add Codex CLI and Gemini CLI after v1 is stable.
- **Categories (all objectively verifiable):**
  1. `spreadsheets` — xlsx skills. Verifier opens the output file and checks values and formulas.
  2. `postgres` — SQL and schema skills. Verifier runs the query against a seeded database.
  3. `react` — React/Next.js best-practice skills. Verifier builds the project, runs tests and checks for specific anti-patterns.
- **Discovery:** a hand-picked list of trusted creators plus GitHub topic search. Not "index everything".

## Audience and distribution

| Channel | Automated? | Notes |
|---|---|---|
| SEO pages: `/skill/x`, `/category/x`, `/best/x-skills`, `/compare/a-vs-b` | Yes | Built from data on every deploy. |
| README badge (`Lift +23%`, `Tested`) | Yes | Static SVG per skill. Main backlink engine: creators add it themselves. |
| JSON API + RSS | Yes | Static files, lets others embed results. |
| Monthly "State of Skills" report | Yes (template from data) | Main thing journalists and newsletters cite. |
| Weekly reel "Skill of the week" | Yes, via the owner's instagram-autopilot pipeline | Hook it up after v1 data exists. |
| Launch posts (Show HN, r/ClaudeAI, X) | **No — needs the owner's accounts** | One-time manual push. The first 1,000 visitors will not come from autopilot. |

## Money (later, not v1)

Sponsored "Tested" re-runs for skill vendors (clearly labelled, results unchanged), paid private testing for companies shipping skills, newsletter sponsorship.

## Kill / pivot criteria (check 30 days after launch)

- Fewer than 50 organic visits/day and fewer than 5 badge embeds → pivot positioning (e.g. to the profession vertical).
- Monthly eval spend more than 3× the budget for the same coverage → shrink the tested categories.
