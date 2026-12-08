# Agent Control Plane Planner: specification

Status: FINAL for build (draft 3). Reconciled against the full `docs/FACTS.md` (checked 2026-12-08) and revised after one review round (section 20).

Read `docs/REQUIREMENTS.md` first. This file says how the app meets it. Product behaviour comes only from `docs/FACTS.md`. A name in code font such as `gw-needs-identity` is a fact id in that file; `GW-5`, `ARM-2` and the like are its numbered rules (FACTS section 5). Ids starting `c-` are this tool's own conventions (section 5.7): they are not documentation and are labelled so on screen.

## 1. The one idea

The user fills in one sentence about one agent. The page shows the control-plane plan for that agent as a picture of one request passing through each control service, and explains each one's presence or absence with a reason and a source.

| Spark Config Calculator | This app |
|---|---|
| Sentence: cluster and job | Sentence: the agent, who uses it, what it reaches, how sensitive |
| Answer: executors, cores, heap | Answer: control services in the plan, steps to set up |
| Picture: node and executor memory layout | Picture: the path of one request, with what each stop covers and does not cover |
| Five worked steps | Six worked steps (section 8.1) |
| Settings with reasons | Control services with reasons; setup steps with reasons |
| Checks with fixes | Checks with fixes |
| spark-submit, gcloud, XML | A setup script, the deploy snippet, a checklist |
| Paste a spark-submit | Paste a setup script or deploy snippet |

## 2. Words used on screen

In code the nine things the planner decides on are **parts** (`PartId`). On screen they are **control services**. Plain name first, product name second. The plain name is used in the picture and the headline; the product name is the second line of a picture node, the Explain title, the glossary and the commands.

| Part id | Plain name | Product name | One line (Explain, under the name) | Facts |
|---|---|---|---|---|
| `identity` | Own identity | Agent Identity | The agent gets an identity of its own, so access is granted to this agent and no other. | `id-own-id`, `id-least-access` |
| `gatewayIn` | Front door | Agent Gateway (Client-to-Agent) | A checkpoint for requests coming in to the agent. Content screening can be attached to it. | `gw-door`, `gw-both-ways`, `az-ingress-one-policy` |
| `gatewayOut` | Exit door | Agent Gateway (Agent-to-Anywhere) | A checkpoint for everything the agent calls, its AI model included. | `gw-door`, `gw-both-ways`, `gw-outbound` |
| `registry` | Approved list | Agent Registry | The list of agents, tool servers and services that access rules refer to. | `reg-directory` |
| `access` | Access rules | IAM Unified Access Policies | Rules that say which agent may reach which destination. Everything else is blocked. | `uap-links-identity`, `gw-blocked-by-default` |
| `armor` | Content screening | Model Armor | A filter attached to a door that looks for attacks, leaked data and harmful content. | `arm-screens` |
| `governance` | Action rules | Semantic governance policies | Your business rules in plain language, checked before each action the agent's model proposes. | `gov-every-action`, `gov-plain-rules` |
| `auth` | Credentials vault | Agent Identity auth manager | Holds the keys and sign-ins the agent uses on outside services, so its code never does. | `am-what`, `id-no-raw-password` |
| `telemetry` | Activity records | Agent observability | Traces, logs and measurements of what the agent did. | `obs-visibility` |

Drawn but not parts: **the caller**, **the agent** in its host, and **the destinations** (the AI model first among them).

Other fixed wording:

- "Tool server" is the plain name for an MCP server; first use in any card reads "tool server (MCP server)".
- Dry-run is "watch-only": "the door watches and logs; it blocks nothing yet" (`dry-iap-not-enforced`).
- The product is "Gemini Enterprise Agent Platform" once (bar subtitle and About), then "the platform". Never "Gemini platform" (FACTS section 1).
- Hosts, plain then product: "Google's managed service (Agent Runtime)", "serverless containers (Cloud Run)", "our Kubernetes cluster on Google Cloud (GKE)", "Kubernetes outside Google Cloud".
- Frameworks: "Google's agent kit (ADK)", "LangGraph", "LangChain", "LlamaIndex", "AG2", "our own code".
- Launch stages: "generally available", "Preview", "Limited Preview (allowlist)", and where the page has no label "no launch stage stated". `not stated` is never shown as generally available.
- Never "must" or "requires" unless the basis tier is `required`.

Copy rules, checked by `tools/check-copy.mjs` (A23): main-screen sentences at most 25 words; hop titles at most 4 words; tab, dialog and card headings at most 6; check titles and step titles at most 12 (they are one-sentence statements); no acronym without its expansion in the same card.

## 3. Screen

### 3.1 Desktop (861 px and wider): no page scroll

```
+------------------------------------------------------------------------------------------------+
| bar: brand + subtitle     Examples: [pill] [pill] [pill]     undo redo | Check a config | Share v | theme | ? |
+------------------------------------------------------------------------------------------------+
| LEAD (one band: sentence left, answer right)                                                   |
|  An agent built with [Google's agent kit (ADK)] runs on      |  5 of 9 control services in your plan |
|  [Google's managed service (Agent Runtime)], is used by      |  10 steps to set up              |
|  [people through our app], reaches [2 tool servers and       |  No warnings · 6 notes · 1 choice fixed at creation |
|  Google Cloud data] and handles [internal] data. It [only reads]. |  [All inputs] [Get the commands] |
+------------------------------------------------------------------------------------------------+
| [inputs drawer:   |  STAGE: the picture                               | INSPECTOR             |
|  closed by        |  header: legend · Follow a request                | Plan Explain Checks Setup |
|  default; can     |  caller > front door > agent > exit door > destinations | ...             |
|  dock here]       |  ---------------- activity records -------------  |                       |
|                   |  caption (walk-through)                           |                       |
+------------------------------------------------------------------------------------------------+
| foot: credits · "Checked against Google Cloud documentation on 2026-12-08" · not affiliated    |
+------------------------------------------------------------------------------------------------+
```

- Bar subtitle, always visible on desktop: "What does your AI agent need to run safely on Google Cloud? Describe it; the plan updates as you change it."
- Page grid: `grid-template-rows: auto auto minmax(0, 1fr) auto; height: 100dvh`. Work row: `minmax(0, 1fr) 372px`; with the drawer docked `320px minmax(0, 1fr) 348px`.
- The nine control services are **not** repeated as chips in the lead: the picture is the status display.
- From 861 to 1239 px wide the inspector drops under the stage and the page may scroll (the reference app makes the same concession).

Height budget at 1280x720, which piece 4 is checked against (A20):

| Band | Height |
|---|---|
| Bar | 48 px |
| Lead (sentence up to three lines of 28 px, padding) | at most 124 px |
| Foot | 28 px |
| Work row | at least 520 px |
| ... stage header (legend, Follow a request) | 40 px |
| ... picture | at least 380 px: exit door with four rows of 36 px; destinations up to seven rows of 40 px |
| ... records rail | 36 px |
| ... caption | 48 px |

With the default plan and each example, nothing scrolls at page level and the stage does not scroll internally at 1280x720 and 1440x900. The inspector may scroll internally.

### 3.2 Mobile (860 px and narrower)

Bar (subtitle hidden, examples in a menu), lead (sentence wraps above the answer), then one pane at a time from a bottom switcher: **Picture**, **Details**, **All inputs**. The picture uses its vertical layout (section 7.6).

### 3.3 First paint

Theme is set before first paint from `localStorage` or `prefers-color-scheme` by an inline script. `app.js` renders the default plan synchronously: no loading state, no empty state (A1).

### 3.4 The About dialog ("?")

Static text in `index.html`, glossary chips filled by script. Sections:

1. **The method**, six lines mirroring section 8.1.
2. **This tool's own rules**: the conventions of section 5.7, word for word, with "Not in the documentation" as the heading.
3. **Left out on purpose**: cost, latency, token budgets (coming soon: `tok-coming-soon`), Sessions and Memory Bank (runtime state, not control plane), several agents in one plan.
4. **What it cannot know**: whether your destinations stream, how your organisation's policies are set, whether your project is on a Preview allowlist. "Treat the plan as a sound first draft; start doors in watch-only mode and read the logs."
5. **Keyboard**: undo, redo, Esc, arrow keys in the walk-through.
6. **Terms, in plain words**: glossary chips.

## 4. Inputs

### 4.1 The sentence

```
An agent built with [framework] runs on [host], is used by [callers], reaches [destinations] and handles [sensitivity] data. It [actions].
```

Six blanks, each a button that opens a popover anchored to it with the control(s), a one-line help, and a "More inputs" link that opens the drawer at that group.

| Blank | Inputs edited in its popover | Text in the blank |
|---|---|---|
| framework | `framework` | Google's agent kit (ADK) · LangGraph · LangChain · LlamaIndex · AG2 · our own code |
| host | `host`, `region` | Google's managed service (Agent Runtime) · serverless containers (Cloud Run) · our Kubernetes cluster on Google Cloud (GKE) · Kubernetes outside Google Cloud |
| callers | `callers` | people through our app · employees in Google's workplace assistant (Gemini Enterprise) · other agents · scheduled jobs |
| destinations | `mcpServers`, `otherAgents`, `apis`, `googleData`, `model`, `creds` | Non-zero items joined with commas and "and": "2 tool servers", "1 other agent", "3 outside APIs", "Google Cloud data", "an outside AI model". Nothing set: "only its AI model". If `creds = user`: ", signing in as the user" is appended. |
| sensitivity | `sensitivity` | public · internal · personal or confidential · regulated |
| actions | `actions`, `untrusted` | only reads · can change things. If `untrusted`: " and reads outside content" is appended. |

### 4.2 All inputs

`Code` is the URL hash key. Defaults describe a common first production agent.

| Key | Code | Type | Default | Values / limits | Group | Label and one-line help |
|---|---|---|---|---|---|---|
| `framework` | `fw` | choice | `adk` | `adk`, `langgraph`, `langchain`, `llamaindex`, `ag2`, `custom` | Agent | Built with. What the agent's code is written in. (`rt-fw-adk-full`, `rt-fw-sdk-templates`, `rt-fw-custom`) |
| `host` | `h` | choice | `runtime` | `runtime`, `cloudrun`, `gke`, `other` | Agent | Runs on. Where the agent's code runs. |
| `region` | `r` | choice | `us-central1` | the 23 regions of `loc-features` | Agent | Region. Decides which control services are available and where data rests. (`loc-residency`) |
| `env` | `e` | choice | `production` | `trying`, `production` | Agent | Stage of work. Trying it out, or going to production. |
| `callers` | `c` | choice | `app` | `app`, `ge`, `agents`, `jobs` | Callers | Used by. Who or what sends it requests. |
| `model` | `m` | choice | `google` | `google`, `external` | Reaches | AI model. A model on the platform, or one hosted elsewhere. |
| `mcpServers` | `mcp` | integer | `2` | 0 to 50 | Reaches | Tool servers (MCP servers) it calls. |
| `otherAgents` | `ag` | integer | `0` | 0 to 50 | Reaches | Other agents it calls. |
| `apis` | `api` | integer | `0` | 0 to 50 | Reaches | Outside APIs and services it calls directly. |
| `googleData` | `gd` | boolean | `true` | | Reaches | Google Cloud data. Reads or writes BigQuery, Cloud Storage and the like. |
| `creds` | `cr` | choice | `none` | `none`, `own`, `user` | Reaches | Signing in to outside services. None needed · with its own keys · as the person who asked. (`am-api-key-when`, `am-2lo-when`, `am-3lo-when`) |
| `privateDest` | `pd` | boolean | `false` | | Reaches | Some destinations are on a private network. (`gwn-when-vpc`) |
| `sensitivity` | `s` | choice | `internal` | `public`, `internal`, `personal`, `regulated` | Risk | The most sensitive data the agent sees. |
| `actions` | `act` | choice | `read` | `read`, `write` | Risk | Only looks things up, or can change things (send, pay, update). |
| `untrusted` | `ut` | boolean | `false` | | Risk | Reads content your organisation did not write: web pages, emails, uploads. |
| `allowPreview` | `pv` | boolean | `true` | | Risk | Allow features Google marks Preview. |
| `vpcsc` | `vs` | boolean | `false` | | Compliance | The project is inside a VPC Service Controls perimeter. |
| `cmek` | `ck` | boolean | `false` | | Compliance | Data must be encrypted with your own keys. |
| `hipaa` | `hp` | boolean | `false` | | Compliance | The workload falls under HIPAA. |
| `project` | `p` | text | `my-project` | `[a-z][a-z0-9-]{4,28}[a-z0-9]`, else default | Names | Project ID, for the commands. |
| `agent` | `n` | text | `my-agent` | `[a-z][a-z0-9-]{0,61}[a-z0-9]`, else default | Names | Agent name, for the commands. |
| `ov_<part>` (eight keys; none for `access`) | `o.<part>` | choice | `auto` | `auto`, `on`, `off` | Your choices | Decide this control service yourself. |
| `have` | `hv` | set of part ids | empty | subset of `gatewayIn`, `gatewayOut`, `armor`, `governance`; joined with `.` in the hash | Your choices | Already set up in this project and region. |

Thirty keys: twenty-one ordinary inputs, eight overrides, `have`.

- `access` has no override: it follows the exit door (rule F-ACC). Its Explain card links to the exit door's control.
- `have` covers only the project-level things a platform team sets up once: the two doors (`gw-one-gateway-per-project-region`), the screening template with its attachment, and the action-rules engine. Ticking one strikes its steps out of the setup and the script. It does not exist for the agent-level parts.
- Overrides and `have` are edited beside each control service's explanation (section 8.2); the drawer's last group lists them, collapsed, so "All inputs" is true.

Not inputs, and why: number of users or request rate (no rule uses it); model name (no rule uses it); data residency as a switch (the region decides it; one note covers the exception, `residency`); several agents (out of scope).

### 4.3 Drawer

Groups in order: Agent, Callers, Reaches, Risk, Compliance, Names, Your choices (collapsed). Closed by default; "All inputs" opens it as an overlay; a pin docks it. `ui.inputs` is `closed`, `open` or `docked`, remembered in `localStorage`, not in the URL. Each field: label, control, help line, and a source link where the help rests on a fact.

### 4.4 Examples

Three pills in the bar. Every pill sets the same eleven keys, so the result never depends on click order: `env`, `callers`, `mcpServers`, `otherAgents`, `apis`, `googleData`, `creds`, `privateDest`, `sensitivity`, `actions`, `untrusted`, and nothing else. A pill whose values all match the current inputs is shown pressed. A click flashes the controls and picture nodes that changed and raises a toast with Undo (A13).

| Pill | `env` | `callers` | `mcpServers` | `otherAgents` | `apis` | `googleData` | `creds` | `privateDest` | `sensitivity` | `actions` | `untrusted` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Notebook prototype | `trying` | `app` | 0 | 0 | 0 | `true` | `none` | `false` | `public` | `read` | `false` |
| Customer-facing agent that takes actions | `production` | `app` | 3 | 0 | 1 | `true` | `user` | `false` | `personal` | `write` | `true` |
| Agent that calls other agents | `production` | `agents` | 1 | 2 | 0 | `false` | `own` | `false` | `internal` | `write` | `false` |

Examples never set `framework`, `host`, `region`, `model`, `allowPreview`, compliance, names, overrides or `have`: those describe the user's own situation, as the cluster does in the reference app.

## 5. The engine: decision rules

`plan(inputs)` in `js/engine.js` is pure and works in four passes. Every rule has an id; tests name it (A5).

Shorthand used below:

- **destinations** = `mcpServers + otherAgents + apis + (model = external ? 1 : 0)`.
- **Sensitive** = `sensitivity` is `personal` or `regulated`.
- **screenable** = what Model Armor on a door can read of this agent's traffic (ARM-2, ARM-3):
  - `in`: `callers` is `app` or `agents`, and `framework = adk`, and `host = runtime` (`arm-ingress-streamquery-only`, `arm-ingress-non-adk`). `jobs` is out because the message is written by your own system; `ge` is out because no page says such calls pass a front door (`c-ge-ingress`).
  - `mcp`: `mcpServers > 0` (`arm-egress-mcp`).
  - `a2a`: `otherAgents > 0` (`arm-egress-a2a`).
  - `model`: `model = external` (`arm-egress-llm-openai`).
  - **screenable.any** = any of the four. Outside APIs, Google Cloud data and calls to Gemini models are not on the documented list (`arm-egress-llm-openai` note, `arm-direct-generatecontent`).

### 5.1 Pass 1: what can be used with this host, region and framework

Each part gets a launch stage, or a reason it cannot be used.

| Part | `runtime` | `cloudrun` | `gke` | `other` |
|---|---|---|---|---|
| `identity` | generally available (`id-ga`) | usable, no launch stage stated (`id-hosts-list`, `id-cloud-run-flag`) | usable, no launch stage stated (`id-hosts-list`, `id-gke-annotation`) | Limited Preview (`id-cross-cloud`) |
| `gatewayOut` | generally available (`gw-ga`, `gwh-runtime-both`) | Limited Preview; you run the proxy (`gwh-run-egress-limited`, `gwh-run-own-infra`) | Preview; you run the proxy (`gwh-gke-preview`, `gwh-gke-swp-required`) | Limited Preview; you run the gateways (`gwh-xc-limited`, `gwh-xc-you-run`) |
| `gatewayIn` | generally available (`gw-ga`, `gw-ingress-methods`) | Preview (`gwh-run-ingress-preview`) | Preview (`gwh-gke-regional-lb-only`) | not documented: only outbound is described (`gwh-xc-outbound`) |
| `registry` | generally available; the agent is listed automatically (`reg-ga`, `reg-auto-runtime`) | generally available; listed only with a deploy flag (`reg-auto-optin`) | generally available; listed only with a label (`reg-auto-optin`) | generally available; listed by hand (`reg-manual-when`) |
| `access` | generally available for egress rules (`uap-status-egress-ga`) | the stage of its exit door | same | same (`uap-wif-principals`) |
| `armor` | generally available on a door (`arm-gw-ga`) | Limited Preview (`arm-host-cloud-run`) | Preview (`arm-host-gke`) | Limited Preview (`arm-host-cross-cloud`) |
| `governance` | Preview (`gov-preview`) | not documented | not documented | not documented |
| `auth` | Preview (`am-status-preview`), ADK agents only (A-FW-AUTH) | not documented | not documented | not documented |
| `telemetry` | generally available (`obs-ga`) | no launch stage stated; set-up specific to this host is not in the documentation (`obs-adk-builtin-otel`) | same as Cloud Run | Limited Preview, separate set-up (`obs-cross-cloud-limited-preview`) |

Limits by region and framework. Region lists are data in `engine.js`; a test checks every region string against the quote or note of the fact named.

| Rule | Applies to | Limit | Facts |
|---|---|---|---|
| A-REG-GW | doors, `runtime` | not in asia-east2, asia-northeast3, asia-southeast2 | `loc-gateway-excluded` |
| A-REG-HOST | doors, `cloudrun` and `gke` | europe-west1 and us-central1 only | `gwh-run-regions`, `gwh-gke-regions` |
| A-REG-ARM | `armor` | only in a Model Armor region; template and door share a region | `arm-regions`, `arm-same-region` |
| A-REG-GOV | `governance` | eight regions | `gov-regions` |
| A-REG-ID | `identity`, `auth` | Preview in europe-west6 and europe-west8; elsewhere as in the table | `id-regions` |
| A-FW-AUTH | `auth` | documented for ADK agents only: "The documentation describes the vault only for ADK agents (version 1.29.0 or later)." | `am-adk-version` |
| A-STAGE | every part | with `allowPreview` false, a part whose stage here is Preview or Limited Preview is blocked: "{stage} here; you asked for generally available features only". A part with no stage stated is not blocked; its card says "The documentation gives no launch stage." | the stage fact |

`blocked` is `null` or one of: `host` ("The documentation does not describe {part} on {host}"), `region` ("not offered in {region}"), `framework`, `gaOnly`, `needs` (a part it requires is blocked). A blocked part is never included. Silence in the documentation is worded "does not describe", never "not supported".

**Where two pages disagree on a launch stage** (FACTS section 3), the release note or the feature's own status sentence decides; the other page is cited in the Explain card under "The documentation disagrees with itself":

| Part | Stage used | Decided by | Also cited |
|---|---|---|---|
| `identity` on Agent Runtime | generally available | release note `id-ga`, `id-status-ga` | `id-status-preview-label` ("(preview)" on one page) |
| `auth` | Preview | status sentence `am-status-preview`, release note `am-api-preview` | `id-regions` (locations page marks most regions generally available) |
| `access` | generally available for egress-only rules | `uap-status-egress-ga`, `uap-ga` | `uap-status-feature-preview` |

### 5.2 Pass 2: what the inputs call for

Each rule gives a wanted status and a basis tier:

- **required**: the documentation says it must be so (only dependency rules produce this).
- **recommended**: the documentation describes this use or names the risk; applying it to this agent is the tool's recommendation.
- **convention**: not in the documentation; this tool's own rule (`c-*`), labelled "Not in the documentation".

| Rule | Part | When | Wanted | Tier | Facts | Reason shown |
|---|---|---|---|---|---|---|
| W-ID-1 | `identity` | `env = production`, `host = runtime` | needed | recommended | `id-least-access`, `rt-id-default-shared-risk` | "Without it the agent runs as the default account, shared with every other agent that also uses it. Anything granted to that account is open to all of them." |
| W-ID-2 | `identity` | `env = production`, other hosts | needed | recommended | `id-own-id`, `id-not-shared` | "Its own identity lets access be granted to this agent alone, and no other workload shares it." |
| W-ID-3 | `identity` | `env = trying` | optional | convention | `c-trying`, `gw-identity-not-retro` | "Enough to try things out without it. An agent created without its own identity has to be created again to get a door or action rules." |
| W-OUT-1 | `gatewayOut` | destinations > 0 and (`env = production` or Sensitive) | needed | convention | `c-egress-when`, `gw-door`, `gw-egress-default-deny` | "The agent calls {n} things beyond its model. An exit door blocks every call you have not allowed." |
| W-OUT-2 | `gatewayOut` | otherwise | optional | convention | `c-egress-when`, `gw-door` | "Nothing you described calls for an exit door yet. Add one when the agent calls tools in production." |
| W-ARM-1 | `armor` | (Sensitive or `untrusted`) and screenable.any | needed | convention | `c-screen-when`, `arm-screens` | "The agent {sees {sensitivity} data / reads outside content}. Screening looks for leaked data and hidden instructions in {what is screenable}." |
| W-ARM-2 | `armor` | (Sensitive or `untrusted`) and not screenable.any | optional | recommended | `arm-egress-mcp`, `arm-egress-llm-openai`, `arm-ingress-non-adk` | "Screening on a door would not read any of this agent's traffic: it covers tool-server calls, some agent-to-agent calls, outside models in one format, and messages to ADK agents on Agent Runtime." |
| W-ARM-3 | `armor` | otherwise | optional | convention | `c-screen-when`, `arm-screens` | "Nothing you described calls for screening. It can be attached to a door later." |
| W-IN-1 | `gatewayIn` | W-ARM-1 applies and screenable.in | needed | recommended | `gw-screen-stops`, `gw-screens-reply`, `arm-ingress-streamquery-only` | "Messages from callers and replies to them are screened at a front door." |
| W-IN-2 | `gatewayIn` | otherwise | optional | recommended | `gw-ingress-open-by-default`, `az-ingress-one-policy` | "A front door with nothing attached lets everything through. It earns its place only when content screening is attached." If `callers = ge`, add the sentence of `c-ge-ingress`. |
| W-GOV-1 | `governance` | `actions = write` | optional | convention | `c-rules-when`, `gov-every-action`, `gov-preview` | "The agent can change things. Action rules can check each proposed action against rules you write. They are in Preview and need network set-up, so the choice is yours." |
| W-GOV-2 | `governance` | `actions = read` | notNeeded | convention | `c-rules-when`, `gov-only-tool-calls` | "The agent only reads. Action rules matter once it can send, pay or update." |
| W-AUTH-1 | `auth` | `creds = own` | needed | recommended | `am-what`, `am-api-key-when`, `am-2lo-when` | "Outside services want a key or an app sign-in. The vault holds them, so they are not in the agent's code." |
| W-AUTH-2 | `auth` | `creds = user` | needed | recommended | `am-3lo-when`, `id-consented-token`, `id-no-raw-password` | "The agent acts as the person who asked. The vault obtains that person's consent and sign-in; the agent's code never sees it." |
| W-AUTH-3 | `auth` | `creds = none` | notNeeded | recommended | `am-what`, `id-oidc-external` | "No outside service needs a stored key. For Google Cloud the agent uses its own identity." |
| W-TEL-1 | `telemetry` | `framework = adk`, `host = runtime` | needed | recommended | `obs-default-on-tracing`, `obs-env-telemetry` | "Already on for a new ADK agent on Agent Runtime. The plan sets the switch explicitly." |
| W-TEL-2 | `telemetry` | `framework` is `langchain` or `langgraph`, `host = runtime` | needed | recommended | `obs-needs-setup`, `obs-langchain-flag`, `obs-langgraph-flag` | "One setting turns records on for this framework. Without them the dashboards and traces stay empty." |
| W-TEL-3 | `telemetry` | otherwise | needed | recommended | `obs-needs-setup`, `obs-custom-otel` | "This agent has to send its own records (OpenTelemetry). Without them the dashboards and traces stay empty." |

`registry` and `access` have no Pass 2 rule: they follow the exit door (Pass 3).

### 5.3 Pass 3: overrides, dependencies, follow-ons

**Step 1, overrides.** `ov = on`: included. `ov = off`: excluded. `auto`: included when Pass 2 wanted `needed`. A blocked part is never included, whatever the override.

**Step 2, dependencies.** Repeat until nothing changes. For each included part and each part it requires: if the required part's override is `auto` (or it has none) and it is not blocked, include it with status `needed`, tier `required` and reason "{dependent} cannot work without it." plus the fact. If its override is `off` or it is blocked, leave it out and raise a check (section 9.1).

| Rule | Included part | Requires | When | Facts |
|---|---|---|---|---|
| D-GW-ID | `gatewayIn` or `gatewayOut` | `identity` | always | `gw-needs-identity`, `gw-identity-enforced` |
| D-OUT-ACC | `gatewayOut` | `access` | always | `gw-egress-default-deny`, `az-v2-needs-uap` |
| D-GOV | `governance` | `gatewayOut` and `identity` | always | `gov-needs-both`, `gov-connect`, `gov-model-paths` |
| D-AUTH-ID | `auth` | `identity` | always | `id-agent-authenticates` |
| D-AUTH-REG | `auth` | `registry` | `mcpServers > 0` | `reg-binding-auth` |
| D-ARM | `armor` | the door or doors that can read something | see below | `arm-screens`, `az-cmd-ma-policy` |

D-ARM: requires `gatewayOut` when screenable.mcp, .a2a or .model; requires `gatewayIn` when screenable.in. It never adds a door that would read nothing. If `armor` is forced on while nothing is screenable, no door is added and the problem `screening-reads-nothing` fires.

D-GOV names the exit door because the set-up guide attaches the policy engine to the gateway that carries the agent's model calls; no page states the direction in one sentence (FACTS GOV-3). The Explain card for action rules says so.

**Step 3, follow-ons.**

| Rule | Part | When | Status | Tier | Facts | Reason |
|---|---|---|---|---|---|---|
| F-ACC-1 | `access` | `gatewayOut` included | needed | required | `gw-egress-default-deny`, `az-v2-needs-uap` | "An exit door blocks everything until an access rule allows it." |
| F-ACC-2 | `access` | `gatewayOut` not included | notNeeded | required | `uap-bind-gateway`, `gw-registry-not-for-ingress` | "Access rules are enforced at the exit door. Without one there is nothing to enforce them." |
| F-REG-1 | `registry` | `gatewayOut` included, destinations > 0, `ov_registry = auto` | needed | recommended | `gw-registry-recommended`, `reg-unregistered-needs-policy` | "Listing the {n} destinations is the recommended way to let access rules name them. An unlisted one needs a rule that spells out its address." |
| F-REG-2 | `registry` | otherwise (and not required by D-AUTH-REG) | optional | recommended | `reg-directory`; on `runtime` also `reg-auto-runtime` | "Nothing has to be listed. {On Agent Runtime the agent itself is listed automatically.}" |

**Step 4, where things sit.**

- `armorOn.in` = `armor` and `gatewayIn` included and screenable.in. `armorOn.out` = `armor` and `gatewayOut` included and (screenable.mcp or .a2a or .model).
- `network.needed` = `gatewayOut` included and (`privateDest` or `vpcsc` or `governance` included). Reasons and facts: private destinations `gwn-when-vpc`; perimeter `gwn-vpcsc-needs-vpc`; action rules `gov-gateway-vpc`. Otherwise: "Public destinations need no network set-up." (`gwn-internet-no-vpc`).
- `watchOnly` = `gatewayOut` included and not in `have`: the plan creates the access check in watch-only mode and ends with an "enforce" step (`dry-recommended-first`, `gw-498-on-bind`).

### 5.4 Pass 4: the result

For each part a `Decision` (section 13.2). Final statuses:

| Status | Mark | Words | Meaning |
|---|---|---|---|
| `needed` | filled square | "in the plan" | Included. |
| `optional` | hollow circle | "optional" | Not included; would work here; the reason says when to add it. |
| `notNeeded` | dash | "not needed" | Not included; nothing you described calls for it. |
| `unavailable` | hatched square | "not available here" | Blocked. |

- Forced on: status `needed`, basis `chosen`, reason "You chose to include this." then the automatic reason.
- Forced off: status `optional` or `notNeeded` as the rules said, basis `chosen`, reason "You chose to leave this out."; `auto` keeps what the tool would do, so Explain can say "This tool would include it: ...".
- `counts.needed` = number of included parts (0 to 9). `counts.preview` = included parts whose stage here is Preview or Limited Preview.
- `counts.fixed` = how many of these hold: `identity` included (the identity type: `gw-identity-not-retro`); `cmek` (the key: `rt-cmek-immutable`); `network.needed` (the exit door's network link: `gwn-attachment-immutable`).

Combinations the documentation rules out, each of which must produce a problem (A6): a door without own identity; action rules without an exit door or without own identity; access rules without an exit door (cannot be built: no override); screening with no door that reads anything; the vault without own identity; the vault with tool servers and no approved list; Gemini Enterprise as caller with an ADK agent off Agent Runtime.

### 5.5 The request path

`plan()` returns `flow: Hop[]`: the hops of one request in the order the documentation gives (FACTS section 6). A hop whose part is not included is returned with `active: false`, so the picture can show what is not checked.

| # | Hop id | Nodes emphasised | Part | Title | Sentence when active | Sentence when not active | Facts |
|---|---|---|---|---|---|---|---|
| 1 | `sign-in` | caller | none | Caller sends a request | `callers = app`: "The person signs in to your app, and the app calls the agent." Others: "{Caller} sends the agent a request." | | `cust-signs-in` (only for `app`); others: no source, no product claim |
| 2 | `in-door` | caller, gatewayIn | `gatewayIn` | Through the front door | "The front door intercepts the request and runs the one policy attached to it." | "No front door: nothing extra stands between the caller and the agent." | `gw-ingress-methods`, `az-ingress-one-policy` |
| 3 | `in-screen` | armorIn | `armor` (in) | Screen the message | "Screening reads the message. On a block the caller gets an error and the request ends." | "Nothing screens the incoming message." | `gw-screen-stops`, `gw-allow-forwards` |
| 4 | `run` | agent | none | Agent starts work | "The agent runs on {host}." | | `rt-managed` (host `runtime`) |
| 5 | `model-ask` | agent, gatewayOut, dest:model | none | Ask the model | "The agent sends the request and its tool list to its AI model{, through the exit door}." | | `model-gets-context`, `gw-outbound` |
| 6 | `gov-check` | dest:model, governance | `governance` | Check the action | "The model proposes an action. Action rules judge it before the agent sees it; a denied action is removed." | "Nothing checks the proposed action against your rules." | `gov-acts-on-reply`, `gov-sends-to-engine`, `gov-removes-action` |
| 7 | `as-itself` | agent, identity | `identity` | Act as itself | "The agent calls out under its own identity, which no other workload shares." | `runtime`: "The agent calls out as the default account, shared with other agents." Other hosts: "The agent calls out without an identity of its own." | `id-own-id`, `id-not-shared`; inactive on `runtime`: `rt-id-default-shared-risk` |
| 8 | `credential` | auth | `auth` | Attach the credential | "The vault attaches the key or the person's sign-in. The agent's code never sees it." | "The agent's code handles the outside credential itself." (Hop omitted when `creds = none`.) | `id-attaches-credential`, `id-no-raw-password` |
| 9 | `out-check` | gatewayOut, access, registry | `access` | Is this allowed? | "The exit door checks the access rules, then the approved list. No matching rule, no call." | "Nothing limits where the agent calls." | `gw-outbound-checks`, `gw-queries-registry`, `gw-blocked-by-default` |
| 10 | `out-screen` | armorOut | `armor` (out) | Screen the call | "Screening reads tool-server calls and what comes back." | "Nothing screens tool calls or their results." | `arm-screens`, `arm-egress-mcp` |
| 11 | `answer` | destinations of kind mcp, agent, api | none | Destination answers | "The tool server, agent or API checks the credential and answers." | | `id-tool-validates` |
| 12 | `reply-screen` | armorIn, caller | `armor` (in) | Screen the reply | "Screening reads the reply before the caller sees it." | "Nothing screens the reply." | `gw-screens-reply`, `gw-reply-verdict` |
| 13 | `record` | telemetry | `telemetry` | Keep the record | "The agent sends its traces and logs{; the doors report the traffic they see}. Logs name the agent and the person it acted for." | "No records: nobody can trace this request." | `obs-visibility`, `obs-names-both`; door clause: `gw-feeds-recorder` |

For hops 3 and 12 `active` is `armorOn.in`; for hop 10 it is `armorOn.out`. Hop 9's order (rules first, then the list) is as printed on the gateway overview page.

`destinations: Destination[]` is what the right-hand column draws, in this order: the AI model (always), tool servers, other agents, outside APIs, Google Cloud data (each only when present), and when the exit door is included two fixed rows: "Google services the agent itself needs" (`gw-essential-endpoints`) and "Anything else: blocked" (`gw-egress-default-deny`).

### 5.6 What each destination row is covered by

Each destination carries three cover marks, so the picture shows what is and is not covered where it happens. A mark is `yes`, `partly`, `no` or `na`, with a one-sentence text and sources.

| Row | "Allowed by rule" (`access`) | "Screened" (`armor` at the exit door) | "Actions judged" (`governance`) |
|---|---|---|---|
| AI model, on the platform | `yes` if exit door included, else `no` (`gw-llm-access`) | always `no`: "Calls to Gemini models are not screened at the door. A separate direct integration covers them, and it lets calls through if screening fails." (`arm-egress-llm-openai`, `arm-direct-generatecontent`, `arm-direct-fail-open`) | `na` |
| AI model, outside | same | `partly` if `armorOn.out`: "Only OpenAI-format calls that are not streamed." (`arm-egress-llm-openai`, `arm-egress-llm-no-streaming`); else `no` | `na` |
| Tool servers | same (`gw-outbound-checks`) | `partly` if `armorOn.out`: "Tool calls and their results; not streamed ones." (`arm-egress-mcp`, `arm-egress-mcp-streaming`); else `no` | `yes` if `governance` included: "Each tool call the model proposes is judged first." (`gov-acts-on-reply`); else `no` |
| Other agents | same | `partly` if `armorOn.out`: "Some agent-to-agent messages; not over gRPC." (`arm-egress-a2a`, `arm-egress-a2a-grpc`); else `no` | as tool servers |
| Outside APIs | same | always `no`: "Plain API calls are not on the list of what screening reads at a door." (`arm-egress-mcp`, `arm-egress-llm-openai`) | as tool servers |
| Google Cloud data | same | always `no`, same sentence | as tool servers |
| Google services the agent needs | `yes` (the plan's rules allow them: `gw-essential-endpoints`) | `na` | `na` |
| Anything else: blocked | `na` | `na` | `na` |

### 5.7 This tool's conventions

In `js/conventions.js`, sources of kind `none`. Each is shown under the label "Not in the documentation" (A8), and all are listed in the About dialog.

| Id | Statement shown |
|---|---|
| `c-trying` | "The documentation does not say when Agent Identity can be skipped. This tool treats it as optional while you are only trying things out." |
| `c-egress-when` | "The documentation describes what an egress gateway does, not when you need one. This tool includes it when a production agent, or one that sees sensitive data, calls anything beyond its model." |
| `c-screen-when` | "The documentation says what Model Armor screens for, not when to use it. This tool includes it for personal, confidential or regulated data and for outside content, when a door can read some of the traffic." |
| `c-rules-when` | "The documentation does not say which agents need semantic governance. This tool suggests it when the agent can change things, and leaves the choice to you." |
| `c-ge-ingress` | "No page read says whether a call from Gemini Enterprise to an agent on Agent Runtime passes that agent's ingress gateway." |
| `c-hipaa-silent` | "No page read makes a HIPAA statement for Agent Gateway, Agent Identity, Agent Registry, Model Armor on a gateway or semantic governance." |

## 6. The lead band

One band: the sentence on the left, the answer on the right.

- **Headline:** "**{needed}** of 9 control services in your plan" and under it "**{stepsLeft}** steps to set up". Numbers tween on change (not under reduced motion). Clicking it selects the Plan tab. The headline says "in your plan", not "needs": some are included by this tool's own rules, and each node carries its tier.
- **Status line** (`statusLine()` in `summary.js`), segments in order, each omitted at zero: "{n} problem(s)" · "{n} warning(s)" · "{n} note(s)" · "{n} Preview feature(s)" · "{n} choice(s) fixed at creation" · "{n} already set up". The first three link to the Checks tab. With no problems or warnings the line starts "No warnings".
- **Buttons:** "All inputs", "Get the commands".

`stepsLeft` = the number of steps with `done = false`. Steps `apis`, `roles`, `agent-roles`, `deploy`, `verify` are never done, so it is never zero.

Tab title: "{needed} of 9 control services, {stepsLeft} steps · Agent Control Plane Planner".

## 7. The picture (stage)

### 7.1 What is drawn

A left-to-right path laid out with CSS grid: no measured geometry, no canvas, no SVG layout. Five columns and a rail.

```
 header:  [#] in the plan  (o) optional  (-) not needed  [/] not available here        [Follow a request]

            +-- project: my-project · us-central1 -----------------------------+     allowed screened judged
            |                                                                  |
 [caller] ->| [ FRONT DOOR ]  ->  [ AGENT            ]  ->  [ EXIT DOOR ]      |-> [AI model]          #  o  .
            |   Content screening   ADK · Agent Runtime      Access rules      |-> [2 tool servers]    #  o  o
            |                       Own identity             Approved list     |-> [Google Cloud data] #  o  o
            |                       Credentials vault        Content screening |-> [Google services it needs] # . .
            |                                                Action rules      |-> (anything else: blocked)
            +------------------------------------------------------------------+
            |=== ACTIVITY RECORDS: traces, logs, measurements =================|
 caption: (walk-through text)
```

- **Front door** and **exit door** are containers. Inside the front door: "Content screening" (node `armorIn`). Inside the exit door: "Access rules", "Approved list", "Content screening" (node `armorOut`), "Action rules". The two screening nodes select the same part and show their own state (`armorOn.in`, `armorOn.out`).
- **Agent** box shows framework and host, with two attached nodes: "Own identity" and "Credentials vault".
- **Destinations** column: the rows of section 5.5, each with the three cover marks of section 5.6 under the column heads "allowed", "screened", "judged". A mark is a small shape (`yes` filled, `partly` half, `no` hollow, `na` dot) with its sentence as tooltip and in its `aria-label`. This is how the picture shows what a control service does not cover.
- **Connectors** are grid cells with a CSS arrow: solid where the next checkpoint is included, dashed with the words "no check" where a door is not included.
- **Records rail** along the bottom (node `telemetry`), with a tick under each included part.
- **Project frame** labelled with `project` and `region`. For `host = other` the agent box sits outside the frame.
- **Legend** in the stage header: the four status marks with their words.

### 7.2 Node states

| State | Look | Tag on the node |
|---|---|---|
| in the plan | solid fill in the part's tone | none, or "Preview" |
| optional | dashed outline, no fill | "optional" |
| not needed | thin muted outline; text still at AA contrast | "not needed" |
| not available here | hatched fill | "not on {host}" · "not in {region}" · "ADK only" · "Preview, ruled out" |
| already set up | check-mark overlay | "set up" |
| has a problem or warning | mark at the corner; `aria-label` includes the check's title | |

Status is carried by shape and words, never by colour alone. Every node is a `<button>` with `aria-pressed` for selection and `aria-label` "{plain name} ({product name}): {status words}. {first sentence of the reason}". Hover and focus show the status word.

### 7.3 Nodes and parts

`NodeId` is what can be selected, highlighted and emphasised. `partOf(node)` in `js/names.js` maps a node to its part: `armorIn` and `armorOut` to `armor`; every other part node to itself; `caller`, `agent` and `dest:*` to `null`.

### 7.4 Interaction

- Click or Enter on a node selects it (Explain tab). Esc or a click on the stage background clears the selection (Plan tab).
- Hover or focus on a node highlights the matching step in the Plan tab, and the reverse (`actions.highlight`).
- When an input changes, nodes whose status changed get a 1.2 s outline pulse (`flash.js`; a static outline under reduced motion), and a polite live region (`#live`) announces "{plain name}: now {status words}."

### 7.5 Follow a request

A control in the stage header: "Follow a request", Back, Next, "{i} of {n}"; arrow keys while focused. It steps through `flow` in order, inactive hops included. At each step the hop's nodes and the connector between them are emphasised, the rest dims, and the caption under the picture shows the hop's title, sentence and source link. An inactive hop's caption is its "when not active" sentence, styled as a gap. A Play toggle advances every 2.5 s; it is not offered under reduced motion. There is no moving dot: only emphasis changes.

### 7.6 Mobile picture

The same nodes in one column: caller, front door, agent, exit door, destinations (cover marks kept), records. Connectors point down.

## 8. The inspector

Tabs: **Plan**, **Explain**, **Checks** (badge: problems plus warnings), **Setup**. `ui.tab`. Selecting a node switches to Explain; clicking the headline switches to Plan.

### 8.1 Plan: how this plan was worked out

Six steps with live values (`derivation()` in `summary.js`). Each: a title stating the result, one line of detail, chips for the parts it decided. Hover highlights those parts. Click opens the step: the inputs that move it as live controls, and the sources.

| # | Step | Title template | Parts |
|---|---|---|---|
| 1 | Where it runs | "On {host} in {region}: {k} of 9 control services can be used{, {j} only in Preview}" | all (availability) |
| 2 | What it reaches | "{n} destinations: exit door {status}" | `gatewayOut`, `access`, `registry` |
| 3 | What it sees | "{sensitivity} data{, outside content}: screening {status}" | `armor`, `gatewayIn` |
| 4 | What it can do | "{Only reads / Can change things}: action rules {status}" | `governance` |
| 5 | How it signs in elsewhere | "{No outside sign-in / Its own keys / As the user}: vault {status}" | `auth` |
| 6 | What those depend on | "Own identity {status}{: needed by {list}}; activity records {status}" | `identity`, `telemetry` |

### 8.2 Explain: one control service

Top to bottom, short blocks. For the default selection the card fits the 372 px pane without scrolling at 1280x720.

1. Plain name, product name, launch-stage badge for this host and region, status words.
2. **What it is.** The one line from section 2, with glossary links.
3. **Why {status}.** The reason; then the tier label: "The documentation requires this" · "Recommended by this tool, from what the documentation says" · "Not in the documentation: this tool's own rule" · "Your choice". Then the sources: quote and page link each. Where section 5.1 lists a disagreement, one more line: "The documentation disagrees with itself" with both sources.
4. **What it does not cover.** Only for parts with documented limits; two or three plain lines with sources:
   - `armor`: ARM-2 to ARM-6, ARM-10.
   - `governance`: GOV-5, GOV-7.
   - `gatewayIn`: `gw-ingress-methods`, `gw-registry-not-for-ingress`.
   - `gatewayOut`: `gw-no-kill-streams`, `gw-no-threat-detection`; and "If you deploy your own container image, it has to trust the exit door's certificate." (`gw-byoc-cert`, `gw-tls-inspection`).
   - `telemetry`: "The text of prompts and replies is not recorded unless you switch it on, which needs your users' consent." (`obs-env-content`, `obs-consent`).
5. **Change it here.** Live controls for the `decidedBy` inputs. Then the override: a three-way switch **Automatic / Include / Leave out** (not for `access`: a link to the exit door instead), and for the four `have` parts a checkbox **Already set up in this project**. If leaving it out would break another part, the switch says so before the click ("Access rules and action rules would stop working").
6. **Works with**, one line: "Needs {parts}. Needed by {parts}." Each name selects that part.
7. **On the request path**, one line: the titles of the hops this part acts in; a click starts the walk-through there.
8. **To set it up**, one line: its step titles, linking into the Setup tab.

Selecting the caller, the agent or a destination row shows a shorter card: what it is, the inputs that describe it as live controls, for a destination its three cover sentences, and for the agent the host facts (`rt-managed`, old names `plat-engine-renamed`, `rt-api-name`).

### 8.3 Checks

Three groups: Problems, Warnings, Good to know (notes). Each check: title, at most two sentences, source link, the part it concerns (click highlights it), fix button(s) where they exist. Empty: "Nothing to flag for this plan."

### 8.4 Setup

The ordered steps (section 10). Each row: number, title, "once per project" or "for this agent", a lock and "fixed at creation" where it applies, one line saying why it sits where it does, a collapsed command preview, a source link. Steps covered by `have` are struck through: "already set up". Footer: "Get the commands".

## 9. Checks

`buildChecks(plan, steps)` in `js/checks.js`. Levels: `error` (the plan cannot work as chosen), `warn` (it works, with a risk), `info` (a note). Each carries sources; fixes are `Partial<Inputs>` patches; the first fix removes the check (A15).

"{A}", "{B}" are plain names. Text is given in short; final copy obeys section 2.

### 9.1 Problems (`error`)

| Id | When | Title | Text | Fixes | Facts |
|---|---|---|---|---|---|
| `missing-dependency:{A}:{B}` | {A} included, requires {B} (5.3), `ov_B = off` | "{A} cannot work without {B}" | The dependency fact, in plain words. | "Include {B}" (`ov_B: auto`); "Leave out {A}" (`ov_A: off`) | the D-rule's facts |
| `dependency-blocked:{A}:{B}` | {A} included by override, requires {B}, {B} blocked | "{A} needs {B}, which is not available here" | Why {B} is blocked. | by cause: "Allow Preview features" (`allowPreview: true`); "Move to {fallback region}" (`region`); else "Leave out {A}" (`ov_A: auto`) | stage or region facts |
| `screening-reads-nothing` | `armor` forced on, not screenable.any | "Screening on a door would read none of this agent's traffic" | W-ARM-2's sentence. | "Set screening back to automatic" (`ov_armor: auto`) | `arm-egress-mcp`, `arm-egress-llm-openai`, `arm-ingress-non-adk` |
| `ge-needs-runtime` | `callers = ge`, `framework = adk`, `host` is not `runtime` | "Gemini Enterprise takes ADK agents only from Agent Runtime" | "From other hosts an agent can be added only as an A2A agent, in Preview, and those calls bypass the doors." | "Run on Agent Runtime" (`host: runtime`) | `ge-adk-must-stay-on-runtime`, `ge-a2a-any-host`, `ge-a2a-no-gateway` |

The fallback region for a "Move to" fix is data, `fallbackRegion(part, inputs)` in `engine.js`: the first region in `REGIONS` order with the same prefix up to the first hyphen (`us`, `europe`, `asia`, ...) where the part is not blocked by region; if none, `us-central1`. A test applies it and checks the region block is gone.

### 9.2 Warnings (`warn`)

| Id | When | Title | Text | Fixes | Facts |
|---|---|---|---|---|---|
| `wanted-blocked:{A}` | Pass 2 wanted {A} `needed`, override `auto`, {A} blocked | "{A} is recommended but not available here" | Why it is blocked. | by cause, as above; none for `host` and `framework` | stage, region or framework facts |
| `limited-preview:{A}` | {A} included, Limited Preview here | "{A} here needs your project on Google's allowlist" | The stage fact. | none | `gwh-run-egress-limited`, `gwh-xc-limited`, `arm-host-cloud-run`, `arm-host-cross-cloud`, `id-cross-cloud` |
| `open-egress` | exit door not included, destinations > 0, Sensitive or `untrusted` | "Nothing limits where the agent calls" | "It sees {sensitivity} data and no checkpoint stands between it and {n} destinations." | "Include the exit door" (`ov_gatewayOut: auto` if that includes it, else `on`) | `gw-door`, `c-egress-when` |
| `shared-account` | `identity` not included, `env = production`, `host = runtime` | "The agent runs as the shared default account" | W-ID-1's sentence. | "Include own identity" (`ov_identity: auto`) | `rt-id-default-shared-risk`, `iam-shared-service-agent` |
| `no-own-identity` | `identity` not included, `env = production`, other hosts | "Access cannot be granted to this agent alone" | W-ID-2's sentence. | "Include own identity" | `id-own-id`, `id-least-access` |
| `no-screening` | W-ARM-1 applies, `armor` not included | "Messages and tool results are not screened" | "Nothing looks for leaked data or hidden instructions." | "Include content screening" (`ov_armor: auto`), or by cause | `arm-screens`, `c-screen-when` |
| `screening-cannot-help` | W-ARM-2 applies | "Screening on a door would not read this agent's traffic" | "For calls to Gemini models, Model Armor has a separate direct integration; it lets calls through if screening fails." | none | `arm-direct-generatecontent`, `arm-direct-fail-open`, `arm-egress-llm-openai` |
| `model-not-screened` | `armor` included, `model = google` | "Calls to Gemini models are not screened at the exit door" | "They need Model Armor's separate direct integration, which lets calls through if screening fails." | none | `arm-egress-llm-openai`, `arm-direct-generatecontent`, `arm-direct-fail-open` |
| `front-door-empty` | `gatewayIn` included, `armorOn.in` false | "The front door has nothing attached" | "A front door with no policy lets every request through." | "Set the front door back to automatic" (`ov_gatewayIn: auto`) | `gw-ingress-open-by-default`, `az-ingress-one-policy` |
| `no-vault` | `creds` is not `none`, `auth` not included | "Outside keys and sign-ins live in the agent's code" | By cause: left out; Preview ruled out; "The documentation describes the vault only for ADK agents on Agent Runtime." | by cause | `am-what`, `am-status-preview`, `am-adk-version` |
| `action-rule-limits` | `governance` included | "Action rules can stop the agent from starting" | "They do not work with streamed model replies, and gRPC has to be excluded in the policy or the agent fails to start. Start in watch-only mode." | none | `gov-no-streaming`, `gov-grpc-startup`, `gov-dry-run-first` |
| `door-needs-rebuild` | `gatewayOut` in `have`, `network.needed` | "The existing exit door may have to be recreated" | "The network link has to be there when the door is created. A door made without one is deleted and made again." | none | `gwn-recreate-gateway`, `gwn-attachment-immutable` |
| `ge-a2a-only` | `callers = ge`, `framework` is not `adk` | "Gemini Enterprise takes this agent only as an A2A agent" | "That path is in Preview and its calls bypass the doors." | none | `ge-adk-purpose`, `ge-a2a-any-host`, `ge-a2a-preview`, `ge-a2a-no-gateway` |

### 9.3 Notes (`info`)

| Id | When | Title | Text | Fixes | Facts |
|---|---|---|---|---|---|
| `watch-only-first` | `watchOnly` | "The exit door starts in watch-only mode" | "The agent's own calls to Google fail if they are not allowed first. Watch, read the logs, then enforce. {With screening: screening blocks from the start unless you set it otherwise.}" | none | `gw-498-on-bind`, `dry-recommended-first`, `dry-discover-endpoints`; screening clause `arm-default-block` |
| `shared-doors` | a door included, `host = runtime` | "All agents in this project and region share the same doors" | The fact. | none | `gw-one-gateway-per-project-region` |
| `baseline-roles` | `identity` included | "Grant the baseline roles to all agents in the project, once" | "A recreated agent gets a new identity; grants made to the old one are left behind." | none | `gw-agent-roles`, `id-redeploy-new-principal`, `id-principalset` |
| `no-identity-later` | `identity` not included | "To add a door or action rules later, create the agent again" | "Adding a door to an existing agent does not change its identity type." | "Include own identity" | `gw-identity-not-retro`, `id-no-retrofit` |
| `door-later` | `identity` included, no door included, `host = runtime` | "A door can be added later, at a cost" | "Only through the REST API, and it archives every earlier revision of the agent." | none | `gw-binding-rest-only`, `gw-binding-archives-revisions` |
| `org-constraint` | `access` included | "An organisation policy may block access rules" | "A constraint that stops rule bindings is on by default in new organisations. Switch it off first." | none | `uap-org-constraint`, `uap-org-constraint-default` |
| `destinations-to-list` | `registry` included, destinations > 0 | "{n} destinations to list" | "Outside services are always listed by hand. Default quota is 100 of each kind per project." | none | `reg-endpoints-manual`, `reg-quota-100` |
| `preview-in-plan:{A}` | {A} included, Preview here | "{A} is a Preview feature" | "{A} is in Preview on {host}." For `governance` add: "Preview features come as-is and might have limited support." | "Use generally available features only" (`allowPreview: false`) | the stage fact; `gov-preview` |
| `no-action-rules` | `actions = write`, `governance` not included | "Nothing checks the agent's actions against your rules" | By cause: not chosen ("Action rules are optional: Preview, with network set-up."); Preview ruled out; not in this region; not documented on {host}. | "Include action rules" (`ov_governance: on`) when not blocked; else by cause | `gov-every-action`, `c-rules-when` |
| `screening-limits` | `armor` included | "Screening has blind spots" | "It skips file uploads, streamed tool calls and messages over its size limit." | none | `arm-no-documents`, `arm-egress-mcp-streaming`, `arm-over-limit-skips` |
| `loses-threat-detection` | a door included, `host = runtime` | "Behind a door the agent loses one Security Command Center detector" | The fact. | none | `gw-no-threat-detection` |
| `telemetry-setup` | W-TEL-2 or W-TEL-3 applies | "This agent must be set up to send its records" | By framework. | none | `obs-needs-setup`, `obs-custom-otel` |
| `user-sign-in-needs-ui` | `creds = user`, `auth` included | "Acting as the user needs a sign-in screen" | "Your front-end shows the consent prompt and handles the return." | none | `am-3lo-frontend`, `am-3lo-consent` |
| `vault-region` | `auth` included, `mcpServers > 0` | "Keep the vault entry and the listed tool server in one region" | "`global` does not work for the vault. Google's own tool servers are listed only in `global`." | none | `am-same-region`, `am-no-global`, `reg-google-mcp-global` |
| `outside-model` | `model = external` | "An outside AI model is one more destination" | "List it and allow it like any outside service." | none | `gw-llm-access`, `apigee-when` |
| `ge-region` | `callers = ge` | "The region must match the Gemini Enterprise app" | "A `us` app takes agents from `us-` regions, an `eu` app from `europe-` regions." | none | `ge-location-match` |
| `ge-screening` | `callers = ge`, Sensitive | "Screening set in Gemini Enterprise does not cover this agent" | The fact. | none | `ge-model-armor-not-auto` |
| `perimeter` | `vpcsc` | "Put the project in the perimeter before creating the agent" | "{With an exit door: the door needs a network link that carries all traffic.}" | none | `vpcsc-runtime-before-deploy`, `gwn-vpcsc-all-traffic`; with governance `gov-vpcsc-preview` |
| `own-keys` | `cmek` | "The encryption key is chosen at creation and cannot be changed" | "Single-region endpoints only." | none | `rt-cmek-at-create`, `rt-cmek-immutable`, `cmek-no-multiregion-runtime` |
| `hipaa-coverage` | `hipaa` | "HIPAA is stated for Agent Runtime, not for the control services" | "The documentation makes no HIPAA statement for the doors, identity, approved list, screening or action rules." | none | `rt-security-table`, `c-hipaa-silent` |
| `residency` | `sensitivity = regulated`, `governance` included | "Action rules are judged outside your region" | "Evaluation runs in the US or EU multi-region." | none | `gov-ml-processing` |
| `private-interface-conflict` | `privateDest`, `gatewayOut` included, `host = runtime` | "Use the exit door's network link, not the agent's own" | "An agent can send outbound traffic through only one of them." | none | `net-psc-gateway-conflict` |

With the default inputs the list is: no problems, no warnings, six notes (`watch-only-first`, `shared-doors`, `baseline-roles`, `org-constraint`, `destinations-to-list`, `loses-threat-detection`).

## 10. Setup steps

`buildSteps(plan)` in `js/steps.js`: pure; returns the ordered `Step[]`. Order: stable topological sort on `after`, ties in catalogue order. It follows the two orders the documentation gives (FACTS 7.1).

### 10.1 Catalogue

| # | Step id | Title | Present when | Scope | After | Why it sits here |
|---|---|---|---|---|---|---|
| 1 | `apis` | Switch on the services | always | project | | "Nothing else works until these are on." |
| 2 | `roles` | Roles for you and for Google's service accounts | always | project | `apis` | "The later steps fail without these permissions." |
| 3 | `network` | Prepare the private network link | `network.needed` | project | `apis`, `roles` | "The link has to exist when the exit door is created." (`gwn-recreate-gateway`) |
| 4 | `armor-template` | Create the screening template | `armor` included | project | `apis` | "The template has to exist, in the door's region, before it is attached." (`arm-same-region`) |
| 5 | `gateway-out` | Create the exit door, watch-only | `gatewayOut` included | project | `apis`, `roles`, `network` | "The agent is bound to its doors in the create call, so the doors come first." (`gw-cmd-deploy-egress`) |
| 6 | `gateway-in` | Create the front door | `gatewayIn` included | project | `apis`, `roles` | same |
| 7 | `armor-attach` | Attach screening to the doors | `armor` included | project | `armor-template`, `gateway-out`, `gateway-in` | "Screening is attached to a door that exists." |
| 8 | `auth-provider` | Put outside keys and sign-ins in the vault | `auth` included | project | `apis`, `roles` | "Created before the agent, so its tools can refer to the entry by name." |
| 9 | `agent-roles` | Give all agents in the project their baseline roles | `identity` included | project | `apis` | "Granted to the project's whole set of agents, so the roles are there when the agent starts and survive a redeploy." (`gw-agent-roles`, `id-principalset`) |
| 10 | `telemetry` | Set the agent up to send records | W-TEL-2 or W-TEL-3 | agent | | "Done in the agent's code or settings, before it is created." |
| 11 | `deploy` | Create the agent{ with its own identity}{, behind its doors} | always | agent | `gateway-out`, `gateway-in`, `agent-roles`, `telemetry`, `auth-provider` | "Identity and doors are set in this call." (`gw-cmd-deploy-identity`) |
| 12 | `register` | List the {n} destinations | `registry` included, destinations > 0 | project | `apis` | "Access rules and vault bindings name list entries." |
| 13 | `auth-binding` | Let the agent use the vault entries | `auth` included | agent | `deploy`, `auth-provider`, `register` | "The grant names the agent's identity; the binding names the agent's and the destination's list entries." (`am-cmd-grant-user`, `am-cmd-binding`) |
| 14 | `access-policy` | Write the access rules and attach them | `access` included | agent | `deploy`, `register`, `gateway-out` | "A rule for one agent needs that agent's identity, which exists once it is created." (`id-effective-identity`) |
| 15 | `grant-data` | Give the agent access to Google Cloud data | `googleData`, `identity` included | agent | `deploy` | "Grants name the agent's identity." (`id-principal-format`) |
| 16 | `governance-engine` | Switch on the action-rules engine | `governance` included | project | `gateway-out`, `network` | "The engine is linked to the exit door." (`gov-gateway-first`) |
| 17 | `governance-policy` | Write the action rules | `governance` included | agent | `governance-engine`, `deploy` | "A rule set names the agent's entry in the approved list." (`gov-cmd-agents-list`) |
| 18 | `publish-ge` | Add the agent to Gemini Enterprise | `callers = ge` | agent | `deploy` | "The app registers an agent that already exists." |
| 19 | `verify` | Check that it works | always | agent | all others except `enforce` | |
| 20 | `enforce` | Switch the exit door from watch-only to enforcing | `watchOnly` | project | `verify` | "Only after the logs show that every call the agent needs is allowed." (`dry-discover-endpoints`) |

With the default inputs the plan has ten steps: `apis`, `roles`, `gateway-out`, `agent-roles`, `deploy`, `register`, `access-policy`, `grant-data`, `verify`, `enforce`.

`done`: `gateway-out` when `gatewayOut` is in `have`; `gateway-in` when `gatewayIn` is; `armor-template` and `armor-attach` when `armor` is; `governance-engine` when `governance` is; `network` when `gatewayOut` is in `have` (the link belongs to the existing door; `door-needs-rebuild` warns). No other step is ever done.

`fixedAtCreate`: `deploy` (identity type; the key when `cmek`), `network` and `gateway-out` (`gw-access-path-immutable`, `gwn-attachment-immutable`), `armor-template` (`arm-location-immutable`).

### 10.2 What specific steps contain

- **`roles`:** the deployer's role (`rt-role-user`); the access-rule author's role (`uap-role-author`) when `access`; the Model Armor service-agent roles when `armor` (`arm-cmd-role-ingress-callout`, `arm-cmd-role-ingress-user`, `arm-cmd-role-egress-callout`, `arm-cmd-role-egress-consumer`, `arm-cmd-role-egress-user`); network and DNS roles when `governance` (`gov-cmd-role-network-admin`, `gov-cmd-role-dns-admin`); vault roles when `auth` (`am-role-editor`).
- **`agent-roles`:** the six roles of `gw-agent-roles`, plus the telemetry writers of `obs-roles-write`, granted to the project-wide set of agents (`id-cmd-principalset-project`, `id-cmd-grant-baseline`).
- **`armor-template`:** point `gcloud` at the regional endpoint (`arm-cmd-endpoint-override`); create the template with logging on (`arm-cmd-template-create`, `arm-cmd-flag-logging`). A comment states the mode: "This template inspects and blocks from the start (`arm-default-block`). Google recommends starting in inspect-only, which is useful only with logging on (`arm-start-inspect-only`, `arm-inspect-needs-logging`). The documentation gives two places to set the mode (`arm-audit-tip`, `arm-enforcement-field`); check both pages before you change it."
- **`gateway-out`:** the gateway file and import (`gw-cmd-egress-yaml`, `gw-cmd-egress-import`; with `network.needed` also `gwn-cmd-gateway-field`); the access check in watch-only mode (`az-cmd-iap-ext` with `dry-cmd-iap`, `az-cmd-iap-ext-import`, `az-cmd-iap-policy`, `az-cmd-iap-policy-import`).
- **`register`:** one block per kind of destination present (tool servers `reg-cmd-register-mcp`; other agents `reg-cmd-register-a2a`; outside APIs and an outside model `reg-cmd-register-endpoint`). Each block is written once, with placeholders numbered 1 (`<TOOL_SERVER_1_NAME>`, `<TOOL_SERVER_1_URL>`), followed by the comment "# Repeat for each of your {n} tool servers." The user never names destinations in the app.
- **`access-policy`:** a line on the organisation constraint (`uap-cmd-constraint`; no command in the documentation); the rules file, which **always** contains the rule that allows Google's own hosts (`gw-cmd-allowlist-1`, `gw-cmd-allowlist-2`, `gw-cmd-allowlist-3`) and the model host (`gw-llm-access`), plus one allow rule for the listed destinations (`uap-cmd-rule-json`); as commented, optional lines, the Sessions and Memory Bank addresses (`gw-cmd-sessions-url`, `gw-cmd-memories-url`: "uncomment if the agent uses Sessions or Memory Bank"); create and bind (`uap-cmd-create`, `uap-cmd-bind`).
- **`deploy`:** section 11, Deploy snippet. For ADK on Agent Runtime the telemetry switch is part of this call (`obs-env-telemetry`), and two commented lines show how to record prompt and reply text, with the consent warning (`obs-env-content`, `obs-env-semconv`, `obs-consent`).
- **`publish-ge`:** for ADK on Agent Runtime, the registration call (`ge-cmd-register-url`, `ge-cmd-register-body`) and sharing (`ge-share`). For any other framework: no ADK registration command; `tool: 'none'` with "Register it as an A2A agent (Preview)" and the page link (`ge-a2a-any-host`).
- **`verify`:** binding check, a test query, the gateway log query, the denied-call query (`gw-cmd-verify-binding`, `rt-cmd-query-rest`, `gw-cmd-log-query`, `uap-cmd-verify-denied`).
- **`enforce`:** re-import the access check without the watch-only lines (`dry-cmd-enforce-import`).

For every other step the facts are those FACTS section 7.2 lists against the step id.

### 10.3 Where the commands come from

Each step holds `Command[]`. A command is a template plus the fact ids it is built from. The rule that makes this checkable (A17):

1. A template is written with the documentation's own placeholders (`PROJECT_ID`, `LOCATION`, `AGENT_GATEWAY_NAME`, ...), copied from the snippet in FACTS section 11 that the fact's page link points to.
2. For every fact id a template lists, the template with whitespace collapsed contains that fact's quote with whitespace collapsed. A test enforces this for every entry of `TEMPLATES`.
3. At export time a substitution map replaces placeholders the app knows (`PROJECT_ID` to `${PROJECT}`; `LOCATION` and `REGION` to `${REGION}`; names derived from `agent`) and writes the rest as `<PLACEHOLDER>`.
4. Text in a template that no quote covers is limited to: comments, shell plumbing to write a file (`cat > file <<'EOF'`), and the indentation the collapsed quote lost. The verifier reads every template against its snippet.
5. A step FACTS has no command for gets `tool: 'none'` and the sentence "The documentation gives no command for this step." with the page link. FACTS 7.2 names these: the network attachment on the gateway pages, switching off the organisation constraint, enabling the runtime services by `gcloud`.

Where the documentation prints two variants (FACTS section 3), the template uses one and a comment names the other: the SDK namespace (`rt-cmd-client-agentplatform`; comment: `rt-cmd-client-vertexai`); `gcloud beta` for authorization extensions (`az-cmd-iap-ext-import`; comment: `az-cmd-iap-ext-import-nobeta`).

### 10.4 Scope of commands in v1

- **Agent Runtime:** every step has its commands.
- **Cloud Run, GKE, Kubernetes outside Google Cloud:** decisions, checks and the ordered steps are complete. Commands are given only where FACTS has them (`id-cmd-cloud-run-flags`, `reg-cmd-cloud-run-agent-flag`, `gwh-cmd-run-deploy`, `id-cmd-gke-annotation`, `reg-cmd-gke-agent-label`, `gwh-cmd-gke-apis`); every other step is `tool: 'none'` with the link to that host's set-up page. The commands dialog says so in one line at the top.

## 11. Exports: "Get the commands"

A dialog. `buildExports(evaluation, options)` in `js/export.js` is pure.

| Tab | Content |
|---|---|
| Script | One bash script. Header comments: app name; "Checked against Google Cloud documentation on {date}"; the share link; "Read every line before you run it. Replace every <PLACEHOLDER>."; the list of placeholders. Then problems and warnings as `# WARNING:` lines. Then a variables block (`PROJECT`, `REGION`, `AGENT`). Then each step: `# Step n of N: title`, `# Why: ...`, `# Source: url`, its commands. Files such as the gateway YAML and the rules JSON are written by here-documents. Python steps are comments pointing to the Deploy tab. |
| Deploy snippet | The Python call that creates the agent for the chosen framework, with the identity, door bindings and telemetry setting the plan chose (`rt-cmd-create-object`, `gw-cmd-deploy-call`, `gw-cmd-deploy-identity`, `gw-cmd-deploy-egress`, `gw-cmd-deploy-ingress`, `gw-cmd-deploy-env`). Hosts other than Agent Runtime: the documented flag or annotation, or a comment with the page link. |
| Checklist | Markdown: the sentence; the nine control services with status and reason; the numbered steps as task boxes with their source links and, where the documentation names one, the Terraform resource for the step (`rt-cmd-tf-resource`, `gw-tf-gateway-egress`, `gw-tf-gateway-ingress`, `reg-cmd-tf-service`, `uap-cmd-tf-policy`, `uap-cmd-tf-binding`, `az-tf-extension`, `az-tf-policy`); warnings; the link. |

Options: "Leave out steps already set up" (default on). Problems and warnings with their fix buttons are shown above the code. One Copy button per tab; a toast confirms.

No Terraform tab in v1 (section 19).

"Copy summary" (Share menu) copies three lines: the sentence; "{n} of 9 control services in the plan: {names}. {problems and warnings, or 'No warnings'}"; the link.

## 12. Check a config (paste and audit)

"Check a config" in the bar opens a dialog: a text area, three sample buttons, a result pane. `parseConfig(text)` in `js/import.js` is pure. Nothing is executed and nothing leaves the browser.

It **reports only**. It does not change the plan, set inputs or tick anything as already set up: a pasted script may never have been run. (This is the first feature to cut if the build runs long; see BUILD-PLAN.)

**Recognised text:** `gcloud` command lines, gateway and policy YAML, and the Python or Terraform that creates the agent. Recognition is by marker, line by line; the user does not choose a format.

**Markers.** Each marker is a literal string that occurs in the quote of the fact named; a test checks that.

| Marker | Means | Fact |
|---|---|---|
| `AGENT_IDENTITY` | own identity is set | `gw-cmd-deploy-identity` |
| `agent_to_anywhere_config` or `AGENT_TO_ANYWHERE` | exit door | `gw-cmd-deploy-egress`, `gw-cmd-egress-yaml` |
| `client_to_agent_config` or `CLIENT_TO_AGENT` | front door | `gw-cmd-deploy-ingress`, `gw-cmd-ingress-yaml` |
| `agent-gateways import` | a door is created (direction from the YAML markers) | `gw-cmd-egress-import` |
| `agent-registry services create` | approved list in use; one destination per occurrence | `reg-cmd-register-mcp` |
| `iam access-policies create` | access rules written | `uap-cmd-create` |
| `iam policy-bindings create` | access rules attached | `uap-cmd-bind` |
| `model-armor templates create` | screening template | `arm-cmd-template-create` |
| `semantic-governance-policies create` | action rules | `gov-cmd-policy-create` |
| `agent-identity auth-providers create` | vault entry | `am-cmd-create-api-key` |
| `GOOGLE_CLOUD_AGENT_ENGINE_ENABLE_TELEMETRY` | activity records switched on | `obs-env-telemetry` |
| `iamEnforcementMode: "DRY_RUN"` | exit door is watch-only | `dry-cmd-iap` |
| `roles/iap.egressor` | the older egress grant | `az-cmd-legacy-egressor` |
| `--location=VALUE` | a region, per command | `gw-cmd-egress-import` |

**Findings** (each a `Check`):

| Id | When | Level | Text | Facts |
|---|---|---|---|---|
| `p-door-no-identity` | a door-binding marker, no `AGENT_IDENTITY` | error | "The agent is placed behind a door without its own identity. The API rejects this." | `gw-identity-enforced` |
| `p-rules-no-both` | action-rules marker, and identity or exit-door marker missing | error | "Action rules need an agent created with both its own identity and a door." | `gov-needs-both` |
| `p-vault-global` | vault entry with `--location=global` | error | "Vault entries are regional. `global` does not work." | `am-no-global` |
| `p-egress-no-rules` | exit door created, no access policy created | warn | "An exit door with no access rules blocks every call." | `gw-egress-default-deny` |
| `p-rules-not-bound` | access policy created, no binding | warn | "The access rules are written but not attached. They do nothing until attached." | `uap-must-bind` |
| `p-armor-region` | screening template and door with different `--location` values | warn | "The screening template and the door are in different regions. They have to share one." | `arm-same-region` |
| `p-watch-only` | watch-only marker | info | "The exit door is in watch-only mode: it logs and blocks nothing." | `dry-iap-not-enforced` |
| `p-legacy-egressor` | `roles/iap.egressor` | info | "This grant is the older way to open egress." | `uap-egressor-legacy` |

**Result** (`ImportResult`): `found` (part, and the line that shows it), `findings`, `unread` (every line with no marker, verbatim, except blank lines, comment lines and lines made only of brackets, braces, commas or quotes; A18). A command continued over several lines with `\` is read as one: if any of its lines has a marker, none of them is unread. The result pane shows three lists: "What this sets up", "What to look at", "Lines not read".

Three bundled samples: a complete Agent Runtime set-up (no findings); an agent bound to a door with no identity; an exit door with rules written but not attached.

## 13. Modules and interfaces

### 13.1 Files and owners

Five pieces: 1 engine, 2 setup, 3 words and state, 4 shell and picture, 5 panels (BUILD-PLAN).

| File | Pure | Purpose | Piece |
|---|---|---|---|
| `js/types.js` | yes | Every shared typedef (13.2). No code. | 1 |
| `js/facts.js` | yes | `FACTS`: generated from `docs/FACTS.md` by `tools/build-facts.mjs` (section 15). | 1 |
| `js/conventions.js` | yes | `CONVENTIONS`: the `c-*` notes. | 1 |
| `js/sources.js` | yes | `SOURCES`, `sourceFor(id)`, `CHECKED_ON`. | 1 |
| `js/names.js` | yes | Every name and word table shared by engine, checks, steps, summary and views; `partOf`. | 1 |
| `js/fields.js` | yes | `FIELDS`, `GROUPS`, `DEFAULT_INPUTS`, `PART_IDS`, `REGIONS`, `sanitize`, `coerce`, `fieldFor`, `displayValue`. | 1 |
| `js/engine.js` | yes | `plan(inputs)`, `availability`, `fallbackRegion`. | 1 |
| `js/checks.js` | yes | `buildChecks(plan, steps)`. | 1 |
| `js/model.js` | yes | `evaluate(inputs)`: composes engine, steps, checks. | 1 |
| `tools/build-facts.mjs`, `tools/verify-sources.mjs`, `tools/check-copy.mjs` | | Section 15. | 1 |
| `package.json`, `tsconfig.json`, `.nojekyll`, `LICENSE`, `.gitignore` | | As the reference app. | 1 |
| `js/steps.js` | yes | `buildSteps(plan)`; the step catalogue and command templates. | 2 |
| `js/export.js` | yes | `buildExports(evaluation, options)`. | 2 |
| `js/import.js` | yes | `parseConfig(text)`, `IMPORT_SAMPLES`, `MARKERS`. | 2 |
| `js/summary.js` | yes | Sentence, headline, status line, derivation, titles, share summary. | 3 |
| `js/glossary.js` | yes | `TERMS`, `termFor`, `splitTerms`. | 3 |
| `js/examples.js` | yes | `EXAMPLES`, `matchingExample`. | 3 |
| `js/store.js` | yes | `History`, `encodeInputs`, `decodeInputs`. | 3 |
| `index.html`, `styles.css` | | Shell, design tokens, shared component classes, layout, lead, stage, bar, mobile. | 4 |
| `js/dom.js`, `js/flash.js`, `js/controls.js` | no | `h()`, icons, reconcile; change pulse; `fieldView`, segmented control, popover. | 4 |
| `js/app.js` | no | State, actions, hash sync, theme, keyboard, error fallback. | 4 |
| `js/lead.js`, `js/stage.js`, `js/toolbar.js` | no | Lead band; picture and walk-through; bar. | 4 |
| `README.md` | | | 4 |
| `js/form.js` | no | The inputs drawer. | 5 |
| `js/inspector.js` | no | Four tabs. | 5 |
| `js/commands.js`, `js/import-view.js` | no | Commands dialog; check-a-config dialog. | 5 |
| `js/glossary-view.js`, `js/sources-view.js` | no | Term cards; source lists and popovers. | 5 |
| `panels.css` | | Drawer, inspector, dialogs, glossary. | 5 |
| `tests/<module>.test.js` | | One file per pure module, owned with the module. | |

Import rules: pure modules never import view modules. `engine.js` imports `fields.js`, `names.js`, `sources.js`. `checks.js`, `steps.js` and `summary.js` import `names.js`, `fields.js`, `sources.js` and types only, never each other; `model.js` composes. `steps.js` and `import.js` import `facts.js` (templates and markers are checked against quotes). Views import `model.js`, `summary.js`, `names.js`, `fields.js`, `sources.js`, `glossary.js`, `examples.js`, `store.js`, `dom.js`, `controls.js`.

### 13.2 Frozen types (`js/types.js`, verbatim)

```js
// @ts-check
/**
 * @typedef {'adk'|'langgraph'|'langchain'|'llamaindex'|'ag2'|'custom'} Framework
 * @typedef {'runtime'|'cloudrun'|'gke'|'other'} Host
 * @typedef {'trying'|'production'} Env
 * @typedef {'app'|'ge'|'agents'|'jobs'} Callers
 * @typedef {'public'|'internal'|'personal'|'regulated'} Sensitivity
 * @typedef {'identity'|'gatewayIn'|'gatewayOut'|'registry'|'access'|'armor'|'governance'|'auth'|'telemetry'} PartId
 * @typedef {'gatewayIn'|'gatewayOut'|'armor'|'governance'} HavePart
 * @typedef {'auto'|'on'|'off'} Override
 *
 * @typedef {Object} Inputs
 * @property {Framework} framework
 * @property {Host} host
 * @property {string} region            one of fields.REGIONS
 * @property {Env} env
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
 * @property {boolean} allowPreview
 * @property {boolean} vpcsc
 * @property {boolean} cmek
 * @property {boolean} hipaa
 * @property {string} project
 * @property {string} agent
 * @property {Override} ov_identity
 * @property {Override} ov_gatewayIn
 * @property {Override} ov_gatewayOut
 * @property {Override} ov_registry
 * @property {Override} ov_armor
 * @property {Override} ov_governance
 * @property {Override} ov_auth
 * @property {Override} ov_telemetry
 * @property {HavePart[]} have           sorted in PART_IDS order, no duplicates
 * @typedef {keyof Inputs} InputKey
 *
 * @typedef {string} SourceId            a fact id from docs/FACTS.md, or a c-* convention id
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
 * @property {Stage} stage               launch stage with this host and region
 * @property {Blocked} blocked           null when the part can be used here
 * @property {string} text               one sentence: the stage, or why it is blocked
 * @property {SourceId[]} sources
 * @property {SourceId[]} disagrees      the other side, where two pages disagree (5.1); usually empty
 *
 * @typedef {Object} Decision
 * @property {PartId} part
 * @property {Status} auto               what the tool decides with this part's override on 'auto'
 * @property {Status} status             after the override
 * @property {boolean} included          in the plan
 * @property {Override} override         always 'auto' for access
 * @property {Basis} basis
 * @property {string} rule               rule id from SPEC section 5, e.g. 'W-OUT-1', 'D-GW-ID', 'F-REG-1'
 * @property {string} why                one or two plain sentences with live values
 * @property {SourceId[]} sources        never empty
 * @property {Availability} availability
 * @property {InputKey[]} decidedBy      inputs shown under "Change it here"
 * @property {PartId[]} needs            parts this one requires
 * @property {PartId[]} neededBy         included parts that require this one
 * @property {boolean} have              ticked "already set up" (HavePart only)
 *
 * @typedef {'model'|'mcp'|'agent'|'api'|'google'|'platform'|'blocked'} DestKind
 * @typedef {'caller'|'agent'|'identity'|'auth'|'gatewayIn'|'armorIn'|'gatewayOut'|'access'|'registry'|'armorOut'|'governance'|'telemetry'
 *   |'dest:model'|'dest:mcp'|'dest:agent'|'dest:api'|'dest:google'|'dest:platform'|'dest:blocked'} NodeId
 * @typedef {'sign-in'|'in-door'|'in-screen'|'run'|'model-ask'|'gov-check'|'as-itself'|'credential'|'out-check'|'out-screen'|'answer'|'reply-screen'|'record'} HopId
 * @typedef {Object} Hop
 * @property {HopId} id
 * @property {NodeId[]} nodes            nodes to emphasise, in order; only nodes drawn in this plan
 * @property {PartId | null} part        the part that acts on this hop, if any
 * @property {boolean} active            false: that part is not in the plan (or cannot read this traffic)
 * @property {string} title              at most 4 words
 * @property {string} text               one sentence, already chosen for active or not
 * @property {SourceId[]} sources        may be empty only for hop 'sign-in' when callers is not 'app'
 *
 * @typedef {'yes'|'partly'|'no'|'na'} Mark
 * @typedef {{ mark: Mark, text: string, sources: SourceId[] }} Cover
 * @typedef {Object} Destination
 * @property {DestKind} kind
 * @property {number} count              1 for model, google, platform, blocked
 * @property {string} label
 * @property {{ allowed: Cover, screened: Cover, judged: Cover }} covers
 * @property {SourceId[]} sources
 *
 * @typedef {Object} Plan
 * @property {Inputs} inputs
 * @property {Record<PartId, Decision>} decisions
 * @property {{ in: boolean, mcp: boolean, a2a: boolean, model: boolean, any: boolean }} screenable
 * @property {{ in: boolean, out: boolean }} armorOn
 * @property {{ needed: boolean, why: string, sources: SourceId[] }} network
 * @property {boolean} watchOnly
 * @property {Hop[]} flow                in request order
 * @property {Destination[]} destinations
 * @property {number} destinationCount   tool servers + agents + APIs + outside model
 * @property {{ needed: number, optional: number, notNeeded: number, unavailable: number, preview: number, fixed: number }} counts
 *
 * @typedef {'apis'|'roles'|'network'|'armor-template'|'gateway-out'|'gateway-in'|'armor-attach'|'auth-provider'|'agent-roles'|'telemetry'|'deploy'|'register'|'auth-binding'|'access-policy'|'grant-data'|'governance-engine'|'governance-policy'|'publish-ge'|'verify'|'enforce'} StepId
 * @typedef {Object} Command
 * @property {'gcloud'|'file'|'python'|'rest'|'none'} tool
 * @property {string} [file]             for 'file': the name of the file the here-document writes
 * @property {string} code               placeholders already substituted; for 'none', the sentence to print
 * @property {SourceId[]} sources        the facts the template is built from; never empty
 * @property {string} url                the documentation page for this command
 * @typedef {Object} Step
 * @property {StepId} id
 * @property {PartId[]} parts            parts this step serves; empty for apis, roles, deploy, verify
 * @property {string} title
 * @property {string} why
 * @property {'project'|'agent'} scope
 * @property {StepId[]} after            only ids present in this plan
 * @property {boolean} done
 * @property {boolean} fixedAtCreate
 * @property {Command[]} commands        never empty
 * @property {string[]} terraform        Terraform resource names the documentation gives for this step; may be empty
 * @property {SourceId[]} sources
 *
 * @typedef {'error'|'warn'|'info'} Level
 * @typedef {Object} Check
 * @property {string} id
 * @property {Level} level
 * @property {string} title
 * @property {string} text
 * @property {SourceId[]} sources        never empty
 * @property {PartId} [part]
 * @property {{ label: string, patch: Partial<Inputs> }[]} fixes   first is the main fix; may be empty
 *
 * @typedef {Object} Evaluation
 * @property {Inputs} inputs
 * @property {Plan} plan
 * @property {Step[]} steps
 * @property {Check[]} checks            sorted error, warn, info
 *
 * @typedef {'framework'|'host'|'callers'|'destinations'|'sensitivity'|'actions'} BlankId
 * @typedef {{ text: string, blank?: BlankId }} SentencePart
 * @typedef {{ title: string, detail: string, parts: PartId[], inputs: InputKey[], sources: SourceId[] }} DerivationStep
 * @typedef {{ text: string, tab?: InspectorTab, level?: Level }} StatusSegment
 * @typedef {{ id: 'script'|'deploy'|'checklist', label: string, language: 'bash'|'python'|'markdown', code: string }} Export
 * @typedef {{ found: { part: PartId, line: string }[], findings: Check[], unread: string[] }} ImportResult
 * @typedef {{ key: InputKey, code: string, type: 'choice'|'integer'|'boolean'|'text'|'parts', label: string, help: string, group: string, choices?: { value: string, label: string }[], min?: number, max?: number, pattern?: string, sources: SourceId[] }} Field
 *
 * @typedef {'plan'|'explain'|'checks'|'setup'} InspectorTab
 * @typedef {Object} Ui
 * @property {NodeId | null} selected    the node being explained
 * @property {InspectorTab} tab
 * @property {'closed'|'open'|'docked'} inputs
 * @property {'picture'|'details'|'inputs'} pane   small screens
 * @property {number | null} hop         index into plan.flow while following a request, else null
 * @property {boolean} skipDone          commands dialog: leave out steps already set up
 * @property {Export['id']} exportId
 *
 * @typedef {Object} Model
 * @property {Evaluation} now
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
 * @property {(node: NodeId | null) => void} select         explain a node (switches to the Explain tab); null clears
 * @property {(node: NodeId | null) => void} highlight      light up without selecting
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
 *
 * @typedef {{ el: HTMLElement, update: (model: Model) => void }} View
 */
export {};
```

### 13.3 Function signatures (frozen)

```js
// fields.js (piece 1)
export const PART_IDS;        // readonly PartId[]: identity, gatewayIn, gatewayOut, registry, access, armor, governance, auth, telemetry
export const HAVE_PARTS;      // readonly HavePart[]
export const REGIONS;         // readonly string[]: the 23 regions of loc-features, in the order of that fact
export const DEFAULT_INPUTS;  // Readonly<Inputs>
export const FIELDS;          // readonly Field[]
export const GROUPS;          // readonly { id: string, label: string, keys: InputKey[], collapsed?: boolean }[]
export function fieldFor(key);               // (InputKey) => Field
export function sanitize(raw);               // (Record<string, unknown>) => Inputs   never throws
export function coerce(field, raw);          // (Field, string) => unknown            undefined when invalid
export function displayValue(field, inputs); // (Field, Inputs) => string

// names.js (piece 1)
export const APP_NAME;        // 'Agent Control Plane Planner'
export const PART_NAMES;      // Record<PartId, { plain: string, product: string, line: string, sources: SourceId[] }>
export const NODE_NAMES;      // Record<NodeId, { plain: string, product?: string, line?: string }>
export const HOST_NAMES;      // Record<Host, { plain: string, product: string }>
export const FRAMEWORK_NAMES; // Record<Framework, string>
export const CALLER_NAMES;    // Record<Callers, string>
export const STATUS_WORDS;    // Record<Status, string>
export const BASIS_WORDS;     // Record<Basis, string>
export const STAGE_WORDS;     // Record<Stage, string>
export const MARK_WORDS;      // Record<Mark, string>
export function partOf(node); // (NodeId) => PartId | null
export function nodesOf(part);// (PartId) => NodeId[]   armor gives ['armorIn','armorOut']

// sources.js (piece 1)
export const SOURCES;         // Record<SourceId, Source>
export const CHECKED_ON;      // '2026-12-08'
export function sourceFor(id);// (SourceId) => Source   throws on an unknown id

// engine.js (piece 1)
export function plan(inputs);                  // (Inputs) => Plan
export function availability(part, inputs);    // (PartId, Inputs) => Availability
export function fallbackRegion(part, inputs);  // (PartId, Inputs) => string

// checks.js (piece 1)
export function buildChecks(plan, steps);      // (Plan, Step[]) => Check[]

// model.js (piece 1)
export function evaluate(inputs);              // (Inputs) => Evaluation

// steps.js (piece 2)
export function buildSteps(plan);              // (Plan) => Step[]   ordered
export const TEMPLATES;                        // readonly { id: string, step: StepId, tool: Command['tool'], file?: string, code: string, sources: SourceId[], url: string }[]   raw, before substitution

// export.js (piece 2)
export function buildExports(evaluation, options); // (Evaluation, { skipDone: boolean, url: string }) => Export[]

// import.js (piece 2)
export const MARKERS;                          // readonly { marker: string, fact: SourceId }[]
export const IMPORT_SAMPLES;                   // readonly { id: string, label: string, text: string }[]
export function parseConfig(text);             // (string) => ImportResult

// summary.js (piece 3)
export function sentenceParts(inputs);         // (Inputs) => SentencePart[]
export function sentenceText(inputs);          // (Inputs) => string
export function headline(evaluation);          // (Evaluation) => { needed: number, of: 9, stepsLeft: number }
export function statusLine(evaluation);        // (Evaluation) => StatusSegment[]
export function derivation(evaluation);        // (Evaluation) => DerivationStep[]   six steps
export function pageTitle(evaluation);         // (Evaluation) => string
export function planSummary(evaluation, url);  // (Evaluation, string) => string     three lines

// store.js (piece 3)
export const MERGE_WINDOW_MS;                  // 900
export class History { /* constructor(initial: Inputs); push(inputs: Inputs, label?: string, mergeKey?: string): void; undo(): Inputs | null; redo(): Inputs | null; get current(): Inputs; get state(): Model['history'] */ }
export function encodeInputs(inputs);          // (Inputs) => string   hash without '#', non-defaults only
export function decodeInputs(text);            // (string) => Inputs   sanitised; unknown keys ignored

// glossary.js (piece 3)
export const TERMS;                            // readonly { id: string, term: string, also: string[], plain: string, more?: string, part?: PartId, sources: SourceId[] }[]
export function termFor(id);                   // (string) => (typeof TERMS)[number] | undefined
export function splitTerms(text);              // (string) => (string | { text: string, id: string })[]

// examples.js (piece 3)
export const EXAMPLES;                         // readonly { id: string, name: string, about: string, patch: Partial<Inputs> }[]
export function matchingExample(inputs);       // (Inputs) => string | null   id of the example whose patch equals the current values

// dom.js, flash.js, controls.js (piece 4)
export function h(tag, props, ...children);    // (string, Record<string, unknown> | null, ...(Node | string | null | false)[]) => HTMLElement
export function icon(name);                    // (string) => SVGElement
export function setText(el, text);             // (Element, string) => void   no-op when unchanged
export function flash(el);                     // (Element) => void
export function fieldView(field, actions);     // (Field, Actions) => View   one live control with label and help
export function segmented(options, onPick);    // ({ value: string, label: string }[], (value: string) => void) => { el: HTMLElement, set(value: string): void }
export function popover(anchor, content);      // (HTMLElement, HTMLElement) => { close(): void }

// views
export function createLead(actions);           // (Actions) => View & { flash(keys: InputKey[]): void }
export function createStage(actions);          // (Actions) => View & { highlight(node: NodeId | null): void, flash(parts: PartId[]): void }
export function createToolbar(actions);        // (Actions) => View
export function createForm(actions);           // (Actions) => View & { reveal(group?: string, keys?: InputKey[]): void, flash(keys: InputKey[]): void }
export function createInspector(actions);      // (Actions) => View & { highlight(node: NodeId | null): void }
export function createCommands(dialogEl, actions);   // (HTMLDialogElement, Actions) => { open(model: Model): void, update(model: Model): void }
export function createImportDialog(dialogEl, actions); // (HTMLDialogElement, Actions) => { open(): void }
export function createGlossary(dialogEl, actions);   // (HTMLDialogElement, Actions) => { open(id: string): void, update(model: Model): void }
export function createSourcesPopover();        // () => { show(anchor: HTMLElement, sources: SourceId[]): void, hide(): void }
export function sourceList(ids);               // (SourceId[]) => HTMLElement   quote, page link, stage; "Not in the documentation" for kind none
```

### 13.4 Page and style contract

Root elements in `index.html` (piece 4 creates them; piece 5 fills its own): `header#bar`, `#lead-root`, `main.work` containing `#scrim`, `aside#form-root`, `#stage-root`, `#inspector-root`; `nav.panes`; `dialog#commands-dialog`, `dialog#import-dialog`, `dialog#term-dialog`, `dialog#about`; `#toast`; `#live` (polite live region); `#failure`.

`styles.css` (piece 4) defines the tokens and shared classes below, for both themes (`[data-theme="light"]`, `[data-theme="dark"]`). `panels.css` (piece 5) uses them and defines only selectors under `#form-root`, `#inspector-root` and the three dialogs it owns.

Tokens (CSS custom properties on `:root`):

- Surfaces and text: `--bg`, `--surface`, `--surface-2`, `--line`, `--text`, `--text-2`, `--accent`, `--accent-ink`, `--focus`.
- Levels, each with a `-bg` twin: `--error`, `--warn`, `--info`, `--ok`.
- Tones for picture nodes, each with a `-bg` twin: `--tone-identity`, `--tone-door`, `--tone-registry`, `--tone-access`, `--tone-armor`, `--tone-governance`, `--tone-auth`, `--tone-telemetry`, `--tone-agent`, `--tone-dest`.
- Space: `--s-1` 4 px, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 24, `--s-6` 32. Radius: `--r-1` 6 px, `--r-2` 10, `--r-3` 16.
- Type: `--font`, `--font-mono`, `--fs-1` 12 px, `--fs-2` 13, `--fs-3` 14, `--fs-4` 16, `--fs-5` 20, `--lh` 1.45.
- Motion: `--ease`, `--dur` (set to 0 s under `prefers-reduced-motion`).
- Layers: `--z-drawer` 20, `--z-popover` 30, `--z-dialog` 40, `--z-toast` 50.

Shared classes (piece 4 styles them; piece 5 uses them and does not restyle them): `.btn`, `.btn-tonal`, `.icon-button`, `.chip`, `.tag`, `.seg` (segmented control), `.field`, `.popover`, `.dialog`, `.dialog-head`, `.toast`, `.mark` with `.mark-needed`, `.mark-optional`, `.mark-not-needed`, `.mark-unavailable`, `.source`, `.term-link`, `.visually-hidden`. State classes on any node or row: `.is-needed`, `.is-optional`, `.is-not-needed`, `.is-unavailable`, `.is-have`, `.has-problem`, `.is-selected`, `.is-lit`, `.is-dim`, `.flash`.

## 14. State, URL, undo

- **Inputs** are the only shared state. `app.js` owns a `History` of inputs, calls `evaluate`, and passes one `Model` to every view's `update`. `Ui` is local to the session.
- **Hash:** `#h=gke&mcp=3&s=personal&o.armor=off&hv=gatewayOut`. Only keys that differ from defaults, in the order of section 4.2. Written with `history.replaceState` on each change; read on load and on `hashchange`. Unknown keys and invalid values fall back to defaults silently (A14). An empty hash is the default plan.
- **Undo and redo:** `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`. Typing in a number or text field merges within 900 ms. Example pills and fixes are one labelled step each.
- **localStorage:** theme and drawer place only.
- **Failure:** if `evaluate` throws, show `#failure`: "Something went wrong while working this out." with "Reset to the starting values".

## 15. Sources and verification

- `docs/FACTS.md` is the single source of product truth. `tools/build-facts.mjs` reads its fact tables (columns `id | Kind | Claim (plain) | Exact quote | Page | Stage | Checked`; `\|` is a literal pipe; the bracketed part of Stage becomes `note`) and writes `js/facts.js`.
- **During the build `js/facts.js` holds every fact** and is frozen: piece 1 generates it first, and no other piece touches it, so any piece can cite any FACTS id without asking. At integration, `node tools/build-facts.mjs --prune` rewrites it with only the ids the modules reference. The site has no build step; the generated file is checked in.
- `tests/sources.test.js` (offline) proves: every entry of `js/facts.js` matches its row in `docs/FACTS.md` section 11 word for word; every id referenced in any module exists in `SOURCES`; every `doc` source has a quote and URL; every `c-*` id is used by a rule or check and is listed in section 5.7 (A3, A4).
- `tools/verify-sources.mjs` (online, `npm run verify-sources`): for every `doc` source in `js/facts.js`, fetch the page with `?hl=en` and `accept-language: en`, retry once, check that the collapsed quote is in the page text and the `#anchor` exists. Exit 1 on any miss. Same shape as the reference app's tool. Run after pruning.
- `tools/check-copy.mjs` (offline, part of `npm test`): the copy rules of section 2 over every exported string table and every rule, check and step text produced by a sweep of inputs.
- Footer: "Checked against Google Cloud documentation on {CHECKED_ON}".

## 16. Tests

`node --test`. No browser automation in v1; view behaviour is covered by the verifier's manual script in BUILD-PLAN.

| File | Proves |
|---|---|
| `tests/engine.test.js` | One test per rule id in section 5, named with the id (A5). Default inputs give exactly: own identity, exit door, approved list, access rules, activity records in the plan; front door and screening optional; action rules and vault not needed. Region lists: every region string in `engine.js` occurs in the quote or note of its fact. Sweep: 4 hosts x 23 regions x each overridable part's 3 overrides x `allowPreview` x 6 frameworks never throws; every decision has `why` and sources; a blocked part is never included (A2). Each ruled-out combination of section 5.4 gives an `error` check (A6). Every hop names nodes that are drawn; `active` matches inclusion (A9). Every destination has three covers with text and sources. `fallbackRegion` clears the region block. |
| `tests/checks.test.js` | Each check id fires on its condition; the default plan gives exactly the six notes of section 9.3; each first fix removes its check (A15). |
| `tests/steps.test.js` | Order respects every `after`; no step for a part not included; `done` follows section 10.1; `enforce` is last when present; default plan has the ten steps listed; for every entry of `TEMPLATES`, its collapsed code contains the collapsed quote of every fact it lists (A16, A17); the access-policy rules file always contains the platform-host rule. |
| `tests/export.test.js` | Script has every not-done step in order; warnings as `# WARNING:` lines; the placeholder list at the top equals the placeholders in the body; `project`, `region`, `agent` substituted; no `undefined` in any output across the sweep; every here-document is closed. |
| `tests/import.test.js` | Every `MARKERS` entry's marker is a substring of its fact's quote. Each sample gives the expected `found`, `findings`, `unread`. A noise line lands in `unread` (A18). |
| `tests/summary.test.js` | Sentence text for defaults and each example; singular and plural; status-line segments; six derivation steps whose parts cover all nine. |
| `tests/names.test.js` | Every id of every union type has an entry in its table; `partOf` and `nodesOf` agree. |
| `tests/store.test.js` | Round trip over a sweep; bad hash values fall back; undo, redo, merge window (A14). |
| `tests/examples.test.js` | Every example sets exactly the eleven keys of section 4.4 (A13); `matchingExample` finds each after applying it and returns null for the defaults. |
| `tests/sources.test.js` | Section 15. |
| `tests/copy.test.js` | Runs `tools/check-copy.mjs` (A23). |

## 17. Glossary

`TERMS` in `js/glossary.js`: each term has a plain definition of at most two sentences, an optional "more" paragraph, sources, and the part it belongs to if any. Terms inside reasons, checks and Explain text become links (`splitTerms`) that open the term card. v1 cards are text and sources; no diagrams.

Terms (28): agent; control plane; Agent Runtime; ADK; tool server (MCP server); agent-to-agent (A2A); Agent Identity; default account (service agent); SPIFFE; Agent Gateway; front door (ingress, Client-to-Agent); exit door (egress, Agent-to-Anywhere); Agent Registry; access rule (Unified Access Policy); blocked by default; Model Armor; prompt injection; semantic governance; natural-language rule (NLC); auth manager; signing in as the user (3-legged OAuth); activity records (telemetry, OpenTelemetry); Preview and Limited Preview; watch-only (dry-run); network link (connectivity template); VPC Service Controls; Gemini Enterprise; token budgets (coming soon; `tok-coming-soon`).

## 18. Left out because the documentation is silent

Each of these would be useful and is not shown as fact. Where the app mentions the topic it uses the words "not in the documentation".

- Whether calls from Gemini Enterprise pass an agent's front door (`c-ge-ingress`).
- The vault and action rules on hosts other than Agent Runtime, and the vault for frameworks other than ADK: shown as "The documentation does not describe ...".
- A one-sentence statement of which gateway direction semantic governance uses (D-GOV explains its reading).
- HIPAA and other certifications for the control services (`c-hipaa-silent`).
- Latency or cost of any part: nothing is shown.
- Set-up commands for doors on Cloud Run, GKE and outside Google Cloud beyond the few FACTS records: links only.
- A general rule that the identity type cannot be changed: the app says "an agent created without it has to be created again to get a door or action rules" (`gw-identity-not-retro`), not "immutable".
- What a front door checks about the caller: the app describes only what the managed gateway pages state (it intercepts and runs one attached policy).

## 19. Trade-offs taken

| Choice | Instead of | Why | Cost |
|---|---|---|---|
| One agent per plan | A fleet with shared doors | Keeps the sentence and picture readable. The `shared-doors` note and the "already set up" tick cover the platform-team case. | No multi-agent view. |
| Two door parts | One "gateway" part | The documentation treats the directions as separate gateways with opposite defaults (GW-2, GW-4). | Two similar nodes; plain names keep them apart. |
| Conventions for "when do I need it" | Silence where the docs are silent | The user came to be told what they need. Four rules, each labelled, listed in About, and overridable beside its reason. | Opinionated. |
| Action rules are opt-in | Auto-include when the agent can change things | Preview, a network to build, eight regions, and two ways to stop the agent from starting. A nudge with one click is safer than a default. | An agent that takes actions gets a note, not the part. |
| Screening only where it can read something | Include it whenever data is sensitive | A door with a filter that reads none of the traffic gives false comfort. | The plan can say "screening would not help here", which surprises. |
| Full commands for Agent Runtime only | Commands for all four hosts | FACTS has the full path only for Agent Runtime. | Other hosts get decisions, checks, ordered steps and links. |
| No Terraform tab | Script and Terraform | The documentation has no Terraform for the vault, action rules or the network link, so a Terraform plan would be partial; and it doubles the templates to verify. The checklist names the documented Terraform resource per step. | Owner decision 1 in BUILD-PLAN. |
| No Compare, no saved scenarios | Reference-app parity | The override beside each part shows "with and without" in place; undo covers going back. | Owner decision 2 in BUILD-PLAN. |
| Check a config reports only | Apply the pasted config to the plan | A pasted script may never have been run; ticking steps off from it would remove them from the export. | The user re-enters what they have (four ticks). |
| Step-through emphasis | An animated packet | Works under reduced motion, needs no geometry, each stop is readable. | Less eye-catching. |
| CSS grid picture | SVG or canvas | No measuring; real buttons; responsive. | Straight connectors only. |
| No status chips in the lead | Nine chips under the headline | The picture is the status display; the band stays one row. | The nine names are not listed in text on the first screen. |
| `js/facts.js` generated from FACTS.md, whole during the build, pruned at the end | Hand-copied sources | One source of truth, no transcription errors, no contention between pieces. | One dev-time script; FACTS table columns are a contract. |
| Three compliance switches | A compliance matrix | FACTS supports checks for VPC Service Controls, own keys and HIPAA; nothing more. | Each is one or two notes, not a design. |

## 20. Review log

One review round by `critic` (board message 24), 35 findings. Each is recorded as accepted (A), accepted in part (P) or rejected (R).

| # | Severity | Finding, in short | Decision | What changed, or why not |
|---|---|---|---|---|
| 1 | blocker | "Caller rules" at the front door are not something a managed ingress gateway has. | A | Removed everywhere. Front door described as "intercepts and runs the one attached policy" (section 2, W-IN-2, hop 2). New warning `front-door-empty`. Added to section 18. |
| 2 | blocker | "Shares one account" rests on a fact about Agent Runtime's default service agent only. | A | W-ID split by host (W-ID-1, W-ID-2); hop 7 and the check split the same way (`shared-account`, `no-own-identity`). |
| 3 | blocker | Script would produce an agent that cannot start: baseline roles missing; vault step mixes things with different prerequisites; binding needs the registry. | A | New step `agent-roles` before `deploy`; `auth-provider` split into `auth-provider` and `auth-binding`; new dependency D-AUTH-REG; notes `baseline-roles` and `vault-region`. |
| 4 | blocker | Screening marked needed, and pulling in a door, where it would read none of the traffic. | A | `screenable` computed first (section 5); W-ARM-1 needs screenable.any; W-ARM-2 and `screening-cannot-help` point to the direct integration; D-ARM never adds a door that reads nothing; `model-not-screened` fires whenever screening is included with a Google model. |
| 5 | blocker | Name tables lived in a piece-3 module that pieces 1 and 2 need. | A | New `js/names.js` in piece 1; import rules restated (13.1). |
| 6 | should | "Show the safer reading" is not what 5.1 does. | A | Stated the actual rule and added the table of three resolved conflicts (5.1); Explain shows "The documentation disagrees with itself". |
| 7 | should | Missing region rule: identity and auth are Preview in two regions. | A | Rule A-REG-ID (5.1). |
| 8 | should | Telemetry "generally available" on Cloud Run and GKE overreaches. | A | Now "no launch stage stated; set-up specific to this host is not in the documentation". |
| 9 | should | The vault is documented for ADK only; a note is too weak. | A | Rule A-FW-AUTH blocks it for other frameworks (`blocked: 'framework'`); `vault-needs-adk` dropped; `no-vault` explains. |
| 10 | should | Auto-including action rules is a large, fragile default resting on a convention. | A | W-GOV-1 now wants `optional`; note `no-action-rules` offers "Include action rules"; `action-rule-limits` raised to a warning naming streaming and gRPC. |
| 11 | should | Gemini Enterprise handled for ADK only. | A | New warning `ge-a2a-only`; `publish-ge` prints the ADK registration only for ADK on Agent Runtime (10.2). |
| 12 | should | `fixed-at-creation` wrong for doors; mock count wrong. | A | Split into `no-identity-later` and `door-later`; `counts.fixed` defined (5.4); mock corrected to 1. |
| 13 | should | `custom-cert` tied to the wrong input. | A | Check dropped; the sentence sits in the exit door's "What it does not cover", worded "If you deploy your own container image". |
| 14 | should | Mode of the screening template not specified. | A | Section 10.2: logging on, a comment on the mode citing both pages; `watch-only-first` says screening blocks from the start. |
| 15 | should | How register and access-policy expand over unnamed destinations; platform hosts must always be allowed. | A | Section 10.2: one block per kind with "repeat for each of your {n}"; the rules file always carries the platform-host and model-host rules; Sessions and Memory Bank addresses as commented lines; a test checks the platform rule. |
| 16 | nit | Four sentences say more than their facts. | A | Hop 1 has no product claim for non-app callers; hop 13 sourced per clause; `hipaa-coverage` retitled; `preview-in-plan` uses the "as-is" sentence only for governance. |
| 17 | nit | "People call it" misnamed. | A | Replaced by `screenable.in`, with the reason `jobs` and `ge` are out. |
| 18 | should | Two product names in the first six words of the sentence. | A | Blanks are plain first with the product name in brackets (4.1, section 2). Cost: the sentence can run to three lines at 1280 px; the height budget allows it. |
| 19 | should | Nothing on the first screen says what the page is. | A | Bar subtitle (3.1); headline reads "{n} of 9 control services in your plan". |
| 20 | should | "Needs" overstates parts included by convention; split the count. | P | Headline no longer says "needs". The split "3 required · 2 recommended" is rejected: with the defaults the "required" parts are required only because a convention included the exit door, so the split would mislead. The tier is shown on each control service instead. |
| 21 | nit | No legend; "Records" and "Its own identity" as labels. | A | Legend in the stage header; status word on hover and focus; "Activity records"; "Own identity". |
| 22 | should | Nine chips in the lead repeat the picture and cost height. | A | Chips removed; one band, sentence left and answer right; height budget table for 1280x720 (3.1). |
| 23 | should | The picture shows that parts exist, not what they cover. | A | Each destination row carries three cover marks (5.6, 7.1); `covers` added to `Destination`. |
| 24 | should | Pill 1 equals the defaults; pills set different key subsets. | A | Pill 1 replaced by "Notebook prototype"; every pill sets the same eleven keys; the matching pill is shown pressed (`matchingExample`). |
| 25 | nit | Explain card too long; limits block too low. | A | "What it does not cover" moved under "Why"; three blocks reduced to one line each (8.2). |
| 26 | nit | About dialog unspecified. | A | Section 3.4. |
| 27 | should | Paste and audit is large for its rank and sets `have` from an unrun script. | A | Reports only: no Apply, no patch, no `have` (section 12); named as the first cut in BUILD-PLAN. Not deferred outright, because the owner's brief lists it among the reference principles to follow. |
| 28 | should | Eighteen pieces of per-part state. | A | `have` restricted to four project-level parts; `access` has no override. Eight overrides remain: they are how P7 ("change it here") is met for a decision. |
| 29 | nit | Telemetry never changes; the real decision is recording prompt text. | A | Explain block for activity records and two commented lines in the deploy snippet (8.2, 10.2). No new check, to keep the default list short. |
| 30 | should | Generated `facts.js` would be contended by every piece. | A | Whole file generated once and frozen during the build; pruned at integration (section 15). A4 corrected to FACTS section 11. |
| 31 | should | `fieldView` owned by one view piece and needed by the other. | A | Moved to `js/controls.js` in the shell piece. |
| 32 | should | CSS contract not written down. | A | Section 13.4: tokens, shared classes, state classes, root elements. |
| 33 | should | Screening drawn twice under one node id; destinations not addressable. | A | `NodeId` now has `armorIn`, `armorOut` and `dest:*`; `partOf`, `nodesOf` in `names.js`. |
| 34 | should | "Nearest allowed region" undefined. | A | `fallbackRegion` defined as data with a test (9.1). |
| 35 | nit | `stepsLeft`, `counts.fixed` and A6 imprecise. | A | Defined in sections 5.4 and 6; the ruled-out combinations are listed in 5.4 and A6 points to them. |

No blocker was rejected, so no second review round was requested.

### Rulings made during the build

| Asked by | Question | Ruling |
|---|---|---|
| `words` | Examples: "thirteen keys" or the eleven listed? | Eleven; the count was wrong. |
| `setup` | Should bracket-only lines count as "not read"? | No (section 12). |
| `engine` | W-IN-1 when screening is blocked or forced off? | W-IN-1 holds only while screening will really be attached; otherwise the front door stays optional. |
| `engine` | Two warnings for one cause when a part is blocked? | One warning per cause: `wanted-blocked:{A}` speaks and the specific "left out" warning stays silent. For the vault, `no-vault` covers every cause and `wanted-blocked:auth` is not raised. |
| `words` | "Titles at most 6 words": 50 check and step titles are longer. | The spec's own titles broke its rule. Limit is 6 for headings, 4 for hop titles, 12 for check and step titles (section 2). |
| `engine` | May `checks.js` import from `engine.js`? | Yes: `availability`, `fallbackRegion` and the dependency table. The rule in 13.1 that matters is that checks, steps and summary do not import each other and no pure module imports a view. |
