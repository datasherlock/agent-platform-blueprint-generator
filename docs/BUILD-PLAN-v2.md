# Agent Control Plane Planner v2: build plan

For the coordinator, the authors, and the verifiers. Specification: `docs/SPEC-v2.md` (final, draft 2). Facts: `docs/FACTS.md` (1,841 facts, including `## V2 Addendum`).

Project directory: `~/projects/agent-control-plane-planner/`. Reference look and feel: `~/projects/spark-config-calculator/`.

## 1. Rules for everyone

1. **The contract is `SPEC-v2.md` §10** (`js/types.js`, `Inputs`, `Ui`, `Evaluation`, `Model`, `Actions`, `SvgNodeId`, `StepId`, `ExportId`). Piece 1 lands `js/types.js` and the frozen layer first. Nobody changes a shared contract alone: ask `@lead` on the board, and `@lead` posts any change to `@all`.
2. **Each file has one owner** (section 3). Do not edit another piece's file. Ask its owner on the board if you need an additive export.
3. **Product statements come only from `docs/FACTS.md`.** Never invent an SLA, RPO/RTO claim, CLI command, flag, or feature stage. Blueprint RPO/RTO targets and deferral thresholds must cite `c-blueprint-rpo-rto`, `c-rt-no-dr-docs`, `c-defer-tier3`, or `c-defer-no-tools` and render under `"Not in the documentation"` / `"Architecture blueprint target, not a Google Cloud SLA"`.
4. **No build step, no dependencies.** Plain ES modules, `// @ts-check`, JSDoc types, `node --test`, `tsc --strict`.
5. **Copy rules** (`SPEC-v2.md` §9): zero em-dashes in UI strings, plain English first, acronyms expanded per `tools/check-copy.mjs`, never `"Gemini platform"`, never `"optional"` as a pillar verdict.
6. No git commit or push, no email/chat/CL, no Google Cloud project touched, nothing written under `/google/src/cloud`.

## 2. Order of work

| When | Who | What lands | Unblocks |
|---|---|---|---|
| First | Piece 1 (`engine`) | Re-run `node tools/build-facts.mjs` (unpruned, all 1,841 facts); update `js/types.js`, `js/conventions.js`, `js/names.js`, `js/fields.js`. Post `@all v2 frozen layer landed`. | Everyone builds against v2 types & fields. |
| First | Piece 2 (`setup`) | Update `js/steps.js` with the 10 v2 `StepId`s (returning `tool: 'none'` placeholders until finalized) and `StepId` exports. Post `@engine v2 steps stub landed`. | `model.js` (Piece 1). |
| Second | Piece 1 (`engine`) | Land `js/engine.js`, `js/pillars.js`, `js/checks.js`, `js/model.js` (`evaluate` + `diffEvaluations`), and `tools/check-copy.mjs` updates. Post `@all v2 evaluate() landed`. | Real v2 data for Pieces 2, 3, 4, 5. |
| Parallel | Pieces 2, 3, 4, 5 | Finish remaining module updates against frozen types & `evaluate()`. | |
| Last | Piece 1 (`engine`) | Integration (`node tools/build-facts.mjs --prune`, `npm test`, `npm run typecheck`, `npm run verify-sources`). | Verifiers A and B. |

## 3. The five pieces

### Piece 1: engine (`engine`)

**Owns:** `js/types.js`, `js/facts.js`, `js/conventions.js`, `js/sources.js`, `js/names.js`, `js/fields.js`, `js/engine.js`, `js/pillars.js`, `js/checks.js`, `js/model.js`, `tools/build-facts.mjs`, `tools/verify-sources.mjs`, `tools/check-copy.mjs`, `tests/engine.test.js`, `tests/pillars.test.js` (new), `tests/checks.test.js`, `tests/names.test.js`, `tests/sources.test.js`, `tests/copy.test.js`.

**Builds:**
- `tools/build-facts.mjs` run unpruned first so all 43 `ha-*` and `alt-*` facts are in `js/facts.js`.
- `js/conventions.js`: add `c-blueprint-rpo-rto`, `c-rt-no-dr-docs`, `c-defer-tier3`, `c-defer-no-tools`.
- `js/fields.js` & `js/names.js`: `criticality` (`ct`), `multiRegion` (`mr`), `crewai` framework, `enableGovernance` (`sg`), 6 `ov_<pillar>` overrides (NO `ov_deploy` or `ov_resilience`), 8 `PILLAR_IDS` and `PILLAR_NAMES`.
- `js/pillars.js`: 8-pillar recommender (`recommendPillars`), ranked `#1 / #2 / #3` options (`SPEC-v2.md` §2.1 & §5.1), `verdict` (`recommended` vs `defer` with `deferTrigger`), `PillarGuide` (`provides`, `whenToUse`, `whenNotToUse`), `ResilienceProfile` (blueprint RPO/RTO vs verified GCP SLAs), and non-ADK / non-GCP promotions.
- `js/engine.js`: `plan(inputs)` mapping selected pillar options to low-level flags (`SPEC-v2.md` §5.2) + v2 `Hop.nodes` (`SvgNodeId[]`, §5.3) + region exclusion/fallback logic (`loc-gateway-excluded`, `arm-regions`).
- `js/checks.js`: add the 11 v2 checks (`SPEC-v2.md` §8) while keeping applicable v1 checks.
- `js/model.js`: `evaluate(inputs)` and `diffEvaluations(baseline, current)`.
- `tools/check-copy.mjs`: add v2 `EXPANSIONS`/`KNOWN` (`SLA`, `RPO`, `RTO`, `HA`, `DR`, `ALB`, `SWP`, `WIF`, `OTLP`, `NEG`, `NAT`, `NGFW`, `CMEK`, `KMS`, `LLM`) and sweep checks over `pillars` + `resilience`.

**Done when:** `tests/engine.test.js`, `tests/pillars.test.js`, `tests/checks.test.js`, `tests/names.test.js`, `tests/sources.test.js`, `tests/copy.test.js` all pass (`node --test`), including explicit tests for LangGraph+Runtime, CrewAI+CloudRun, Custom+GKE, Outside GCP, Tier 1 Runtime SLA gap, CMEK+multi-region conflict, `allowPreview=false` identity+Secret Manager split, and `gov` never auto-enabled; `npm run typecheck` exits 0.

### Piece 2: setup (`setup`)

**Owns:** `js/steps.js`, `js/export.js`, `js/import.js`, `tests/steps.test.js`, `tests/export.test.js`, `tests/import.test.js`.

**Builds:**
- `js/steps.js`: keep all 20 v1 Agent Runtime steps when `gw-managed` / `Agent Runtime` is active, plus the 10 v2 `StepId`s (`cloudrun-deploy`, `alb-armor-ingress`, `swp-egress`, `gke-ha-ingress`, `apigee-gateway`, `secret-manager`, `direct-armor`, `otlp-telemetry`, `genai-eval`, `wif-external`) citing only verified `FACTS.md` facts (`ha-run-multiregion-cmd`, `alt-obs-otlp-url`, `alt-arm-direct-sanitize-*`, `rt-cmd-opt-secret-env`, `eval-cmd-*`, and `tool: 'none'` with doc URLs where FACTS has no CLI command).
- `js/export.js`: update `buildExports(evaluation, options)` to support `id: 'brief'` (`Architecture Brief (.md)`), outputting Executive Summary, Blueprint RPO/RTO vs Verified SLAs, 8-pillar table (`Verdict`, `#1/#2/#3`, `Why/When/When-Not`, `Sources`), active checks, ordered steps, and share URL.
- `js/import.js`: keep v1 marker audit intact and verify clean compatibility with `Evaluation` changes.

**Done when:** `tests/steps.test.js`, `tests/export.test.js`, `tests/import.test.js` pass (`bash -n` passes across v2 host/framework sweeps; every `TEMPLATES` entry still matches its quoted `FACTS.md` text; `brief` export contains all 8 pillars, RPO/RTO non-SLA disclaimer, SLAs, and URL); `npm run typecheck` exits 0.

### Piece 3: words and state (`words`)

**Owns:** `js/summary.js`, `js/glossary.js`, `js/examples.js`, `js/store.js`, `tests/summary.test.js`, `tests/store.test.js`, `tests/examples.test.js`, `docs/about-fragment.html`.

**Builds:**
- `js/summary.js`: 7-blank sentence (`criticality` first blank, `crewai`, `multiRegion` host text), headline (`{recommended} recommended · {deferred} deferred · Blueprint RPO/RTO`), SLA status segment, 6-step `derivation()` updated for 8 pillars, 3-line `planSummary()`.
- `js/examples.js`: 3 updated `EXAMPLES` (`Prototype in notebook`, `Customer-facing agent`, `Tier 1 multi-agent system`) + `WHAT_IF_PRESETS` (6 1-click What-If triggers).
- `js/store.js`: `encodeInputs` / `decodeInputs` supporting `ct`, `mr`, `sg`, `p.<pillar>`, plus v1 hash backward compatibility (`#e=trying` -> `tier3`, `#e=production` -> `tier2`, `#o.*` ignored silently).
- `js/glossary.js`: add terms for `SLA`, `RPO / RTO`, `WIF`, `SWP`, `ALB`, `OTLP`, `Apigee`, `Secret Manager`, `CMEK` (and update `docs/about-fragment.html` if any copy changes).

**Done when:** `tests/summary.test.js`, `tests/store.test.js`, `tests/examples.test.js` pass (including v1 hash compatibility tests and `WHAT_IF_PRESETS` validation); `npm run typecheck` exits 0.

### Piece 4: shell and SVG diagram (`shell`)

**Owns:** `index.html`, `styles.css`, `js/dom.js`, `js/flash.js`, `js/controls.js`, `js/app.js`, `js/lead.js`, `js/stage.js`, `js/diagram-export.js` (new), `js/toolbar.js`, `README.md`, `assets/*`.

**Builds:**
- `index.html` & `styles.css`: keep single-screen `1280×720` / `1440×900` zero-page-scroll budget (`<=136px` lead, `>=508px` work row), compact `[Presets]` / `[What-If]` toolbar menus below `1600px`, updated About text from `docs/about-fragment.html`.
- `js/app.js`: manages `baseline` state (`pinBaseline`, `unpinBaseline`, `restoreBaseline` pushing 1 undo step, `runWhatIf` keeping already-pinned baseline and switching to `compare` tab) and download actions (`downloadSvg`, `downloadPng`, `downloadBrief`).
- `js/lead.js` & `js/toolbar.js`: 7-blank lead sentence (`criticality`, `crewai`, `multiRegion`, `enableGovernance` in popovers), posture summary, `[All inputs]`, `[Pin Baseline]`, `[Get Commands]`, `[Download v]` menu (`SVG`, `PNG`, `Architecture Brief (.md)`).
- `js/stage.js`: replaces CSS-grid diagram with the interactive pure-SVG **Layered GCP Reference Architecture** (`viewBox="0 0 960 500"` desktop; `520×880` mobile `<= 860px`), zero `<foreignObject>`, dual-region primary/secondary HA/DR topology when `multiRegionActive`, embedded spec footer, clickable/focusable pillar & destination `<g role="button">` nodes, and `"Follow a request"` hop emphasis.
- `js/diagram-export.js`: client-side SVG serializer (resolving CSS `var(--...)` tokens into explicit hex values inside `<style>`, `xmlns="http://www.w3.org/2000/svg"`, explicit `1920×1000` size, `system-ui, sans-serif` font fallback) and 2x `<canvas>` PNG download + `.md` brief download.

**Done when:** `npm run typecheck` passes; browser check shows 0 console errors, 0 page scroll at `1280×720` (undocked & docked) and `1440×900`, SVG scales cleanly in light/dark themes and portrait mobile (`360×740`), and `Download SVG`, `Download PNG`, `Download Brief` produce valid non-empty files.

### Piece 5: panels (`panels`)

**Owns:** `panels.css`, `js/form.js`, `js/inspector.js`, `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js`.

**Builds:**
- `js/form.js`: updated inputs drawer matching new `FIELDS` (`criticality`, `multiRegion`, `crewai`, `enableGovernance`, 6 pillar overrides under `Your choices`).
- `js/inspector.js` (5 tabs: `Plan`, `Explain`, `Compare`, `Checks`, `Setup`):
  - **Plan**: Criticality & SLA posture card + 8 pillar rows (`Recommended: <#1>` or `Defer until <trigger>`, `#2` runner-up hint, hover highlights SVG pillar, click opens Explain).
  - **Explain**: Verdict, launch stage, verified SLA, **#1 / #2 / #3 / Defer switcher** (`ov_<pillar>`, or direct `host`/`multiRegion` switch for `deploy`/`resilience`), deciding inputs (`fieldView`), structured **Why / When / When Not** sections, and verified `sourceList`.
  - **Compare**: When unpinned, `Pin current as Baseline` + the 6 1-click What-If cards; when pinned, `Baseline vs What-If` delta (Criticality/RPO/RTO/SLA shifts, pillar verdict/option changes with reasons, resolved/new checks, `Restore Baseline` / `Keep What-If`).
  - **Checks** & **Setup**: Updated for v2 checks and 10 new alternative `StepId`s.
- `js/commands.js`: adds `Architecture Brief (.md)` tab (`id: 'brief'`) alongside `Script`, `Deploy snippet`, `Checklist`.

**Done when:** `npm run typecheck` passes; browser check confirms all 5 inspector tabs work, Explain #1/#2/#3 switches update SVG + checks + commands live, Compare diff renders cleanly on What-If triggers, and all dialogs/drawers fit cleanly with 0 console errors.

## 4. Integration (Piece 1, after all pieces report done)

1. `node tools/build-facts.mjs --prune`
2. `npm test`
3. `npm run typecheck`
4. `npm run verify-sources` (online verification of all quotes/anchors including the V2 Addendum)
5. Post counts (`tests`, `facts shipped`, `conventions`, `checks`, `steps`, `templates`, `pillars`, `options`) to `@lead` and `@shell` (for `README.md`).

## 5. What v2 verifiers must test

- **Verifier A (`critic`)**:
  1. Clean-shell `build-facts --prune`, `npm test`, `npm run typecheck`, `npm run verify-sources`.
  2. Every v2 rule, option, SLA, and check matches `FACTS.md` (especially `## V2 Addendum`), and every RPO/RTO target is labelled as non-SLA blueprint guidance.
  3. Non-ADK / non-GCP prescriptions (`LangGraph`, `CrewAI`, `Cloud Run`, `GKE`, `Outside GCP`) honestly promote verified alternatives without fabricating `gcloud` commands.
  4. Zero em-dashes and clean acronym expansion in `check-copy.mjs`.
- **Verifier B (`verifier-b`)**:
  1. Single-screen desktop (`1280×720` & `1440×900`, light/dark, undocked & docked) with zero page scroll and legible SVG text.
  2. Interactive SVG nodes (all 8 pillars + destinations), dual-region Tier 1 diagram topology, `"Follow a request"` walk-through, and mobile (`360×740`) vertical SVG layout.
  3. 5-tab Inspector: Plan (0 `"optional"` badges), Explain (`#1/#2/#3` switching + `Why/When/When Not`), Compare (`Pin Baseline` + 1-click What-If diff + `Restore Baseline`), Checks (1-click fixes), Setup.
  4. Client-side downloads: `Download SVG` (valid XML, resolved colors, no `<foreignObject>`), `Download PNG` (non-empty raster PNG via canvas), `Download Brief (.md)` (valid Markdown ADR).
  5. Accessibility: `0` axe violations, WCAG AA contrast (`>=4.5:1` text, `>=3:1` strokes), full keyboard navigation, `prefers-reduced-motion`.
