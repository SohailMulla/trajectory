# Trajectory

A skill-gap agent for people who are almost ready.

You paste what you have (resume, projects, certificates, notes), pick the role you want, and Trajectory does three things a course list cannot: it reads your material into evidence-linked skills, measures the distance to a weighted rubric for that role, and turns the distance into four weeks of tasks that each end in an artifact a hiring manager can check.

Built for the Product Space Agentic AI Hackathon, January 2027.

## What the agent actually does

Three model passes, each a separate request so the UI can show real progress:

1. **Read** (`/api/analyze`, `stage=parse`) - extracts 6-14 skills, each with a level from 0 to 4 and a quote from your own material, plus the strongest proof and the most important risk in it.
2. **Compare** (`stage=gaps`) - scores the profile against a weighted role rubric (frontend, backend, cloud, full-stack, data, AI, mobile, or a custom title scored against a full-stack baseline). Skill names are matched with normalisation and aliases; if the scoring pass does not line up with the rubric, the stage fails loudly instead of crediting or zeroing requirements. Every gap carries severity, the evidence it relied on or its absence, why it matters, and the smallest artifact that would prove the skill.
3. **Plan** (`stage=plan`) - one parallel model call per week (2 to 6 weeks, taken from your timeline) plus one for the practice projects, so no single call is large enough to time out. Each task is sized to your available hours, tagged with the gap it closes, and at most one task a week carries a free resource.

Then, after real progress:

- **Adapt** (`/api/adapt`) - re-plans around what actually happened, returns the changes with reasons instead of silently rewriting the plan.
- **Coach** (`/api/coach`) - diagnoses the single most likely blocker (knowledge, practice, scope, motivation, environment) and gives the next 60 minutes.
- **Report** (`/api/report`) - writes a progress report from completed tasks only, with remaining gaps and next steps.

Readiness is not written by the model. It is computed from rubric weights and skill levels in `lib/score.js`, so it is auditable and it moves when you tick tasks off.

## Stack

Deliberately small: static HTML/CSS/JS front end, plain Node serverless functions, no build step, no runtime dependencies.

```
index.html            landing page
app.html              workspace shell
assets/styles.css     design system
assets/app.js         state, views, API calls (localStorage persistence)
api/analyze.js        read / compare / plan
api/adapt.js          re-plan
api/coach.js          stuck diagnosis
api/report.js         progress report
api/health.js         provider status, ?probe=1 for a live model check
api/sample.js         the example profile used in the demo
lib/llm.js            OpenAI-compatible client, model fallback, JSON repair pass
lib/prompts.js        the agent prompts
lib/rubrics.js        role rubrics
lib/validate.js       response validation, so a malformed model reply fails loudly
lib/score.js          readiness maths
lib/sample.js         example profile
lib/mock.js           fixtures for local runs (TRAJECTORY_MOCK=1 only)
```

## Running it

```bash
# no dependencies to install
npx serve .           # or any static server
# serverless functions need the Vercel CLI, or deploy:
vercel --prod
```

Environment variables (set in the Vercel project, never in the repo):

| Variable | Purpose |
| --- | --- |
| `ADAPTION_API_KEY` | API key for the OpenAI-compatible provider (required) |
| `ADAPTION_BASE_URL` | Defaults to `https://api.prod.adaptionlabs.ai/api/v1` |
| `ADAPTION_MODEL` | Comma-separated model ids to try in order |
| `TRAJECTORY_MOCK` | `1` serves fixtures instead of calling a model. Local testing only. |

## Tests

```bash
node --test test/*.test.js
```

Nine tests over the two pieces that must never lie: the readiness maths in `lib/score.js` (full credit when met, proportional credit when not, zero when nothing is met, progress mapping onto gaps) and the response validation in `lib/validate.js` (rejects a profile with no skills, clamps out-of-range levels, tolerates sparse model output).

## Known limits

- State lives in `localStorage`, so a profile does not follow you across devices. A database is the next step, not a hidden one.
- Model latency varies a lot: the same full analysis has taken 34s to 109s across runs. The app shows per-stage timings and retries the failed stage rather than the whole run.
- Endpoints are same-origin only and rate limited per IP (25 requests a minute); there is no user account system yet.
- The rubric is curated for seven common roles. A custom title is derived by the model on the fly, so its requirements are less stable than the curated ones.
- Resources are links the model proposes; they are checked for being real documentation, not fetched and verified at run time.
- No evaluation harness yet for the gap analysis itself. The honest test is: does a mentor reading the report disagree with it.
