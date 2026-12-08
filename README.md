# Agent Control Plane Planner (v3.3 — Prescriptive Reference Architecture Studio)

Configure an AI agent workload across five requirement groups or start from one of five Customer Archetypes. This studio prescribes a layered Google Cloud reference architecture across ten pillars, ranks **#1 Best Fit / #2 Runner-up / #3 Fallback** alternatives (including non-ADK, Search & RAG Grounding, HashiCorp Vault, Okta/Entra ID, Datadog/Splunk SIEM, and off-Google Cloud stacks), pairs criticality tiers with blueprint recovery targets and verified Service Level Agreements (SLAs), and exports downloadable SVG, 2x PNG, Markdown Architecture Briefs, and setup scripts.

It is a static site: no build step, no runtime dependencies, no server. Open `index.html` through any static file server.

## What it does

- **5 Requirement Groups & 5 Customer Archetypes.** Tune criticality (`Tier 3`, `Tier 2`, `Tier 1`), single vs multi-region topology, callers (`People through our app`, `Gemini Enterprise`, `Other agents`, `Scheduled jobs`), framework (`ADK`, `LangGraph`, `LangChain`, `CrewAI`, `LlamaIndex`, `AG2`, `custom code`), host (`Agent Runtime`, `Cloud Run`, `GKE`, `outside Google Cloud`), model availability (`Gemini Regional PAYG`, `Provisioned Throughput`, `Gemini Global`, `Model Garden 3P`, `External LLM`), memory (`Stateless`, `Sessions`, `Memory Bank`, `Spanner/Firestore DR`), **Search & RAG Grounding** (`Agent Search`, `Vertex AI RAG Engine`, `Grounding with Google Search`, `BYO Vector DB`), evaluations, destinations (MCP servers, A2A agents, REST APIs, Google Cloud data, Code Execution Sandbox, private networking), BYO enterprise stack (`HashiCorp Vault`, `Okta / Entra ID`, `Datadog / Splunk SIEM`), and encryption/governance (`CMEK`, `Cloud EKM`, `VPC Service Controls`, `HIPAA`, `Data Residency`, `Semantic Governance`). Or launch immediately with `Tier-1 Regulated`, `Enterprise RAG + Memory`, `LangGraph + GKE + Vault`, `Hybrid / External + Apigee`, or `Fast Prototype`.
- **10 prescriptive architectural pillars (30 ranked options).** `Deploy and Runtime`, `Model Availability and Routing`, `Identity and IdP Federation`, `Secrets, Vault and KMS`, `Gateway and Network`, `Guardrails and Policy`, `Memory and State`, `Tools, Search & RAG, Catalog`, `Observe and Evaluate`, and `Resilience (HA and DR)`. Each returns `Recommended: <#1>` or `Defer until <trigger>`, plus **Why / When / When Not** guidance and **#1 / #2 / #3** overrides.
- **Enterprise Spanning Horizontal Planes SVG + exports.** Pure-SVG interactive Google Cloud Reference Architecture across `33` decomposed `ComponentId` controls rendered with clean spanning capability planes (`GLOBAL EDGE & ROUTING`, `MULTI-REGION DURABLE STATE`, `SECURITY, GOVERNANCE & ENCRYPTION`, `OBSERVABILITY, AUDIT & EVALUATION`, plus portrait mobile flow) with pan/zoom (`Fit`, `100%`, `+`/`-`, drag, `Ctrl+scroll`), `Present` mode, and `"Follow a request"` walk-through. Automatically omits bypassed/inactive components (Zero Ghost Boxes, including public ingress edge when Gemini Enterprise invokes Agent Runtime directly) and distinguishes **Federated (`SPIFFE` / `OIDC`)** from **Brokered (`2LO` / `3LO` via Agent Auth Manager)** paths. Client-side **Download SVG**, **Download PNG (2x)**, and **Download Architecture Brief (.md)**.
- **Criticality, HA/DR, RPO/RTO, and SLAs.** `551` verified documentation citations across `178` Google Cloud pages (pruned from `1,889` facts in `docs/FACTS.md`), plus `22` conventions labelled `"Not in the documentation"` separating blueprint RPO/RTO targets and customer-engineered multi-region compensating HA/DR patterns from verified Google Cloud SLAs, alongside `69` clickable glossary definitions.
- **Pin Baseline & 1-Click What-If Compare.** Pin any plan as a Baseline, run 1-click What-If triggers (`Switch to LangGraph`, `Move to Cloud Run`, `Move to GKE`, `Run outside Google Cloud`, `Reserve Provisioned Throughput`, `Bring Vault, Okta & Splunk`, `Upgrade to Tier 1`, `GA-only (no Preview)`), and inspect deltas across pillars, RPO/RTO, SLAs, checks, and setup steps.
- **Checks, Ordered Setup Steps, and Commands.** `62` checks (with 1-click fixes), `38` ordered setup steps, `101` script/command/brief templates across `Commands` and **Check Config** (paste-and-audit).

## Run it

```
npm start                # python3 -m http.server 8080, then open http://localhost:8080
npm test                 # node --test (239 tests)
npm run typecheck        # tsc --noEmit over js/ (JSDoc types, strict)
npm run verify-sources   # online: 551 quoted sentences checked across 178 documentation pages
npm run check-copy       # sentence length, acronym, and wording rules for on-screen text
npm run build-facts      # regenerate js/facts.js from docs/FACTS.md (--prune ships cited subset)
```

Node 20 or later for the tests and tools. The page itself needs only a modern browser; the single runtime network request is the font stylesheet.

## How it is put together

| Layer | Files | Notes |
|---|---|---|
| Facts | `docs/FACTS.md`, `js/facts.js`, `js/conventions.js`, `js/sources.js` | Every product statement cites a fact id (`551` shipped). `facts.js` is generated. |
| Engine & Pillars (pure) | `js/fields.js`, `js/names.js`, `js/pillars.js`, `js/engine.js`, `js/checks.js`, `js/steps.js`, `js/model.js` | `evaluate(inputs)` and `diffEvaluations(baseline, current)` across 10 pillars and 33 `ComponentId`s. No DOM. |
| Words & State (pure) | `js/summary.js`, `js/glossary.js`, `js/examples.js`, `js/store.js` | Archetypes, What-If triggers, `69` glossary terms, undo history, URL hash, baseline state. |
| Exports & Audit (pure) | `js/export.js`, `js/import.js` | Setup script, deploy snippet, checklist, Architecture Brief (`.md`), `Check Config` parser (`101` templates). |
| Shell, SVG & Downloads | `index.html`, `styles.css`, `js/app.js`, `js/lead.js`, `js/stage.js`, `js/diagram-export.js`, `js/toolbar.js`, `js/dom.js`, `js/controls.js`, `js/flash.js` | Three-pane workbench, spanning-plane pan/zoom SVG canvas, client-side SVG/PNG/Brief export, lead strip, toolbar, shared controls. |
| Panels | `panels.css`, `js/form.js`, `js/inspector.js`, `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js` | Requirements drawer, 5-tab Inspector (`Blueprint`, `Explain`, `Compare`, `Checks`, `Setup`), dialogs. |

Design documents: `docs/REQUIREMENTS.md`, `docs/SPEC.md`, `docs/SPEC-v2.md`, `docs/SPEC-v3.md`, `docs/BUILD-PLAN.md`, `docs/BUILD-PLAN-v2.md`, `docs/BUILD-PLAN-v3.md`.

## Accessibility

Keyboard navigable throughout; every SVG component card and destination node is a focusable button (`<g role="button">`) with native `<label for>` form associations. Status is carried by shape, patterns, and words — never colour alone. Light and dark themes. `prefers-reduced-motion` removes animations and the Play control.

Facts checked against Google Cloud documentation on 2026-12-08. Not affiliated with Google. MIT licence.
