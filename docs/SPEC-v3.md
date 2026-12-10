# Gemini Agent Blueprints v3: Agent Reference Architecture Generator (Option A Workbench)

Status: ARCHIVAL v3.0 architecture design spec (accepted for initial v3 build; live v3.10 ships `42` input keys, `10` What-If presets, `33` `ComponentId`s, `32` conventions, `77` glossary terms, `97` check families, `41` setup steps, `103` templates, and `608` shipped facts from `1,932` rows in `docs/FACTS.md` — see `README.md` for current counts).

Read `docs/REQUIREMENTS.md` for user personas and core principles (P1–P15). v3 keeps every engineering invariant from v1/v2 (static no-build ES modules, zero runtime dependencies, `// @ts-check` with `tsc --strict`, `node --test`, `tools/verify-sources.mjs`, `tools/check-copy.mjs`, zero em-dashes, light/dark WCAG AA themes, client-side SVG/2x PNG/Brief `.md`/Bash exports) while radically upgrading the UX and architectural coverage into a **3-Pane Enterprise GCP Architecture Workbench**.

---

## 1. Why v3 (and what changes from v2)

| Critique of v2 | v3 Solution (Option A Workbench) |
|---|---|
| Inputs felt disconnected (7-blank mad-lib sentence + 23 hidden inputs inside a drawer). | **Left Requirements Workbench (`272px`)** with 5 always-visible requirement groups, inline `Recommended`/`Conflict` badges, and smart coupling with gentle flash + 1-click Undo. |
| Forced `1080×620` SVG into a fixed non-scrolling `420px` box shrank card text and created letterboxing. | **Full-Height Pan & Zoom GCP Architecture Canvas (`flex: 1`)** with crisp fixed card typography, `+`/`-`/`Fit`/`100%` zoom, drag-pan, `Ctrl/Cmd+wheel` zoom, and **Present Mode** (collapses side rails for live customer demos). |
| Clicking `Cloud Armor` did not highlight `Cloud Armor` (`nodeMap` overwrote `'resilience'` across multiple edge boxes), and conceptual boxes crammed multiple services together without an explicit SPIFFE vs. Auth Manager 3P auth path. | **Wider Decomposed Canvas (`33` distinct `ComponentId`s, dynamic SVG canvas)**: `1` discrete service = `1` box (split `model-armor`/`semantic-gov`, `auth-manager`/`secret-manager`/`hashicorp-vault`, `sessions`/`memory-bank`, `cloud-trace-log`/`eval-engine`/`log-router-pubsub`/`external-siem`, `tools-mcp`/`dest:a2a`/`dest:api`, plus `rag-grounding`), plus explicit `Agent Identity (SPIFFE)` <-> `Auth Manager` <-> `Agent Registry Binding` -> `Egress Gateway` -> `3P Service` auth chains! |
| Missing enterprise blocks: Model Availability (Global vs Regional vs Provisioned Throughput vs Model Garden), Memory & State, Agent Evaluations, Cloud KMS/EKM, Secret Manager, and Customer BYO 3P stack (HashiCorp Vault, Okta/Entra ID, Datadog/Splunk SIEM). | **10 Prescriptive Pillars** covering all 8 v2 domains plus `Model Availability & Routing`, `Secrets, Vault & KMS`, `Memory & State`, and `Evaluations & Observability`, with explicit verified vs. customer-engineered guidance. |

---

## 2. The 3-Pane Workbench Layout

```
+------------------------------------------------------------------------------------------------------+
| BAR (48px): Brand | 5 Archetype Quick-Starts (menus <1500px) | Pin Baseline | Commands | Download v | Check Config | Present | Theme | ? |
+------------------------------------------------------------------------------------------------------+
| LEFT WORKBENCH (272px)   | CENTER: FULL-HEIGHT CANVAS (flex: 1)          | RIGHT INSPECTOR (352px)   |
| (scrollable, collapsible)| POSTURE STRIP (44px): RPO/RTO · SLA · Checks  | Tabs: Blueprint | Explain |
|  auto-collapses <1360px) | +-------------------------------------------+ |       Compare | Checks | Setup |
| 1. Workload & Criticality| | Pan & Zoom SVG Viewport                   | |                         |
| 2. Stack & Model Avail.  | | CLIENT -> EDGE -> GOOGLE CLOUD REGIONS    | | Blueprint: 10 pillars   |
| 3. Memory, Tools & Evals | |   (Primary + Standby when Multi-Region)   | | (Recommended / Defer)   |
| 4. Security, KMS & Compl.| | -> DESTINATIONS & GLOBAL STATE/EVAL RAIL  | | Explain: clicked box    |
| 5. Customer BYO / 3P     | | [Zoom: - | Fit | 100% | +]  [Follow flow]  | | #1/#2/#3 + Why/When/Not |
+--------------------------+-----------------------------------------------+---------------------------+
| FOOT (28px): Built by Jerome Rajan · LinkedIn · GitHub                                                |
+------------------------------------------------------------------------------------------------------+
```

### 2.1 Viewport & Ergonomics
- **Wide Desktop (`>= 1360px`)**: `height: 100dvh`, zero page-level vertical or horizontal scroll. Left workbench (`272px`), Center canvas (`flex: 1`, `>= 736px–816px`), Right inspector (`352px`). Left and Right rails each have a collapse toggle (`[<<]` / `[>>]`), and **Present Mode** in the top bar collapses both rails simultaneously so the pan/zoom canvas fills the screen (`Esc` exits Present Mode).
- **Compact Desktop (`1024px–1359px`, e.g. `1280×720`)**: Left workbench starts auto-collapsed (`leftOpen: false`) to a `36px` rail with a `[Requirements >>]` expand button so the center canvas retains `>= 892px` width at `1280px` and initial `Fit` card typography never drops below `~10px`. Clicking the toggle opens the Left workbench at `272px` anytime.
- **Tablet (`861px–1023px`)**: Left workbench collapses into an overlay drawer toggled from the bar; Canvas + Inspector sit side-by-side (`minmax(0, 1fr) 340px`).
- **Mobile (`<= 860px`)**: Single-column shell with a 3-button bottom switcher: **Requirements**, **Diagram** (pan/zoom portrait SVG), **Inspector**.

### 2.2 Top Bar: 5 Customer Archetype Quick-Starts (`js/examples.js`)
Replacing v2's 3 starter presets with 5 enterprise customer archetypes rendered inside a single crisp **`[Archetypes v]`** dropdown button in the top bar at all viewports (showing the active preset name when matching, zero pill overflow across `1280px–1920px+`), alongside **one** primary CTA (`Commands`) and clean neutral secondary buttons (`Pin Baseline`, `Download v`, `Check Config`, `Present`):
1. **`Tier-1 Regulated`**: `criticality: 'tier1'`, `host: 'cloudrun'`, `framework: 'langgraph'`, `modelMode: 'gemini-pt'`, `memoryMode: 'external-dr'`, `evalMode: 'online-offline'`, `sensitivity: 'regulated'`, `vpcsc: true`, `encryption: 'ekm'`, `dataResidency: true`, `actions: 'write'`, `untrusted: true`, `mcpServers: 3`, `allowPreview: false`.
2. **`Enterprise RAG + Memory`**: `criticality: 'tier2'`, `host: 'runtime'`, `framework: 'adk'`, `modelMode: 'gemini-payg'`, `memoryMode: 'memory-bank'`, `ragMode: 'vertex-ai-search'`, `evalMode: 'online-offline'`, `googleData: true`, `mcpServers: 2`, `callers: 'ge'`, `sensitivity: 'internal'`, `actions: 'read'`.
3. **`LangGraph + GKE + Vault`**: `criticality: 'tier2'`, `host: 'gke'`, `framework: 'langgraph'`, `modelMode: 'model-garden-3p'`, `memoryMode: 'sessions'`, `evalMode: 'offline'`, `secretsStack: 'hashicorp-vault'`, `idpStack: 'byo-idp'`, `siemStack: 'byo-siem'`, `mcpServers: 2`, `creds: 'own'`, `actions: 'write'`.
4. **`Hybrid / External + Apigee`**: `criticality: 'tier1'`, `host: 'other'`, `framework: 'crewai'`, `modelMode: 'external-llm'`, `memoryMode: 'external-dr'`, `evalMode: 'offline'`, `idpStack: 'byo-idp'`, `siemStack: 'byo-siem'`, `mcpServers: 2`, `apis: 2`, `creds: 'own'`, `sensitivity: 'personal'`, `actions: 'write'`, `allowPreview: false`.
5. **`Fast Prototype`**: `criticality: 'tier3'`, `host: 'runtime'`, `framework: 'adk'`, `modelMode: 'gemini-payg'`, `memoryMode: 'stateless'`, `ragMode: 'none'`, `evalMode: 'manual'`, `mcpServers: 0`, `otherAgents: 0`, `apis: 0`, `sensitivity: 'public'`, `actions: 'read'`.

---

## 3. Left Requirements Workbench Inputs (`js/fields.js`)

Replaces `env` / mad-lib blanks with 5 clean groups (`40` input keys total: `32` requirement controls, `7` pillar overrides, and `have`):

| Group | Key (Code) | Type & Default | Values / Options |
|---|---|---|---|
| **1. Workload & Criticality** | `criticality` (`ct`) | choice (`tier2`) | `tier3` (Prototype), `tier2` (Business), `tier1` (Mission-Critical) |
| | `multiRegion` (`mr`) | choice (`auto`) | `auto`, `single`, `multi` |
| | `callers` (`c`) | choice (`app`) | `app` (App users), `ge` (Gemini Enterprise), `agents` (Other agents), `jobs` (Batch/scheduled) |
| **2. Stack & Model** | `framework` (`fw`) | choice (`adk`) | `adk`, `langgraph`, `langchain`, `crewai`, `llamaindex`, `ag2`, `custom` |
| | `host` (`h`) | choice (`runtime`) | `runtime`, `cloudrun`, `gke`, `other` |
| | `region` (`r`) | choice (`us-central1`) | 23 `loc-features` regions |
| | `modelMode` (`mm`) | choice (`gemini-payg`) | `gemini-payg` (Gemini Regional Pay-as-you-go), `gemini-pt` (Gemini Provisioned Throughput), `gemini-global` (Gemini Global Endpoint), `model-garden-3p` (Model Garden 3P MaaS, e.g. Claude), `external-llm` (External LLM API) |
| **3. Memory, RAG, Tools & Evals** | `memoryMode` (`mem`) | choice (`sessions`) | `stateless`, `sessions` (Sessions), `memory-bank` (Sessions + Memory Bank), `external-dr` (External Multi-Region Spanner/Firestore) |
| | `ragMode` (`rag`) | choice (`none`) | `none`, `vertex-ai-search` (Agent Search / Vertex AI Search + ACLs), `rag-engine` (Vertex AI RAG Engine), `google-search` (Grounding with Google Search), `byo-vector` (BYO Vector DB: AlloyDB / Spanner) |
| | `evalMode` (`ev`) | choice (`offline`) | `manual`, `offline` (Offline CI/CD Evals), `online-offline` (Offline + Online Monitors) |
| | `mcpServers` (`mcp`), `otherAgents` (`ag`), `apis` (`api`) | integer (`2`, `0`, `0`) | `0..50` |
| | `googleData` (`gd`), `sandbox` (`sb`), `privateDest` (`pd`) | boolean (`true`, `false`, `false`) | GCP Data, Code/Browser Sandbox, Private VPC destinations |
| | `creds` (`cr`) | choice (`none`) | `none`, `own` (App / 2LO / API key), `user` (Delegated 3LO) |
| | `actions` (`act`) | choice (`read`) | `read`, `write` |
| **4. Security, KMS & Compliance** | `sensitivity` (`s`) | choice (`internal`) | `public`, `internal`, `personal`, `regulated` |
| | `untrusted` (`ut`) | boolean (`false`) | Reads untrusted external text |
| | `vpcsc` (`vs`), `hipaa` (`hp`), `dataResidency` (`dr`) | boolean (`false`, `false`, `false`) | VPC-SC perimeter, HIPAA, strict regional ML residency |
| | `encryption` (`enc`) | choice (`google-managed`) | `google-managed`, `cmek` (Cloud KMS CMEK), `ekm` (Cloud EKM External Key) |
| | `enableGovernance` (`sg`), `allowPreview` (`pv`) | boolean (`false`, `true`) | Semantic Governance (Preview), Allow Preview features |
| **5. Customer BYO / 3P & Names** | `secretsStack` (`sec`) | choice (`gcp-native`) | `gcp-native` (Auth Manager / Secret Manager), `hashicorp-vault` (HashiCorp Vault BYO) |
| | `idpStack` (`idp`) | choice (`gcp-iam`) | `gcp-iam` (Google IAM / Agent Identity), `byo-idp` (Okta / Entra ID / SAML-OIDC via WIF) |
| | `siemStack` (`siem`) | choice (`cloud-native`) | `cloud-native` (Cloud Trace & Logging), `byo-siem` (Datadog / Splunk SIEM + OTel) |
| | `project` (`p`), `agent` (`n`) | text (`my-project`, `my-agent`) | GCP project ID & agent name |
| **Overrides** (in Explain) | `ov_<pillar>` (`p.<pillar>`) | choice (`auto`) | 7 keys (`identity`, `secrets`, `gateway`, `guardrails`, `memory`, `tools`, `eval`) — `auto`, `opt1`, `opt2`, `opt3`, `defer`. (`deploy`, `model`, `resilience` patch `host`, `modelMode`, `multiRegion` directly!) |
| | `have` (`hv`) | set | Existing project setups for Setup `skipDone` |

*Backward Hash Compatibility (`store.js`)*: v1 `#e=trying` -> `criticality: 'tier3'`; v2 `#m=google` -> `modelMode: 'gemini-payg'`, `#m=external` -> `modelMode: 'external-llm'`; v2 `#ck=1` -> `encryption: 'cmek'`; v2 `#p.observe=` -> `ov_eval`, `#p.catalog=` -> `ov_tools`; v2 `#t=plan` -> `tab: 'blueprint'`; legacy `o.*` ignored cleanly.

### 3.1 Smart Coupling (`coupledDefaults` in `js/examples.js`) & Inline Control Badges (`blankBadges`)
- **Smart coupling** (applies only to keys not manually touched by the user, tracked via `userTouched`, flashes updated controls + canvas nodes, shows undoable toast):
  - `criticality -> 'tier1'`: sets `allowPreview: false`, `evalMode: 'online-offline'`, and `memoryMode: 'external-dr'` when `host === 'runtime'` (or keeps `sessions` if non-runtime); keeps `multiRegion: 'auto'` (resolves multi-region).
  - `criticality -> 'tier3'`: clears `vpcsc: false`, `hipaa: false`, `dataResidency: false`, `encryption: 'google-managed'`, `evalMode: 'manual'`, `enableGovernance: false`.
  - `sensitivity -> 'regulated'`: sets `vpcsc: true`, `dataResidency: true`, and sets `encryption: 'cmek'` **only when** `!(host === 'runtime' && multiRegionActive)` (never creates an automatic `cmek-multiregion-conflict` error; when multi-regional Agent Runtime is active, leaves `encryption` untouched and shows the inline badge advising Single-Region or Cloud Run/GKE for CMEK).
  - `dataResidency -> true` while `modelMode === 'gemini-global'`: switches `modelMode` to `'gemini-payg'` (with toast explaining `global` lacks residency `mod-global-no-residency`).
- **Inline `Recommended` / `Conflict` badges (`blankBadges(inputs)`)**:
  - Displayed right inside the left workbench controls next to choices:
    - `criticality === 'tier1'`: badges `Cloud Run` & `GKE` `"Recommended · 99.95% SLA"`, badges `Agent Runtime` `"No published SLA"`.
    - `callers === 'ge'`: badges `Agent Runtime` + `ADK` `"Recommended"`.
    - `dataResidency === true`: badges `gemini-global` `"Conflict: no residency"`.
    - `host === 'runtime' && multiRegionActive && sensitivity === 'regulated'`: badges `encryption` `"CMEK requires single-region or Cloud Run/GKE"` (`cmek-no-multiregion-runtime`, `ses-cmek-deployed-single-region`).
    - `encryption === 'ekm'` & `secretsStack === 'hashicorp-vault'`: badges `"Not an EKM partner"` (`kms-ekm-partners`).
    - `actions === 'write'`: shows `"Pair with deterministic HITL approval"`.

---

## 4. The 10 Prescriptive Architectural Pillars (`js/pillars.js`)

`PillarId`: `'deploy' | 'model' | 'identity' | 'secrets' | 'gateway' | 'guardrails' | 'memory' | 'tools' | 'eval' | 'resilience'`

Zero `"optional"` verdicts. Every pillar emits `verdict: 'recommended' | 'defer'`, ranked `#1 / #2 / #3` options, `Why / When / When Not` guide, and BYO integration guidance where applicable:

1. **`deploy` (Deploy & Runtime)**: Same 4 options (`deploy-runtime` `unstated`, `deploy-cloudrun` `99.95%` `ha-run-sla`, `deploy-gke` `99.95%` `ha-gke-sla`, `deploy-external`).
2. **`model` (Model Availability & Routing — NEW)**:
   - Every `model` option includes `selectPatch: { modelMode: ... }` so switching options in `Explain` directly updates `inputs.modelMode` (same interaction model as `deploy` and `resilience`).
   - `mod-regional-payg`: Gemini Regional Endpoint (`pay-as-you-go`, honors regional data residency `loc-residency`, `selectPatch: { modelMode: 'gemini-payg' }`).
   - `mod-provisioned-throughput`: Gemini Provisioned Throughput (`mod-pt-overview`, `mod-pt-when`, `mod-pt-multiregion` unified `us`/`eu` commitment; promoted `#1` when `modelMode === 'gemini-pt'` or suggested `#2` for Tier 1 predictability; `selectPatch: { modelMode: 'gemini-pt' }`).
   - `mod-global-endpoint`: Gemini Global Endpoint (`mod-global-availability`, `mod-global-no-residency`: higher availability/fewer 429s, NO residency; marked `available: false` when `dataResidency` or `vpcsc` conflicts; `selectPatch: { modelMode: 'gemini-global' }`). `buildModel()` intentionally retains unavailable `mod-global-endpoint` as `#1` when selected so `model-global-residency-conflict` (`error`) and its 1-click fix (`Switch to Gemini Regional endpoint`) remain explicit rather than silently downgrading.
   - `mod-garden-3p`: Model Garden Partner MaaS, e.g. Anthropic Claude (`mod-garden-overview`, `mod-garden-org-policy`, `mod-claude-maas`, `mod-claude-entitlement`; `selectPatch: { modelMode: 'model-garden-3p' }`).
   - `mod-external-llm`: External LLM API (`gw-llm-access`, `arm-egress-llm-openai` OpenAI-format screening, `alt-gw-apigee-when` cross-provider routing; `selectPatch: { modelMode: 'external-llm' }`).
3. **`identity` (Identity & IdP — expanded for Okta / Entra WIF)**:
   - GCP compute/workload identity stays active as `#1` (`id-agent-identity` (`id-ga`, `id-own-id`, `id-effective-identity` — required when `host === 'runtime'` + `gw-managed`), `id-custom-sa` (`alt-id-run-service-identity`, `rt-id-custom-sa`), `id-gke-wif` (`alt-id-gke-wif`), or `id-external-wif` (`alt-id-wif-external`)).
   - When `idpStack === 'byo-idp'`, **Okta / Microsoft Entra ID / SAML-OIDC** renders as the attached external federation layer (`caller -> idp-byo -> identity`) documented directly in the `identity` guide and #2/#3 options (`byo-idp-workforce`, `byo-idp-workforce-vs-workload`: Workforce IF handles human SSO with 1,000 req/min/org `sts.googleapis.com/workforce_requests` quota while Workload IF authenticates automated workloads), preserving `Agent Identity` for GCP runtime & gateway bindings (`D-GW-ID`).
4. **`secrets` (Secrets, Vault & KMS — NEW)**:
   - `verdict`: `'defer'` when `creds === 'none' && modelMode !== 'external-llm' && encryption === 'google-managed' && secretsStack === 'gcp-native'` (no external tool secrets, external LLM keys, CMEK/EKM keys, or HashiCorp Vault needed; eliminates the `Identity` vs `Secrets` contradiction when `creds === 'none'`).
   - Ranked options (`#1/#2/#3`) govern the **credential / secret vault layer**:
     - `sec-auth-manager`: Agent Identity Auth Manager (`am-what`, `am-adk-version`, `am-3lo-vault`, `id-regions`, `am-status-preview` note — **GA** in GA regions per `id-regions` and **Preview** only in `us-west8`, `europe-west6`, `europe-west8`, keeping `am-status-preview` as secondary disagreement source so Tier 1 `allowPreview === false` in GA regions does not block Auth Manager; stores OAuth/API tokens in its own Google-managed vault `am-3lo-vault`, ADK `>=1.29.0` on Runtime).
     - `sec-secret-manager-regional`: Secret Manager Regional (`kms-secret-regional`, `kms-secret-cmek`, `ha-secret-sla` `99.95%`, `kms-sla` `>=99.99%` — promoted `#1` when `dataResidency` or `encryption !== 'google-managed'` or non-ADK/Cloud Run/GKE).
     - `sec-secret-manager-global`: Secret Manager Global Replication (`kms-secret-replication`, `ha-secret-sla` `99.95%`).
     - `sec-hashicorp-vault`: **HashiCorp Vault (Customer BYO Blueprint)** (`c-byo-hcv`: not documented natively for Agent Runtime/Auth Manager and not a Cloud EKM partner `kms-ekm-partners`; integrates via Federated SPIFFE/JWT-OIDC auth matching the `sub` claim or WIF/SA + Agent Gateway outbound allowlist `gw-egress-default-deny` — promoted `#1` when `secretsStack === 'hashicorp-vault'`).
   - **Encryption Key Layer (`kms-ekm` canvas node)**: Cloud KMS (CMEK `kms-overview`, `kms-sla` `>=99.99%`) or Cloud EKM (`kms-ekm-purpose`, `kms-ekm-provenance`, `kms-ekm-partners` **Fortanix, Futurex, Thales only**, `kms-ekm-services` supported services only) is the encryption layer protecting Secret Manager, Spanner, Memory Bank, and Runtime **only when `encryption !== 'google-managed'`** (never drawn as a ghost box when Google-managed!).
5. **`gateway` (Gateway & Network)**: Same discrete options (`gw-managed`, `gw-apigee-extproc`, `gw-alb-armor-swp`, `gw-apigee-standalone`, `gw-xc-agent-gateway`, `gw-direct-boundary`), honoring `loc-gateway-excluded` and `gw-egress-default-deny`.
6. **`guardrails` (Guardrails & Policy)**: Same fixed options (`guard-gw-armor`, `guard-gw-armor-sgp`, `guard-direct-armor`, `guard-apigee-armor`), honoring `arm-regions` deduplication, `apigeeActive` precedence, and Floor Settings vs Direct REST distinction.
7. **`memory` (Memory & State — NEW)**:
   - `verdict`: `'defer'` when `memoryMode === 'stateless'` (`c-defer-stateless`); `'recommended'` otherwise.
   - `mem-sessions`: Agent Platform Sessions (`ses-history`, `ses-no-code-needed`, `ses-ttl-default` 365d, `ses-delete-cascade`, `rt-own-sessions-only`, `ses-iam-list-unconditional`).
   - `mem-memory-bank`: Sessions + Agent Platform Memory Bank (`mem-remembers`, `mem-any-runtime`, `mem-multiregion-pair`, `mem-ml-processing-global`, `loc-memory-excluded`, `cmek-no-global`, `mem-region-encryption-fixed`).
   - `mem-external-spanner`: External Multi-Region State Store — Cloud Spanner / Firestore (`ha-spanner-sla` `>=99.999%`, `ha-firestore-sla` `>=99.999%`, `c-rt-no-dr-docs`) — promoted `#1` when `memoryMode === 'external-dr'` or `multiRegionActive && host === 'runtime'`.
   - `mem-stateless`: Stateless / External App State (`c-defer-stateless`).
8. **`tools` (Tools, Search & RAG, Sandboxes & Catalog — merged & expanded)**:
   - `verdict`: `'defer'` when `mcpServers === 0 && otherAgents === 0 && apis === 0 && !sandbox && ragMode === 'none'` (`c-defer-no-tools`).
   - Covers both tool calling (`tools-governed-mcp` / `tools-direct-secret` / `tools-apigee-mcp` / `tools-sandbox-egress`) AND **Search & RAG Grounding** (`ragMode`: `Agent Search / Vertex AI Search` `99.9%` SLA + per-user ACLs `rag-search-acl`, `Vertex AI RAG Engine` `rag-overview` / `RagManagedDb` `rag-manageddb-spanner`, `Grounding with Google Search` `rag-search-google-grounding`, `BYO Vector DB` `rag-byo-alloydb-scann` / `rag-byo-spanner-vector`, explicitly distinguishing document retrieval from `Memory Bank` per `mem-vs-rag`).
   - When `mcpServers + otherAgents + apis > 0`: promotes `tools-governed-mcp` (`Agent Registry + Agent Gateway`), `tools-direct-secret` (`Direct Auth + Secret Manager`), or `tools-apigee-mcp` (`Apigee API Hub + Apigee Gateway`).
   - When `sandbox === true && mcpServers === 0 && otherAgents === 0 && apis === 0`: promotes `tools-sandbox-egress` (`Agent Sandbox + PSC-I & Cloud NAT/Firewall`, citing `sb-ga`, `sb-code-any-host`, `sb-no-inherited-identity`, `sb-egress-via-psc`, `sb-internet-needs-nat`).
   - When `ragMode !== 'none' && mcpServers === 0 && otherAgents === 0 && apis === 0 && !sandbox`: promotes the chosen RAG grounding pattern cleanly alongside `Agent Registry` catalog guidance without falsely recommending `Agent Gateway` for native Google `Vertex AI RAG Engine` / `Agent Search`.
   - **Catalog registration surface (`catalog` merged into `tools`)**: explains auto-registration (`reg-auto-runtime` on Agent Runtime) vs manual Agent Registry CLI registration (`reg-manual-when`, `reg-directory`) vs Apigee API Hub synchronization (`alt-cat-apigee-hub-sync-registry`), and populates the `catalog` canvas node (`Explain` opens `tools` focused on Catalog/Registry when `catalog` is clicked).
9. **`eval` (Evaluations, Observability & SIEM — expanded)**:
   - `verdict`: `'defer'` when `evalMode === 'manual' && siemStack === 'cloud-native'` (choosing `byo-siem` keeps `eval` `recommended` so `Log Router -> Pub/Sub -> External SIEM` setup stays active!).
   - `eval-adk-online-offline`: ADK OTel + Agent Observability + Vertex AI Agent Evaluation (`obs-default-on-tracing`, `eval-kinds`, `eval-offline-what`, `eval-online-what`, `eval-telemetry-required`, `eval-adk-env`, `eval-alerts-source`).
   - `eval-otlp-genai`: OTLP Telemetry API (`telemetry.googleapis.com`) + Vertex AI GenAI `client.evals` (`alt-obs-otlp-endpoint`, `alt-obs-otlp-url`, `alt-eval-genai-client`, `eval-sim-what`).
   - `eval-byo-siem`: **Log Router -> Pub/Sub -> Dataflow -> Splunk / Datadog SIEM + Vendor-Neutral OTel Collector** (`byo-siem-log-router`, `byo-siem-splunk`, `byo-siem-datadog`, `byo-siem-secops`, `byo-obs-otel-collector`; standard Log Router + OTLP is `GA`, GEAP cross-cloud `host === 'other'` observability notes Limited Preview explicitly without falsely flagging GA Splunk/Datadog export as Preview) — promoted `#1` when `siemStack === 'byo-siem'`.
10. **`resilience` (Resilience HA/DR)**: Native GCP Multi-Region HA/DR (`ha-run-sla`, `ha-gke-sla`, `ha-apigee-sla`) vs Customer-Engineered Multi-Region HA/DR (`c-rt-no-dr-docs`, `c-blueprint-rpo-rto`, `ha-spanner-sla`), driving the discrete multi-region canvas topology.

---

## 5. Pan & Zoom GCP Architecture Canvas & Unique `ComponentId` Mapping (`js/stage.js`)

### 5.1 Unique `ComponentId` Registry (`33` distinct interactive IDs — 1 Service = 1 Box)
Every rendered GCP/3P box has its own unique `ComponentId` (`data-component`) AND maps cleanly to its owning `PillarId` (`pillarOfComponent(id, inputs)`). Zero multi-concept stuffing and zero `compactDestinations()` merging:

| ComponentId | Label on Canvas | Owning Pillar |
|---|---|---|
| `caller` | Caller (`App` / `Gemini Enterprise` / `Agents` / `Jobs`; shows `3LO Consent` when `creds==='user'`) | `identity` (if `byo-idp`, else `deploy`) |
| `idp-byo` | Okta / Entra ID (`Workforce IF 1k/min · Workload IF`) | `identity` |
| `cloud-armor` | Cloud Armor (`DDoS & Edge WAF`) | `gateway` |
| `global-alb` | Global External ALB (`>=99.99% Anycast`) | `resilience` |
| `gke-mcg` | GKE Multi-Cluster Gateway | `resilience` |
| `apigee-edge` | Apigee (`2+ Regions / Hybrid`) | `gateway` |
| `cloudrun-facade` | Cloud Run Routing Facade | `resilience` |
| `gateway-in` | Ingress Agent Gateway (`CLIENT_TO_AGENT` / `Bypassed (GE)`) | `gateway` |
| `gateway-out` | Egress Agent Gateway (`AGENT_TO_ANYWHERE` / SWP) | `gateway` |
| `access-uap` | IAM Unified Access Policy (`Global Control`, wired to Primary & Standby Egress Gateways) | `gateway` |
| `model-armor` | Model Armor (`Prompt & Response Screening`) | `guardrails` |
| `semantic-gov` | Semantic Governance (`Preview · VPC + No Stream` LLM judge) | `guardrails` |
| `compute` | Agent Runtime / Cloud Run / GKE / External Host | `deploy` |
| `identity` | Agent Identity (SPIFFE) / Custom SA / GKE WIF / External WIF | `identity` |
| `auth-manager` | Agent Identity Auth Manager (`SPIFFE -> API Key / 2LO / 3LO`) | `secrets` |
| `secret-manager` | Secret Manager (`Regional / Global · 99.95% SLA`) | `secrets` |
| `hashicorp-vault` | HashiCorp Vault (`Customer BYO via Gateway Allowlist`) | `secrets` |
| `kms-ekm` | Cloud KMS (CMEK) / Cloud EKM (`Fortanix / Futurex / Thales`) | `secrets` |
| `sessions` | Agent Platform Sessions (`Short-term · 365d TTL`) | `memory` |
| `memory-bank` | Memory Bank (`Extracted Long-Term Memory`) | `memory` |
| `spanner-dr` | Cloud Spanner (`Multi-Region Durable State >=99.999%`) | `memory` |
| `rag-grounding` | Search & RAG Grounding (`Agent Search / RAG Engine / Google Search / BYO Vector`) | `tools` |
| `tools-mcp` | MCP Tool Servers (`N`) | `tools` |
| `dest:a2a` | A2A Peer Agents (`N`) | `tools` |
| `dest:api` | External REST / SaaS APIs (`N`) | `tools` |
| `dest:data` | Google Cloud Data (`BigQuery / GCS`) | `tools` |
| `sandbox-exec` | Agent Sandbox (`No Inherited ID · PSC-I + Cloud NAT`) | `tools` |
| `catalog` | Agent Registry / Apigee API Hub (`Resource & Auth Bindings`) | `tools` |
| `model-endpoint` | Gemini (`Regional / PT / Global`) / Model Garden 3P / External LLM | `model` |
| `cloud-trace-log` | Cloud Trace & Logging (`OTLP Spans · Always Active`) | `eval` |
| `eval-engine` | Vertex AI Agent Evaluation (`Offline CI/CD & Online Monitors`) | `eval` |
| `log-router-pubsub` | Cloud Logging Log Router & Pub/Sub (`Dataflow Export`) | `eval` |
| `external-siem` | External SIEM (`Datadog Logs / Splunk HEC · BYO`) | `eval` |

- Clicking **any** box selects that exact `ComponentId` (`ui.selected = componentId`), highlights **only** that box (`[data-component="${id}"].is-selected`), and opens `Explain` showing that component's dedicated summary + its owning pillar's `#1/#2/#3` options & `Why / When / When Not`! Zero `nodeMap` key collisions.

### 5.2 Spanning Horizontal Planes, Zero Ghost Boxes & Exports
- **Enterprise Spanning Horizontal Planes (`js/stage.js`)**: Render cross-cutting planes as wide horizontal bars spanning across all workload/region columns they govern, protect, or observe (with crisp `10–11px` tracked uppercase Google Cloud Architecture Center capability kickers and subtle left accent bars):
  1. **`GLOBAL EDGE & ROUTING`** (full-width top spanning plane when public edge active): `Cloud Armor` → `Global External ALB` / `GKE Multi-Cluster Gateway` / `Apigee (2+ Regions)` / `Cloud Run Facade`.
  2. **Regional Workload, Memory & Search Tiers**: Compute, Guardrails (`Model Armor`, `Semantic Gov`), Identity & Vaults (`Agent Identity`, `Auth Manager`, `Secret Manager`, `HashiCorp Vault`), Egress (`Egress Gateway`, `Agent Sandbox`), State (`Sessions`, `Memory Bank`), and **`rag-grounding`** (`Agent Search` / `Vertex AI RAG Engine` / `Google Search` / `BYO Vector DB` beside Memory when `ragMode !== 'none'`).
  3. **`MULTI-REGION DURABLE STATE`** (spanning horizontal bar directly beneath BOTH Primary & Standby regions when `spanner-dr` is active).
  4. **`SECURITY, GOVERNANCE & ENCRYPTION`** (spanning horizontal plane beneath workloads holding `IAM Unified Access Policy (UAP)`, `Agent Registry`, and `Cloud KMS / Cloud EKM` when `encryption !== 'google-managed'`).
  5. **`OBSERVABILITY, AUDIT & EVALUATION`** (full-width bottom foundation plane holding `Cloud Trace & Cloud Audit Logs` + `Vertex AI Agent Evaluation` when `evalMode !== 'manual'`, with one clean `Log Sink → HEC` wire out to `Log Router → Pub/Sub` and `External SIEM (Datadog / Splunk)` in Zone 3 when `byo-siem` is active).
- **Wider zero-clipping geometry & wire spacing (`js/stage.js`)**:
  - **Dynamic Desktop & Adaptive Mobile Geometry**: Desktop `viewBox` sizes dynamically to the active topology (from `1256×582` on Fast Prototype up to `1700×1184` on Tier-1 multi-region, `2x PNG` trims live footer chrome), while compact mobile/tablet renders `616px` 2-column at `>= 540px` canvas width and `336px` 1-column on phones.
  - **Typography & wire-badge clearance**: Offset step badges by `±24px` from wire pill midpoints (zero `D[1]ect` or `In[3]ss` collisions), use `"SPIFFE JWT"` with full card clearance, tighten GKE SLA subtitle (`"99.95% GKE SLA · 99.99% Multi-Cluster GW"`), use `→` in `Log Router → Pub/Sub`, and ensure zero text clipping/ellipsizing under PNG fallback fonts (`DejaVu Sans` / `Liberation Sans`).
  - **Controls**: Floating bottom-left zoom bar (`-`, `Fit`, `100%`, `+`), click-drag canvas panning, `Ctrl/Cmd + wheel` zoom, and **Present Mode** (`Esc` exits; no duplicate exit chip overlapping headers).
- **Zero Ghost / Bypassed / Redundant Boxes Anywhere on Canvas**:
  - Universal rule: if a component is **not deployed** or **not on the traffic path**, **DO NOT DRAW THE BOX** (route the wire directly and keep notes/caveats in `Checks`/`Explain`).
  - Omit `gateway-in` when `callers === 'ge'` (`Caller (Gemini Enterprise)` routes straight to `Compute`, never stamped `"Bypassed (GE)"`) or when `gatewayIn` is not included / deferred; omit public edge (`cloud-armor` / `global-alb` / `cloudrun-facade`) when `callers === 'ge' && host === 'runtime'`.
  - Omit `kms-ekm` when `encryption === 'google-managed'`; omit `secret-manager` when `sec-auth-manager` covers all external creds and no external LLM / EKM secret requires Secret Manager (`am-3lo-vault`).
  - Omit `model-armor` when `guardrails.verdict === 'defer'`, `semantic-gov` unless `enableGovernance === true`, `eval-engine` when `evalMode === 'manual'`, `sessions`/`memory-bank`/`spanner-dr` when `memoryMode === 'stateless'`, and `log-router-pubsub`/`external-siem` unless `siemStack === 'byo-siem'`.
- **Generalized Federated (Secretless) vs Brokered Auth Paths**:
  - **Federated (SPIFFE / OIDC — secretless)**: `compute -> identity` (`Agent Identity (SPIFFE)` / `Workload Identity`) authenticates directly with zero static secrets to any SPIFFE/OIDC-federation-aware target (**GCP IAM `principal://`**, **HashiCorp Vault JWT/OIDC auth** matching the SPIFFE `sub` claim, **AWS STS / Entra**, SPIFFE-aware 3P services; still allowlist Vault host on `gateway-out`).
  - **Brokered (Non-SPIFFE / Static Key / OAuth 2LO-3LO)**: when `host === 'runtime' && framework === 'adk' && creds !== 'none' && secretsStack === 'gcp-native'`: `identity --[SPIFFE Auth]--> auth-manager` (uses its own Google-managed vault `am-3lo-vault`, no redundant Secret Manager) `<--[Auth Binding (same region)]--> catalog` (`Agent Registry`) `--[API Key / 2LO / 3LO]--> gateway-out -> tools-mcp / dest:api` (plus dashed `caller <--[3LO Consent]--> auth-manager` when `creds === 'user'`).
  - **Direct Vault Fallback (Non-ADK / Non-Runtime / BYO HCV)**: GCP-native uses `identity --[IAM / WIF]--> secret-manager` (`kms-ekm` linked if CMEK/EKM) `--[Secret Mount / API]--> compute -> gateway-out -> 3P Service`; `hashicorp-vault` routes `identity --[SPIFFE / JWT / WIF]--> gateway-out (Allowlist Vault) -> hashicorp-vault --[Dynamic Lease]--> compute -> 3P Service` (never wired to `kms-ekm`).
- **Scoped `kms-ekm` dotted wires**: Connect ONLY to `kms-ekm-services`-compatible cards (`compute`, `sessions`, `memory-bank`, `spanner-dr`, `secret-manager`, `catalog`), never to `gateway-in`, `gateway-out`, `cloud-armor`, `model-armor`, or `hashicorp-vault`.
- **Uncropped deterministic exports (`js/diagram-export.js`)**: `Download SVG` and `Download PNG (2x)` ALWAYS ignore/reset interactive pan & zoom (`transform="translate(0,0) scale(1)"`), serialize the full uncropped `viewBox` SVG root, freeze animations, inline all CSS vars (`hasVar === false`), hide live-only chrome, and rasterize at `2x`.

---

## 6. New v3 Checks (`js/checks.js`) & Conventions (`js/conventions.js`)

New & updated checks (each tied to `FACTS.md` + 1-click fixes where deterministic):
- `model-global-residency-conflict` (`error`): `modelMode === 'gemini-global'` and (`dataResidency` or `vpcsc` or `sensitivity === 'regulated'`) (`mod-global-availability`, `mod-global-no-residency`); fix: `{ modelMode: 'gemini-payg' }`.
- `model-multiregion-psc` (`info`): `privateDest && (modelMode === 'gemini-pt' || (host === 'runtime' && multiRegionActive))` (`mod-multiregion-psc` — PGA unsupported on `us`/`eu` multi-region endpoints, requires PSC).
- `eu-uk-ch-residency-exclusion` (`warn`): `['europe-west2', 'europe-west6'].includes(region) && (dataResidency || modelMode === 'gemini-pt' || (host === 'runtime' && multiRegionActive))` (`mod-multiregion-residency` — `eu` multi-region excludes the United Kingdom and Switzerland); fix: `{ region: 'europe-west4' }`.
- `claude-entitlement-note` (`info`): `modelMode === 'model-garden-3p'` (`mod-claude-maas`, `mod-claude-entitlement`, `mod-garden-org-policy`).
- `ekm-partner-constraint` (`warn` / `error`): `encryption === 'ekm'` (`kms-ekm-partners`, `kms-ekm-services`); if `secretsStack === 'hashicorp-vault'`, `error` (`"HashiCorp Vault is not a supported Cloud EKM partner (Fortanix, Futurex, Thales only)"`, fix: `{ secretsStack: 'gcp-native' }`); also flags when active services outside the EKM list (`Agent Gateway`, `Cloud Armor`) remain under Google-managed/CMEK boundaries (`kms-ekm-services`).
- `hcv-not-documented-geap` (`info`): `secretsStack === 'hashicorp-vault'` (`c-byo-hcv`, `gw-egress-default-deny` — customer-engineered BYO pattern; allowlist Vault endpoint in egress gateway).
- `workforce-quota-vs-wif` (`info`): `idpStack === 'byo-idp'` (`byo-idp-workforce-vs-workload`, `alt-id-wif-external` — human SSO uses Workforce IF 1,000 req/min/org quota; workloads use Workload IF).
- `memory-region-excluded` (`warn`): `memoryMode === 'memory-bank'` and `region` in `loc-memory-excluded` (`asia-southeast2`, `australia-southeast2`, `northamerica-northeast2`); fix: move to `fallbackRegion` (`mem-multiregion-pair` note).
- `cmek-multiregion-conflict` (`error`): `host === 'runtime' && multiRegionActive && encryption !== 'google-managed'` (`cmek-no-multiregion-runtime`, `ses-cmek-deployed-single-region`, `mem-region-encryption-fixed`; fixes: `{ multiRegion: 'single' }`, `{ host: 'cloudrun' }`, `{ encryption: 'google-managed' }`).
- `memory-cmek-global-conflict` (`warn`): `(memoryMode === 'sessions' || memoryMode === 'memory-bank') && host !== 'runtime' && encryption !== 'google-managed'` (`cmek-no-global`, `ses-cmek-no-global`, `mem-cmek-no-global`, `mem-region-encryption-fixed` — standalone Sessions and Memory Bank allow CMEK/EKM in single regions or `us`/`eu`, never on the `global` endpoint; encryption key is fixed at create).
- `memory-residency-ml-processing` (`warn` outside `us-` / EU, `info` inside `us-` / EU excluding `europe-west2` & `europe-west6`): `memoryMode === 'memory-bank' && dataResidency` (`mem-ml-processing-global`, `mem-gen-endpoint-global` — Memory Bank generation uses global Gemini endpoints outside US/EU); fixes: `{ memoryMode: 'sessions' }`, `{ memoryMode: 'external-dr' }`.
- `ge-region` (`warn` when `callers === 'ge' && !region.startsWith('us-') && !region.startsWith('europe-')`, with 1-click fixes `{ region: 'us-central1' }` / `{ region: 'europe-west4' }`, `info` otherwise).
- `rag-engine-no-residency-error` (`error`): `ragMode === 'rag-engine' && (dataResidency || hipaa)` (`rag-security-controls`: Vertex AI RAG Engine does not support Data Residency or Access Transparency; fixes: `{ ragMode: 'vertex-ai-search' }`, `{ ragMode: 'byo-vector' }`).
- `rag-engine-region-allowlist` (`info` / `warn`): `ragMode === 'rag-engine'` (`rag-regions-allowlist`, `rag-cmek-limitations` — GA only in `us-central1`/`us-east4` allowlist & `europe-west3`/`europe-west4`, Preview elsewhere; CMEK on `RagManagedDb` immutable after create).
- `rag-acl-confused-deputy` (`warn`): `ragMode !== 'none' && ragMode !== 'google-search' && sensitivity !== 'public'` (`rag-search-acl`, `rag-byo-alloydb-pgvector`, `rag-byo-spanner-vector` — enforce per-user document ACLs via Agent Search + Workforce IF or DB row-level security to prevent confused-deputy leaks).
- `google-search-no-private-data` (`warn`): `ragMode === 'google-search' && (googleData || sensitivity === 'regulated')` (`rag-search-google-grounding`, `rag-search-rename` — Google Search grounding reaches live public web only, not private internal corpora).
- `eval-telemetry-prerequisite` (`warn`): `evalMode !== 'manual'` for **all frameworks** (`eval-telemetry-required`, `eval-adk-env`, `alt-obs-otlp-endpoint`) — for `adk`, requires `OTEL_SEMCONV_STABILITY_OPT_IN='gen_ai_latest_experimental'` and `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT='EVENT_ONLY'`; for non-ADK frameworks, requires OTLP export to `telemetry.googleapis.com` + prompt/response capture + `obs-consent` (and notes Vertex AI Agent Evaluation requires Cloud Trace even when `siemStack === 'byo-siem'`).
- `sandbox-egress-no-allowlist` (`warn`): `sandbox === true` (`sb-no-inherited-identity`, `sb-internet-needs-nat`, `sb-egress-via-psc` — sandbox has no inherited agent identity and no native domain allowlist; requires PSC-I + NAT/Firewall or SWP).
- `cloudrun-mcp-auth-note` (`info`): `mcpServers > 0` (`iam-iap-mcp-user`, `iam-iap-run-invoker`, `reg-cmd-cloud-run-mcp-flag`, `c-cloudrun-mcp-sa-impersonation` — contrasts documented IAP-protected Cloud Run MCP Server IAM roles vs Blueprint guidance for native Cloud Run IAM using Service Account Impersonation + `X-Serverless-Authorization` OIDC tokens).

New `c-*` conventions (`js/conventions.js` & `#about`):
- `c-cloudrun-mcp-sa-impersonation`: `"Google Cloud documentation covers IAP-protected Cloud Run MCP servers (roles/iap.httpsResourceAccessor and IAP roles/run.invoker). For non-IAP Cloud Run MCP servers protected by native Cloud Run IAM, using Service Account Impersonation (roles/iam.serviceAccountTokenCreator) to mint OIDC tokens with X-Serverless-Authorization is an architecture blueprint pattern."`
- `c-byo-hcv`: `"Google Cloud documentation does not list a native HashiCorp Vault integration for Agent Runtime or Auth Manager, and HashiCorp Vault is not a Cloud EKM partner. Using HashiCorp Vault is a customer-engineered pattern."`
- `c-defer-stateless`: `"The documentation does not define when managed Sessions or Memory Bank should be deferred. This studio marks Memory & State deferred when stateless operation is chosen."`
- `c-model-pt-guidance`: `"The documentation describes when Provisioned Throughput fits best, not a mandatory threshold. This studio recommends it for Tier 1 mission-critical workloads with steady high traffic."`
- `c-eval-ci-gate`: `"Google Cloud documents offline, online, and simulated evaluations, not a mandatory release gate rule. This studio recommends CI/CD offline evaluation before production promotion."`

---

## 7. Frozen v3 Module Contracts (`js/types.js`)

```js
// @ts-check
/**
 * @typedef {'adk'|'langgraph'|'langchain'|'crewai'|'llamaindex'|'ag2'|'custom'} Framework
 * @typedef {'runtime'|'cloudrun'|'gke'|'other'} Host
 * @typedef {'tier3'|'tier2'|'tier1'} Criticality
 * @typedef {'auto'|'single'|'multi'} MultiRegionMode
 * @typedef {'app'|'ge'|'agents'|'jobs'} Callers
 * @typedef {'public'|'internal'|'personal'|'regulated'} Sensitivity
 * @typedef {'gemini-payg'|'gemini-pt'|'gemini-global'|'model-garden-3p'|'external-llm'} ModelMode
 * @typedef {'stateless'|'sessions'|'memory-bank'|'external-dr'} MemoryMode
 * @typedef {'none'|'vertex-ai-search'|'rag-engine'|'google-search'|'byo-vector'} RagMode
 * @typedef {'manual'|'offline'|'online-offline'} EvalMode
 * @typedef {'google-managed'|'cmek'|'ekm'} EncryptionMode
 * @typedef {'gcp-native'|'hashicorp-vault'} SecretsStack
 * @typedef {'gcp-iam'|'byo-idp'} IdpStack
 * @typedef {'cloud-native'|'byo-siem'} SiemStack
 *
 * @typedef {'deploy'|'model'|'identity'|'secrets'|'gateway'|'guardrails'|'memory'|'tools'|'eval'|'resilience'} PillarId
 * @typedef {'auto'|'opt1'|'opt2'|'opt3'|'defer'} PillarOverride
 * @typedef {'recommended'|'defer'} PillarVerdict
 *
 * @typedef {'caller'|'idp-byo'|'cloud-armor'|'global-alb'|'gke-mcg'|'apigee-edge'|'cloudrun-facade'
 *   |'gateway-in'|'gateway-out'|'access-uap'|'model-armor'|'semantic-gov'
 *   |'compute'|'identity'|'auth-manager'|'secret-manager'|'hashicorp-vault'|'kms-ekm'
 *   |'sessions'|'memory-bank'|'spanner-dr'|'rag-grounding'|'tools-mcp'|'dest:a2a'|'dest:api'|'dest:data'
 *   |'sandbox-exec'|'catalog'|'model-endpoint'|'cloud-trace-log'|'eval-engine'|'log-router-pubsub'|'external-siem'} ComponentId
 *
 * @typedef {Object} Inputs
 * @property {Criticality} criticality
 * @property {MultiRegionMode} multiRegion
 * @property {Callers} callers
 * @property {Framework} framework
 * @property {Host} host
 * @property {string} region
 * @property {ModelMode} modelMode
 * @property {MemoryMode} memoryMode
 * @property {RagMode} ragMode
 * @property {EvalMode} evalMode
 * @property {number} mcpServers
 * @property {number} otherAgents
 * @property {number} apis
 * @property {boolean} googleData
 * @property {boolean} sandbox
 * @property {boolean} privateDest
 * @property {'none'|'own'|'user'} creds
 * @property {'read'|'write'} actions
 * @property {Sensitivity} sensitivity
 * @property {boolean} untrusted
 * @property {boolean} vpcsc
 * @property {EncryptionMode} encryption
 * @property {boolean} hipaa
 * @property {boolean} dataResidency
 * @property {boolean} enableGovernance
 * @property {boolean} allowPreview
 * @property {SecretsStack} secretsStack
 * @property {IdpStack} idpStack
 * @property {SiemStack} siemStack
 * @property {string} project
 * @property {string} agent
 * @property {PillarOverride} ov_identity
 * @property {PillarOverride} ov_secrets
 * @property {PillarOverride} ov_gateway
 * @property {PillarOverride} ov_guardrails
 * @property {PillarOverride} ov_memory
 * @property {PillarOverride} ov_tools
 * @property {PillarOverride} ov_eval
 * @property {HavePart[]} have
 * @typedef {keyof Inputs} InputKey
 *
 * @typedef {string} SourceId
 * @typedef {{ kind: 'doc', id: SourceId, claim: string, quote: string, url: string, page: string, stage: 'GA'|'Preview'|'not stated', note: string, checked: string }} DocSource
 * @typedef {{ kind: 'none', id: SourceId, note: string }} NoneSource
 * @typedef {DocSource | NoneSource} Source
 *
 * @typedef {'needed'|'optional'|'notNeeded'|'unavailable'} Status
 * @typedef {'required'|'recommended'|'convention'|'chosen'} Basis
 * @typedef {'ga'|'preview'|'limited'|'unstated'} Stage
 * @typedef {null|'host'|'region'|'framework'|'gaOnly'|'needs'} Blocked
 *
 * @typedef {Object} Availability
 * @property {Stage} stage
 * @property {Blocked} blocked
 * @property {string} text
 * @property {SourceId[]} sources
 * @property {SourceId[]} disagrees
 *
 * @typedef {Object} Decision
 * @property {PartId} part
 * @property {Status} auto
 * @property {Status} status
 * @property {boolean} included
 * @property {'auto'|'on'|'off'} override
 * @property {Basis} basis
 * @property {string} rule
 * @property {string} why
 * @property {SourceId[]} sources
 * @property {Availability} availability
 * @property {InputKey[]} decidedBy
 * @property {PartId[]} needs
 * @property {PartId[]} neededBy
 * @property {boolean} have
 *
 * @typedef {Object} PillarOption
 * @property {string} id
 * @property {1|2|3} rank
 * @property {string} name
 * @property {string} shortName
 * @property {string} summary
 * @property {Stage} stage
 * @property {boolean} available
 * @property {string} [unavailableReason]
 * @property {string} sla
 * @property {string[]} pros
 * @property {string[]} cons
 * @property {SourceId[]} sources
 * @property {Partial<Inputs>} [selectPatch]   present on deploy, model, and resilience options to patch host, modelMode, or multiRegion directly
 *
 * @typedef {Object} PillarGuide
 * @property {string} provides
 * @property {string} whenToUse
 * @property {string} whenNotToUse
 * @property {SourceId[]} sources
 *
 * @typedef {Object} PillarRecommendation
 * @property {PillarId} pillar
 * @property {string} title
 * @property {PillarVerdict} verdict
 * @property {string} deferTrigger
 * @property {PillarOverride} override         always 'auto' for deploy, model, and resilience
 * @property {PillarOption} selectedOption
 * @property {PillarOption[]} options          ranked #1, #2, (#3)
 * @property {PillarGuide} guide
 * @property {InputKey[]} decidedBy
 * @property {SourceId[]} sources
 *
 * @typedef {Object} ResilienceProfile
 * @property {Criticality} criticality
 * @property {string} criticalityLabel
 * @property {MultiRegionMode} multiRegionRequested
 * @property {boolean} multiRegionActive
 * @property {'native'|'customer-engineered'|'single-region'} haMode
 * @property {string} haLabel
 * @property {string} [compensatingPattern]
 * @property {string} primaryRegion
 * @property {string | null} secondaryRegion
 * @property {string} topologyLabel
 * @property {string} rpoTarget
 * @property {string} rtoTarget
 * @property {string} blueprintNote
 * @property {string} verifiedSla
 * @property {string} drGapNote
 * @property {SourceId[]} sources
 *
 * @typedef {Object} ComponentInfo
 * @property {ComponentId} id
 * @property {PillarId} pillar
 * @property {string} title
 * @property {string} product
 * @property {string} role
 * @property {string} summary
 * @property {SourceId[]} sources
 *
 * @typedef {'model'|'mcp'|'agent'|'api'|'google'|'platform'|'blocked'} DestKind
 * @typedef {'sign-in'|'in-door'|'in-screen'|'run'|'model-ask'|'gov-check'|'as-itself'|'credential'|'out-check'|'out-screen'|'answer'|'reply-screen'|'record'} HopId
 *
 * @typedef {Object} Hop
 * @property {HopId} id
 * @property {ComponentId[]} nodes             unique ComponentIds rendered & highlighted for this hop
 * @property {PillarId | null} pillar
 * @property {PartId | null} part
 * @property {boolean} active
 * @property {string} title                    at most 4 words
 * @property {string} text
 * @property {SourceId[]} sources
 *
 * @typedef {'yes'|'partly'|'no'|'na'} Mark
 * @typedef {{ mark: Mark, text: string, sources: SourceId[] }} Cover
 * @typedef {Object} Destination
 * @property {DestKind} kind
 * @property {number} count
 * @property {string} label
 * @property {{ allowed: Cover, screened: Cover, judged: Cover }} covers
 * @property {SourceId[]} sources
 *
 * @typedef {Object} Plan
 * @property {Inputs} inputs
 * @property {Record<PartId, Decision>} decisions
 * @property {Record<PillarId, PillarRecommendation>} pillars
 * @property {ResilienceProfile} resilience
 * @property {boolean} apigeeExtProc
 * @property {boolean} multiRegionActive
 * @property {string | null} secondaryRegion
 * @property {{ in: boolean, mcp: boolean, a2a: boolean, model: boolean, any: boolean }} screenable
 * @property {{ in: boolean, out: boolean }} armorOn
 * @property {{ needed: boolean, why: string, sources: SourceId[] }} network
 * @property {boolean} watchOnly
 * @property {Hop[]} flow                      in request order
 * @property {Destination[]} destinations
 * @property {number} destinationCount
 * @property {{ recommended: number, defer: number, needed: number, optional: number, notNeeded: number, unavailable: number, preview: number, fixed: number }} counts
 *
 * @typedef {'apis'|'roles'|'network'|'armor-template'|'gateway-out'|'gateway-in'|'armor-attach'|'auth-provider'|'agent-roles'|'telemetry'|'deploy'|'register'|'auth-binding'|'access-policy'|'grant-data'|'governance-engine'|'governance-policy'|'publish-ge'|'verify'|'enforce'
 *   |'cloudrun-deploy'|'alb-armor-ingress'|'swp-egress'|'gke-ha-ingress'|'apigee-gateway'|'secret-manager'|'direct-armor'|'otlp-telemetry'|'genai-eval'|'wif-external'
 *   |'kms-ekm-key'|'hashicorp-vault'|'byo-idp-federation'|'provisioned-throughput'|'memory-sessions'|'sandbox-env'|'rag-grounding'|'byo-siem-export'} StepId
 *
 * @typedef {Object} Command
 * @property {'gcloud'|'file'|'python'|'rest'|'none'} tool
 * @property {string} [file]
 * @property {string} code
 * @property {SourceId[]} sources
 * @property {string} url
 *
 * @typedef {Object} Step
 * @property {StepId} id
 * @property {PartId[]} parts
 * @property {PillarId[]} pillars
 * @property {string} title
 * @property {string} why
 * @property {'project'|'agent'} scope
 * @property {StepId[]} after
 * @property {boolean} done
 * @property {boolean} fixedAtCreate
 * @property {Command[]} commands              never empty
 * @property {string[]} terraform
 * @property {SourceId[]} sources
 *
 * @typedef {'error'|'warn'|'info'} Level
 * @typedef {Object} Check
 * @property {string} id
 * @property {Level} level
 * @property {string} title
 * @property {string} text
 * @property {SourceId[]} sources
 * @property {PartId} [part]
 * @property {PillarId} [pillar]
 * @property {{ label: string, patch: Partial<Inputs> }[]} fixes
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
 * @typedef {Object} EvaluationDiff
 * @property {{ key: InputKey, label: string, from: string, to: string }[]} changedInputs
 * @property {{ pillar: PillarId, title: string, fromVerdict: PillarVerdict, toVerdict: PillarVerdict, fromOptionId: string, toOptionId: string, fromOptionName: string, toOptionName: string, reason: string }[]} pillarChanges
 * @property {{ field: string, from: string, to: string }[]} resilienceChanges
 * @property {Check[]} addedChecks
 * @property {Check[]} resolvedChecks
 * @property {{ added: StepId[], removed: StepId[], fromCount: number, toCount: number }} stepsDelta
 *
 * @typedef {{ title: string, detail: string, pillars: PillarId[], parts: PartId[], inputs: InputKey[], sources: SourceId[] }} DerivationStep
 * @typedef {{ text: string, tab?: InspectorTab, level?: Level }} StatusSegment
 * @typedef {'script'|'deploy'|'checklist'|'brief'} ExportId
 * @typedef {{ id: ExportId, label: string, language: 'bash'|'python'|'markdown', code: string }} Export
 * @typedef {{ found: { part: PartId, line: string }[], findings: Check[], unread: string[] }} ImportResult
 * @typedef {{ key: InputKey, code: string, type: 'choice'|'integer'|'boolean'|'text'|'parts', label: string, help: string, group: string, choices?: { value: string, label: string }[], min?: number, max?: number, pattern?: string, sources: SourceId[] }} Field
 *
 * @typedef {'blueprint'|'explain'|'compare'|'checks'|'setup'} InspectorTab
 * @typedef {Object} Ui
 * @property {ComponentId | PillarId | null} selected
 * @property {InspectorTab} tab
 * @property {boolean} leftOpen
 * @property {boolean} rightOpen
 * @property {boolean} present
 * @property {'inputs'|'picture'|'details'} pane
 * @property {number | null} hop
 * @property {boolean} skipDone
 * @property {ExportId} exportId
 * @property {number} zoom
 *
 * @typedef {Object} Model
 * @property {Evaluation} now
 * @property {Evaluation | null} baseline
 * @property {EvaluationDiff | null} diff
 * @property {{ canUndo: boolean, canRedo: boolean, undoLabel: string, redoLabel: string }} history
 * @property {boolean} isDefault
 * @property {ReadonlySet<InputKey>} userTouched
 * @property {InputKey[]} lastCoupled
 * @property {Ui} ui
 *
 * @typedef {Object} Actions
 * @property {(patch: Partial<Inputs>, options?: { label?: string, mergeKey?: string, flash?: boolean, couple?: boolean }) => void} change
 * @property {() => void} undo
 * @property {() => void} redo
 * @property {() => void} reset
 * @property {(patch: Partial<Ui>) => void} setUi
 * @property {(id: ComponentId | PillarId | null) => void} select
 * @property {(id: ComponentId | PillarId | null) => void} highlight
 * @property {(present?: boolean) => void} togglePresent
 * @property {() => void} toggleLeft
 * @property {() => void} toggleRight
 * @property {(zoom: number) => void} setZoom
 * @property {() => void} zoomFit
 * @property {() => void} zoomReset
 * @property {(group?: string, keys?: InputKey[]) => void} openInputs
 * @property {() => void} openCommands
 * @property {() => void} openImport               invoked by the top-bar "Check Config" button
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
 *
 * @typedef {{ el: HTMLElement, update: (model: Model) => void }} View
 */
```

### 7.1 Frozen Cross-Module Contracts
- **`js/names.js` (`COMPONENT_INFO` & `pillarOfComponent`)**:
  - `COMPONENT_INFO: Readonly<Record<ComponentId, ComponentInfo>>` defines title, product badge, canvas role, and component-specific `FACTS.md` summary for all **33** `ComponentId`s (keeping canvas `product`/`role` subtitles concise `<= 28` chars so PNG exports never truncate).
  - `pillarOfComponent(id: ComponentId | PillarId, inputs?: Inputs): PillarId` returns `id` directly if `id` is already in `PILLAR_IDS`, otherwise resolves the owning pillar from `COMPONENT_INFO[id].pillar` (special-casing `'caller'` -> `'identity'` when `inputs?.idpStack === 'byo-idp'`).
- **New v3 `StepId`s & doc-honesty sources (`js/steps.js`)**:
  - `'kms-ekm-key'` (`pillars: ['secrets']`, `after: ['apis']`, `tool: 'none'`): create Cloud KMS CMEK or Cloud EKM partner key (`Fortanix`, `Futurex`, `Thales` only) before creating Secret Manager, Memory Bank, or Agent Runtime (`kms-overview`, `kms-ekm-partners`, `kms-ekm-services`, `rt-cmek-at-create`, `mem-region-encryption-fixed`).
  - `'hashicorp-vault'` (`pillars: ['secrets']`, `after: ['network']`, `tool: 'none'`): customer-engineered HashiCorp Vault integration (`c-byo-hcv`, `gw-egress-default-deny` — no native Agent Runtime CLI flags in docs; authenticate via GCP IAM/WIF or CSI sidecar + allowlist Vault egress).
  - `'byo-idp-federation'` (`pillars: ['identity']`, `after: ['apis']`, `tool: 'none'`): configure Okta / Entra ID / SAML-OIDC federation (Workforce IF for human SSO within 1,000 req/min/org quota + Workload IF for automated workloads) (`byo-idp-workforce`, `byo-idp-workforce-vs-workload`, `alt-id-wif-external`).
  - `'provisioned-throughput'` (`pillars: ['model']`, `after: ['apis']`, `tool: 'none'`): reserve Gemini Provisioned Throughput (`us`/`eu` fixed-term commitment) or enable Model Garden 3P Anthropic Claude Marketplace entitlement & org policy (`mod-pt-overview`, `mod-pt-multiregion`, `mod-claude-maas`, `mod-claude-entitlement`, `mod-garden-org-policy`).
  - `'memory-sessions'` (`pillars: ['memory']`, `after: ['kms-ekm-key', 'apis']`, keyed off `pillarOpt(plan, 'memory')`: uses verified `ses-cmd-create-instance`, `ses-cmd-session-service`, `mem-cmd-create`, `mem-cmd-memory-service` templates for `mem-sessions`/`mem-memory-bank`; `tool: 'none'` when `mem-external-spanner` citing `c-rt-no-dr-docs`, `ha-spanner-sla`, `ha-firestore-sla`).
  - `'sandbox-env'` (`pillars: ['tools']`, `after: ['network', 'apis']`, uses verified `sb-cmd-code-create`, `sb-cmd-shell-create`, `sb-cmd-subnet`, `sb-cmd-network-attachment`, `sb-cmd-router`, `sb-cmd-nat`, `sb-cmd-firewall-allow`, `sb-cmd-firewall-deny`, `sb-cmd-egress-config` templates for Sandbox + PSC-I/NAT egress).
  - `'rag-grounding'` (`pillars: ['tools']`, `after: ['apis', 'kms-ekm-key']`, active when `ragMode !== 'none'`; uses verified `rag-sdk-connect` Python snippet for `rag-engine` and doc-honest `tool: 'none'` guidance citing `rag-search-rename`, `rag-search-acl`, `rag-search-sla`, `rag-search-google-grounding`, `rag-byo-alloydb-scann`, `rag-byo-spanner-vector` for other modes).
  - `'byo-siem-export'` (`pillars: ['eval']`, `after: ['telemetry']`, `tool: 'none'`): configure Cloud Logging Log Router sink -> Pub/Sub -> Dataflow -> Splunk HEC / Datadog Logs API + vendor-neutral OTel Collector (`byo-siem-log-router`, `byo-siem-splunk`, `byo-siem-datadog`, `byo-obs-otel-collector`), plus existing `eval-cmd-alert-policy` where Cloud Monitoring alerts are retained.
- **`js/summary.js` replacement contracts**:
  - `headline(evaluation)` summarizes **10 pillars** (active recommended count out of 10 + host + model mode + state mode + SLA/RPO posture).
  - `statusLine(evaluation)` returns compact `StatusSegment[]` for the center Posture Strip (`RPO/RTO`, `Verified SLA`, `Checks`, `Steps`).
  - `derivationSteps(evaluation)` replaces v2's 6 steps across 8 pillars with 7 worked steps covering all 10 pillars (`Compute & Resilience`, `Model Availability`, `Identity & IdP`, `Secrets & KMS`, `Gateway & Guardrails`, `Memory & State`, `Tools, Sandbox & Evals`).
- **`tools/check-copy.mjs` & `js/glossary.js`**:
  - Add uppercase `EXPANSIONS` entries with plain-English regexes (never dumping into `KNOWN` so customer-facing text stays self-explanatory): `EKM`, `HSM`, `HCV`, `IDP`, `SSO`, `HEC`, `APM`, `MAAS`, `PT`, `SECOPS`, `CSI`, `KMIP`, `RAG`, `TTL`, `OTEL`, `SPIFFE`, `IAP`, `ACL`, `AXT`, `KNN`, `ANN` (plus `SAML`, `OIDC` already in `KNOWN`; keep `IdP`, `MaaS`, `SecOps`, `Agent Garden`, `Agents CLI`, `GEAP Topology` defined in `js/glossary.js`).

---

## 8. Review log

Reviewed by `critic` (`#162`) and `arch-auditor` (`#188`):
- **v3.0 (`#162`, `critic`)**:
  - **[blocker] #1 (`memory-cmek-global-conflict`, `encryption`, and `dataResidency` traps)**: **Accepted.** Split `cmek-multiregion-conflict` (for `host === 'runtime' && multiRegionActive && encryption !== 'google-managed'`) from `memory-cmek-global-conflict` (standalone `Sessions`/`Memory Bank` CMEK vs `global` endpoint); updated `coupledDefaults` so `sensitivity -> 'regulated'` never auto-sets `cmek` on multi-regional `Agent Runtime`; added `memory-residency-ml-processing` (`warn`) for `memory-bank` + `dataResidency`.
  - **[blocker] #2 (`model-multiregion-psc` & `eu` UK/CH exclusion)**: **Accepted.** Scoped `model-multiregion-psc` to `privateDest && (modelMode === 'gemini-pt' || (host === 'runtime' && multiRegionActive))` and added `eu-uk-ch-residency-exclusion` (`warn`) for `europe-west2`/`europe-west6` (`mod-multiregion-residency`).
  - **[blocker] #3 (Incomplete frozen `js/types.js` & missing `Hop.nodes`/`StepId`/`summary.js`/hash contracts)**: **Accepted.** Published complete `js/types.js` contracts, `COMPONENT_INFO`/`pillarOfComponent`, `Hop.nodes: ComponentId[]`, all 7 new `StepId`s with exact `FACTS.md` / `tool: 'none'` sources, `summary.js` replacement contracts, `Actions`/`Ui`/`Model` (`userTouched`, `lastCoupled`, `openImport`), and v2->v3 hash migration (`#p.observe`->`ov_eval`, `#p.catalog`->`ov_tools`, `#t=plan`->`blueprint`); unified `Compare` tab naming in §2 ASCII diagram.
  - **[blocker] #4 (`1280×720` initial zoom math & uncropped export)**: **Accepted.** Adjusted rail widths (`272px` Left / `352px` Right), specified auto-collapse of Left workbench below `1360px` (`1280×720` retains `892px` center width), and mandated pan/zoom reset in `diagram-export.js`.
  - **[should] #5 (`secrets`: Cloud KMS/EKM as key layer rather than mutually exclusive with Secret Manager/Auth Manager)**: **Accepted.** Separated vault/credential ranked options from the attached `kms-ekm` encryption key layer, and updated `ekm-partner-constraint` to cite `kms-ekm-services`.
  - **[should] #6 (`identity`: preserve `Agent Identity` on `runtime + gw-managed` with `byo-idp`)**: **Accepted.** Modeled `idp-byo` (`Okta / Entra ID`) as the external federation layer (`caller -> idp-byo -> identity`) so GCP workload identity remains active (`D-GW-ID`).
  - **[should] #7 (`tools` + `sandbox` with 0 tools, `model` `selectPatch`, and `eval-telemetry-prerequisite`)**: **Accepted.** Added `tools-sandbox-egress` when `sandbox && 0 external tools`, specified catalog surface inside `tools`, added `selectPatch` on all `model` options, and extended `eval-telemetry-prerequisite` to all frameworks (including ADK `eval-adk-env`).
  - **[nit] #8 (`tools/check-copy.mjs` acronym regex & plain-English expansions)**: **Accepted.** Specified uppercase `EXPANSIONS` keys and matching `js/glossary.js` definitions.
- **v3.1 (`#188`, owner screenshot + `arch-auditor`) — Accepted**:
  - Expanded `ComponentId`s from `24` -> `32` discrete boxes (`1 service = 1 box`: split `model-armor`/`semantic-gov`, `auth-manager`/`secret-manager`/`hashicorp-vault`, `sessions`/`memory-bank`, `cloud-trace-log`/`log-router-pubsub`/`external-siem`, `tools-mcp`/`dest:a2a`/`dest:api`); removed `compactDestinations()`.
  - Widened SVG canvas to `1600×860` (`1600×810` export) single-region and `1880×1000` (`1880×950` export) multi-region with `w >= 202–246px` cards and PNG fallback font width guards.
- **v3.2 (`#199`, owner architectural accuracy & clean-canvas pass) — Accepted**:
  - Enforced authoritative launch stages (`id-regions` GA vs Preview-only `us-west8`/`europe-west6`/`europe-west8` for `auth` and `identity`; `uap-status-egress-ga`/`uap-status-rn` GA for egress UAP; `arm-gw-ga` GA for Model Armor on gateway; `am-3lo-vault` own vault), keeping Preview strictly for truly Preview/Limited-Preview features; component Explain headers always show that component's own stage.
  - Enforced **Zero Ghost / Bypassed / Redundant Boxes**: un-deployed/bypassed boxes (`gateway-in` under GE or deferred, public edge under GE+Runtime, `kms-ekm` under Google-managed encryption, redundant `secret-manager` when `auth-manager` handles all tool creds, deferred `model-armor`, disabled `semantic-gov`, manual `eval-engine`, stateless `sessions`/`memory-bank`/`spanner-dr`, cloud-native `log-router-pubsub`/`external-siem`) are omitted completely from the SVG rather than drawn dimmed/bypassed.
  - Generalized auth patterns into **Federated (SPIFFE / OIDC, secretless)** (GCP IAM, HCV JWT/OIDC `sub`, AWS STS/Entra) vs **Brokered (Auth Manager + Agent Registry Auth Binding -> Egress Gateway)** vs direct Secret Manager / HCV fallback.
- **v3.3 (`#217` `gcp-expert`, `#218` `ui-designer`, `#219`/`#220` spanning planes, `#221` `facts-rag`) — Accepted**:
  - Added full **Search & RAG** coverage (`ragMode` input, `rag-grounding` `ComponentId` -> **33** boxes, `rag-grounding` `StepId` -> **38** steps, `Enterprise RAG + Memory` defaults `ragMode: 'vertex-ai-search'`, 4 `rag-*` checks covering RAG Engine no-residency/AXT, region allowlist/immutable CMEK, confused-deputy ACLs, and Google Search public-web scope).
  - Resolved all 11 remaining `gcp-expert` accuracy/consistency findings (`alb-armor-ingress` GKE Zonal NEGs vs Cloud Run Serverless NEGs; `cloudrun-deploy`/GKE identity flags decoupled from registry flags; `memory-sessions` + `export.js` keyed off `pillarOpt(plan, 'memory')`; `network` step gated on `gatewayOut`; `secrets` deferred when `creds==='none'` & no external-llm/CMEK/EKM/HCV; `eval` stays active for `byo-siem` even on `evalMode==='manual'`; `memory-residency-ml-processing` region-scoped; `ge-region` escalated to `warn` outside US/EU; `hybrid-apigee` fixed with `creds:'own'` & `allowPreview:false`; GA Log Router/OTLP stage preserved; redundant `telemetry` step suppressed on non-Runtime hosts with `otlp-telemetry`).
  - Applied all `ui-designer` fixes (dropdown-only `[Archetypes v]` eliminating `1500–1920px` overlaps, `.bar-*` mobile bar classes, `1024px` drawer collapse + flex-wrap `.stage-head`, `.is-wide` `actions` grid fixing left horizontal scroll, SVG step badge offsets & `"SPIFFE JWT"`, single primary CTA hierarchy, `Posture` non-link-soup + clean `.posture-diff-chip`, Blueprint vertical pill alignment, Explain active-choice muted badge & stage filter, thin scrollbars, chevron rail toggles) and upgraded the SVG diagram to **Wide Spanning Horizontal Plane Bars** (`GLOBAL EDGE & ROUTING`, `MULTI-REGION DURABLE STATE`, `SECURITY, GOVERNANCE & ENCRYPTION`, `OBSERVABILITY, AUDIT & EVALUATION`).
