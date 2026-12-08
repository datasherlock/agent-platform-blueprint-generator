// @ts-check
/** Wires state, baseline/What-If comparison, client-side downloads, views, and browser features together. */
import { downloadBrief, downloadPng, downloadSvg } from './diagram-export.js';
import { h, readStored, reducedMotion, writeStored } from './dom.js';
import { coupledDefaults } from './examples.js';
import { buildExports } from './export.js';
import { DEFAULT_INPUTS, PART_IDS, displayValue, fieldFor, sanitize } from './fields.js';
import { clearFlash } from './flash.js';
import { TERMS } from './glossary.js';
import { createLead } from './lead.js';
import { diffEvaluations, evaluate } from './model.js';
import { APP_NAME, PART_NAMES, STATUS_WORDS } from './names.js';
import { CHECKED_ON } from './sources.js';
import { createStage } from './stage.js';
import { History, changedKeys, decodeInputs, encodeInputs, sameInputs } from './store.js';
import { headline, pageTitle, planSummary } from './summary.js';
import { createToolbar } from './toolbar.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').Ui} Ui
 */

const STORE = { theme: 'acp-planner.theme', inputs: 'acp-planner.inputs' };

/**
 * @param {string} id
 * @returns {HTMLElement}
 */
function byId(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
}

/**
 * The panels are another piece of the build. If one fails to load, the page still shows the plan
 * and the reference architecture, and the console says which file is at fault.
 * @template T
 * @param {Promise<T>} module
 * @param {string} name
 * @returns {Promise<T | null>}
 */
async function optional(module, name) {
  try {
    return await module;
  } catch (error) {
    console.error(`Could not load ${name}`, error);
    return null;
  }
}

const [formModule, inspectorModule, commandsModule, importModule, glossaryModule, sourcesModule] = await Promise.all([
  optional(import('./form.js'), 'js/form.js'),
  optional(import('./inspector.js'), 'js/inspector.js'),
  optional(import('./commands.js'), 'js/commands.js'),
  optional(import('./import-view.js'), 'js/import-view.js'),
  optional(import('./glossary-view.js'), 'js/glossary-view.js'),
  optional(import('./sources-view.js'), 'js/sources-view.js'),
]);

// ---------- state ----------

const timeline = new History(window.location.hash.length > 1 ? decodeInputs(window.location.hash.slice(1)) : sanitize({}));
/** Keys explicitly chosen by the user so smart coupling never overwrites them. */
/** @type {Set<InputKey>} */
const userTouched = new Set();
/** @type {Evaluation | null} */
let baseline = null;
/** @type {Ui} */
let ui = {
  selected: null,
  tab: 'plan',
  inputs: readStored(STORE.inputs) === 'docked' ? 'docked' : 'closed',
  pane: 'picture',
  hop: null,
  skipDone: true,
  exportId: 'script',
};
/** @type {Evaluation | null} */
let shown = null;

/** @returns {Model} */
function buildModel() {
  const now = evaluate(timeline.current);
  const diff = baseline ? diffEvaluations(baseline, now) : null;
  return {
    now,
    baseline,
    diff,
    history: timeline.state,
    isDefault: sameInputs(timeline.current, DEFAULT_INPUTS),
    ui,
  };
}

// ---------- toast and live region ----------

const toastRegion = byId('toast');
const live = byId('live');
let toastTimer = 0;

function showToastLayer() {
  try {
    if (toastRegion.hasAttribute('popover') && !toastRegion.matches(':popover-open')) toastRegion.showPopover();
  } catch {
    // Without the Popover API the fixed toast region shows as it is.
  }
}

function hideToastLayer() {
  try {
    if (toastRegion.hasAttribute('popover') && toastRegion.matches(':popover-open')) toastRegion.hidePopover();
  } catch {
    // Nothing to hide without the Popover API.
  }
}

/**
 * @param {string} message
 * @param {{ label: string, run: () => void }} [action]
 */
function toast(message, action) {
  window.clearTimeout(toastTimer);
  const card = h('div', { class: 'toast-card' }, h('span', { text: message }));
  if (action) {
    card.append(
      h('button', {
        type: 'button',
        class: 'toast-action',
        text: action.label,
        onclick: () => {
          toastRegion.replaceChildren();
          hideToastLayer();
          action.run();
        },
      }),
    );
  }
  toastRegion.replaceChildren(card);
  showToastLayer();
  toastTimer = window.setTimeout(
    () => {
      card.classList.add('is-leaving');
      window.setTimeout(() => {
        if (card.isConnected) card.remove();
        if (!toastRegion.childElementCount) hideToastLayer();
      }, 220);
    },
    action ? 6000 : 2600,
  );
}

/** Clean link for sharing: keeps the hash, drops any query string. */
function shareUrl() {
  const url = new URL(window.location.href);
  url.search = '';
  return url.toString();
}

// ---------- actions ----------

/**
 * @param {Partial<Inputs>} patch
 * @param {Inputs} before
 * @param {Inputs} after
 */
function describeChange(patch, before, after) {
  const keys = /** @type {InputKey[]} */ (Object.keys(patch)).filter((key) => changedKeys(before, after).includes(key));
  const key = keys[0];
  if (!key) return 'Change';
  const field = fieldFor(key);
  if (keys.length > 1) return `${field.label} and ${keys.length - 1} more`;
  return `${field.label}: ${displayValue(field, before)} → ${displayValue(field, after)}`;
}

/** @type {Actions} */
const actions = {
  change(patch, options = {}) {
    const before = timeline.current;
    const patchKeys = /** @type {InputKey[]} */ (Object.keys(patch));
    for (const key of patchKeys) userTouched.add(key);
    let after = sanitize({ ...before, ...patch });
    if (sameInputs(before, after)) return;

    let coupledReason = '';
    if (patchKeys.length === 1) {
      const coupled = coupledDefaults(before, after, userTouched);
      if (Object.keys(coupled.patch).length > 0) {
        after = sanitize({ ...after, ...coupled.patch });
        coupledReason = coupled.reason;
      }
    }

    timeline.push(after, options.label ?? describeChange(patch, before, after), options.mergeKey ?? '');
    render();
    if (options.flash || coupledReason) {
      const keys = changedKeys(before, after);
      lead.flash(keys);
      form?.flash(keys);
    }
    if (coupledReason) toast(coupledReason, { label: 'Undo', run: actions.undo });
  },
  undo() {
    const label = timeline.state.undoLabel;
    if (timeline.undo() === null) return;
    render();
    toast(`Undid: ${label}`, { label: 'Redo', run: actions.redo });
  },
  redo() {
    const label = timeline.state.redoLabel;
    if (timeline.redo() === null) return;
    render();
    toast(`Redid: ${label}`, { label: 'Undo', run: actions.undo });
  },
  reset() {
    userTouched.clear();
    if (sameInputs(timeline.current, DEFAULT_INPUTS) && !baseline) return;
    baseline = null;
    timeline.push(sanitize({}), 'Reset to the starting values');
    render();
    toast('Everything is back to the starting values.', { label: 'Undo', run: actions.undo });
  },
  setUi(patch) {
    if (patch.inputs !== undefined && patch.inputs !== ui.inputs) {
      writeStored(STORE.inputs, patch.inputs === 'docked' ? 'docked' : null);
    }
    ui = { ...ui, ...patch };
    render();
  },
  select(node) {
    ui = node
      ? { ...ui, selected: node, tab: 'explain', pane: 'details' }
      : { ...ui, selected: null, tab: ui.tab === 'explain' ? 'plan' : ui.tab };
    render();
  },
  highlight(node) {
    stage.highlight(node);
    inspector?.highlight(node);
  },
  openBlank(blank, anchor) {
    lead.openBlank(blank, anchor);
  },
  openInputs(group, keys) {
    const wasClosed = ui.inputs === 'closed';
    ui = { ...ui, pane: 'inputs', inputs: ui.inputs === 'docked' ? 'docked' : 'open' };
    render();
    if (wasClosed) formRoot.focus({ preventScroll: true });
    if (group !== undefined || keys !== undefined) form?.reveal(group, keys);
  },
  closeInputs() {
    if (ui.inputs === 'closed') return;
    const hadFocus = formRoot.contains(document.activeElement);
    writeStored(STORE.inputs, null);
    ui = { ...ui, inputs: 'closed', pane: ui.pane === 'inputs' ? 'picture' : ui.pane };
    render();
    if (hadFocus) /** @type {HTMLElement | null} */ (document.querySelector('.lead-all'))?.focus();
  },
  openCommands() {
    commands?.open(buildModel());
  },
  openImport() {
    importer?.open();
  },
  openTerm(id) {
    glossary?.open(id);
  },
  showSources(anchor, sources) {
    sourcesPopover?.show(anchor, sources);
  },
  copy(text, message) {
    const fallback = () => {
      const area = h('textarea', { class: 'visually-hidden', readonly: true });
      area.value = text;
      (document.querySelector('dialog[open]') ?? document.body).append(area);
      area.select();
      let done = false;
      try {
        done = document.execCommand('copy');
      } catch {
        done = false;
      }
      area.remove();
      toast(done ? message : 'Copying is blocked here. Select the text and copy it by hand.');
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => toast(message), fallback);
    else fallback();
  },
  copyLink() {
    actions.copy(shareUrl(), 'Link copied. It opens this exact architecture.');
  },
  copySummary() {
    actions.copy(planSummary(evaluate(timeline.current), shareUrl()), 'Summary copied: the agent, posture and link.');
  },
  pinBaseline() {
    baseline = evaluate(timeline.current);
    ui = { ...ui, tab: 'compare', pane: 'details' };
    render();
    toast('Pinned current plan as Baseline. Change inputs or run What-If to compare.');
  },
  unpinBaseline() {
    if (!baseline) return;
    baseline = null;
    render();
    toast('Unpinned Baseline.');
  },
  restoreBaseline() {
    if (!baseline) return;
    const target = baseline.inputs;
    baseline = null;
    timeline.push(target, 'Restore baseline');
    ui = { ...ui, tab: 'plan' };
    render();
    toast('Restored Baseline.', { label: 'Undo', run: actions.undo });
  },
  runWhatIf(patch, label) {
    if (!baseline) baseline = evaluate(timeline.current);
    const before = timeline.current;
    const after = sanitize({ ...before, ...patch });
    if (!sameInputs(before, after)) {
      timeline.push(after, `What-If: ${label}`);
    }
    ui = { ...ui, tab: 'compare', pane: 'details' };
    render();
    if (!sameInputs(before, after)) {
      const keys = changedKeys(before, after);
      lead.flash(keys);
      form?.flash(keys);
      toast(`What-If: ${label} against pinned Baseline.`, { label: 'Undo', run: actions.undo });
    } else {
      toast(`Already matches What-If: ${label}.`);
    }
  },
  downloadSvg() {
    downloadSvg(stage.svgEl());
    toast('Downloaded Reference Architecture SVG.');
  },
  downloadPng() {
    downloadPng(stage.svgEl()).then(
      () => toast('Downloaded 2x Reference Architecture PNG.'),
      (err) => {
        console.error(err);
        toast('Could not encode PNG here. Try Download SVG.');
      },
    );
  },
  downloadBrief() {
    const model = buildModel();
    const exports = buildExports(model.now, { skipDone: model.ui.skipDone, url: shareUrl() });
    const brief = exports.find((item) => item.id === 'brief');
    if (!brief) {
      toast('Architecture Brief is not available.');
      return;
    }
    downloadBrief(brief.code);
    toast('Downloaded Architecture Brief (.md).');
  },
};

// ---------- views ----------

const root = document.documentElement;
const about = /** @type {HTMLDialogElement} */ (byId('about'));
const lead = createLead(actions);
const stage = createStage(actions);
const toolbar = createToolbar(actions, {
  openAbout: () => about.showModal(),
  toggleTheme: () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const swap = () => {
      root.dataset.theme = next;
      toolbar.syncTheme(next === 'dark');
    };
    if (!reducedMotion() && document.startViewTransition) document.startViewTransition(swap);
    else swap();
    writeStored(STORE.theme, next);
  },
  applyExample: (example) => {
    const before = timeline.current;
    actions.change(example.patch, { label: `Preset: ${example.name}`, flash: true });
    if (timeline.current !== before) toast(`Preset: ${example.name}. Your other inputs are unchanged.`, { label: 'Undo', run: actions.undo });
  },
});
const form = formModule?.createForm(actions) ?? null;
const inspector = inspectorModule?.createInspector(actions) ?? null;
const commands = commandsModule?.createCommands(/** @type {HTMLDialogElement} */ (byId('commands-dialog')), actions) ?? null;
const importer = importModule?.createImportDialog(/** @type {HTMLDialogElement} */ (byId('import-dialog')), actions) ?? null;
const glossary = glossaryModule?.createGlossary(/** @type {HTMLDialogElement} */ (byId('term-dialog')), actions) ?? null;
const sourcesPopover = sourcesModule?.createSourcesPopover() ?? null;

/** @type {{ update: (model: Model) => void }[]} */
const views = [toolbar, lead, stage];
for (const view of [form, inspector, commands, glossary]) if (view) views.push(view);

byId('bar').append(toolbar.el);
byId('lead-root').replaceWith(lead.el);
const formRoot = byId('form-root');
if (form) formRoot.append(form.el);
byId('stage-root').append(stage.el);
if (inspector) byId('inspector-root').append(inspector.el);
byId('scrim').addEventListener('click', () => actions.closeInputs());

const failure = byId('failure');
const paneButtons = /** @type {HTMLButtonElement[]} */ (Array.from(document.querySelectorAll('[data-pane-button]')));

/**
 * Announces status shifts to screen readers and flashes affected SVG nodes.
 * @param {Evaluation} before
 * @param {Evaluation} after
 */
function announce(before, after) {
  /** @type {PartId[]} */
  const moved = PART_IDS.filter((part) => {
    const was = before.plan.decisions[part];
    const is = after.plan.decisions[part];
    return was.status !== is.status || was.have !== is.have;
  });
  stage.flash(moved);
  const lines = moved.map((part) => `${PART_NAMES[part].plain}: now ${STATUS_WORDS[after.plan.decisions[part].status]}.`);
  const was = headline(before);
  const is = headline(after);
  if (was.recommended !== is.recommended || was.stepsLeft !== is.stepsLeft) {
    lines.push(`${is.recommended} recommended, ${is.deferred} deferred, ${is.stepsLeft} ${is.stepsLeft === 1 ? 'step' : 'steps'} to set up.`);
  }
  if (lines.length > 0) live.textContent = lines.join(' ');
}

function render() {
  try {
    clearFlash();
    const model = buildModel();
    for (const view of views) view.update(model);
    root.dataset.pane = model.ui.pane;
    root.dataset.inputs = model.ui.inputs;
    for (const button of paneButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.paneButton === model.ui.pane));
    }
    const hash = encodeInputs(model.now.inputs);
    const url = `${window.location.pathname}${window.location.search}${hash ? `#${hash}` : ''}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== url) {
      window.history.replaceState(null, '', url);
    }
    document.title = pageTitle(model.now);
    failure.hidden = true;
    if (shown && shown.inputs !== model.now.inputs) announce(shown, model.now);
    shown = model.now;
  } catch (error) {
    console.error(error);
    document.title = APP_NAME;
    failure.hidden = false;
  }
}

byId('failure-reset').addEventListener('click', () => {
  baseline = null;
  timeline.push(sanitize({}), 'Reset after an error');
  ui = { ...ui, selected: null, tab: 'plan', hop: null };
  render();
});

// ---------- browser wiring ----------

document.querySelector('.skip-link')?.addEventListener('click', (event) => {
  event.preventDefault();
  /** @type {HTMLElement | null} */ (document.querySelector('#lead-ask .blank, #lead-ask'))?.focus();
});

for (const button of paneButtons) {
  button.addEventListener('click', () => {
    const pane = /** @type {Ui['pane']} */ (button.dataset.paneButton);
    if (pane === 'inputs') actions.openInputs();
    else actions.setUi({ pane });
  });
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (document.querySelector('dialog[open], .popover:popover-open')) return;
    if (ui.inputs === 'open') actions.closeInputs();
    else if (ui.hop !== null) actions.setUi({ hop: null });
    else if (ui.selected) actions.select(null);
    return;
  }
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  if (event.target instanceof Element && event.target.closest('textarea, [data-native-undo]')) return;
  const key = event.key.toLowerCase();
  if (key === 'z') {
    event.preventDefault();
    if (event.shiftKey) actions.redo();
    else actions.undo();
  } else if (key === 'y') {
    event.preventDefault();
    actions.redo();
  }
});

window.addEventListener('hashchange', () => {
  const shared = decodeInputs(window.location.hash.slice(1));
  if (sameInputs(shared, timeline.current)) return;
  timeline.push(shared, 'Opened a shared link');
  render();
});

document.addEventListener('click', (event) => {
  const term = event.target instanceof Element ? event.target.closest('[data-term]') : null;
  if (term instanceof HTMLElement && term.dataset.term) actions.openTerm(term.dataset.term);
});
byId('about-terms').replaceChildren(
  ...TERMS.map((term) => h('button', { type: 'button', class: 'chip', dataset: { term: term.id }, text: term.term })),
);
about.addEventListener('click', (event) => {
  const target = /** @type {HTMLElement} */ (event.target);
  if (target === about || target.closest('[data-close]')) about.close();
});

for (const slot of Array.from(document.querySelectorAll('[data-checked-on]'))) slot.textContent = CHECKED_ON;

toolbar.syncTheme(root.dataset.theme === 'dark');
render();
root.classList.add('is-ready');
