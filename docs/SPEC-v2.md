# Agent Control Plane Planner v2: Prescriptive Reference Architecture Studio

Status: FINAL for build (draft 2, revised after critic review in section 12). Grounded in `docs/FACTS.md` (1,841 facts, including `## V2 Addendum`, checked 2026-12-08).

Read `docs/REQUIREMENTS.md` for user personas and design principles (P1–P15). This specification redesigns the app into a **Prescriptive Reference Architecture Studio** while keeping every engineering invariant from v1: static no-build ES modules, zero runtime dependencies, `// @ts-check` with `tsc --strict`, `node --test`, `tools/verify-sources.mjs`, `tools/check-copy.mjs`, single-screen desktop layout with zero page scroll, light/dark WCAG AA themes, and `Get the commands`.

Product behaviour comes only from `docs/FACTS.md`. Any guidance not stated in Google Cloud documentation (such as blueprint RPO/RTO targets or prototype deferral thresholds) is backed by a `c-*` convention id in `js/conventions.js` and explicitly labelled **"Not in the documentation"** (or **"Architecture blueprint target, not a Google Cloud SLA"**). All UI strings obey the copy rules (no em-dashes, plain English first, acronyms expanded in the same card or listed in `EXPANSIONS`).

---

## 1. What changes in v2 (and why)

| Area | v1 | v2 (Prescriptive Reference Architecture Studio) |
|---|---|---|
| Core output | 9 services marked `needed` / `optional` / `notNeeded` / `unavailable` | **8 architectural pillars**, each with a prescriptive verdict (**Recommended: \<#1\>** or **Defer until \<trigger\>**) and **ranked #1 Best Fit / #2 Runner-up / #3 Fallback** options. Zero `"optional"` labels. |
| Non-ADK & non-Google stacks | Marked GEAP features unavailable or warned | Automatically promotes verified GCP & self-managed alternatives (`Secret Manager`, `Direct Model Armor API`, `Custom SA / WIF`, `Cloud Run + ALB + Cloud Armor + SWP`, `GKE + WIF + SWP`, `Apigee AI Gateway`, `OTLP -> Cloud Trace`, `client.evals`) and explains **why**. |
| Deep reasoning | 1-sentence reason + limits block | Structured **Why / When / When Not** per pillar: *What it provides*, *When to use it*, *When NOT to use it & why* (exact doc limits/stages), and *Ranked #1/#2/#3 alternatives*. |
| Criticality & HA/DR | `env = trying \| production` only | **Agent Criticality** (`Tier 3: Prototype`, `Tier 2: Business`, `Tier 1: Mission-Critical`) right in the lead sentence, driving **Blueprint RPO/RTO targets**, **HA/DR topology** (single-zone vs regional HA vs multi-region DR), **verified GCP SLAs**, and real multi-region/CMEK traps. |
| What-If analysis | Not in v1 | Built-in **Pin Baseline / What-If Compare** mode with **6 1-click What-If triggers** and a live **Compare** inspector tab. |
| Center diagram | CSS-grid boxes of 9 services | Live, layered **Reference Architecture SVG** (`viewBox="0 0 960 500"` desktop; `520×880` mobile) showing Callers → Edge Ingress → Compute & HA/DR Topology → Control Plane → Models/Tools/Data → Observe & Evaluate rail, plus embedded spec footer. |
| Walk-away artifact | Commands & Markdown checklist only | **Download SVG**, **Download PNG** (2x client-side canvas), **Download Architecture Brief (.md)**, plus **Get the commands**. |

---

## 2. The 8 Architectural Pillars & Option Catalog

In code, the 8 pillars are `PillarId`:
`'deploy' | 'identity' | 'gateway' | 'guardrails' | 'tools' | 'catalog' | 'observe' | 'resilience'`.

Every pillar yields:
1. **`verdict`**: `'recommended'` (`Recommended: <#1 name>`) or `'defer'` (`Defer until <trigger>`). Even when deferred, the engine populates `#1 / #2 / #3` options so the architect sees what to adopt when crossing that trigger.
2. **Ranked options (`options: PillarOption[]`)**: 2 or 3 concrete options (`rank: 1 | 2 | 3`) ordered by suitability for the active inputs.
3. **Selection**:
   - Six pillars (`identity`, `gateway`, `guardrails`, `tools`, `catalog`, `observe`) have an explicit `ov_<pillar>` override (`'auto' | 'opt1' | 'opt2' | 'opt3' | 'defer'`).
   - **`deploy` and `resilience` have NO `ov_*` override** (avoiding split-brain with `host` and `multiRegion`). Their Explain cards still display all `#1 / #2 / #3` options with trade-offs; clicking `"Switch to this option"` on `#2`/`#3` patches `host` (`runtime`/`cloudrun`/`gke`/`other`) or `multiRegion` (`single`/`multi`) directly via `fixes`/`actions.change`.
4. **Why / When / When Not (`guide`)**:
   - `provides`: What the chosen option gives you (fact-backed).
   - `whenToUse`: Conditions where it is the best architectural fit.
   - `whenNotToUse`: Documented blockers, launch stage caveats, regional/framework exclusions, and operational traps (fact-backed).

### 2.1 Complete Option Catalog (every option grounded in `FACTS.md`)

| Pillar | Option ID | Name (Plain + Product) | When Best Fit (#1) | Key Facts |
|---|---|---|---|---|
| `deploy` | `deploy-runtime` | Managed Agent Runtime (Agent Runtime) | `host = runtime` | `rt-managed`, `rt-fw-adk-full`, `ha-rt-multiregion-endpoints` |
| `deploy` | `deploy-cloudrun` | Serverless Containers (Cloud Run; multi-region when `multiRegion = multi`) | `host = cloudrun` | `ha-run-sla`, `ha-run-multiregion-purpose`, `ha-run-multiregion-cmd`, `ha-alb-serverless-neg` |
| `deploy` | `deploy-gke` | Managed Kubernetes (GKE Regional / Autopilot; Multi-cluster Gateway when `multi`) | `host = gke` | `ha-gke-sla`, `ha-gke-regional-ha`, `ha-gke-mc-gateway` |
| `deploy` | `deploy-external` | External / Self-Managed Compute (AWS / Azure / On-Premises) | `host = other` | `gwh-xc-limited`, `id-outside-gcp`, `alt-id-wif-external` |
| `identity` | `id-agent-identity` | Per-Agent Identity + Auth Manager (`Agent Identity` + `Auth Manager`) | `host = runtime` & `framework = adk` & (`creds = none` or `allowPreview = true`) | `id-own-id`, `id-least-access`, `id-ga`, `am-what`, `am-adk-version` |
| `identity` | `id-agent-identity-secret` | Per-Agent Identity (GA) + Secret Manager (GA) | `host = runtime` & `creds != none` & (`framework != adk` or `allowPreview = false`) | `id-own-id`, `id-ga`, `alt-sec-secret-manager`, `rt-cmd-opt-secret-env`, `am-adk-version` |
| `identity` | `id-custom-sa-secret` | Dedicated Service Account + Secret Manager | `host = cloudrun` (or Runtime fallback if Agent Identity unavailable in region w/ `allowPreview=false`) | `alt-id-run-service-identity`, `alt-id-run-avoid-default-sa`, `rt-id-custom-sa`, `alt-sec-secret-manager` |
| `identity` | `id-gke-wif` | GKE Workload Identity Federation + Secret Manager | `host = gke` | `alt-id-gke-wif`, `alt-sec-secret-manager`, `id-gke-annotation` |
| `identity` | `id-external-wif` | External Workload Identity Federation (OIDC/AWS/Azure) | `host = other` | `alt-id-wif-external`, `id-cross-cloud`, `alt-sec-secret-manager` |
| `gateway` | `gw-managed` | Managed Agent Gateway (Egress + optional Ingress) | `host = runtime`, region not in `loc-gateway-excluded` | `gw-door`, `gw-ga`, `gw-egress-default-deny`, `uap-status-egress-ga` |
| `gateway` | `gw-apigee-extproc` | Agent Gateway + Apigee Extension Processor (Egress) | Need REST-to-MCP, per-tool quotas, or cross-provider routing behind Agent Gateway (`runtime`, not excluded region) | `alt-gw-apigee-when`, `alt-gw-apigee-extproc`, `alt-gw-apigee-token-quota` |
| `gateway` | `gw-alb-armor-swp` | Ingress: Global External ALB + Cloud Armor; Egress: Secure Web Proxy (+ optional Cloud NAT / NGFW) | `host = cloudrun` or `gke` (GA path, >=99.99% SLAs) | `ha-alb-serverless-neg`, `alt-gw-cloud-armor`, `alt-gw-swp-egress`, `ha-lb-sla`, `ha-armor-sla`, `ha-swp-sla`, `alt-gw-cloud-nat`, `alt-gw-cloud-ngfw` |
| `gateway` | `gw-apigee-standalone` | Apigee AI / API Gateway (Boundary / Hybrid) | `host = other` (or `runtime` when region in `loc-gateway-excluded` needs gateway governance); note `>=99.99%` SLA requires 2+ regions w/ dual/multi/global KMS (`>=99.9%` 1 region, `>=99%` Standard) | `alt-gw-apigee-frontend-or-alb`, `alt-gw-apigee-token-quota`, `ha-apigee-sla` |
| `gateway` | `gw-xc-agent-gateway` | Cross-Cloud Agent Gateway (Kubernetes only, Limited Preview) | Ranked #2 on `host = other` when `allowPreview = true` | `gwh-xc-limited`, `gwh-xc-you-run`, `gwh-xc-outbound` |
| `gateway` | `gw-direct-boundary` | Direct WIF + IAM + Direct Model Armor API (No Proxy Gateway) | Ranked #3 on `host = other` (or #2 fallback in excluded Runtime regions) | `alt-id-wif-external`, `alt-arm-direct-sanitize-prompt` |
| `guardrails` | `guard-gw-armor` | Model Armor on Agent Gateway (GA) | `gw-managed` active & `screenable.any` & `region` in `arm-regions` (and `enableGovernance = false`) | `arm-screens`, `arm-gw-ga`, `arm-same-region` |
| `guardrails` | `guard-gw-armor-sgp` | Model Armor + Semantic Governance (Preview) | Explicit opt-in (`enableGovernance = true`) & `gw-managed` active & `region` in `gov-regions` & `allowPreview` | `gov-every-action`, `gov-preview`, `gov-no-streaming`, `gov-grpc-startup` |
| `guardrails` | `guard-direct-armor` | Direct Model Armor REST / SDK API (`sanitizeUserPrompt`/`Response`) | `gw-managed` not active, or `!screenable.any`, and `region` in `arm-regions` (note: in multi-region mode, call each active region's endpoint) | `alt-arm-direct-sanitize-prompt`, `alt-arm-direct-sanitize-response`, `alt-arm-direct-streaming`, `arm-direct-fail-open` |
| `guardrails` | `guard-apigee-armor` | Apigee `SanitizeUserPrompt` / `SanitizeModelResponse` + `LLMTokenQuota` | Apigee gateway selected (`gw-apigee-standalone` or `gw-apigee-extproc`) | `alt-gw-apigee-sanitize-prompt`, `alt-gw-apigee-sanitize-response`, `alt-gw-apigee-token-quota` |
| `tools` | `tools-governed-mcp` | Governed MCP / A2A via Egress Gateway + Registry (+ Auth Manager for ADK) | `gw-managed` active & (`mcpServers > 0` or `otherAgents > 0`) | `mcp-purpose`, `reg-gateway-checks`, `reg-binding-auth`, `gw-outbound-checks` |
| `tools` | `tools-direct-secret` | Direct MCP / A2A + Secret Manager / WIF (+ SWP egress) | `gw-managed` not active (Cloud Run / GKE / External) or non-ADK credentialed tools | `alt-sec-secret-manager`, `alt-gw-swp-egress`, `a2a-purpose`, `rt-cmd-opt-secret-env` |
| `tools` | `tools-apigee-mcp` | Apigee REST-to-MCP Translation + API Hub | Wrapping existing enterprise REST APIs (`apis > 0`) or enforcing per-tool quotas | `alt-gw-apigee-when`, `alt-cat-apigee-hub-sync-registry` |
| `catalog` | `cat-registry-auto` | Agent Registry (Auto-registered + Manual Destinations) | `host = runtime` | `reg-directory`, `reg-ga`, `reg-auto-runtime`, `reg-endpoints-manual` |
| `catalog` | `cat-registry-manual` | Agent Registry (Manual / Opt-in CLI Registration) | `host = cloudrun`, `gke`, or `other` | `reg-auto-optin`, `reg-manual-when`, `reg-cmd-register-a2a`, `reg-cmd-register-mcp` |
| `catalog` | `cat-apigee-hub` | Apigee API Hub synced to Agent Registry | Apigee in use or enterprise API portfolio consolidation | `alt-cat-apigee-api-hub`, `alt-cat-apigee-hub-sync-registry` |
| `observe` | `obs-adk-eval` | ADK Built-in OTel + Agent Observability + Agent Evaluation | `host = runtime` & `framework = adk` | `obs-default-on-tracing`, `obs-ga`, `obs-names-both`, `eval-cmd-evaluate` |
| `observe` | `obs-otlp-eval` | OTLP Telemetry API (`telemetry.googleapis.com`) + GenAI `client.evals` | Non-ADK (`langgraph`, `langchain`, `crewai`, `custom`, etc.) or Cloud Run / GKE / External | `alt-obs-otlp-endpoint`, `alt-obs-otlp-url`, `alt-obs-frameworks-otel`, `alt-obs-langgraph-otel`, `alt-eval-genai-client` |
| `observe` | `obs-self-otel` | Self-Managed OpenTelemetry Collector -> Cloud Trace & Logging | External Kubernetes / hybrid preferring collector batching | `obs-needs-setup`, `obs-custom-otel`, `obs-cross-cloud-limited-preview` |
| `resilience` | `res-multi-region` | Multi-Region Active-Active / Failover DR + Strict Compliance | `multiRegion` resolved to `multi` (`tier1` default or user-selected `multi`) | `ha-run-multiregion-purpose`, `ha-run-failover-health`, `ha-gke-mc-gateway`, `ha-rt-multiregion-endpoints`, `cmek-no-multiregion-runtime`, `c-blueprint-rpo-rto` |
| `resilience` | `res-regional-ha` | Single-Region Multi-Zone HA + Automated Telemetry | `multiRegion` resolved to `single` & `criticality = tier2` (or `tier1` forced `single`) | `ha-gke-regional-ha`, `rt-cmek-at-create`, `vpcsc-runtime-before-deploy`, `c-blueprint-rpo-rto` |
| `resilience` | `res-single-dev` | Single-Region Best-Effort (Prototype / Dev) | `criticality = tier3` & `multiRegion` resolved to `single` | `c-blueprint-rpo-rto`, `c-trying` |

*Notes on `resilience`*:
- Every `resilience` option carries **Verified GCP SLA** (`"99.95% Cloud Run"`, `"99.95% GKE regional control plane"`, or `"No published SLA for Agent Runtime or Agent Gateway"` `ha-vertex-sla-covered`) alongside **Blueprint RPO/RTO Targets** (`"Blueprint target: RPO <= 5 min, RTO <= 5 min (not a Google Cloud SLA)"` `c-blueprint-rpo-rto`).
- `c-rt-no-dr-docs` flags when `host = runtime` and `criticality = tier1`: `"Agent Runtime, Sessions, Memory Bank, and Agent Gateway have no documented RPO/RTO, active-active multi-region failover, or backup/restore APIs."`

---

## 3. Screen Layout & Visual Design (Single-Screen Studio)

Zero page scroll on desktop at `1280×720` and `1440×900`, internal scroll inside inspector/drawer only, responsive mobile switcher at `<= 860px`.

```
+---------------------------------------------------------------------------------------------------+
| bar: brand + subtitle    [Presets v] [What-If v]         undo redo | Check | Share v | theme | ?  |
+---------------------------------------------------------------------------------------------------+
| LEAD (one compact band: sentence left, architectural posture + actions right)                      |
|  A [Tier 2 (business)] [ADK] agent on [Agent Runtime], used by [people through our app], reaches  |
|  [2 tool servers and Google Cloud data] and handles [internal] data. It [only reads].             |
|                                                                                                   |
|  6 recommended · 2 deferred · Blueprint RPO 1h / RTO 15m (non-SLA)                                |
|  No problems · 1 note · No published SLA (Runtime/Gateway)  [All inputs] [Commands] [Download v]  |
+---------------------------------------------------------------------------------------------------+
| [inputs drawer:   | STAGE: Live Reference Architecture SVG (960x500) | INSPECTOR                  |
|  closed by        | header: Layer legend · [Follow a request]        | Plan Explain Compare       |
|  default; can     |                                                  | Checks Setup               |
|  dock here]       | +--- CALLERS & EDGE ---+--- COMPUTE & HA/DR ---+ |                            |
|                   | | App / GE / Agents    | Region A (+ Region B)| | 8 Pillars (Recommended /   |
|                   | | Ingress ALB/Armor/GW | Host + Identity/Vault | | Defer) or selected Explain |
|                   | +----------------------+-----------------------+ | (#1/#2/#3, Why/When/Not)   |
|                   | | Egress GW/SWP/Apigee + Guardrails + Catalog  | |                            |
|                   | |   -> Models / MCP / A2A / APIs / GCP Data    | |                            |
|                   | +----------------------------------------------+ |                            |
|                   | | Observe & Evaluate Rail (OTLP / Trace / Evals)| |                            |
|                   | | Spec Footer: Stack · Criticality · RPO/RTO   | |                            |
|                   | +----------------------------------------------+ |                            |
|                   | caption (walk-through or hovered pillar summary) |                            |
+---------------------------------------------------------------------------------------------------+
| foot: credits · "Checked against Google Cloud documentation on 2026-12-08" · Not affiliated       |
+---------------------------------------------------------------------------------------------------+
```

### 3.1 Desktop Height Budget (`1280×720`)
- Bar: `48px` (below `1600px` wide, Starter Presets and What-If collapse into two compact bar menu buttons `[Presets]` and `[What-If]` so the bar never overflows).
- Lead: `<= 136px` (two-column grid: 7-blank sentence left, posture + `[All inputs]` / `[Pin Baseline]` / `[Get the commands]` / `[Download v]` right).
- Foot: `28px`.
- Work row: `>= 508px` (`stage` SVG uses `viewBox="0 0 960 500"` with `preserveAspectRatio="xMidYMid meet"` so it scales cleanly inside `calc(100% - 88px)` with **zero vertical or horizontal scrollbars** at `1280×720` and `1440×900`, undocked and docked!).
- Inspector width: `380px` (`316px` when drawer is docked at `<= 1520px`, with drawer at `276px`).
- Note: Drop any separate `Zoom` control from the stage header; `Follow a request` + layer legend sit cleanly in the `40px` stage header.

### 3.2 Mobile (`<= 860px`)
- 3-pane switcher (`Diagram`, `Details`, `All inputs`).
- On `<= 860px`, `stage.js` switches the SVG `viewBox` to a vertical portrait layout (`0 0 520 880`) so nodes stack cleanly in one readable column with `>= 13px` text and zero horizontal scroll.

---

## 4. Inputs & Lead Sentence

### 4.1 The Lead Sentence (7 Blanks)
```
A [criticality] [framework] agent on [host], used by [callers], reaches [destinations] and handles [sensitivity] data. It [actions].
```

- **`criticality`** (new blank #1, replaces v1 `env`):
  - `tier3`: `Tier 3 (prototype)`
  - `tier2`: `Tier 2 (business-operational)` (default)
  - `tier1`: `Tier 1 (mission-critical)`
- **`framework`** (expanded):
  - `adk` (`Google's agent kit (ADK)`), `langgraph` (`LangGraph`), `langchain` (`LangChain`), `crewai` (`CrewAI`), `llamaindex` (`LlamaIndex`), `ag2` (`AG2`), `custom` (`custom code`).
- **`host`** (`host`, `region`, and `multiRegion` inside its popover):
  - `runtime` (`Agent Runtime`), `cloudrun` (`Cloud Run`), `gke` (`GKE`), `other` (`outside Google Cloud`). When `multiRegion` resolves to `multi` on Cloud Run/GKE, displays `"Cloud Run (multi-region)"` / `"GKE (multi-cluster)"`.
- **`actions`** (`actions`, `untrusted`, `enableGovernance` inside its popover):
  - `read` (`only reads`), `write` (`can change things`), plus `untrusted` (`and reads outside content`).

### 4.2 Input Schema (`js/fields.js`)
Changes from v1:
- Replaced `env` (`e`) with `criticality` (code `ct`, default `'tier2'`).
- Added `multiRegion` (code `mr`, choice `'auto' | 'single' | 'multi'`, default `'auto'`). `auto` resolves to `'multi'` when `criticality === 'tier1'`, else `'single'`.
- Added `'crewai'` to `framework` choices (`fw`).
- Added `enableGovernance` (code `sg`, boolean, default `false`) for explicit Semantic Governance Preview opt-in.
- Replaced the 8/9 v1 `ov_<part>` keys (`o.<part>`) with **6 pillar overrides** (`p.<pillar>`): `ov_identity`, `ov_gateway`, `ov_guardrails`, `ov_tools`, `ov_catalog`, `ov_observe` (`'auto' | 'opt1' | 'opt2' | 'opt3' | 'defer'`). `deploy` and `resilience` have no override (Explain switches `host` / `multiRegion` directly).
- Kept `creds` code `cr`, `have` (`hv` for project-level setup skipDone), and all Reaches / Risk / Compliance / Names inputs unchanged.

**v1 Hash Compatibility (`store.js` `decodeInputs`)**:
- Legacy `#e=trying` maps to `criticality: 'tier3'`; `#e=production` maps to `criticality: 'tier2'`.
- Legacy `#o.<part>` keys are ignored silently without error (same as any unknown hash key, A14).

### 4.3 Starter Presets & 1-Click What-If Triggers (`js/examples.js`)
- **Starter Presets (`EXAMPLES`)**: 3 presets setting the same 11 workload keys + `criticality`:
  1. `Prototype in notebook` (`tier3`, `app`, 0 MCP, 0 agents, 0 APIs, `googleData: true`, `creds: none`, `privateDest: false`, `sensitivity: public`, `actions: read`, `untrusted: false`)
  2. `Customer-facing agent` (`tier2`, `app`, 3 MCP, 0 agents, 1 API, `googleData: true`, `creds: user`, `privateDest: false`, `sensitivity: personal`, `actions: write`, `untrusted: true`)
  3. `Tier 1 multi-agent system` (`tier1`, `agents`, 1 MCP, 2 agents, 0 APIs, `googleData: false`, `creds: own`, `privateDest: false`, `sensitivity: regulated`, `actions: write`, `untrusted: false`)
- **What-If Triggers (`WHAT_IF_PRESETS`)** (shown in Compare tab and toolbar `[What-If]` menu):
  1. `Switch to LangGraph` (`{ framework: 'langgraph' }`)
  2. `Move to Cloud Run` (`{ host: 'cloudrun' }`)
  3. `Move to GKE` (`{ host: 'gke' }`)
  4. `Run outside GCP` (`{ host: 'other' }`)
  5. `Upgrade to Tier 1` (`{ criticality: 'tier1' }`)
  6. `GA-only (no Preview)` (`{ allowPreview: false }`)
- **Baseline lifecycle (`app.js`)**:
  - Clicking a What-If trigger pins `timeline.current` as `baseline` **only if no baseline is currently pinned** (repeated What-If clicks keep the original pinned baseline so the user can compound or explore changes), applies the patch via `actions.change`, and opens the `Compare` tab.
  - `Restore Baseline` pushes the baseline inputs onto `History` as one labelled undoable step (`"Restore baseline"`) and unpins the baseline (or keeps pinned; unpinning returns cleanly to single-plan view, with Undo bringing the What-If state back).

---

## 5. Pure Engine Rules (`js/engine.js` & `js/pillars.js`)

`plan(inputs)` in `js/engine.js` computes Layer A (low-level GEAP capability/region/framework matrix) and then invokes `recommendPillars(inputs, lowLevel)` in `js/pillars.js` for Layer B (8 prescriptive pillars + resilience profile).

### 5.1 Prescriptive Pillar Rules (`P-*`)

1. **`deploy` (`P-DEP`)**:
   - `#1` matches `host`: `deploy-runtime` / `deploy-cloudrun` / `deploy-gke` / `deploy-external`.
   - `#2` & `#3`: Always rank the top GCP alternatives for the user's constraints (e.g., on `runtime` + `tier1`/`multiRegion`, `#2` is `deploy-cloudrun` because Cloud Run offers `99.95%` SLA `ha-run-sla` and multi-region failover `ha-run-failover-health`; on `cloudrun`/`gke`, `#2` is the other serverless/K8s host and `#3` is `deploy-runtime`). Clicking `#2`/`#3` in Explain switches `host`.

2. **`resilience` (`P-RES`)**:
   - `effectiveMulti = (multiRegion === 'multi') || (multiRegion === 'auto' && criticality === 'tier1')`.
   - `tier3` & `!effectiveMulti`: `#1 res-single-dev` (`RPO 24h / RTO 4h`).
   - `tier2` & `!effectiveMulti`: `#1 res-regional-ha` (`RPO 1h / RTO 15m`).
   - `effectiveMulti`: `#1 res-multi-region` (`RPO <= 5 min / RTO <= 5 min`).
   - Every option explicitly separates **`blueprintNote`** (`"Architecture blueprint target, not a Google Cloud SLA"`, `c-blueprint-rpo-rto`) from **`verifiedSla`**:
     - `runtime`: `"No published SLA for Agent Runtime or Agent Gateway"` (`ha-vertex-sla-covered`), `"No documented active-active failover or backup/restore"` (`c-rt-no-dr-docs`).
     - `cloudrun`: `"99.95% Cloud Run SLA; >=99.99% Global External ALB"` (`ha-run-sla`, `ha-lb-sla`).
     - `gke`: `"99.95% GKE Regional/Autopilot control plane SLA; >=99.99% Multi-cluster Gateway"` (`ha-gke-sla`, `ha-lb-sla`, `ha-gke-mc-gateway`).
     - `other`: `"Customer-managed compute; Apigee boundary >=99.99% in 2+ regions with multi-region KMS"` (`ha-apigee-sla`).

3. **`identity` (`P-ID`)**:
   - `host = runtime`:
     - If `region` in `id-regions` Preview list (`europe-west6`, `europe-west8`, `us-west8`) and `!allowPreview`: Agent Identity is Preview in this region -> `#1 id-custom-sa-secret` (`rt-id-custom-sa`, `alt-sec-secret-manager`).
     - Else if `framework === 'adk'` and (`creds === 'none'` or `allowPreview`): **`#1 id-agent-identity`** (GA `Agent Identity` + Preview `Auth Manager` if `creds != none`), `#2 id-agent-identity-secret`, `#3 id-custom-sa-secret`.
     - Else (`framework !== 'adk'` with `creds !== 'none'`, OR `!allowPreview` with `creds !== 'none'`): **`#1 id-agent-identity-secret`** (keeps GA `Agent Identity` `id-ga` required by `Agent Gateway` `gw-needs-identity`, and promotes GA `Secret Manager` `alt-sec-secret-manager` for external credentials because `Auth Manager` requires ADK `>= 1.29.0` `am-adk-version` and is Preview `am-status-preview`!), `#2 id-custom-sa-secret`.
   - `host = cloudrun`: **`#1 id-custom-sa-secret`** (`alt-id-run-service-identity`, warns against default Compute SA `alt-id-run-avoid-default-sa`, + `alt-sec-secret-manager` 99.95% `ha-secret-sla`), `#2` Agent Identity (`id-cloud-run-flag`, stage unstated).
   - `host = gke`: **`#1 id-gke-wif`** (`alt-id-gke-wif` + `alt-sec-secret-manager`), `#2` Agent Identity pod annotation (`id-gke-annotation`, stage unstated).
   - `host = other`: **`#1 id-external-wif`** (`alt-id-wif-external` for AWS/Azure/OIDC/SAML + Secret Manager), `#2` Cross-cloud Agent Identity via WIF (`id-cross-cloud`, Limited Preview).

4. **`gateway` (`P-GW`)**:
   - **Verdict**: `'defer'` when `criticality === 'tier3'` and `destinations === 0` and `sensitivity` is `public` or `internal` and `!untrusted` (`c-defer-tier3`); trigger `"Defer until moving beyond Tier 3 prototype, calling external destinations, or handling personal/regulated data"`. Otherwise `'recommended'`.
   - **`host = runtime`**:
     - If `region` NOT in `loc-gateway-excluded` (`asia-east2`, `asia-northeast3`, `asia-southeast2`) and `identity` available: **`#1 gw-managed`** (`gw-ga`, egress default-deny `gw-egress-default-deny`; ingress added when `screenable.in` & `guardrails` active), **`#2 gw-apigee-extproc`** (same-region `AGENT_TO_ANYWHERE` ext-proc `alt-gw-apigee-extproc`), **`#3 gw-alb-armor-swp`** / SWP egress (`alt-gw-swp-egress`).
     - If `region` IS in `loc-gateway-excluded`: `gw-managed` and `gw-apigee-extproc` have `available: false` (`loc-gateway-excluded`); **`#1 gw-apigee-standalone`** (boundary API gateway `alt-gw-apigee-frontend-or-alb`), **`#2 gw-direct-boundary`** (direct IAM + Direct Model Armor API), plus check `gateway-region-excluded` with 1-click `"Move to <fallbackRegion>"`.
   - **`host = cloudrun` or `gke`**:
     - **`#1 gw-alb-armor-swp`** (Ingress: Global External ALB + Cloud Armor >=99.99%; Egress: Secure Web Proxy 99.99% `ha-alb-serverless-neg`, `alt-gw-cloud-armor`, `alt-gw-swp-egress`, `ha-lb-sla`, `ha-armor-sla`, `ha-swp-sla`; plus optional Cloud NAT/NGFW `alt-gw-cloud-nat`, `alt-gw-cloud-ngfw`), **`#2 gw-apigee-standalone`**, **`#3 gw-managed`** (note: Limited Preview on Cloud Run `gwh-run-egress-limited`, Preview on GKE `gwh-gke-preview`, `us-central1`/`europe-west1` only `gwh-run-regions`/`gwh-gke-regions`).
   - **`host = other`**:
     - **`#1 gw-apigee-standalone`** (Apigee AI/API Gateway at GCP boundary or Apigee Hybrid `alt-gw-apigee-frontend-or-alb`, `alt-gw-apigee-sanitize-prompt`, `ha-apigee-sla` >=99.99% in 2+ regions w/ dual/multi/global KMS; NO Cloud NAT/NGFW since those are GCP VPC resources), **`#2 gw-xc-agent-gateway`** (K8s only, Limited Preview `gwh-xc-limited`), **`#3 gw-direct-boundary`**.

5. **`guardrails` (`P-GUARD`)**:
   - **Verdict**: `'defer'` when `criticality === 'tier3'` and `sensitivity` is `public`/`internal` and `!untrusted` and `!enableGovernance` (`c-defer-tier3`). Otherwise `'recommended'`.
   - **Region check**: Both `guard-gw-armor` and `guard-direct-armor` require `region` in `arm-regions` (`arm-same-region`, `alt-arm-direct-sanitize-prompt`). If `region` is outside `arm-regions` (e.g., `europe-west8`, `me-west1`), both are marked `available: false` and check `armor-region-unavailable` offers `"Move to <fallbackRegion>"`.
   - When `gw-managed` is active (`gateway` selected `#1`) AND `screenable.any` is true (note: for `ADK` on `Agent Runtime`, `screenable.in` is `true` even when `model = google` and `mcpServers = 0`!):
     - If `enableGovernance` is `true` (explicit user opt-in) and `allowPreview` and `region` in `gov-regions`: **`#1 guard-gw-armor-sgp`**, `#2 guard-gw-armor`, `#3 guard-direct-armor`.
     - Else: **`#1 guard-gw-armor`** (GA), `#2 guard-direct-armor`, `#3 guard-gw-armor-sgp` (Preview; never auto-enabled from `actions = write`!).
     - Whenever `model = google` with `guard-gw-armor`, `model-not-screened` warns that Gemini `generateContent` is not screened at the gateway (`arm-egress-llm-openai`) and points to `Direct Model Armor API` (`arm-direct-generatecontent`, fail-open `arm-direct-fail-open`).
   - When `gw-managed` is NOT active OR `!screenable.any`:
     - If Apigee is active (`gw-apigee-standalone` or `gw-apigee-extproc`): **`#1 guard-apigee-armor`** (`alt-gw-apigee-sanitize-prompt`, `alt-gw-apigee-sanitize-response`, `alt-gw-apigee-token-quota`), `#2 guard-direct-armor`.
     - Else: **`#1 guard-direct-armor`** (`alt-arm-direct-sanitize-prompt`, `alt-arm-direct-sanitize-response`, `alt-arm-direct-streaming`), `#2 guard-apigee-armor`.

6. **`tools` (`P-TOOLS`)**:
   - **Verdict**: `'defer'` when `mcpServers === 0 && otherAgents === 0 && apis === 0` (`c-defer-no-tools`, trigger `"Defer until the agent calls MCP tool servers, other agents, or outside APIs"`), while still populating `#1 / #2 / #3`. Otherwise `'recommended'`.
   - `#1 tools-governed-mcp` when `gw-managed` active & (`mcpServers > 0` or `otherAgents > 0`); `#1 tools-apigee-mcp` when `gw-apigee-standalone` or `gw-apigee-extproc` active & `apis > 0`; else `#1 tools-direct-secret`.

7. **`catalog` (`P-CAT`)**:
   - **Verdict**: `'defer'` when `criticality === 'tier3'` and `destinations === 0` (`c-defer-tier3`). Otherwise `'recommended'`.
   - `#1 cat-registry-auto` on `runtime`; `#1 cat-registry-manual` on `cloudrun`/`gke`/`other`; `#2 cat-apigee-hub` (promoted to `#1` if Apigee gateway selected & `apis > 0`).

8. **`observe` (`P-OBS`)**:
   - **Verdict**: Always `'recommended'` (`obs-visibility`, `obs-ga`).
   - `#1 obs-adk-eval` for `host = runtime` & `framework = adk`; `#1 obs-otlp-eval` (`alt-obs-otlp-endpoint`, `alt-obs-otlp-url`, `alt-eval-genai-client`) for all non-ADK frameworks (`langgraph`, `langchain`, `crewai`, `llamaindex`, `ag2`, `custom`) and non-Runtime hosts; `#2 obs-self-otel`.

### 5.2 Mapping Selected Pillars to Low-Level Components & Checks
`plan(inputs)` derives low-level `PartId` active flags from the selected pillar options so `steps.js`, `export.js`, and `checks.js` stay 100% consistent:
- `gw-managed` -> `gatewayOut: true`, `access: true`, `gatewayIn: screenable.in && armor active`.
- `gw-apigee-extproc` -> `gatewayOut: true`, `access: true`, `apigeeExtProc: true`.
- `gw-alb-armor-swp` / `gw-apigee-standalone` / `gw-direct-boundary` / `defer` -> GEAP `gatewayOut: false`, `gatewayIn: false`, `access: false`.
- `id-agent-identity` -> `identity: true`, `auth: creds !== 'none' && framework === 'adk' && allowPreview`.
- `id-agent-identity-secret` -> `identity: true`, `auth: false` (Secret Manager used).
- `id-custom-sa-secret` / `id-gke-wif` / `id-external-wif` -> `identity: false`, `auth: false`.
- `guard-gw-armor` -> `armor: true`, `governance: false`.
- `guard-gw-armor-sgp` -> `armor: true`, `governance: true`.
- `guard-direct-armor` / `guard-apigee-armor` / `defer` -> GEAP `armor: false`, `governance: false`.
- `cat-registry-auto` / `cat-registry-manual` -> `registry: true` (when not deferred).

### 5.3 Request Path (`flow: Hop[]`) for SVG Walk-Through
All hops use `SvgNodeId` (`'caller' | 'gateway' | 'deploy' | 'identity' | 'guardrails' | 'tools' | 'catalog' | 'observe' | 'resilience' | 'dest:model' | 'dest:mcp' | 'dest:agent' | 'dest:api' | 'dest:google'`) so `engine.js` and `stage.js` agree on `"Follow a request"`:
- Hop 1 (`sign-in`): `['caller']`
- Hop 2 (`in-door`): `['caller', 'gateway']`
- Hop 3 (`in-screen`): `['gateway', 'guardrails']`
- Hop 4 (`run`): `['deploy', 'resilience']`
- Hop 5 (`model-ask`): `['deploy', 'gateway', 'dest:model']`
- Hop 6 (`gov-check`): `['dest:model', 'guardrails']`
- Hop 7 (`as-itself`): `['deploy', 'identity']`
- Hop 8 (`credential`): `['identity', 'tools']`
- Hop 9 (`out-check`): `['gateway', 'catalog']`
- Hop 10 (`out-screen`): `['guardrails', 'tools']`
- Hop 11 (`answer`): active destination nodes (`'dest:mcp'`, `'dest:agent'`, `'dest:api'`, `'dest:google'`)
- Hop 12 (`reply-screen`): `['guardrails', 'caller']`
- Hop 13 (`record`): `['observe']`

---

## 6. Live Reference Architecture SVG & Downloads (`js/stage.js` & `js/diagram-export.js`)

### 6.1 SVG Diagram Rules (`js/stage.js`)
- Pure SVG primitives only (`<svg>`, `<g>`, `<rect>`, `<path>`, `<line>`, `<text>`, `<tspan>`, `<marker>`). **`<foreignObject>` is strictly forbidden** so client-side canvas rasterization never taints (`SecurityError`).
- **Standard Google Cloud Architecture Center thematics**:
  - `Google Cloud` outer boundary (`#1A73E8` header badge, light cool tint `#F8FAFD` / dark slate `#111620`), nested `Project / Region` zone containers, and distinct neutral `External / Outside Google Cloud` zone when `host = other` or external callers/APIs are active.
  - Crisp elevated GCP product cards (`rx="6"`) with a left 4px color-coded accent bar, minimalist vector product icon glyph, and product title + concise 2-line SLA/status labels with zero ugly truncation. Never draw a red-hatched `"Unavailable"` `"HA and DR"` box: HA/DR is represented directly by the topology.
  - Orthogonal 90-degree rectilinear connectors (`M ... L ...`) with `<marker>` arrowheads, numbered request-flow badges (`1`, `2`, `3`...), and concise protocol/trust-boundary wire pills (`HTTPS / SSE`, `SPIFFE / IAM`, `MCP / A2A`, `OTLP`, `Failover`).
  - **Animated live request-path arrows**: directional CSS `@keyframes` (`stroke-dasharray` + `stroke-dashoffset` flow, intensified on active `"Follow a request"` hops), disabled under `@media (prefers-reduced-motion: reduce)` (`animation: none`).
- Desktop `viewBox` scales dynamically (`960×500` single-region; expanded multi-region `viewBox` when `multiRegionActive === true`); mobile (`<= 860px`) `viewBox="0 0 336 <height>"` stacked portrait layout with `>= 12.5px` labels/titles.
- Every pillar box (`deploy`, `identity`, `gateway`, `guardrails`, `tools`, `catalog`, `observe`), destination node (`dest:*`), and the Global Edge / Topology failover tier (`resilience`) is a keyboard-focusable `<g role="button" tabindex="0" data-node="<id>">` with `aria-label`, `aria-pressed`, click/Enter to open Explain, hover highlight, and active/deferred visual state (`solid` fill vs `dashed` defer).
- **Dynamic Multi-Region HA/DR Topology (`resilience` + `deploy`)**:
  - When `multiRegionActive === false`: draws single-region box `<region>` inside `Google Cloud`, plus `Project / Global Control & Observability` band.
  - When `multiRegionActive === true`: expands dynamically to show:
    1. **Global Edge / Failover Tier** (`data-node="resilience"`, discrete 1-GCP-service-per-box with zero `"or"`/`/` composite labels):
       - Cloud Run: `[Cloud Armor]` → `[Global External ALB]`
       - GKE: `[Cloud Armor]` → `[GKE Multi-Cluster Gateway]`
       - Agent Runtime (`haMode === 'customer-engineered'`): `[Cloud Armor]` → `[Global External ALB]` → `[Apigee (2+ Regions)]` (when Apigee selected) or `[Cloud Run Facade]` (alternatives remain in Explain/Brief)
       - Outside Google Cloud (`host = other`): `[Cloud Armor]` → `[Global External ALB]` → `[Apigee Multi-Region]`
    2. **Two real Region Containers side-by-side**: `Primary Region (<region>)` and `Standby / Active-Passive Region (<secondaryRegion>)`, each with readable service cards (`Runtime / Cloud Run / GKE`, `Regional Agent Gateway`, `Model Armor Template`, `Agent Identity`) linked by a dashed `CI/CD · IaC Policy Sync` wire.
    3. **Global / Multi-Region Services Band** underneath both regions: `Global IAM Unified Access Policy` + `Agent Registry` + (when `haMode === 'customer-engineered'`) `Cloud Spanner (Multi-Region)` (`Compensating DR for regional Sessions`) + `Cloud Trace & Vertex AI Evaluation`.
- **Embedded Architecture Spec Footer (`y=464..496`)**: Displays `Stack · Criticality · Blueprint RPO/RTO (non-SLA) · Verified SLA · Checked 2026-12-08`.

### 6.2 Client-Side Downloads (`js/diagram-export.js`)
1. **Download SVG**: Clones the `<svg>`, ensures `xmlns="http://www.w3.org/2000/svg"`, wraps/adds a crisp presentation-grade executive title bar (`Google Cloud Reference Architecture · <Host> · <Criticality>`) and compact arrow/boundary legend at `1920×1080` (or scaled portrait dimensions if mobile viewBox), computes resolved hex values for every `var(--...)` token via `getComputedStyle(document.documentElement)`, embeds a self-contained `<style>` block with `font-family: system-ui, -apple-system, sans-serif` fallback and freezes arrow animations (`animation: none; stroke-dashoffset: 0`) so exports are crisp and static, serializes via `XMLSerializer`, and downloads `agent-control-plane-architecture.svg`.
2. **Download PNG**: Draws the self-contained SVG blob onto an offscreen `1920×1080` `<canvas>` via `Image` and downloads `canvas.toBlob('image/png')` as `agent-control-plane-architecture.png`.
3. **Download Architecture Brief (.md)**: Triggers download of `buildExports(evaluation, options)` `'brief'` tab (`agent-control-plane-brief.md`), containing Executive Summary, Blueprint RPO/RTO vs Verified SLAs, all 8 pillars (Verdict, #1/#2/#3, Why/When/When-Not, Sources), active Checks, Setup Steps, and Share URL.

---

## 7. Setup Steps & Exports (`js/steps.js` & `js/export.js`)

Preserves all 20 v1 `StepId`s for `gw-managed` / `Agent Runtime` (`apis` through `enforce`), and adds 10 v2 alternative `StepId`s when non-Runtime or alternative pillar options are active:
- `cloudrun-deploy` (uses `ha-run-multiregion-cmd` when `multiRegionActive`, `gwh-cmd-run-deploy` when Cloud Run gateway, `tool: 'none'` for SA setup `alt-id-run-service-identity`)
- `alb-armor-ingress` (`tool: 'none'`, `ha-alb-serverless-neg`, `alt-gw-cloud-armor`, `ha-lb-sla`, `ha-armor-sla`)
- `swp-egress` (`tool: 'none'`, `alt-gw-swp-egress`, `ha-swp-sla`)
- `gke-ha-ingress` (`tool: 'none'`, `ha-gke-regional-ha`, `ha-gke-mc-gateway`, `alt-id-gke-wif`)
- `apigee-gateway` (`tool: 'none'`, `alt-gw-apigee-when`, `alt-gw-apigee-extproc` / `alt-gw-apigee-frontend-or-alb`, `alt-gw-apigee-sanitize-prompt`, `alt-gw-apigee-token-quota`)
- `secret-manager` (`rt-cmd-opt-secret-env` snippet on Runtime, `tool: 'none'` elsewhere; `alt-sec-secret-manager`, `ha-secret-sla`)
- `direct-armor` (REST endpoints `alt-arm-direct-sanitize-prompt`, `alt-arm-direct-sanitize-response`, `arm-cmd-template-create`)
- `otlp-telemetry` (flag `alt-obs-otlp-url` `-Dotel.exporter.otlp.endpoint=https://telemetry.googleapis.com` + `alt-obs-otlp-endpoint`, `alt-obs-langgraph-otel`)
- `genai-eval` (`eval-cmd-run-inference`, `eval-cmd-evaluate`, `alt-eval-genai-client`)
- `wif-external` (`tool: 'none'`, `alt-id-wif-external`)

*Doc-honesty rule*: `FACTS.md` V2 Addendum adds 2 command/flag facts (`ha-run-multiregion-cmd`, `alt-obs-otlp-url`) and 2 REST URLs (`alt-arm-direct-sanitize-prompt`, `alt-arm-direct-sanitize-response`). All other alternative steps use `tool: 'none'` with verified doc links; never invent `gcloud` commands.

---

## 8. Checks (`js/checks.js`)

Preserves applicable v1 checks and adds v2 checks:
- `rt-tier1-sla-gap` (`warn`): `criticality = tier1` and `host = runtime` (`ha-vertex-sla-covered`, `c-rt-no-dr-docs`, `gw-same-region`)
- `cmek-multiregion-conflict` (`error`): `cmek` and `host = runtime` and `multiRegionActive` (`cmek-no-multiregion-runtime`, `rt-cmek-immutable`); fix: `{ multiRegion: 'single' }`
- `gateway-region-excluded` (`warn`): `host = runtime` and `region` in `loc-gateway-excluded`; fix: move to `fallbackRegion`
- `armor-region-unavailable` (`warn`): `region` not in `arm-regions` and (`sensitivity` is `personal`/`regulated` or `untrusted`); fix: move to `fallbackRegion`
- `non-adk-auth-fallback` (`info`): `framework != adk` and `creds != none` and `host = runtime` (`am-adk-version`, `alt-sec-secret-manager`)
- `non-adk-guardrails-fallback` (`info`): `framework != adk` and (`sensitivity` is `personal`/`regulated` or `untrusted`) and `host = runtime` (`arm-ingress-non-adk`, `alt-arm-direct-sanitize-prompt`)
- `cloudrun-default-sa-risk` (`warn`): `host = cloudrun` (`alt-id-run-avoid-default-sa`, `alt-id-run-service-identity`)
- `gateway-preview-host` (`info`): (`cloudrun` / `gke` / `other`) and `selected(gateway) = gw-managed` or `gw-xc-agent-gateway` (`gwh-run-egress-limited`, `gwh-gke-preview`, `gwh-xc-limited`); fix: `{ ov_gateway: 'auto' }`
- `apigee-extproc-egress-only` (`warn`): `selected(gateway) = gw-apigee-extproc` (`alt-gw-apigee-extproc`)
- `direct-armor-fail-open` (`warn`): `selected(guardrails) = guard-direct-armor` and `model = google` (`arm-direct-fail-open`, `alt-arm-direct-sanitize-prompt`)
- `no-action-rules` (`info`): `actions = write` and `!enableGovernance`; fix: `{ enableGovernance: true }` (when on Runtime in `gov-regions` with `allowPreview`)

---

## 9. Copy Rules & Glossary (`tools/check-copy.mjs` & `js/glossary.js`)

- Zero em-dashes (`—`) anywhere in UI strings (`check-copy.mjs` continues enforcing this).
- Update `EXPANSIONS` / `KNOWN` in `tools/check-copy.mjs` for new v2 acronyms (requiring first-card expansion where used on screen): `SLA` (`Service Level Agreement`), `RPO` (`Recovery Point Objective`), `RTO` (`Recovery Time Objective`), `HA` (`High Availability`), `DR` (`Disaster Recovery`), `ALB` (`Application Load Balancer`), `SWP` (`Secure Web Proxy`), `WIF` (`Workload Identity Federation`), `OTLP` (`OpenTelemetry Protocol`), `NEG` (`Network Endpoint Group`), `NAT` (`Network Address Translation`), `NGFW` (`Next Generation Firewall`), `CMEK` (`Customer-Managed Encryption Keys`), `KMS` (`Key Management Service`), `LLM` (`Large Language Model`).
- Add matching entries to `TERMS` in `js/glossary.js` (`sla`, `rpo-rto`, `wif`, `swp`, `alb`, `otlp`, `apigee`, `secret-manager`, `cmek`).

---

## 10. Complete Frozen Contracts (`js/types.js`)

```js
// @ts-check
/**
 * @typedef {'adk'|'langgraph'|'langchain'|'crewai'|'llamaindex'|'ag2'|'custom'} Framework
 * @typedef {'runtime'|'cloudrun'|'gke'|'other'} Host
 * @typedef {'tier3'|'tier2'|'tier1'} Criticality
 * @typedef {'auto'|'single'|'multi'} MultiRegionMode
 * @typedef {'app'|'ge'|'agents'|'jobs'} Callers
 * @typedef {'public'|'internal'|'personal'|'regulated'} Sensitivity
 * @typedef {'deploy'|'identity'|'gateway'|'guardrails'|'tools'|'catalog'|'observe'|'resilience'} PillarId
 * @typedef {'auto'|'opt1'|'opt2'|'opt3'|'defer'} PillarOverride
 * @typedef {'recommended'|'defer'} PillarVerdict
 * @typedef {'identity'|'gatewayIn'|'gatewayOut'|'registry'|'access'|'armor'|'governance'|'auth'|'telemetry'} PartId
 * @typedef {'gatewayIn'|'gatewayOut'|'armor'|'governance'} HavePart
 *
 * @typedef {Object} Inputs
 * @property {Criticality} criticality
 * @property {MultiRegionMode} multiRegion
 * @property {Framework} framework
 * @property {Host} host
 * @property {string} region
 * @property {Callers} callers
 * @property {'google'|'external'} model
 * @property {number} mcpServers
 * @property {number} otherAgents
 * @property {number} apis
 * @property {boolean} googleData
 * @property {'none'|'own'|'user'} creds
 * @property {boolean} privateDest
 * @property {Sensitivity} sensitivity
 * @property {'read'|'write'} actions
 * @property {boolean} untrusted
 * @property {boolean} enableGovernance
 * @property {boolean} allowPreview
 * @property {boolean} vpcsc
 * @property {boolean} cmek
 * @property {boolean} hipaa
 * @property {string} project
 * @property {string} agent
 * @property {PillarOverride} ov_identity
 * @property {PillarOverride} ov_gateway
 * @property {PillarOverride} ov_guardrails
 * @property {PillarOverride} ov_tools
 * @property {PillarOverride} ov_catalog
 * @property {PillarOverride} ov_observe
 * @property {HavePart[]} have
 * @typedef {keyof Inputs} InputKey
 *
 * @typedef {PillarId | 'caller' | 'dest:model' | 'dest:mcp' | 'dest:agent' | 'dest:api' | 'dest:google'} SvgNodeId
 * @typedef {'plan'|'explain'|'compare'|'checks'|'setup'} InspectorTab
 * @typedef {'script'|'deploy'|'checklist'|'brief'} ExportId
 *
 * @typedef {Object} Ui
 * @property {SvgNodeId | null} selected
 * @property {InspectorTab} tab
 * @property {'closed'|'open'|'docked'} inputs
 * @property {'picture'|'details'|'inputs'} pane
 * @property {number | null} hop
 * @property {boolean} skipDone
 * @property {ExportId} exportId
 *
 * @typedef {Object} Evaluation
 * @property {Inputs} inputs
 * @property {Plan} plan
 * @property {readonly PillarId[]} pillarOrder
 * @property {Record<PillarId, PillarRecommendation>} pillars
 * @property {ResilienceProfile} resilience
 * @property {Step[]} steps
 * @property {Check[]} checks
 *
 * @typedef {Object} Model
 * @property {Evaluation} now
 * @property {Evaluation | null} baseline
 * @property {EvaluationDiff | null} diff
 * @property {{ canUndo: boolean, canRedo: boolean, undoLabel: string, redoLabel: string }} history
 * @property {boolean} isDefault
 * @property {Ui} ui
 *
 * @typedef {Object} Actions
 * @property {(patch: Partial<Inputs>, options?: { label?: string, mergeKey?: string, flash?: boolean }) => void} change
 * @property {() => void} undo
 * @property {() => void} redo
 * @property {() => void} reset
 * @property {(patch: Partial<Ui>) => void} setUi
 * @property {(node: SvgNodeId | null) => void} select
 * @property {(node: SvgNodeId | null) => void} highlight
 * @property {(blank: BlankId, anchor: HTMLElement) => void} openBlank
 * @property {(group?: string, keys?: InputKey[]) => void} openInputs
 * @property {() => void} closeInputs
 * @property {() => void} openCommands
 * @property {() => void} openImport
 * @property {(id: string) => void} openTerm
 * @property {(anchor: HTMLElement, sources: SourceId[]) => void} showSources
 * @property {(text: string, message: string) => void} copy
 * @property {() => void} copyLink
 * @property {() => void} copySummary
 * @property {() => void} pinBaseline
 * @property {() => void} unpinBaseline
 * @property {() => void} restoreBaseline
 * @property {(patch: Partial<Inputs>, label: string) => void} runWhatIf
 * @property {() => void} downloadSvg
 * @property {() => void} downloadPng
 * @property {() => void} downloadBrief
 */
```

*(Remaining structural types `PillarOption`, `PillarGuide`, `PillarRecommendation`, `ResilienceProfile`, `EvaluationDiff`, `DocSource`, `NoneSource`, `Step`, `Check`, `Hop`, `Destination`, `Plan`, `Export`, `ImportResult`, `Field`, `View` retain their exact shapes defined across v1 `js/types.js` and Draft 1 §10.1, with `Hop.nodes` typed as `SvgNodeId[]` and `StepId` extended with the 10 v2 step IDs in §7.)*

---

## 11. Conventions (`js/conventions.js`)

Keep all 6 v1 `c-*` conventions and add 4 v2 conventions:
- `c-blueprint-rpo-rto`: `"Google Cloud does not publish RPO or RTO targets for Agent Runtime, Agent Gateway, Sessions, or Memory Bank. The RPO and RTO values shown are architecture blueprint targets for your criticality tier, not a Google Cloud SLA."`
- `c-rt-no-dr-docs`: `"No page read documents active-active multi-region failover, automated cross-region restore, or export/backup APIs for Agent Runtime, Sessions, Memory Bank, or Agent Gateway."`
- `c-defer-tier3`: `"The documentation does not define prototype deferral thresholds. For Tier 3 prototypes with public data and no external actions, this studio defers enterprise gateway and guardrail infrastructure until production or sensitive data."`
- `c-defer-no-tools`: `"The documentation does not define when tool integration can be deferred. When an agent calls zero external tool servers, agents, or outside APIs, this studio defers tool integration infrastructure until external tools are added."`

---

## 12. Review log

One review round by `critic` (board message `#91`), 12 findings (4 blockers, 6 shoulds, 2 nits). All 12 accepted:

| # | Severity | Finding, in short | Decision | What changed |
|---|---|---|---|---|
| 1 | blocker | Incomplete `js/types.js` contracts, `selected` vs `selectedPillar`, `Hop.nodes`, and non-Runtime `StepId`s. | Accepted | Published full reconciled `Inputs`, `Ui`, `Evaluation`, `Model`, `Actions`, `SvgNodeId` in §10, unified `selected`, defined `Hop.nodes` mapping (§5.3), and listed all 10 v2 `StepId`s with exact `FACTS.md` sources (§7). |
| 2 | blocker | `ov_deploy` and `ov_resilience` split-brain with `host` and `multiRegion`. | Accepted | Removed `ov_deploy` and `ov_resilience` (6 `ov_<pillar>` keys remain). Explain cards for `deploy`/`resilience` patch `host`/`multiRegion` directly (§2, §4.2). |
| 3 | blocker | Cloud NAT/NGFW misapplied to `host = other`. | Accepted | Removed Cloud NAT/NGFW from `host = other` (kept only for GCP VPC under Cloud Run/GKE); re-ranked `host = other` gateway options to Apigee, Cross-Cloud Agent Gateway, Direct WIF/Armor (§2.1, §5.1). |
| 4 | blocker | Auto-enabling Preview `governance` and ignoring `screenable.in` when `model = google`. | Accepted | Added explicit `enableGovernance` opt-in boolean (default `false`); changed guardrails gateway condition to `!screenable.any` so ADK on Runtime keeps ingress Model Armor when `model = google` (§5.1). |
| 5 | should | `Agent Identity` (GA) bundled with `Auth Manager` (Preview) under `allowPreview = false`. | Accepted | Added `id-agent-identity-secret` (`Agent Identity` GA + `Secret Manager` GA) when `allowPreview = false` or non-ADK with external creds (§2.1, §5.1). |
| 6 | should | Missing `loc-gateway-excluded`, `arm-regions` fallback, and ALB/SWP directional split. | Accepted | Added fallback rules & checks `gateway-region-excluded` / `armor-region-unavailable`, and explicitly bound ALB+Cloud Armor to Ingress and SWP to Egress (§2.1, §5.1, §8). |
| 7 | should | `tools` pillar lacked `defer` verdict when 0 external tools/agents/APIs. | Accepted | `tools` now returns `verdict: 'defer'` when `mcpServers === 0 && otherAgents === 0 && apis === 0` (`c-defer-no-tools`) (§5.1, §11). |
| 8 | should | `1280×720` height budget and SVG docked legibility. | Accepted | Folded Presets/What-If into bar menus below `1600px`, adjusted budget (`<=136px` lead, `>=508px` work), dropped Zoom control, tightened SVG `viewBox` to `960×500` with `>=13px` text (§3.1, §6.1). |
| 9 | should | SVG/PNG canvas taint (`<foreignObject>`) and font/size requirements. | Accepted | Forbade `<foreignObject>`, required `xmlns` + explicit `1920×1000` sizing + resolved hex CSS vars + system fallback fonts (§6.1, §6.2). |
| 10 | should | Em-dash in `blueprintNote` and unexpanded v2 acronyms. | Accepted | Removed all em-dashes from UI strings; specified `EXPANSIONS`/`KNOWN` updates to `check-copy.mjs` and new `glossary.js` terms (§9). |
| 11 | nit | Qualify `ha-apigee-sla` and multi-region `guard-direct-armor`. | Accepted | Added `2+ regions + multi/dual/global KMS` qualification to `gw-apigee-standalone` and per-region endpoint note to `guard-direct-armor` (§2.1). |
| 12 | nit | Define v1 hash compatibility and `Restore Baseline` / repeated `What-If` behavior. | Accepted | Defined `#e=trying/production` -> `tier3/tier2` and ignored `#o.*` in `decodeInputs`, plus single-baseline pinning & undoable `Restore Baseline` (§4.2, §4.3). |
