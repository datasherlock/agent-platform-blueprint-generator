# Agent Control Plane Planner (v2 — Prescriptive Reference Architecture Studio)

Describe one AI agent in a sentence. This studio prescribes a layered Google Cloud reference architecture across eight pillars, ranks #1/#2/#3 alternatives (including non-ADK and non-Google stacks), pairs criticality tiers with blueprint recovery targets and verified Service Level Agreements (SLAs), and exports downloadable SVG, PNG, Markdown Architecture Briefs, and setup scripts.

It is a static site: no build step, no dependencies, no server. Open `index.html` through any static file server.

## What it does

- **One 7-blank sentence in.** Criticality tier (`Tier 3`, `Tier 2`, `Tier 1`), framework (`ADK`, `LangGraph`, `LangChain`, `CrewAI`, `LlamaIndex`, `AG2`, `custom code`), host (`Agent Runtime`, `Cloud Run`, `GKE`, `outside Google Cloud`), callers, destinations, data sensitivity, and actions/governance opt-in.
- **Eight prescriptive architectural pillars.** Deploy and Runtime, Identity and Credentials, Gateway and Network, Guardrails and Policy, Tools and Protocols, Catalog and Discovery, Observe and Evaluate, Resilience (HA and DR). 31 ranked options across the 8 pillars, each returning `Recommended: <#1>` or `Defer until <trigger>` (zero `"optional"` badges), plus **#1 Best Fit**, **#2 Runner-up**, and **#3 Fallback** alternatives with **Why / When / When Not** guidance.
- **Non-ADK and non-Google stack adaptation.** Automatically promotes verified alternatives (`Secret Manager`, `Direct Model Armor API`, `Dedicated Service Account`, `Workload Identity Federation`, `Cloud Run + ALB + Cloud Armor + Secure Web Proxy`, `Apigee AI Gateway`, `OpenTelemetry Protocol (OTLP) -> Cloud Trace`, `GenAI client.evals`) and explains why.
- **Criticality, HA/DR, RPO/RTO, and SLAs.** 466 verified documentation citations across 133 Google Cloud pages, plus 17 conventions labelled `"Not in the documentation"` separating non-SLA blueprint RPO/RTO targets and customer-engineered multi-region compensating HA/DR patterns from verified Google Cloud SLAs.
- **Live layered Reference Architecture SVG + downloads.** Pure-SVG interactive Google Cloud diagram (desktop `960×500`, portrait mobile `336×…`, native & customer-engineered dual-region HA/DR topology, `"Follow a request"` walk-through) with presentation-grade client-side **Download SVG**, **Download PNG (2x)** (`1920×1072`), and **Download Architecture Brief (.md)**.
- **Pin Baseline & What-If Compare.** Pin any plan as a Baseline, run 1-click What-If triggers (`Switch to LangGraph`, `Move to Cloud Run`, `Move to GKE`, `Run outside Google Cloud`, `Upgrade to Tier 1`, `GA-only`), and inspect live deltas across pillars, RPO/RTO, SLAs, checks, and setup steps.
- **Checks, ordered setup steps, and Get commands.** 45 checks and 30 ordered setup steps covering the setup script, deploy snippet, checklist, and Architecture Brief, plus **Check a config** (paste-and-audit).

## Run it

```
npm start                # python3 -m http.server 8080, then open http://localhost:8080
npm test                 # node --test (212 tests)
npm run typecheck        # tsc --noEmit over js/ (JSDoc types, strict)
npm run verify-sources   # online: every quoted sentence is still on its documentation page
npm run check-copy       # sentence length, acronym, and wording rules for on-screen text
npm run build-facts      # regenerate js/facts.js from docs/FACTS.md
```

Node 20 or later for the tests and tools. The page itself needs only a current browser; the one network request at run time is the font stylesheet.

## How it is put together

| Layer | Files | Notes |
|---|---|---|
| Facts | `docs/FACTS.md`, `js/facts.js`, `js/conventions.js`, `js/sources.js` | Every product statement cites a fact id. `facts.js` is generated. |
| Engine & Pillars (pure) | `js/fields.js`, `js/names.js`, `js/pillars.js`, `js/engine.js`, `js/checks.js`, `js/steps.js`, `js/model.js` | `evaluate(inputs)` and `diffEvaluations(baseline, current)`. No DOM. |
| Words & State (pure) | `js/summary.js`, `js/glossary.js`, `js/examples.js`, `js/store.js` | 7-blank sentence, posture headline, derivation, glossary, What-If presets, undo history, URL hash. |
| Exports & Audit (pure) | `js/export.js`, `js/import.js` | Setup script, deploy snippet, checklist, Architecture Brief (`.md`), config audit. |
| Shell, SVG & Downloads | `index.html`, `styles.css`, `js/app.js`, `js/lead.js`, `js/stage.js`, `js/diagram-export.js`, `js/toolbar.js`, `js/dom.js`, `js/controls.js`, `js/flash.js` | Layered SVG diagram, client-side SVG/PNG/Brief export, Baseline/What-If state, lead band, toolbar, shared controls. |
| Panels | `panels.css`, `js/form.js`, `js/inspector.js`, `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js` | Inputs drawer, 5-tab inspector (`Plan`, `Explain`, `Compare`, `Checks`, `Setup`), dialogs. |

Design documents: `docs/REQUIREMENTS.md`, `docs/SPEC-v2.md`, `docs/BUILD-PLAN-v2.md`.

## Accessibility

Keyboard throughout; every SVG layer and destination box is a focusable button (`<g role="button">`). Status is carried by shape and words, not colour alone. Light and dark themes. `prefers-reduced-motion` removes movement and the Play control.

Facts checked against the Google Cloud documentation on 2026-12-08. Not affiliated with Google. MIT licence.
