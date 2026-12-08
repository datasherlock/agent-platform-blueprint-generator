# Agent Control Plane Planner

Describe one AI agent in a sentence. The page shows which control services of Gemini Enterprise Agent Platform belong in its plan on Google Cloud, why, and how to set them up.

It is a static site: no build step, no dependencies, no server. Open `index.html` through any static file server.

## What it does

- **One sentence in.** Built with, runs on, used by, reaches, data sensitivity, reads or changes things. Each blank opens its control; "All inputs" opens the full list.
- **A plan out, live.** Nine control services, each in the plan, optional, not needed or not available here: own identity, front door, exit door, approved list, access rules, content screening, action rules, credentials vault, activity records.
- **A picture of one request.** Caller, front door, agent, exit door, destinations, with a records rail underneath. Each destination row shows whether it is allowed by rule, screened, and judged, so gaps show where they happen. "Follow a request" walks the hops in order.
- **A reason and a source for every choice.** 366 verified citations across 79 Google Cloud documentation pages. Where the documentation is silent, 6 tool conventions say "Not in the documentation" and name the rule as this tool's own.
- **Change it here.** The override and the inputs that decide a control service sit beside its explanation.
- **Checks with fixes**, ordered **setup steps**, and **Get the commands**: 39 checks, 20 setup steps, and 79 command templates covering a setup script, the deploy snippet and a checklist.
- **Check a config.** Paste a setup script or deploy snippet; the page reports what it sets up. It runs nothing and does not change the plan.
- **Share.** The URL hash holds every input that differs from the defaults.

## Run it

```
npm start          # python3 -m http.server 8080, then open http://localhost:8080
npm test           # node --test (243 tests)
npm run typecheck  # tsc --noEmit over js/ (JSDoc types, strict)
npm run verify-sources   # online: every quoted sentence is still on its documentation page
npm run check-copy       # sentence length and wording rules for on-screen text
npm run build-facts      # regenerate js/facts.js from docs/FACTS.md
```

Node 20 or later for the tests and tools. The page itself needs only a current browser; the one network request at run time is the font stylesheet.

## How it is put together

| Layer | Files | Notes |
|---|---|---|
| Facts | `docs/FACTS.md`, `js/facts.js`, `js/conventions.js`, `js/sources.js` | Every product statement cites a fact id. `facts.js` is generated. |
| Engine (pure) | `js/fields.js`, `js/names.js`, `js/engine.js`, `js/checks.js`, `js/steps.js`, `js/model.js` | `evaluate(inputs)` returns the plan, the steps and the checks. No DOM. |
| Words and state (pure) | `js/summary.js`, `js/glossary.js`, `js/examples.js`, `js/store.js` | Sentence, headline, derivation, glossary, undo history, URL hash. |
| Exports (pure) | `js/export.js`, `js/import.js` | The script, snippet and checklist; the config reader. |
| Shell and picture | `index.html`, `styles.css`, `js/app.js`, `js/lead.js`, `js/stage.js`, `js/toolbar.js`, `js/dom.js`, `js/controls.js`, `js/flash.js` | State wiring, the lead band, the picture, the bar, shared controls and design tokens. |
| Panels | `panels.css`, `js/form.js`, `js/inspector.js`, `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js` | Inputs drawer, the four inspector tabs, dialogs. |

Inputs are the only shared state. `app.js` keeps a history of inputs, calls `evaluate`, and hands one model to every view. The types are in `js/types.js`.

Design documents: `docs/REQUIREMENTS.md`, `docs/SPEC.md`, `docs/BUILD-PLAN.md`.

## Limits

- One agent per plan. Cost, latency and token budgets are left out on purpose (see "How it works" in the app).
- Full commands are given for Agent Runtime. For Cloud Run, GKE and Kubernetes outside Google Cloud the page gives decisions, checks, ordered steps and links.
- No Terraform export. The checklist names the documented Terraform resource for each step where one exists.
- The plan is a first draft. It cannot see your organisation's policies, whether your destinations stream, or whether your project is on a Preview allowlist. Start doors in watch-only mode and read the logs.

## Accessibility

Keyboard throughout; every box in the picture is a button. Status is carried by shape and words, not colour alone. Light and dark themes. `prefers-reduced-motion` removes movement and the Play control.

Facts checked against the Google Cloud documentation on 2026-12-08. Not affiliated with Google. MIT licence.
