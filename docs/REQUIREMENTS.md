# Agent Control Plane Planner: requirements

Owner: jeromerajan. Author: `lead`. Product facts: `docs/FACTS.md` (owned by `facts`). Design: `docs/SPEC.md`. Build split: `docs/BUILD-PLAN.md`. Revised after one review round; the review log is SPEC section 20.

## 1. The ask

> Build something similar to https://datasherlock.github.io/spark-config-calculator/#m=gcp for Agent Control Plane in GCP. [...] The intent is to help the user understand and use GEAP and the entire agent control plane with ease. Follow the same design principles as in the referenced app.

GEAP is Gemini Enterprise Agent Platform. "Agent control plane" here means the parts of the platform that govern an agent rather than run its logic: Agent Gateway, Agent Identity, Agent Registry, access policies, Model Armor screening, semantic governance policies, the auth manager, and observability, plus the place the agent runs because it decides which of the others are available.

## 2. What the app is, in one paragraph

A one-screen planner. The user describes one agent in one sentence (what it is built with, where it runs, who uses it, what it reaches, how sensitive the data is). The page answers at once with a control-plane plan: which of the nine control services belong in this agent's plan, which are optional, which are not needed or not available, and why; what each one covers and does not cover; a live picture of one request travelling through those parts; the order to set them up; checks for gaps and conflicts; and the commands to stand it up. Every decision shows a plain reason and the documentation line behind it, or says that the documentation is silent and the decision is the tool's own convention.

It is a planner, not a demo and not a tutorial. It runs nothing on Google Cloud and needs no credentials.

## 3. Users and their jobs

| User | Arrives with | Job to be done | Leaves with |
|---|---|---|---|
| Platform engineer | "I have to put this agent in production next sprint." | Know exactly what to set up, in what order, and what cannot be changed later. | A setup script and checklist with the prerequisites in the right order. |
| Architect | "Which of these services do we actually need, and what is still Preview?" | Decide the shape, defend it in a review, see the trade-off of leaving a part out. | A shareable link and a three-line summary; the picture for a design doc. |
| Functional data scientist | "I built an agent in a notebook. What is all this gateway and identity stuff?" | Understand what each part does for *their* agent, in plain words, without reading 20 doc pages. | The picture, the plain reasons, and the glossary; enough to talk to the platform team. |
| Reviewer of an existing setup | A deploy script or Terraform someone else wrote. | Find gaps and conflicts in it. | An audit list with doc quotes; a corrected plan. |

Jobs, ranked. The first slice must do 1 to 5 well.

1. **Tell me what I need.** For my agent, which control-plane parts are needed, optional, not needed, not available, and why.
2. **Show me how a request flows.** Where each part sits on the path of one request, what it checks, and what happens when it says no.
3. **Tell me the order.** What to set up first, what depends on what, what is fixed at deploy time.
4. **Warn me.** Conflicts (a part switched on without what it depends on), gaps (sensitive data with no screening), and pre-release features I may not be allowed to use.
5. **Give me the commands.** A script and a checklist I can paste into a terminal or a ticket, with my names filled in.
6. **Audit what I already have.** Paste a deploy snippet or script and see what it covers and what it misses.
7. **Explain the words.** Every term clickable, explained in a sentence or two.

## 4. Scope

### In scope for the first slice (v1)

- One agent, one Google Cloud project, one region.
- Hosts: Agent Runtime, Cloud Run, GKE, and Kubernetes outside Google Cloud. Decisions, checks and ordered steps for all four; full commands for Agent Runtime only, because FACTS.md has the full command path only there.
- The parts listed in section 1, each decided by rules in a pure engine.
- One-sentence input with six blanks, a full inputs drawer (21 inputs, including region and three compliance switches: VPC Service Controls, own encryption keys, HIPAA), three example pills that all set the same keys.
- The live request-path picture with a "follow a request" walk-through.
- Inspector with four tabs: how the plan was worked out, Explain (the part you clicked), Checks, Setup (the ordered steps with their commands).
- An override (automatic, include, leave out) beside the reason of each control service that has a real choice, and an "already set up in this project" tick for the four project-level ones (the two doors, the screening template, the action-rules engine).
- "Get the commands": a setup script (gcloud and the files it needs), the agent deploy snippet, and a Markdown checklist that names the documented Terraform resource for each step.
- "Check a config": paste a setup script or deploy snippet (gcloud lines, gateway and policy YAML, the Python or Terraform that creates the agent) and get a report: what it sets up, what to look at, which lines were not read. It reports only; it does not change the plan. First feature to cut if the build runs long.
- Glossary cards (text and source; no mini diagrams).
- Undo and redo, shareable URL hash, copy link, copy summary.
- Light and dark theme, WCAG AA, reduced motion, mobile layout.
- `npm test`, `npm run typecheck`, `npm run verify-sources`.

### Deferred (not in v1; listed so nobody builds them by accident)

| Deferred | Why it can wait |
|---|---|
| A Terraform export | The documentation has no Terraform for the credentials vault, action rules or the gateway network link, so the result would be partial, and it doubles the command templates to verify. The checklist names the documented resource per step. |
| Saved scenarios and side-by-side Compare | The per-part override already shows "with and without" in place. Compare needs scenario storage and a second layout. Add when users ask to keep two plans. |
| Several agents in one plan, shared gateways, multi-project | Multiplies inputs and picture complexity. One agent teaches the model; fleets are a second product question. |
| Cost estimate | FACTS.md must carry pricing first; no invented numbers. |
| Latency estimate per hop | Not in the documentation (the earlier explainer found the published numbers were invented). |
| Sessions and Memory Bank planning | Runtime state, not control plane. Mentioned in the glossary only. |
| Token budgets | Documented as coming soon. Shown as one information check at most. |
| Glossary mini diagrams, embed mode, social preview images, PWA manifest | Polish. |
| Live validation against a real project | Would need credentials; the app stays static. |
| Teardown script | Useful, second slice. |

### Out of scope (will not do)

- Running, deploying or changing anything in Google Cloud.
- Any server, build step, framework, runtime dependency, analytics or network call at run time (fonts excepted, as in the reference app).
- Advice on agent quality, prompts or model choice.
- Stating anything about a Google Cloud product that is not in FACTS.md.

## 5. Design principles (from the reference app; all binding)

P1. **Static, no build, no dependencies.** `index.html`, CSS, ES modules. JSDoc types checked by `tsc` strict. Tests with `node --test`.

P2. **One screen.** No page scroll on desktop at 1440x900 and at 1280x720. Panels scroll inside themselves if they must.

P3. **A sentence in, an answer beside it.** The top band holds the editable sentence joined to the live answer and one status line. Every value in the sentence is a button that opens its control in place.

P4. **A sensible answer before any click.** Defaults describe a common agent, and the plan for it is on screen at load.

P5. **The picture is the centre.** The request path is drawn live from the plan. No stacks of text cards, no wizard, no steps the user must click through to reach the answer.

P6. **Every decision has a visible reason and a source.** Three tiers, shown as such: the documentation requires it; the documentation describes it and this tool recommends it; not in the documentation, this tool's convention. The third is said out loud. What a part does not cover is shown beside what it does.

P7. **Change it here.** The control that changes a decision sits beside the explanation of that decision.

P8. **Plain English first.** Product names appear after the plain description, never instead of it. Jargon is behind a click. No sentence on the main screen over 25 words.

P9. **Checks with one-click fixes.** Each warning says what is wrong, what it costs, and offers the fix as a button where one exists.

P10. **Examples add, they do not reset.** An example pill sets only its own inputs, keeps the rest, briefly highlights what it changed, and can be undone.

P11. **Export tells the whole truth.** The commands carry everything that affects the plan, active warnings as comment lines, and placeholders that are impossible to miss.

P12. **Share by URL.** The hash reopens the exact plan. Only values that differ from the defaults are written.

P13. **Pure engine, thin view.** All decisions live in modules with no DOM access, covered by tests. Views only draw.

P14. **Accessible.** Light and dark, WCAG AA contrast, full keyboard use, visible focus, reduced-motion guard, usable at 360 px wide.

P15. **Minimal.** If a feature needs a fact FACTS.md does not have, it is left out and listed, not guessed.

## 6. Acceptance criteria

Each line can be checked by a test, a script, or a named manual check.

### Answer and decisions

A1. On first load with an empty hash, the sentence, the headline answer, the status line, the picture and the worked plan are all filled in. No empty state.
A2. `plan(DEFAULT_INPUTS)` returns a decision for every part, and every decision has a non-empty `why` and at least one source id.
A3. Every source id used anywhere exists in `js/sources.js`. Every source of kind `doc` has a URL and a verbatim quote. `npm run verify-sources` fetches each page and exits non-zero when a quote is missing.
A4. Every source of kind `doc` matches its row in the fact tables of `docs/FACTS.md` section 11 word for word. A test fails otherwise.
A5. Every decision rule in SPEC section 5 has at least one unit test that names the rule id.
A6. For every combination of host, region, framework and the override states of every part, `plan()` does not throw, and each combination the documentation rules out (listed in SPEC section 5.4) produces a check of level `error`.
A7. Changing any input updates the answer, status line, picture and inspector in the same frame, with no "calculate" button.
A8. A decision whose basis is the tool's own convention shows the words "Not in the documentation" on screen.

### Picture

A9. The picture is drawn from the plan only: a part that is not needed is drawn as not needed; nothing is hard-coded per example. A test over the flow model checks that every hop refers to nodes drawn in the plan. Every destination row shows whether it is allowed by rule, screened, and judged by action rules, with "partly" and "no" said plainly.
A10. Clicking or pressing Enter on any part of the picture opens its explanation, with reason, source, the inputs that decide it, and its override control.
A11. "Follow a request" walks the hops in order. With reduced motion it shows the numbered hops with no animation.

### Inputs

A12. Each blank in the sentence opens its control beside it; the drawer holds every input; the drawer can be docked.
A13. Every example pill sets the same list of keys and no others (test), flashes what changed, and one undo restores the previous state (test).
A14. `decodeInputs(encodeInputs(x))` equals `x` for any sanitised input (test), and an unknown or out-of-range hash value falls back to the default without an error (test).

### Checks, export, audit

A15. Every check has a title, a text of at most two sentences, at least one source id, and a level. Every fix, when applied, removes the check that offered it (test over all checks with fixes).
A16. The exported script contains a step for every part the plan marks needed and not already set up, in an order that respects every dependency in the engine (test), and no step for a part marked not needed.
A17. Every command template lists the FACTS ids it is built from and contains each of those quotes word for word (whitespace aside); a test checks it. A step FACTS.md has no command for is exported as a comment that says so, never as an invented command.
A18. Check a config: for each of the bundled samples, the parser reports the expected parts found, the expected findings, and lists unread lines; it never drops a line silently (test).

### Quality bars

A19. `npm test`, `npm run typecheck` pass. `npm run verify-sources` passes on the day of release.
A20. No page scroll at 1440x900 and 1280x720 with the default plan and with each example, and the bands stay within the height budget of SPEC section 3.1 (manual check, screenshots attached to the verifier's report).
A21. Usable at 360x740: sentence, answer, and one pane at a time with a pane switcher (manual check).
A22. Contrast at least 4.5:1 for text and 3:1 for controls and diagram strokes in both themes; all controls reachable by keyboard; `prefers-reduced-motion` removes movement (manual check with a contrast tool and keyboard walk).
A23. No sentence in the main screen copy is over 25 words; no product name appears in the sentence blanks without a plain description beside or under it (script over the copy tables).
A24. No network request at run time other than the font stylesheet (manual check in the browser network panel).
A25. A newcomer test: someone who has not heard of GEAP can say, after ten seconds on the default screen, what the page is for and what the first number means (manual, one person, reported by the verifier).

## 7. Risks and how the design answers them

| Risk | Answer |
|---|---|
| The platform is new and pages change; much of it is Preview. | Quotes are verified by script; each part carries its launch stage; an input lets the user rule out pre-release features. |
| "In the plan" is partly judgement, not documentation. | The three tiers in P6. Judgement rules are four, named, labelled, listed in About, and overridable. The headline says "in your plan", not "needs". |
| A control service that covers less than its name suggests gives false comfort. | The plan includes screening only where it can read some of the agent's traffic, and every destination row shows what is and is not covered. |
| Commands drift or are wrong. | Only commands in FACTS.md; each cites its page; the script opens with the date checked and a "read before running" line. |
| A planner with no numbers feels like a static article. | The picture redraws on every input, parts change state, hops appear and disappear, and the counts in the headline move. |
| Too many inputs for a newcomer. | Six blanks in the sentence; the rest in the drawer with defaults; examples. |
