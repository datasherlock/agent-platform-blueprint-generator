# Architecture Diagram Icons

This repository ships official Google Cloud product and category icons in [`js/icon-pack.js`](../js/icon-pack.js) alongside neutral MIT-licensed fallback glyphs in [`js/icons.js`](../js/icons.js).

## Provenance, `ICON_STYLE` Switch & Ownership Notice

- **Official Source URL:** `https://cloud.google.com/icons?hl=en` (plus `https://docs.cloud.google.com/gemini-enterprise-agent-platform/overview?hl=en` overview diagram `gemini-platform-overview-diagram.svg`)
- **Downloaded Date:** `2026-12-10`
- **Archives Used (`core-products-icons.zip`, `category-icons.zip`, `google-cloud-legacy-icons.zip`; PDF artwork is never imported):**
  - `core-products-icons.zip` (19 4-color core product SVGs -> `source: 'gcp-official'`)
  - `category-icons.zip` (26 2-color product category SVGs -> `source: 'gcp-category'`)
  - `google-cloud-legacy-icons.zip` (216 2-tone per-product SVGs -> `source: 'gcp-legacy'`, visually verified to exclude rendering defects)
- **Official PDF vs Webpage Policy & One-Line `ICON_STYLE` Switch:**
  - `https://cloud.google.com/icons?hl=en` offers `Legacy console icons` (`google-cloud-legacy-icons.zip`) with *"Download the legacy Google Cloud icons in SVG and PNG format for your projects (ZIP)."*
  - `google-cloud-product-icons.pdf` (*Updated: May 2026*) notes on p.2–3 that Google Cloud simplified 250+ icons to core + category sets (`"the 2-tone blue icons in console will be deprecated by the end of 2025"`), and on **p.33** states: **`"Please note, these icons should not be used as of 2026."`**
  - Because the 2025 core+category system maps 7 unrelated Security/Identity cards onto one person-in-shield icon and 4 Networking/WAF/ALB/Gateway cards onto one mesh icon, `js/icon-pack.js` keeps **both** mappings behind a single exported switch:
    - `export const ICON_STYLE = 'product';` (**default**): uses exact per-product icons from `core-products-icons.zip` first, then `google-cloud-legacy-icons.zip` only when the card shows that exact product (never borrowed for a different product), and uses 2025 `category-icons.zip` icons for newer Agent Platform products where Google publishes no standalone product icon.
    - Flip to `'category-2025'` to use `CATEGORY_2025_ICON_PACK` strictly (`core-products-icons.zip` + `category-icons.zip`, zero legacy icons).
- **Gemini & Newer Agent Platform Parts:** PDF p.4 lists `Gemini [Code Assist; Enterprise, etc]*` among core products, but `core-products-icons.zip` omits a Gemini vector SVG and ships `VertexAI-512-color.svg` (while `gemini_2025.svg` on `docs.cloud.google.com` wraps a 3.1 MB base64 PNG raster). Gemini endpoints therefore use the 2025 `AI / Machine Learning` category icon in `'product'` mode (and `VertexAI` in `'category-2025'`). Agent Runtime, Agent Registry, and Agent Gateway follow `gemini-platform-overview-diagram.svg` (`AI / Machine Learning`), while Agent Identity, Auth Manager, Model Armor, Semantic Governance, Access Policy, Sessions, Memory Bank, Agent Search, RAG Engine, Sandbox, and Evaluation use their most specific 2025 category icons because Google publishes no dedicated per-product icon for them.
- **Ownership & Licence Carve-out:** Official Google Cloud icons and product names are the property and trademarks of Google LLC, are **not** covered by this repository's MIT licence (`LICENSE`), and are included unmodified (geometry, fills, strokes, and `<defs>` masks intact; `<style>` class selectors resolved inline and `<defs>`/`<filter>`/`<mask>` IDs uniquely prefixed per icon key so multi-icon SVGs never collide) solely to label Google Cloud products in architecture diagrams as provided on Google's icons page (`"for your diagrams, technical documentation, and more"`).

## Removing Official Icons (Neutral MIT-Only Fallback)

[`js/icons.js`](../js/icons.js) keeps full neutral geometric line-art glyphs (`GENERIC_ICONS`, `viewBox="0 0 20 20"`, `source: 'generic'`) for every component and falls back cleanly whenever `ICON_PACK` is `null` or missing a key. To remove all Google Cloud icon artwork from a fork or redistribution, edit [`js/icon-pack.js`](../js/icon-pack.js) to:

```js
export const ICON_PACK = null;
```

Third-party, customer-operated, and external nodes listed in `ALWAYS_GENERIC_IDS` (`14` entries) always render `generic` glyphs even when `ICON_PACK` is active.

## Complete Icon Mapping (`iconIdFor(kind, product)`)

| `iconId` | Component / Product Condition | `'product'` Source (`ICON_STYLE = 'product'`) | `'category-2025'` Source | Notes |
|---|---|---|---|---|
| `apigee-edge` | `apigee-edge`, `gateway-in`/`gateway-out` (`Apigee *`) | `core`: `Apigee-512-color-rgb.svg` (`gcp-official`) | Same | Core Apigee icon for Apigee Gateway, Proxy, Checks, Egress. |
| `apigee-api-hub` | `catalog` (`Apigee API Hub`) | `core`: `Apigee-512-color-rgb.svg` (`gcp-official`) | Same | Apigee API hub belongs to the Apigee core product family. |
| `cloud-run` | `compute` (`*Cloud Run*`) | `core`: `CloudRun-512-color-rgb.svg` (`gcp-official`) | Same | Core Cloud Run icon. |
| `cloudrun-facade` | `cloudrun-facade` | `core`: `CloudRun-512-color-rgb.svg` (`gcp-official`) | Same | Multi-region Cloud Run routing facade. |
| `gke` | `compute` (`*GKE*` / `*Kubernetes*`) | `core`: `GKE-512-color.svg` (`gcp-official`) | Same | Core GKE icon. |
| `gke-mcg` | `gke-mcg` (`Multi-Cluster Gateway`) | `core`: `GKE-512-color.svg` (`gcp-official`) | Same | GKE Multi-Cluster Gateway controller. |
| `spanner-dr` | `spanner-dr` (`*Spanner*`), `rag-grounding` (`*Spanner*`) | `core`: `CloudSpanner-512-color.svg` (`gcp-official`) | Same | Core Spanner icon (`Firestore · Spanner (ACID)` prioritizes Spanner). |
| `firestore` | `spanner-dr` (`*Firestore*` without `Spanner`) | `legacy`: `firestore/firestore.svg` (`gcp-legacy`) | `category`: `Databases-512-color.svg` | Exact Firestore per-product icon when standalone. |
| `byo-vector` | `rag-grounding` (`*AlloyDB*` / `BYO Vector`) | `core`: `AlloyDB-512-color.svg` (`gcp-official`) | Same | Core AlloyDB icon for AlloyDB ScaNN vector search. |
| `dest:data` | `dest:data` (`GCP Data (BQ / GCS)`) | `core`: `BigQuery-512-color.svg` (`gcp-official`) | Same | Core BigQuery icon. |
| `cloud-storage` | `dest:data` (`Cloud Storage` / `GCS only` without `BQ`) | `core`: `Cloud_Storage-512-color.svg` (`gcp-official`) | Same | Core Cloud Storage icon. |
| `model-vertex` | `model-endpoint` (`Model Garden*`) | `core`: `VertexAI-512-color.svg` (`gcp-official`) | Same | Core Vertex AI icon for Model Garden 3P MaaS. |
| `model-gemini` | `model-endpoint` (`Gemini*`, default) | `category`: `AIMachineLearning-512-color.svg` (`gcp-category`) | `core`: `VertexAI-512-color.svg` | No vector Gemini icon in official ZIPs; uses `AI / ML` category. |
| `cloud-armor` | `cloud-armor` | `legacy`: `cloud_armor/cloud_armor.svg` (`gcp-legacy`) | `category`: `Networking-512-color-rgb.svg` | Exact Cloud Armor brick-wall shield icon. |
| `global-alb` | `global-alb`, `gateway-in` (`*ALB*` / `*Load Balanc*`) | `legacy`: `cloud_load_balancing/cloud_load_balancing.svg` (`gcp-legacy`) | `category`: `Networking-512-color-rgb.svg` | Exact Cloud Load Balancing icon. |
| `secret-manager` | `secret-manager`, `secrets` | `legacy`: `secret_manager/secret_manager.svg` (`gcp-legacy`) | `category`: `SecurityIdentity-512-color.svg` | Exact Secret Manager `[***]` icon. |
| `kms-ekm` | `kms-ekm` (`Customer-Managed Keys` / `Cloud KMS`) | `legacy`: `key_management_service/key_management_service.svg` (`gcp-legacy`) | `category`: `SecurityIdentity-512-color.svg` | Exact Cloud KMS key-in-shield icon. |
| `cloud-ekm` | `kms-ekm` (`External Key Manager` / `*EKM*`) | `legacy`: `cloud_ekm/cloud_ekm.svg` (`gcp-legacy`) | `category`: `SecurityIdentity-512-color.svg` | Exact Cloud EKM external key icon. |
| `identity-iam` | `identity` (`Custom Service Account` / `IAM SA`) | `legacy`: `identity_and_access_management/identity_and_access_management.svg` (`gcp-legacy`) | `category`: `SecurityIdentity-512-color.svg` | Exact IAM badge icon. |
| `identity-wif` | `identity` (`*WIF*` / `*Workload Identity*`) | `legacy`: `workload_identity_pool/workload_identity_pool.svg` (`gcp-legacy`) | `category`: `SecurityIdentity-512-color.svg` | Exact Workload Identity Pool badge icon. |
| `identity` | `identity` (`Agent Identity (SPIFFE)`, default) | `category`: `SecurityIdentity-512-color.svg` (`gcp-category`) | Same | No dedicated Agent Identity icon; Security & Identity category. |
| `auth-manager` | `auth-manager` (`Agent Auth Manager`) | `category`: `SecurityIdentity-512-color.svg` (`gcp-category`) | Same | No dedicated Auth Manager icon; Security & Identity category. |
| `access-uap` | `access-uap` (`IAM Unified Access`) | `category`: `SecurityIdentity-512-color.svg` (`gcp-category`) | Same | No dedicated UAP icon; Security & Identity category. |
| `model-armor` | `model-armor`, `guardrails` | `category`: `SecurityIdentity-512-color.svg` (`gcp-category`) | Same | No dedicated Model Armor icon; Security & Identity category. |
| `semantic-gov` | `semantic-gov` (`Semantic Governance`) | `category`: `SecurityIdentity-512-color.svg` (`gcp-category`) | Same | No dedicated Semantic Governance icon; Security & Identity category. |
| `cloud-trace-log` | `cloud-trace-log` (`Cloud Trace & Logs` / `*Trace*`) | `legacy`: `trace/trace.svg` (`gcp-legacy`) | `category`: `Observability-512-color.svg` | Exact Cloud Trace icon (prioritized when card shows both). |
| `cloud-logging` | `cloud-trace-log` (`Cloud Logging` without `Trace`) | `legacy`: `cloud_logging/cloud_logging.svg` (`gcp-legacy`) | `category`: `Observability-512-color.svg` | Exact Cloud Logging icon when standalone. |
| `log-router-pubsub` | `log-router-pubsub` (`Log Router → Pub/Sub`) | `legacy`: `pubsub/pubsub.svg` (`gcp-legacy`) | `category`: `DataAnalytics-512-color.svg` | Exact Cloud Pub/Sub event mesh icon. |
| `agent-runtime` | `compute` (`Agent Runtime` / default), `deploy` | `category`: `AIMachineLearning-512-color.svg` (`gcp-category`) | `category`: `Agents-512-color.svg` | Matches `gemini-platform-overview-diagram.svg` (`AI / ML`). |
| `agent-registry` | `catalog` (`Agent Registry` / default) | `category`: `AIMachineLearning-512-color.svg` (`gcp-category`) | `category`: `Agents-512-color.svg` | Matches `gemini-platform-overview-diagram.svg` (`AI / ML`). |
| `gateway-in` | `gateway-in` (`Agent Gateway`, default), `gateway` | `category`: `AIMachineLearning-512-color.svg` (`gcp-category`) | `category`: `Networking-512-color-rgb.svg` | Matches `gemini-platform-overview-diagram.svg` (`AI / ML`). |
| `gateway-out` | `gateway-out` (`Agent Gateway Egress`, default) | `category`: `AIMachineLearning-512-color.svg` (`gcp-category`) | `category`: `Networking-512-color-rgb.svg` | Matches `gemini-platform-overview-diagram.svg` (`AI / ML`). |
| `swp` | `gateway-out` (`Secure Web Proxy` / `SWP`) | `category`: `Networking-512-color-rgb.svg` (`gcp-category`) | Same | No dedicated SWP icon; Network Security sits under Networking. |
| `sessions` | `sessions`, `memory` | `category`: `Databases-512-color.svg` (`gcp-category`) | `category`: `Agents-512-color.svg` | No dedicated Sessions icon; Databases category. |
| `memory-bank` | `memory-bank` (`Vertex Memory Bank`) | `category`: `Agents-512-color.svg` (`gcp-category`) | `core`: `VertexAI-512-color.svg` | No dedicated Memory Bank icon; AI Applications & Agents category. |
| `rag-agent-search` | `rag-grounding` (`Agent Search` / `Vertex AI Search*`) | `category`: `Agents-512-color.svg` (`gcp-category`) | Same | No dedicated Search icon; AI Applications & Agents category. |
| `rag-engine` | `rag-grounding` (`Vertex AI RAG Engine`) | `category`: `AIMachineLearning-512-color.svg` (`gcp-category`) | `core`: `VertexAI-512-color.svg` | No dedicated RAG Engine icon; AI / Machine Learning category. |
| `sandbox-exec` | `sandbox-exec` (`Code Sandbox`) | `category`: `Containers-512-color.svg` (`gcp-category`) | `category`: `Compute-512-color.svg` | No dedicated Sandbox icon; Containers category. |
| `eval-vertex` | `eval-engine` (Vertex AI Evaluation / Monitor) | `category`: `ManagementTools-512-color.svg` (`gcp-category`) | `core`: `VertexAI-512-color.svg` | No dedicated Evaluation icon; Management Tools category. |
| `resilience` | `resilience` | `category`: `Operations-512-color.svg` (`gcp-category`) | Same | Multi-region HA/DR posture maps to Operations category. |
| `caller` | `caller` | `generic` | Same | Customer/end-user actor stays neutral generic. |
| `idp-byo` | `idp-byo` (`Okta / Entra ID`) | `generic` | Same | Third-party IdP stays neutral generic. |
| `hashicorp-vault` | `hashicorp-vault` | `generic` | Same | Third-party HashiCorp Vault stays neutral generic. |
| `ekm-custody` | `ekm-custody` (`Fortanix / Futurex / Thales`) | `generic` | Same | Third-party key custody partner stays neutral generic. |
| `external-siem` | `external-siem` (`Datadog / Splunk`) | `generic` | Same | Third-party SIEM stays neutral generic. |
| `external-compute` | `compute` (`*External*`) | `generic` | Same | Customer-hosted non-GCP runtime stays neutral generic. |
| `gateway-custom` | `gateway-in` / `gateway-out` (`*Custom*`) | `generic` | Same | Customer-managed non-GCP gateway stays neutral generic. |
| `external-llm` | `model-endpoint` (`External LLM*`, `Claude*`, `OpenAI*`) | `generic` | Same | External third-party model API stays neutral generic. |
| `external-vector` | `rag-grounding` (`Pinecone / Weaviate / Atlas`, `External Vector*`) | `generic` | Same | External third-party vector store stays neutral generic. |
| `google-search` | `rag-grounding` (`Google Search`, `Web Search*`) | `generic` | Same | Public web search endpoint outside VPC stays neutral generic. |
| `eval-byo` | `eval-engine` (`RAGAS / DeepEval (BYO)`, `Offline BYO*`) | `generic` | Same | Third-party OSS evaluation suite stays neutral generic. |
| `tools-mcp` | `tools-mcp`, `tools` | `generic` | Same | Customer/3P MCP tool servers stay neutral generic. |
| `dest:a2a` | `dest:a2a` | `generic` | Same | External peer A2A agents stay neutral generic. |
| `dest:api` | `dest:api` | `generic` | Same | External REST & SaaS APIs stay neutral generic. |
