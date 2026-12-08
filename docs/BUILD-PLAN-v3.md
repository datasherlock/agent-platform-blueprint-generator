# Agent Control Plane Planner v3: build plan

For the coordinator, the authors, and the verifiers. Specification: `docs/SPEC-v3.md` (`ACCEPTED for build`). Facts: `docs/FACTS.md` (`1,870` facts, including `## V2 Addendum` and `## V3 Addendum`).

Project directory: `~/projects/agent-control-plane-planner/`. Reference architecture & UX invariants: `~/projects/spark-config-calculator/` and `docs/SPEC-v2.md`.

## 1. Rules for everyone

1. **The frozen contract is `docs/SPEC-v3.md` §7** (`js/types.js`: `Inputs`, `Ui`, `Model`, `Actions`, `ComponentId`, `PillarId`, `StepId`, `ComponentInfo`, `Evaluation`, `EvaluationDiff`). Piece 1 lands `js/types.js` and the frozen layer first. Nobody modifies a shared signature alone: ask `@lead` on the board, and `@lead` posts any approved change to `@all`.
2. **Each file has one owner** (section 3). Never edit another piece's file. Ask its owner on the board if you need an additive export.
3. **Product statements come only from `docs/FACTS.md`.** Never invent an SLA, RPO/RTO claim, CLI command, flag, partner name, or feature stage. Customer BYO blueprints (`c-byo-hcv`), RPO/RTO targets (`c-blueprint-rpo-rto`), and deferral thresholds (`c-defer-*`) must be clearly marked as non-doc architectural guidance (`kind: 'none'`).
4. **No build step, no runtime dependencies.** Plain ES modules, `// @ts-check`, strict JSDoc (`npm run typecheck`), `node --test` (`npm test`), `npm run verify-sources`, and `npm run check-copy`.
5. **Copy rules (`tools/check-copy.mjs`)**: zero em-dashes or en-dashes in any user-facing UI string, plain English first, uppercase acronyms expanded via `EXPANSIONS` (never dumped blindly into `KNOWN`), never `"Gemini platform"`, never `"optional"` as a pillar verdict, never `"must"`/`"requires"` outside `required`-tier reasons.
6. **Zero `<foreignObject>` in SVG**, `1 GCP service = 1 box`, crisp uncropped full-`viewBox` exports (`diagram-export.js` resets pan/zoom before export), and no git commit/push, no email/chat/CL activity, no GCP changes, and nothing written under `/google/src/cloud`.

## 2. Order of work

| When | Who | What lands | Unblocks |
|---|---|---|---|
| First | Piece 1 (`engine`) | Run `node tools/build-facts.mjs` (unpruned, all `1,870` facts); land `js/types.js`, `js/conventions.js`, `js/names.js` (`COMPONENT_INFO`, `pillarOfComponent`, 10 `PILLAR_IDS`), `js/fields.js` (27 inputs, 5 workbench groups). Post `@all v3 frozen layer landed`. | Everyone builds against v3 types, components, and fields. |
| First | Piece 2 (`setup`) | Stub the 7 new v3 `StepId`s (`kms-ekm-key`, `hashicorp-vault`, `byo-idp-federation`, `provisioned-throughput`, `memory-sessions`, `sandbox-env`, `byo-siem-export`) in `js/steps.js`. Post `@engine v3 steps stub landed`. | `model.js` (Piece 1). |
| Second | Piece 1 (`engine`) | Land `js/pillars.js` (10 pillars), `js/engine.js` (`Hop.nodes: ComponentId[]`, 24 components), `js/checks.js` (new v3 checks + split CMEK rules), `js/model.js` (`evaluate` + `diffEvaluations` across 10 pillars), and `tools/check-copy.mjs`. Post `@all v3 evaluate() landed`. | Real v3 evaluations for Pieces 2, 3, 4, 5. |
| Parallel | Pieces 2, 3, 4, 5 | Finish setup steps/exports, words/archetypes/coupling/store, 3-pane workbench shell + pan/zoom SVG canvas, and left workbench + 5-tab right inspector. | Full app integration. |
| Last | Piece 1 (`engine`) | Final integration: `node tools/build-facts.mjs --prune` (keeping all facts used in v3), `npm test`, `npm run typecheck`, `npm run check-copy`, `npm run verify-sources`. | Verifiers A (`critic`) and B (`verifier-b`). |

## 3. The five pieces

### Piece 1: engine (`engine`)

**Owns:** `js/types.js`, `js/facts.js`, `js/conventions.js`, `js/sources.js`, `js/names.js`, `js/fields.js`, `js/engine.js`, `js/pillars.js`, `js/checks.js`, `js/model.js`, `tools/build-facts.mjs`, `tools/verify-sources.mjs`, `tools/check-copy.mjs`, `tests/engine.test.js`, `tests/pillars.test.js`, `tests/checks.test.js`, `tests/names.test.js`, `tests/sources.test.js`, `tests/copy.test.js`.

**Builds:**
- `tools/build-facts.mjs` run unpruned first so all v3 (`mod-*`, `kms-*`, `byo-*`, `ha-spanner-sla`, `ha-firestore-sla`) + **V3.3 RAG (`rag-*`, `rag-search-*`, `rag-byo-*`)** facts (`1,889` total) are in `js/facts.js`.
- `js/types.js`: full frozen v3.3 typedefs (`SPEC-v3.md` §7, `RagMode`, **33** `ComponentId`s including `'rag-grounding'`, **38** `StepId`s including `'rag-grounding'`).
- `js/conventions.js`: add `c-byo-hcv`, `c-defer-stateless`, `c-model-pt-guidance`, `c-eval-ci-gate`, and `c-cloudrun-mcp-sa-impersonation` (`22` conventions).
- `js/names.js`: expand `PILLAR_IDS` & `PILLAR_NAMES` to 10 pillars (`tools` titled `Tools, Search & RAG, Catalog`), add `COMPONENT_INFO` (all **33** `ComponentId`s including `rag-grounding` with `<= 28`-char concise canvas roles/subtitles), `RAG_MODE_NAMES`, `DEST_NODES` (`tools-mcp`, `dest:a2a`, `dest:api`, `dest:data`), `nodesOf`, and `pillarOfComponent(id, inputs)`.
- `js/fields.js`: 5 Left Workbench groups (`ragMode` (`rag`) in Group 3, `actions` marked `.is-wide` so segmented controls fit cleanly inside 272px).
- `js/pillars.js`: 10 prescriptive pillars with zero `"optional"` verdicts, `selectPatch` on `model`/`deploy`/`resilience`, `secrets` deferred when `creds === 'none' && modelMode !== 'external-llm' && encryption === 'google-managed' && secretsStack === 'gcp-native'`, `id-agent-identity` labeled `"Per-Agent Identity (SPIFFE)"` when `creds === 'none'`, `tools` incorporating **Search & RAG Grounding** (`ragMode`, never recommending `Agent Gateway` for native Google `ragMode` alone when 0 external tools), `eval` staying `recommended` when `siemStack === 'byo-siem'` even with `evalMode === 'manual'`, GA `eval-byo-siem` stage (`Log Router + OTLP`), authoritative region-aware `Auth Manager` (`id-regions`), and `kms-ekm` encryption layer.
- `js/engine.js`: `plan(inputs)` mapping 10 pillars + `Hop.nodes: ComponentId[]` for all 33 decomposed diagram components (`Federated` SPIFFE/OIDC vs `Brokered` Auth Manager/Registry/Secret-Manager/Vault paths) + omitting un-deployed/bypassed boxes (`gateway-in`, public edge under GE+Runtime, `kms-ekm`, redundant `secret-manager`, deferred/inactive boxes, `rag-grounding` when `ragMode === 'none'`).
- `js/checks.js`: implement all v3 checks in `SPEC-v3.md` §6 including `rag-engine-no-residency-error`, `rag-engine-region-allowlist`, `rag-acl-confused-deputy`, `google-search-no-private-data`, scoped `memory-residency-ml-processing`, escalated `ge-region` (`warn` + fix outside US/EU), and `cloudrun-mcp-auth-note`.
- `tools/check-copy.mjs`: add uppercase `EXPANSIONS` (`EKM`, `HSM`, `HCV`, `IDP`, `SSO`, `HEC`, `APM`, `MAAS`, `PT`, `SECOPS`, `CSI`, `KMIP`, `RAG`, `TTL`, `OTEL`, `SPIFFE`, `IAP`, `ACL`, `AXT`, `KNN`, `ANN`) and sweep across all 10 pillars, 33 `COMPONENT_INFO` cards, and v3 checks.

**Done when:** `tests/engine.test.js`, `tests/pillars.test.js`, `tests/checks.test.js`, `tests/names.test.js`, `tests/sources.test.js`, and `tests/copy.test.js` pass (`node --test`), explicitly verifying: `gemini-global` + `dataResidency` conflict, `eu` UK/Switzerland exclusion on `europe-west2`/`europe-west6`, `ekm` + `hashicorp-vault` error + `kms-ekm-services` note, `runtime` multi-region + CMEK error vs standalone `Sessions`/`Memory Bank` CMEK warning, `memory-bank` + `dataResidency` ML-processing warning, `sandbox` with `0` tools -> `tools-sandbox-egress`, `model` `selectPatch`, and `eval-telemetry-prerequisite` firing for `adk` and non-ADK frameworks; `npm run typecheck` and `npm run check-copy` exit `0`.

### Piece 2: setup (`setup`)

**Owns:** `js/steps.js`, `js/export.js`, `js/import.js`, `tests/steps.test.js`, `tests/export.test.js`, `tests/import.test.js`.

**Builds:**
- `js/steps.js`: keep all 30 v1/v2 `StepId`s plus 8 v3 `StepId`s (`kms-ekm-key`, `hashicorp-vault`, `byo-idp-federation`, `provisioned-throughput`, `memory-sessions`, `sandbox-env`, `rag-grounding`, `byo-siem-export` = `38` steps), fixing `alb-armor-ingress` (GKE Container-native/Zonal NEGs vs Cloud Run Serverless NEGs), splitting `cloudrun-deploy`/GKE identity vs registry flags, keying `memory-sessions` off `pillarOpt(plan, 'memory')`, gating `network` on `has(plan, 'gatewayOut')`, suppressing redundant `telemetry` when `otlp-telemetry` handles non-Runtime OTLP, and wiring `rag-grounding` (`rag-sdk-connect` for RAG Engine + doc-honest `tool: 'none'` for Agent Search/Google Search/BYO Vector).
- `js/export.js`: update `buildExports(evaluation, options)` so `script`, `deploy`, `checklist`, and `brief` cover all 10 pillars + **Search & RAG Grounding**, Federated vs Brokered auth, Cloud Run MCP auth, and memory keyed off `pillarOpt(plan, 'memory')`.
- `js/import.js`: support auditing pasted configs referencing v3 parts/services (`Secret Manager`, `Cloud KMS`, `Cloud EKM`, `Memory Bank`, `Sessions`, `Provisioned Throughput`, `Agent Sandbox`, `Cloud Trace`) cleanly.

**Done when:** `tests/steps.test.js`, `tests/export.test.js`, and `tests/import.test.js` pass (`bash -n` passes across sweeps including sandbox, memory-bank, vault, ekm, byo-idp, and byo-siem; every `TEMPLATES` quote matches `FACTS.md`; `brief` covers all 10 pillars and RPO/RTO non-SLA disclaimer); `npm run typecheck` exits `0`.

### Piece 3: words and state (`words`)

**Owns:** `js/summary.js`, `js/glossary.js`, `js/examples.js`, `js/store.js`, `tests/summary.test.js`, `tests/store.test.js`, `tests/examples.test.js`, `docs/about-fragment.html`.

**Builds:**
- `js/examples.js`: implement the **5 Customer Archetype Quick-Starts** (`Enterprise RAG + Memory` sets `ragMode: 'vertex-ai-search'`; `Hybrid / External + Apigee` sets `creds: 'own'`, `allowPreview: false`), updated `WHAT_IF_PRESETS`, `coupledDefaults(prev, next, userTouched)`, and `blankBadges(inputs)` (`SPEC-v3.md` §3.1).
- `js/summary.js`: update `headline`, `statusLine`, `derivationSteps` (7 steps covering Search & RAG + all 10 pillars), `planSummary`, and `tabTitle`.
- `js/store.js`: encode/decode all keys including `rag` (`ragMode`) plus complete v1/v2 backward hash migration.
- `js/glossary.js` & `docs/about-fragment.html`: define `EKM`, `HSM`, `HCV`, `PT`, `MaaS`, `IdP`, `Workforce vs Workload IF`, `SIEM`, `SecOps`, `Memory Bank`, `Sessions`, `Cloud Spanner`, `TTL`, `RAG`, `Agent Search`, `RAG Engine`, `Agent Garden`, `Agents CLI`, `GEAP Topology`, `SPIFFE`, `IAP`, `ACL`, `AXT`, and keep 22/22 `CONVENTIONS` parity.

**Done when:** `tests/summary.test.js`, `tests/store.test.js`, and `tests/examples.test.js` pass (round-trip hash for all 27 keys, v1/v2 legacy hash compatibility tests, `coupledDefaults` skips `encryption:'cmek'` on multi-regional `Agent Runtime`, `blankBadges` assertions); `npm run typecheck` exits `0`.

### Piece 4: 3-pane shell and pan/zoom SVG canvas (`shell`)

**Owns:** `index.html`, `styles.css`, `js/dom.js`, `js/flash.js`, `js/controls.js`, `js/app.js`, `js/lead.js`, `js/stage.js`, `js/diagram-export.js`, `js/toolbar.js`, `README.md`, `assets/*`.

**Builds:**
- `index.html` & `styles.css`: **Option A Workbench 3-Pane Shell** (`48px` top bar, `272px` Left Requirements Workbench auto-collapsed `< 1360px` / overlay drawer `<= 1180px`, `flex: 1` Center Canvas with `grid-template-rows: auto minmax(0, 1fr) auto` & flex-wrap `.stage-head` / Posture Strip + pan/zoom SVG viewport, `352px` Right Inspector, `28px` footer). Implements single primary CTA hierarchy (`Commands` solid; secondary buttons unified; fragile `[title*='Pin']` replaced by `.bar-pin-btn`/`.bar-present-btn`/`.bar-download-btn`), clean `<= 860px` mobile bar, clean Present Mode (zero duplicate exit chip), chevron rail buttons, and non-link-soup Posture Strip + `.posture-diff-chip`.
- `js/toolbar.js`: Top Bar with always-dropdown **`[Archetypes v]`** (displaying active preset label, eliminating `1500–1920px` pill overlap), `What-If v`, `Pin Baseline`, `Commands`, `Download v`, `Check Config`, `Present`, Theme, `?`.
- `js/stage.js`: **Enterprise Spanning Horizontal Planes Pure-SVG Canvas** (`viewBox="0 0 1600 860"` single / `1880×1000` multi) rendering **33** discrete `ComponentId`s (including `rag-grounding` beside Memory) with understated uppercase Architecture Center capability kickers (`GLOBAL EDGE & ROUTING`, `MULTI-REGION DURABLE STATE`, `SECURITY, GOVERNANCE & ENCRYPTION`, `OBSERVABILITY, AUDIT & EVALUATION`), zero ghost boxes, offset step badges (`±24px`), `"SPIFFE JWT"` clearance, crisp GKE SLA copy, and `→` arrows.
- `js/controls.js`: mark `.is-wide` on segmented controls (`actions`) for 2-column grid without horizontal overflow.
- `js/diagram-export.js`: ALWAYS resets/ignores pan/zoom transform (`translate(0,0) scale(1)`), trims live footer (`1600×810` single / `1880×950` multi) so `Download SVG` and `Download PNG (2x)` (`3200×1620` / `3760×1900`) export the full uncropped diagram with resolved hex CSS vars (`hasVar === false`) and zero text clipping.
- `README.md`: updated post-integration with v3 counts, workbench overview, and checks.

**Done when:** `npm run typecheck` passes; browser verification confirms 0 console errors, 0 page scroll at `1280×720` (left auto-collapsed -> canvas `~892px` wide, readable initial `Fit` card text) and `1440×900` (`leftOpen: true`), smooth pan/zoom/Present Mode/`Esc`, clicking `Cloud Armor` highlights **only** `cloud-armor` (distinct from `global-alb`/`apigee-edge`/`gateway-in`), and SVG/2x PNG exports are full-diagram uncropped valid deliverables.

### Piece 5: workbench & inspector panels (`panels`)

**Owns:** `panels.css`, `js/form.js`, `js/inspector.js`, `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js`.

**Builds:**
- `js/form.js`: **Left Requirements Workbench** (`5` always-visible requirement groups matching `FIELDS`: `1. Workload & Criticality`, `2. Stack & Model`, `3. Memory, Tools & Evals`, `4. Security, KMS & Compliance`, `5. Customer BYO / 3P & Names`), rendering live `blankBadges(inputs)` `Recommended` / `Conflict` badges directly inside control rows and gentle `is-coupled` flash + toast on coupled updates.
- `js/inspector.js`: 5-tab Right Inspector (`Blueprint` grid vertical pill alignment, `Explain` resolving all 33 `ComponentId`s + muted `Current choice` badge + suppress `"no launch stage stated"`, `Compare` empty-diff `Keep What-If` guard + `→` arrows, `Checks`, `Setup`) and `panels.css` (`scrollbar-width: thin`, `.insp-tab` breathing room).
- `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js`: support all 10 pillars, `Check Config` paste audit, and new v3 glossary terms (`EKM`, `IdP`, `MaaS`, `SecOps`, `Memory Bank`, `TTL`, `RAG`, etc.).

**Done when:** `npm run typecheck` passes; browser check confirms Left Workbench controls with zero horizontal overflow, inline badges, smart coupling flash + Undo, clicking any of the 33 `ComponentId`s updates `Explain` + highlights only that component, `#1/#2/#3` switching works cleanly, and Compare/Checks/Setup pass with 0 console errors.

## 4. Integration (Piece 1, after all pieces report done)

1. `node tools/build-facts.mjs --prune`
2. `npm test`
3. `npm run typecheck`
4. `npm run check-copy`
5. `npm run verify-sources`
6. Post verified counts (`tests`, `facts shipped`, `conventions`, `pillars`, `components`, `checks`, `steps`, `templates`) to `@lead` and `@shell` (for `README.md`).

## 5. What v3 verifiers must test

- **Verifier A (`critic`)**:
  1. Clean-shell `node tools/build-facts.mjs --prune`, `npm test`, `npm run typecheck`, `npm run check-copy`, and `npm run verify-sources`.
  2. Every v3 pillar rule, SLA (`kms-sla`, `ha-spanner-sla`, `ha-firestore-sla`), residency limit (`gemini-global` no residency, `eu` excludes UK/Switzerland, `memory-bank` ML global processing), EKM constraint (`Fortanix`, `Futurex`, `Thales` only + listed CMEK services), Workforce IF 1,000 req/min/org quota, and ADK OTel env var matches `docs/FACTS.md`; `c-byo-hcv`, `c-defer-stateless`, `c-model-pt-guidance`, `c-eval-ci-gate`, and `c-blueprint-rpo-rto` explicitly declare non-doc status.
  3. Non-ADK / BYO setups (`HashiCorp Vault`, `Okta/Entra ID`, `Datadog/Splunk SIEM`, `Sandbox` with `0` external tools) emit no fabricated CLI commands or `Agent Gateway` false recommendations.
  4. Zero em-dashes and full uppercase acronym expansions in `tools/check-copy.mjs`.
- **Verifier B (`verifier-b`)**:
  1. **Viewport & Pan/Zoom**: `1280×720` (left auto-collapsed to `36px`, center `~892px`, readable initial `Fit` card text `>= ~10px`), `1440×900` (all 3 panes open, zero page scroll), `861×900` tablet drawer, and `360×740` mobile 3-tab switcher in both light and dark themes.
  2. **Canvas interactions & unique `ComponentId`**: Pan/zoom (`-`, `Fit`, `100%`, `+`, drag, wheel), `Present Mode` + `Esc`, clicking `Cloud Armor` highlights **only** `cloud-armor` (never `global-alb`/`apigee-edge`/`gateway-in`), and clicking each new node (`kms-ekm`, `secrets-vault`, `idp-byo`, `memory-state`, `spanner-dr`, `sandbox-exec`, `model-endpoint`, `eval-engine`, `observe-siem`) opens its specific `Explain` card.
  3. **Smart coupling & Quick-Starts**: Switching through all 5 Customer Archetypes updates the Left Workbench, Center Canvas, and Right Inspector cleanly; `sensitivity -> 'regulated'` does not create a false CMEK conflict on multi-regional `Agent Runtime`; Undo reverses coupled changes cleanly.
  4. **Uncropped Exports & Accessibility**: Zoom/pan first, then run `Download SVG` and `Download PNG (2x)` to prove exports capture the entire uncropped diagram (never zoomed-in viewport crop) with `0` `<foreignObject>`, non-empty PNG output, valid Brief `.md`, `0` axe violations, and WCAG AA contrast.
