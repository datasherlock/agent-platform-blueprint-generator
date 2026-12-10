# Gemini Agent Blueprints (v3.11 — Agent Reference Architecture Generator)

Agent Reference Architecture Generator: configure an AI agent workload across five requirement groups or start from one of five Customer Archetypes. This studio prescribes a layered Google Cloud reference architecture across ten pillars, ranks **#1 Best Fit / #2 Runner-up / #3 Fallback** alternatives (including non-ADK, Search & RAG Grounding, HashiCorp Vault, Okta/Entra ID, Datadog/Splunk SIEM, and off-Google Cloud stacks), pairs criticality tiers with blueprint recovery targets and verified Service Level Agreements (SLAs), and exports downloadable SVG, 2x PNG, draw.io (`.drawio`), Markdown Architecture Briefs, and setup scripts (plus an optional internal Dendrite add-on).

It is a static site: no build step, no runtime dependencies, no server. Open `index.html` through any static file server.

## What it does

- **5 Requirement Groups & 5 Customer Archetypes (42 inputs).** Tune criticality (`Tier 3`, `Tier 2`, `Tier 1`), single vs multi-region topology, callers (`People through our app`, `Gemini Enterprise`, `Other agents`, `Scheduled jobs`), framework (`ADK`, `LangGraph`, `LangChain`, `CrewAI`, `LlamaIndex`, `AG2`, `custom code`), host (`Agent Runtime`, `Cloud Run`, `GKE`, `outside Google Cloud`), model availability (`Gemini Regional PAYG`, `Provisioned Throughput`, `Gemini Global`, `Model Garden 3P`, `External LLM`), memory (`Stateless`, `Sessions`, `Memory Bank`, `Spanner/Firestore DR`), **Search & RAG Grounding** (`Agent Search`, `Vertex AI RAG Engine`, `Grounding with Google Search`, `BYO Vector DB`), evaluations, destinations (MCP servers, A2A agents, REST APIs, tool access mode via `Direct` / `Via Apigee API gateway` / `Apigee policy checks`, Google Cloud data, Code Execution Sandbox, private networking), BYO enterprise stack (`HashiCorp Vault`, `Okta / Entra ID`, `Datadog / Splunk SIEM`), authorization model (`Agent-level RBAC`, `User-delegated On-Behalf-Of`, `Policy-gated + HITL Approval`), and encryption/governance (`CMEK`, `Cloud EKM`, `VPC Service Controls`, `HIPAA`, `Data Residency`, `Semantic Governance`). Or launch immediately with `Tier-1 Regulated`, `Enterprise RAG + Memory`, `LangGraph + GKE + Vault`, `Hybrid / External + Apigee`, or `Fast Prototype`.
- **10 prescriptive architectural pillars (30 ranked options).** `Deploy and Runtime`, `Model Availability and Routing`, `Identity and IdP Federation`, `Secrets, Vault and KMS`, `Gateway and Network`, `Guardrails and Policy`, `Memory and State`, `Tools, Search & RAG, Catalog`, `Observe and Evaluate`, and `Resilience (HA and DR)`. Each returns `Recommended: <#1>` or `Defer until <trigger>`, plus **Why / When / When Not** guidance and **#1 / #2 / #3** overrides.
- **Enterprise Spanning Horizontal Planes SVG + exports.** Pure-SVG interactive Google Cloud Reference Architecture across `33` decomposed `ComponentId` controls rendered with clean spanning capability planes (`GLOBAL EDGE & ROUTING`, `MULTI-REGION DURABLE STATE`, `SECURITY, GOVERNANCE & ENCRYPTION`, `OBSERVABILITY, AUDIT & EVALUATION`, plus portrait mobile flow) with pan/zoom (`Fit`, `100%`, `+`/`-`, drag, `Ctrl+scroll`), `Focus diagram` (`F` shortcut), `Present` mode (auto 16:9 **Landscape** layout, with a `Layout: Standard | Landscape` switch in `Focus` and `Present`), and `"Follow a request"` walk-through. Automatically omits bypassed/inactive components (Zero Ghost Boxes, including public ingress edge when Gemini Enterprise invokes Agent Runtime directly) and distinguishes **Federated (`SPIFFE` / `OIDC`)** from **Brokered (`2LO` / `3LO` via Agent Auth Manager)** paths. Client-side **Download SVG**, **SVG (landscape)**, **Download PNG (2x)**, **PNG (landscape, for slides)**, **draw.io (`.drawio` + Open in draw.io)**, and **Download Architecture Brief (.md)** (with Dendrite supported only as an optional internal add-on).
- **Criticality, HA/DR, RPO/RTO, and SLAs.** `608` verified documentation citations across `199` Google Cloud pages (pruned from `1,932` facts in `docs/FACTS.md`), plus `32` conventions labelled `"Not in the documentation"` separating blueprint RPO/RTO targets and customer-engineered multi-region compensating HA/DR patterns from verified Google Cloud SLAs, alongside `77` clickable glossary definitions.
- **Pin Baseline & 1-Click What-If Compare.** Pin any plan as a Baseline, run 1-click What-If triggers (`Switch to LangGraph`, `Move to Cloud Run`, `Move to GKE`, `Run outside Google Cloud`, `Reserve Provisioned Throughput`, `Bring Vault, Okta & Splunk`, `Upgrade to Tier 1`, `GA-only (no Preview)`, `External Vector DB + Hybrid Evals`, `Front Tools with Apigee Proxy`), and inspect deltas across pillars, RPO/RTO, SLAs, checks, and setup steps.
- **Checks, Ordered Setup Steps, and Commands.** `97` check families (with 1-click fixes), `41` ordered setup steps, `107` script/command/brief templates across `Commands` and **Check Config** (paste-and-audit).

## Run it

```
npm start                # python3 -m http.server 8080, then open http://localhost:8080
npm test                 # node --test (378 tests)
npm run typecheck        # tsc --noEmit over js/ (JSDoc types, strict)
npm run verify-sources   # online: 608 quoted sentences checked across 199 documentation pages
npm run check-copy       # sentence length, acronym, and wording rules for on-screen text
npm run build-facts      # regenerate js/facts.js from docs/FACTS.md (--prune ships cited subset)
```

Node 20 or later for the tests and tools. The page itself needs only a modern browser; the single runtime network request is the font stylesheet.

## How it is put together

| Layer | Files | Notes |
|---|---|---|
| Facts & Icons | `docs/FACTS.md`, `docs/ICONS.md`, `js/facts.js`, `js/conventions.js`, `js/sources.js`, `js/icons.js`, `js/icon-pack.js` | Every product statement cites a fact id (`608` shipped); `facts.js` is generated. Official Google Cloud icons ship in `icon-pack.js` (excluded from MIT licence; `ICON_STYLE` switches `'product'` vs `'category-2025'`, or set `ICON_PACK = null` for generic glyphs). |
| Engine & Pillars (pure) | `js/fields.js`, `js/names.js`, `js/pillars.js`, `js/engine.js`, `js/checks.js`, `js/steps.js`, `js/model.js` | `evaluate(inputs)` and `diffEvaluations(baseline, current)` across 10 pillars and 33 `ComponentId`s. No DOM. |
| Words & State (pure) | `js/summary.js`, `js/glossary.js`, `js/examples.js`, `js/store.js` | Archetypes, What-If triggers, `77` glossary terms, undo history, URL hash, baseline state. |
| Exports & Audit (pure) | `js/export.js`, `js/import.js` | Setup script, deploy snippet, checklist, Architecture Brief (`.md`), `Check Config` parser (`107` templates). |
| Shell, SVG & Downloads | `index.html`, `styles.css`, `js/app.js`, `js/lead.js`, `js/stage.js`, `js/diagram-export.js`, `js/diagram-interop.js`, `js/build-config.js`, `js/toolbar.js`, `js/dom.js`, `js/controls.js`, `js/flash.js` | Three-pane workbench, spanning-plane pan/zoom SVG canvas, client-side SVG/PNG/draw.io (`Open in draw.io`)/Brief export (optional internal Dendrite via `build-config.js`), lead strip, toolbar, shared controls. |
| Panels | `panels.css`, `js/form.js`, `js/inspector.js`, `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js` | Requirements drawer, 5-tab Inspector (`Blueprint`, `Explain`, `Compare`, `Checks`, `Setup`), dialogs. |

Design documents: `docs/REQUIREMENTS.md`, `docs/SPEC.md`, `docs/SPEC-v2.md`, `docs/SPEC-v3.md`, `docs/BUILD-PLAN.md`, `docs/BUILD-PLAN-v2.md`, `docs/BUILD-PLAN-v3.md`.

## Accessibility

Keyboard navigable throughout; every SVG component card and destination node is a focusable button (`<g role="button">`) with native `<label for>` form associations. Status is carried by shape, patterns, and words — never colour alone. Light and dark themes. `prefers-reduced-motion` removes animations and the Play control.

Facts checked against Google Cloud documentation on 2026-12-09. Not affiliated with Google. Code and documentation are MIT licensed; Google Cloud icons and product names are trademarks of Google LLC and are excluded from the MIT grant (see `NOTICE`, `LICENSE`, and `docs/ICONS.md`).
