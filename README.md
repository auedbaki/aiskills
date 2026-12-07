# AI Skills Lab

**Do AI agent skills actually work? We test them.** → https://aiskills.auedbaki.com

Same tasks, with and without each skill, checked by a script. Lift is published with a confidence interval.

- Why this exists: [docs/DECISION.md](docs/DECISION.md)
- Risks and mitigations: [docs/RISKS.md](docs/RISKS.md)
- Running it on autopilot: [docs/RUNBOOK.md](docs/RUNBOOK.md)

```bash
npm install
npm run pipeline   # discover + scan + build data (needs `gh auth login` or GITHUB_TOKEN)
npm run dev
```
