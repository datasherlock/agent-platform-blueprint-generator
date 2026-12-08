# Agent Control Plane Planner: build plan

For the coordinator, the authors and the verifiers. Requirements: `docs/REQUIREMENTS.md`. Design: `docs/SPEC.md` (final, draft 3). Facts: `docs/FACTS.md` (read sections 1 to 10; section 11 is lookup by id).

Project directory: `~/projects/agent-control-plane-planner/`. Reference app to imitate in code style and look: `~/projects/spark-config-calculator/`.

## 1. Rules for everyone

1. **The contract is SPEC section 13**: the types in 13.2 (copied verbatim into `js/types.js`), the signatures in 13.3, the page and style contract in 13.4. Build against it from the first minute. Nobody changes it alone: ask `@lead` on the board, and lead posts the change to `@all`.
2. **Each file has one owner** (section 3). Do not edit another piece's file. If you need something from it, ask its owner on the board.
3. **Product statements come only from `docs/FACTS.md`.** Every sentence about a Google Cloud service cites a fact id. If you need a fact that is not there, ask `@facts`; do not write it from memory. `js/facts.js` holds every fact during the build, so any id in FACTS.md can be cited without asking anyone.
4. **No build step, no dependencies.** Plain ES modules, `// @ts-check`, JSDoc types, `node --test`. Copy patterns from the reference app (`js/dom.js`, `js/store.js`, `js/flash.js`, `tools/verify-sources.mjs`, the theme script in `index.html`) rather than inventing new ones.
5. **Copy rules** (SPEC section 2): plain name first; sentences on the main screen at most 25 words; "must" and "requires" only for tier `required`; never "Gemini platform".
6. No git commit or push, no email, chat or CL, no Google Cloud project touched, nothing written under `/google/src/cloud`.

## 2. Order of work

All five pieces start at once. Each has a **first delivery** that unblocks the others; post it on the board the moment it lands.

| When | Who | What lands | Unblocks |
|---|---|---|---|
| First | Piece 1 | The frozen layer: `package.json`, `tsconfig.json`, `js/types.js` (verbatim from SPEC 13.2), `tools/build-facts.mjs`, `js/facts.js` (every fact), `js/conventions.js`, `js/sources.js`, `js/names.js`, `js/fields.js`. Post `@all frozen layer landed`. | Typecheck for everyone; names and defaults for everyone. |
| First | Piece 2 | `js/steps.js` with `buildSteps` returning the right steps in the right order, every command still `tool: 'none'`; `TEMPLATES = []`. | `model.js` (piece 1), Setup tab (piece 5). |
| First | Piece 4 | `index.html` with every root element of SPEC 13.4; `styles.css` with all tokens and shared classes in both themes; `js/dom.js`, `js/controls.js`. Post `@all shell landed`. | Piece 5. |
| Then | Piece 1 | `js/engine.js`, `js/checks.js`, `js/model.js`. Post `@all evaluate() landed`. | Real data for pieces 2, 3, 4, 5. |
| Then | All | The rest of each piece. | |
| Last | Piece 1 | Integration (section 5). | Verifiers. |

Until `evaluate()` lands, pieces 3, 4 and 5 code against the types; nobody writes a private fake engine that could drift.

## 3. The five pieces

### Piece 1: engine (worker name `engine`)

**Owns:** `package.json`, `tsconfig.json`, `.nojekyll`, `.gitignore`, `LICENSE`, `js/types.js`, `js/facts.js`, `js/conventions.js`, `js/sources.js`, `js/names.js`, `js/fields.js`, `js/engine.js`, `js/checks.js`, `js/model.js`, `tools/build-facts.mjs`, `tools/verify-sources.mjs`, `tools/check-copy.mjs`, `tests/engine.test.js`, `tests/checks.test.js`, `tests/names.test.js`, `tests/sources.test.js`, `tests/copy.test.js`.

**Builds:** SPEC sections 2 (name tables), 4.2 (fields, defaults, sanitising), 5 (all four passes, the request path, destination covers, conventions), 9 (all checks), 15 (the three tools), and the engine rows of 16.

**Notes:**
- `package.json` scripts as the reference app: `start`, `test` (`node --test`), `typecheck` (`npx --yes -p typescript@5 tsc -p tsconfig.json`), `verify-sources`. Add `build-facts`. `tsconfig.json` as the reference app, `include: ["js/**/*.js", "tools/**/*.mjs", "tests/**/*.js"]` only if it stays clean; otherwise `js/**/*.js` as the reference.
- `tools/build-facts.mjs` parses the fact tables of FACTS.md section 11 (seven columns; `\|` is a literal pipe; the bracketed tail of the Stage cell is `note`). Without flags it writes every fact; with `--prune` only the ids found in `js/*.js`.
- Every rule in SPEC 5 gets a constant id string used in `Decision.rule`, and a test whose name contains it.
- Reasons are built with `names.js` tables, never with literal product names in `engine.js`.
- `model.js` imports `buildSteps` from piece 2's `js/steps.js`.

**Done when:** `node --test tests/engine.test.js tests/checks.test.js tests/names.test.js tests/sources.test.js tests/copy.test.js` passes; `npm run typecheck` passes for its files; the default plan matches SPEC 16 row 1 and SPEC 9.3's six default notes; the sweep in SPEC 16 runs clean.

### Piece 2: setup (worker name `setup`)

**Owns:** `js/steps.js`, `js/export.js`, `js/import.js`, `tests/steps.test.js`, `tests/export.test.js`, `tests/import.test.js`.

**Builds:** SPEC sections 10 (step catalogue, order, what each step contains, command templates), 11 (three exports), 12 (check a config), and their rows of 16.

**Notes:**
- Read FACTS.md section 7 (order, step-to-fact map) and, for each command fact, the snippet in section 11 that its page link points to. Templates follow SPEC 10.3 exactly: documentation placeholders in the template, every listed fact's quote contained in it, substitution at export time, nothing added beyond comments, here-document plumbing and indentation.
- Full commands for Agent Runtime only (SPEC 10.4). Other hosts: `tool: 'none'` with the page link, except the few facts SPEC 10.4 lists.
- The exported script must pass `bash -n`. Add that to `tests/export.test.js` if `bash` is on the path, else skip with a message.
- `js/import.js` is the **first thing to cut** if this piece runs long: say so on the board and lead removes the button.

**Done when:** its three test files pass; `npm run typecheck` passes for its files; the default plan's script has the ten steps of SPEC 10.1 in order, lists its placeholders at the top, and `bash -n` accepts it; the rules file in the `access-policy` step contains the platform-host rule.

### Piece 3: words and state (worker name `words`)

**Owns:** `js/summary.js`, `js/glossary.js`, `js/examples.js`, `js/store.js`, `tests/summary.test.js`, `tests/store.test.js`, `tests/examples.test.js`, and the text of the About dialog (delivered to piece 4 as an HTML fragment in a board post or a file `docs/about-fragment.html`).

**Builds:** SPEC sections 3.4 (About text), 4.1 (sentence parts), 4.4 (examples), 6 (headline, status line, tab title), 8.1 (the six derivation steps), 11 ("Copy summary" text), 14 (history, hash), 17 (28 glossary terms), and their rows of 16.

**Notes:**
- `store.js`: adapt the reference app's `History`, `encodeInputs`, `decodeInputs`. Hash keys are the `Code` column of SPEC 4.2; overrides are `o.<part>`; `have` is `hv` joined with `.`.
- Each glossary term cites facts; a term with no fact says "This tool's word for ..." and cites the fact of the thing it names.
- This is the smallest piece. When done, tell `@lead`: the spare time goes to reading every string the other pieces produce against the copy rules.

**Done when:** its three test files pass; `npm run typecheck` passes for its files; `sentenceText(DEFAULT_INPUTS)` equals the sentence in SPEC 3.1; the hash round trip holds over the sweep.

### Piece 4: shell and picture (worker name `shell`)

**Owns:** `index.html`, `styles.css`, `js/dom.js`, `js/flash.js`, `js/controls.js`, `js/app.js`, `js/lead.js`, `js/stage.js`, `js/toolbar.js`, `README.md`, `assets/` (a favicon only).

**Builds:** SPEC sections 3 (layout, height budget, mobile, first paint, About dialog shell), 4.1 (blanks and their popovers), 6 (lead band), 7 (the picture, node states, cover marks, legend, follow a request, mobile picture), 13.4 (tokens and shared classes), 14 (state wiring, undo keys, hash sync, failure banner), theme switch, toast, live region.

**Notes:**
- Look and feel follow the reference app: same type scale, spacing, restraint. Read its `styles.css` tokens and `js/stage.js`, `js/lead.js`, `js/app.js` before writing.
- The picture is CSS grid with real `<button>` nodes (SPEC 7.1). No canvas, no measured geometry.
- `app.js` creates the views of piece 5 by importing their `create*` functions. Until piece 5 lands a file, guard the import so the page still loads (dynamic `import()` with a fallback that leaves the root empty).
- WCAG AA in both themes; status by shape and words, not colour alone; visible focus; `prefers-reduced-motion` sets `--dur` to 0 and hides Play.

**Done when:** `npm start` serves a page that shows the default plan with no console errors; `npm run typecheck` passes for its files; no page scroll and the height budget of SPEC 3.1 hold at 1280x720 and 1440x900 for the default plan and each example; the picture changes when any input changes; every node is reachable and operable by keyboard; mobile layout works at 360x740.

### Piece 5: panels (worker name `panels`)

**Owns:** `panels.css`, `js/form.js`, `js/inspector.js`, `js/commands.js`, `js/import-view.js`, `js/glossary-view.js`, `js/sources-view.js`.

**Builds:** SPEC sections 4.3 (drawer), 8 (four inspector tabs), 11 (commands dialog), 12 (check-a-config dialog), 17 (term cards), source lists and popovers.

**Notes:**
- Uses the tokens and shared classes of SPEC 13.4; styles only under `#form-root`, `#inspector-root`, `#commands-dialog`, `#import-dialog`, `#term-dialog`.
- Live controls inside Explain and the Plan steps come from `fieldView` in piece 4's `js/controls.js`.
- The Explain card for the default selection must fit a 372 px wide pane without scrolling at 1280x720 (SPEC 8.2).
- A source of kind `none` is rendered with the heading "Not in the documentation" (A8).

**Done when:** `npm run typecheck` passes for its files; in the served page all four tabs work for the default plan and each example; every fix button changes the plan and removes its check; the override switch and the "already set up" tick work beside the reason; the commands dialog shows three tabs and copies; the check-a-config dialog shows the three lists for each sample; every dialog closes on Esc and returns focus.

## 4. File ownership at a glance

| Piece | Files |
|---|---|
| 1 engine | `package.json` `tsconfig.json` `.nojekyll` `.gitignore` `LICENSE` · `js/types.js` `js/facts.js` `js/conventions.js` `js/sources.js` `js/names.js` `js/fields.js` `js/engine.js` `js/checks.js` `js/model.js` · `tools/*` · `tests/engine.test.js` `tests/checks.test.js` `tests/names.test.js` `tests/sources.test.js` `tests/copy.test.js` |
| 2 setup | `js/steps.js` `js/export.js` `js/import.js` · `tests/steps.test.js` `tests/export.test.js` `tests/import.test.js` |
| 3 words | `js/summary.js` `js/glossary.js` `js/examples.js` `js/store.js` · `tests/summary.test.js` `tests/store.test.js` `tests/examples.test.js` · `docs/about-fragment.html` |
| 4 shell | `index.html` `styles.css` · `js/dom.js` `js/flash.js` `js/controls.js` `js/app.js` `js/lead.js` `js/stage.js` `js/toolbar.js` · `README.md` `assets/*` |
| 5 panels | `panels.css` · `js/form.js` `js/inspector.js` `js/commands.js` `js/import-view.js` `js/glossary-view.js` `js/sources-view.js` |

`docs/REQUIREMENTS.md`, `docs/SPEC.md`, `docs/BUILD-PLAN.md` stay with `lead`; `docs/FACTS.md` with `facts`.

## 5. Integration (piece 1, after all pieces report done)

1. `node tools/build-facts.mjs --prune`
2. `npm test` (every test file)
3. `npm run typecheck`
4. `npm run verify-sources` (online; every quote on its page)
5. Post the four results to `@lead` with counts: tests, facts shipped, conventions, checks, steps, templates.

Piece 4 then fills the counts into `README.md`.

## 6. What the verifiers must test

Verifiers report; authors fix. Two verifiers, neither an author.

### Verifier A: rules, facts and commands

1. Run section 5's four commands from a clean shell; all pass.
2. **Rules against the spec.** For each rule id in SPEC 5.1 to 5.3 and each check in SPEC 9, find the code and a test, and confirm the condition and the fact ids match the spec. Report any rule in code that is not in the spec.
3. **Sentences against quotes.** For every reason, check text, hop sentence, cover sentence and step "why" the engine can produce (dump them with a sweep), read the cited quotes in FACTS.md and confirm the sentence says no more than the quotes. Sample at least 60, and all of sections 5.5 and 5.6.
4. **Templates against the documentation's snippets.** For every entry of `TEMPLATES`, read the snippet in FACTS.md section 11 and confirm nothing was added beyond comments, here-document plumbing and indentation (SPEC 10.3).
5. **The script.** Export the script for the default plan and for the "Customer-facing agent" example with action rules included; `bash -n` both; read both end to end as a platform engineer would: order, placeholders listed, the platform-host rule present, watch-only first and enforce last.
6. **Conventions.** Each `c-*` appears on screen with "Not in the documentation" and in the About dialog.
7. Confirm no file contains "Gemini platform" as a product name, and no sentence shows `not stated` as generally available.

### Verifier B: the screen

Serve with `npm start`. Use a real browser; attach screenshots.

1. **First ten seconds (A25):** on the default screen, can a person who has not heard of the platform say what the page is for and what "5 of 9 control services in your plan" means? Report what confused them.
2. **No scroll and height budget (A20):** 1440x900 and 1280x720, default plan and each example, both themes.
3. **Live update (A7):** change every one of the 21 inputs once; the sentence, headline, picture and inspector all follow; changed nodes pulse.
4. **The picture (A9 to A11):** every node selects and explains; cover marks change when the exit door, screening or action rules are switched; "Follow a request" walks all hops with gaps shown; keyboard arrows work.
5. **Change it here (P7):** for each control service, the override and its deciding inputs sit beside the reason and work; the warning before leaving out a part that others need appears.
6. **Checks (A15):** produce each problem and warning of SPEC 9.1 and 9.2 by hand at least once; each fix button removes its check.
7. **Examples (A13):** each pill changes only its keys, shows as pressed, undoes in one step; clicking pills in any order gives the same result.
8. **Share (A14):** copy link, open in a new tab: same plan. Garble the hash by hand: defaults, no error.
9. **Commands and check-a-config:** three tabs, copy works, warnings shown above the code; each sample gives the three lists.
10. **Accessibility (A22):** keyboard-only walk of the whole page; visible focus everywhere; contrast at least 4.5:1 for text and 3:1 for marks and outlines in both themes (tool-measured); `prefers-reduced-motion` on: no movement, no Play.
11. **Mobile (A21):** 360x740: sentence, answer, pane switcher, vertical picture, all three panes usable.
12. **Network (A24):** only the font stylesheet is requested at run time.
13. **Fidelity:** side by side with the reference app: same restraint, no stacks of text cards on the first screen, no wizard.

## 7. If the build runs long: what to cut, in order

1. "Check a config" (`js/import.js`, `js/import-view.js`, the bar button). Self-contained; nothing else depends on it.
2. The Play toggle in "Follow a request" (keep Back and Next).
3. Docking the inputs drawer (keep the overlay).
4. Deploy snippets for frameworks other than ADK (comment with the page link instead).
5. Glossary term cards (keep the term's definition as a tooltip).

Not to be cut: the reasons with sources, the cover marks, the checks with fixes, the script for Agent Runtime, light and dark themes, keyboard use, the mobile layout.

## 8. Decisions for the owner

The build proceeds on the choice in the middle column unless the owner says otherwise.

| # | Decision | Built as | The alternative, and what it costs |
|---|---|---|---|
| 1 | Terraform export | Not in v1. The checklist names the documented Terraform resource for each step. | A Terraform tab: the documentation has no Terraform for the credentials vault, action rules or the gateway network link, so it would be partial, and it doubles the command templates to write and verify. |
| 2 | Compare and saved scenarios (in the reference app) | Not in v1. The override beside each control service shows "with and without" in place; undo goes back. | Scenario storage, a baseline, a side-by-side layout: roughly one more piece of work. |
| 3 | When the tool says a control service belongs in the plan | Four rules of this tool's own, each labelled "Not in the documentation" and listed in About: own identity optional only while trying things out; exit door for a production or sensitive agent that calls anything beyond its model; content screening for sensitive data or outside content, where a door can read the traffic; action rules suggested, never auto-included. | Stricter or looser thresholds. These are opinions the owner may hold differently; each is one line in `js/engine.js`. |
| 4 | Hosts other than Agent Runtime | Decisions, checks and ordered steps for Cloud Run, GKE and Kubernetes outside Google Cloud; commands as links, because the fact file has the full command path only for Agent Runtime. | Full commands for the other hosts: `facts` would first have to read those set-up pages end to end. |
| 5 | Product name on screen | "Gemini Enterprise Agent Platform" once, then "the platform". The documentation's running text now says "Gemini platform", with no rename announced. | Follow the documentation's running text. |
| 6 | Paste and audit | Reports only (what a pasted config sets up, what to look at, what was not read). It does not change the plan. | Apply the pasted config to the plan, as the reference app does: risky here, because a pasted script may never have been run. |
| 7 | Name and home | "Agent Control Plane Planner" in `~/projects/agent-control-plane-planner/`; nothing is published. | A different name, and publishing to GitHub Pages like the reference app (the owner's step; no push is made by the swarm). |
