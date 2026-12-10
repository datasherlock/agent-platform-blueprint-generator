// @ts-check
/**
 * Wires Option A 3-Pane Workbench state, smart coupling with userTouched tracking,
 * baseline/What-If comparison, client-side exports, pan/zoom & Present Mode, and views together.
 */
import { BUILD } from './build-config.js';
import { downloadBrief, downloadPng, downloadSvg } from './diagram-export.js';
import { dendriteOpenUrl, downloadDendrite, downloadDrawio, drawioOpenUrl, toDendrite } from './diagram-interop.js';
import { h, readStored, reducedMotion, writeStored } from './dom.js';
import { coupledDefaults, exampleInputs } from './examples.js';
import { buildExports } from './export.js';
import { DEFAULT_INPUTS, PART_IDS, displayValue, fieldFor, sanitize } from './fields.js';
import { clearFlash } from './flash.js';
import { TERMS } from './glossary.js';
import { createLead } from './lead.js';
import { diffEvaluations, evaluate } from './model.js';
import { APP_NAME, PART_NAMES, PILLAR_IDS, PILLAR_NAMES, STATUS_WORDS, nodesOf, pillarOfComponent } from './names.js';
import { createStage } from './stage.js';
import { History, changedKeys, decodeInputs, encodeInputs, sameInputs } from './store.js';
import { headline, pageTitle, planSummary } from './summary.js';
import { createToolbar } from './toolbar.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').AppliedFix} AppliedFix
 * @typedef {import('./types.js').ComponentId} ComponentId
 * @typedef {import('./types.js').Evaluation} Evaluation
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').Ui} Ui
 */

const STORE = { theme: 'gemini-blueprints.theme', legacyTheme: 'acp-planner.theme' };

// Migrate legacy saved theme key once without losing existing user preference.
{
  const savedLegacy = readStored(STORE.legacyTheme);
  if (!readStored(STORE.theme) && (savedLegacy === 'light' || savedLegacy === 'dark')) {
    writeStored(STORE.theme, savedLegacy);
  }
  if (savedLegacy !== null) writeStored(STORE.legacyTheme, null);
}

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
 * Loads optional UI panels safely so core canvas & controls keep working even if another piece is loading.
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
/** Keys changed automatically by the last smart-coupling pass for UI flash hints. */
/** @type {InputKey[]} */
let lastCoupled = [];
/** @type {Evaluation | null} */
let baseline = null;
/** @type {Ui} */
let ui = {
  selected: null,
  tab: 'blueprint',
  leftOpen: window.innerWidth >= 1360,
  rightOpen: true,
  present: false,
  pane: 'picture',
  hop: null,
  skipDone: true,
  exportId: 'script',
  zoom: 1,
  appliedFixes: [],
};
/** @type {WeakMap<Inputs, AppliedFix[]>} */
const fixesAtState = new WeakMap();
fixesAtState.set(timeline.current, ui.appliedFixes);
let nextFixId = 0;

/** @param {unknown} value */
function valueText(value) {
  if (Array.isArray(value)) return value.join('.');
  if (typeof value === 'boolean') return value ? '1' : '0';
  return String(value ?? '');
}

/**
 * @param {AppliedFix} fix
 * @param {Inputs} current
 * @returns {InputKey[]}
 */
function divergedFields(fix, current) {
  return fix.affectedFields.filter((key) => valueText(current[key]) !== valueText(fix.after[key]));
}

/** @type {Evaluation | null} */
let shown = null;

/** @returns {Model} */
function buildModel() {
  const now = evaluate(timeline.current);
  const diff = baseline ? diffEvaluations(baseline, now) : null;
  const appliedFixes = ui.appliedFixes.map((fix) => {
    const conflictFields = divergedFields(fix, now.inputs);
    return conflictFields.length ? { ...fix, conflictFields } : { ...fix, conflictFields: undefined };
  });
  return {
    now,
    baseline,
    diff,
    history: timeline.state,
    isDefault: sameInputs(timeline.current, DEFAULT_INPUTS),
    userTouched,
    lastCoupled,
    ui: { ...ui, appliedFixes },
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
  return `${field.label}: ${displayValue(field, before)} -> ${displayValue(field, after)}`;
}

/**
 * Maps shifted inputs/pillars/parts to unique ComponentIds to pulse on the canvas.
 * @param {Evaluation} before
 * @param {Evaluation} after
 * @returns {ComponentId[]}
 */
function changedComponents(before, after) {
  /** @type {Set<ComponentId>} */
  const ids = new Set();
  for (const part of PART_IDS) {
    const was = before.plan.decisions[part];
    const is = after.plan.decisions[part];
    if (was.status !== is.status || was.have !== is.have) {
      for (const id of nodesOf(part)) ids.add(id);
    }
  }
  for (const pillar of PILLAR_IDS) {
    if (before.pillars[pillar]?.selectedOption.id !== after.pillars[pillar]?.selectedOption.id) {
      if (pillar === 'deploy') ids.add('compute');
      if (pillar === 'model') ids.add('model-endpoint');
      if (pillar === 'secrets') ids.add(after.inputs.secretsStack === 'hashicorp-vault' ? 'hashicorp-vault' : 'secret-manager');
      if (pillar === 'memory') ids.add(after.inputs.memoryMode === 'external-dr' ? 'spanner-dr' : after.inputs.memoryMode === 'memory-bank' ? 'memory-bank' : 'sessions');
      if (pillar === 'guardrails') ids.add('model-armor');
      if (pillar === 'eval') ids.add('eval-engine');
    }
  }
  if (before.inputs.encryption !== after.inputs.encryption) ids.add('kms-ekm');
  if (before.inputs.ragMode !== after.inputs.ragMode) ids.add('rag-grounding');
  if (before.inputs.idpStack !== after.inputs.idpStack) ids.add('idp-byo');
  if (before.inputs.sandbox !== after.inputs.sandbox) ids.add('sandbox-exec');
  if (before.inputs.enableGovernance !== after.inputs.enableGovernance) ids.add('semantic-gov');
  if (before.inputs.creds !== after.inputs.creds && after.inputs.host === 'runtime' && after.inputs.framework === 'adk' && after.inputs.secretsStack === 'gcp-native') {
    ids.add('auth-manager');
  }
  if (before.inputs.otherAgents !== after.inputs.otherAgents) ids.add('dest:a2a');
  if (before.inputs.apis !== after.inputs.apis) ids.add('dest:api');
  if (before.inputs.siemStack !== after.inputs.siemStack) {
    ids.add('cloud-trace-log');
    if (after.inputs.siemStack === 'byo-siem') {
      ids.add('log-router-pubsub');
      ids.add('external-siem');
    }
  }
  return [...ids];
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
    lastCoupled = [];
    if (options.couple !== false && patchKeys.length === 1) {
      const coupled = coupledDefaults(before, after, userTouched);
      const coupledKeys = /** @type {InputKey[]} */ (Object.keys(coupled.patch));
      if (coupledKeys.length > 0) {
        const next = sanitize({ ...after, ...coupled.patch });
        lastCoupled = changedKeys(after, next);
        after = next;
        coupledReason = coupled.reason;
      }
    }

    const keys = changedKeys(before, after);
    /** @type {AppliedFix | null} */
    let appliedEntry = null;
    if (options.appliedFrom && keys.length > 0) {
      const sourceCheck = (shown ?? evaluate(before)).checks.find((c) => c.id === options.appliedFrom?.checkId);
      const inferredNode = sourceCheck?.part ? nodesOf(sourceCheck.part)[0] : undefined;
      const pillar = sourceCheck?.pillar ?? (inferredNode ? pillarOfComponent(inferredNode, before) : undefined);
      /** @type {Partial<Inputs>} */
      const beforeSnap = {};
      /** @type {Partial<Inputs>} */
      const afterSnap = {};
      for (const k of keys) {
        /** @type {any} */ (beforeSnap)[k] = before[k];
        /** @type {any} */ (afterSnap)[k] = after[k];
      }
      const summary = keys
        .map((k) => {
          const field = fieldFor(k);
          return `${field.label}: ${displayValue(field, before)} → ${displayValue(field, after)}`;
        })
        .join('; ');
      appliedEntry = {
        id: `fix-${++nextFixId}`,
        checkId: options.appliedFrom.checkId,
        checkTitle: options.appliedFrom.checkTitle,
        fixLabel: options.label ?? describeChange(patch, before, after),
        summary,
        ...(pillar ? { pillar } : {}),
        affectedFields: keys,
        before: beforeSnap,
        after: afterSnap,
      };
      ui = {
        ...ui,
        appliedFixes: [appliedEntry, ...ui.appliedFixes.filter((item) => item.checkId !== appliedEntry?.checkId)],
      };
    }

    timeline.push(after, options.label ?? describeChange(patch, before, after), options.mergeKey ?? '');
    fixesAtState.set(timeline.current, ui.appliedFixes);
    render();
    if (options.flash || Boolean(appliedEntry) || lastCoupled.length > 0) {
      lead.flash(keys);
      form?.flash?.(keys);
    }
    if (appliedEntry) {
      toast(`Applied: ${appliedEntry.summary}`, { label: 'Revert', run: () => actions.revertFix(/** @type {AppliedFix} */ (appliedEntry).id) });
    } else if (coupledReason) {
      toast(coupledReason, { label: 'Undo', run: actions.undo });
    }
  },
  revertFix(id, force = false) {
    const fix = ui.appliedFixes.find((item) => item.id === id);
    if (!fix) return;
    const before = timeline.current;
    const diverged = divergedFields(fix, before);
    if (diverged.length > 0 && !force) {
      toast(`Cannot cleanly revert: ${diverged.map((k) => fieldFor(k).label).join(', ')} changed after this fix. Use Undo or Dismiss.`);
      render();
      return;
    }
    const after = sanitize({ ...before, ...fix.before });
    const nextFixes = ui.appliedFixes.filter((item) => item.id !== id);
    const keys = changedKeys(before, after);
    lastCoupled = [];
    ui = { ...ui, appliedFixes: nextFixes };
    if (!sameInputs(before, after)) {
      timeline.push(after, `Revert: ${fix.fixLabel}`);
      fixesAtState.set(timeline.current, ui.appliedFixes);
    }
    render();
    if (keys.length > 0) {
      lead.flash(keys);
      form?.flash?.(keys);
    }
    toast(`Reverted: ${fix.summary}`);
  },
  dismissFix(id) {
    if (!ui.appliedFixes.some((item) => item.id === id)) return;
    ui = { ...ui, appliedFixes: ui.appliedFixes.filter((item) => item.id !== id) };
    fixesAtState.set(timeline.current, ui.appliedFixes);
    render();
  },
  undo() {
    lastCoupled = [];
    const label = timeline.state.undoLabel;
    if (timeline.undo() === null) return;
    ui = { ...ui, appliedFixes: fixesAtState.get(timeline.current) ?? [] };
    render();
    toast(`Undid: ${label}`, { label: 'Redo', run: actions.redo });
  },
  redo() {
    lastCoupled = [];
    const label = timeline.state.redoLabel;
    if (timeline.redo() === null) return;
    ui = { ...ui, appliedFixes: fixesAtState.get(timeline.current) ?? [] };
    render();
    toast(`Redid: ${label}`, { label: 'Undo', run: actions.undo });
  },
  reset() {
    userTouched.clear();
    lastCoupled = [];
    if (sameInputs(timeline.current, DEFAULT_INPUTS) && !baseline && ui.appliedFixes.length === 0) return;
    baseline = null;
    ui = { ...ui, appliedFixes: [] };
    timeline.push(sanitize({}), 'Reset to starting values');
    fixesAtState.set(timeline.current, ui.appliedFixes);
    render();
    toast('Everything is back to the starting values.', { label: 'Undo', run: actions.undo });
  },
  setUi(patch) {
    ui = { ...ui, ...patch };
    render();
  },
  select(node) {
    ui = node
      ? { ...ui, selected: node, tab: 'explain', pane: 'details', rightOpen: true }
      : { ...ui, selected: null, tab: ui.tab === 'explain' ? 'blueprint' : ui.tab };
    render();
    if (node && ui.leftOpen && typeof window !== 'undefined' && window.innerWidth > 1023) {
      const compKeys = /** @type {Record<string, InputKey[]> | undefined} */ (inspectorModule?.NODE_INPUTS)?.[node];
      const pillarKeys = PILLAR_IDS.includes(/** @type {any} */ (node))
        ? shown?.pillars[/** @type {import('./types.js').PillarId} */ (node)]?.decidedBy
        : shown?.pillars[pillarOfComponent(/** @type {ComponentId} */ (node), timeline.current)]?.decidedBy;
      const primary = (compKeys ?? pillarKeys ?? []).filter((k) => k !== 'have' && !k.startsWith('ov_'))[0];
      if (primary) {
        /** @type {any} */ (form)?.reveal?.(undefined, [primary], { focus: false });
      }
    }
  },
  highlight(node) {
    stage.highlight(node);
    inspector?.highlight?.(node);
  },
  togglePresent(next) {
    const present = next ?? !ui.present;
    ui = { ...ui, present };
    render();
  },
  toggleLeft() {
    ui = { ...ui, present: false, leftOpen: !ui.leftOpen };
    render();
  },
  toggleRight() {
    ui = { ...ui, present: false, rightOpen: !ui.rightOpen };
    render();
  },
  setZoom(zoom) {
    const clamped = Math.max(0.5, Math.min(2.0, Number(zoom.toFixed(2))));
    stage.setZoom(clamped);
    ui = { ...ui, zoom: clamped };
  },
  zoomFit() {
    const fitScale = stage.zoomFit();
    ui = { ...ui, zoom: fitScale };
  },
  zoomReset() {
    stage.zoomReset();
    ui = { ...ui, zoom: 1 };
  },
  openInputs(group, keys) {
    const wasCollapsed = !ui.leftOpen;
    ui = { ...ui, present: false, leftOpen: true, pane: 'inputs' };
    render();
    if (wasCollapsed) formRoot.focus({ preventScroll: true });
    if (group !== undefined || keys !== undefined) form?.reveal?.(group, keys);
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
    ui = { ...ui, tab: 'compare', pane: 'details', rightOpen: true };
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
    lastCoupled = [];
    ui = { ...ui, tab: 'blueprint', appliedFixes: [] };
    timeline.push(target, 'Restore baseline');
    fixesAtState.set(timeline.current, ui.appliedFixes);
    render();
    toast('Restored Baseline.', { label: 'Undo', run: actions.undo });
  },
  runWhatIf(patch, label) {
    if (!baseline) baseline = evaluate(timeline.current);
    const before = timeline.current;
    const after = sanitize({ ...before, ...patch });
    lastCoupled = [];
    if (!sameInputs(before, after)) {
      timeline.push(after, `What-If: ${label}`);
      fixesAtState.set(timeline.current, ui.appliedFixes);
    }
    ui = { ...ui, tab: 'compare', pane: 'details', rightOpen: true };
    render();
    if (!sameInputs(before, after)) {
      const keys = changedKeys(before, after);
      lead.flash(keys);
      form?.flash?.(keys);
      toast(`What-If: ${label} against pinned Baseline.`, { label: 'Undo', run: actions.undo });
    } else {
      toast(`Already matches What-If: ${label}.`);
    }
  },
  downloadSvg() {
    downloadSvg(stage.svgEl(), 'gemini-agent-blueprints-architecture.svg');
    toast('Downloaded Reference Architecture SVG.');
  },
  downloadPng() {
    downloadPng(stage.svgEl(), 'gemini-agent-blueprints-architecture.png').then(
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
    downloadBrief(brief.code, 'gemini-agent-blueprints-brief.md');
    toast('Downloaded Architecture Brief (.md).');
  },
  downloadDrawio() {
    try {
      downloadDrawio(stage, 'gemini-agent-blueprints-architecture.drawio');
      toast('Downloaded editable draw.io diagram (.drawio).');
    } catch (err) {
      console.error(err);
      toast('Switch to desktop diagram view to export draw.io.');
    }
  },
  openDrawio() {
    void (async () => {
      try {
        const url = await drawioOpenUrl(stage);
        if (!url) {
          downloadDrawio(stage, 'gemini-agent-blueprints-architecture.drawio');
          toast('Diagram link exceeded safe URL size (or CompressionStream unavailable); downloaded .drawio instead.');
          return;
        }
        openExternalTab(url);
        toast('Opened diagram in draw.io.');
      } catch (err) {
        console.error(err);
        toast('Switch to desktop diagram view to open draw.io.');
      }
    })();
  },
  downloadDendrite() {
    if (!BUILD.dendrite?.appUrl) return;
    try {
      downloadDendrite(stage, 'gemini-agent-blueprints-architecture.dendrite');
      toast('Downloaded Dendrite diagram (.dendrite · open in Dendrite Studio).');
    } catch (err) {
      console.error(err);
      toast('Switch to desktop diagram view to export Dendrite.');
    }
  },
  openDendrite() {
    const appUrl = BUILD.dendrite?.appUrl;
    if (!appUrl) return;
    void (async () => {
      try {
        const url = await dendriteOpenUrl(stage, appUrl);
        if (!url) {
          actions.copy(toDendrite(stage), 'Dendrite code copied. Paste it into the editor.');
          openExternalTab(appUrl);
          return;
        }
        openExternalTab(url);
        toast('Opened diagram in Dendrite.');
      } catch (err) {
        console.error(err);
        toast('Switch to desktop diagram view to open Dendrite.');
      }
    })();
  },
};

/** @param {string} url */
function openExternalTab(url) {
  const link = h('a', { href: url, target: '_blank', rel: 'noopener' });
  document.body.append(link);
  link.click();
  link.remove();
}

// ---------- views ----------

const root = document.documentElement;
const about = /** @type {HTMLDialogElement} */ (byId('about'));
const lead = createLead(actions);
const stage = createStage(actions);
const toolbar = createToolbar(actions, {
  downloadSvgLandscape: () => {
    downloadSvg(stage.landscapeSvgEl(), 'gemini-agent-blueprints-architecture-landscape.svg');
    toast('Downloaded Landscape Reference Architecture SVG.');
  },
  downloadPngLandscape: () => {
    downloadPng(stage.landscapeSvgEl(), 'gemini-agent-blueprints-architecture-landscape.png').then(
      () => toast('Downloaded 2x Landscape PNG (for slides).'),
      (err) => {
        console.error(err);
        toast('Could not encode Landscape PNG here. Try SVG (landscape).');
      },
    );
  },
  openAbout: () => about.showModal(),
  toggleTheme: () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const swap = () => {
      root.classList.add('is-theme-switching');
      root.dataset.theme = next;
      toolbar.syncTheme(next === 'dark');
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-theme-switching')));
    };
    if (!reducedMotion() && document.startViewTransition) {
      const vt = document.startViewTransition(swap);
      vt.ready?.catch(() => {});
      vt.finished?.catch(() => {});
      vt.updateCallbackDone?.catch(() => {});
    } else {
      swap();
    }
    writeStored(STORE.theme, next);
  },
  applyExample: (example) => {
    const before = timeline.current;
    const next = exampleInputs(example, before);
    lastCoupled = [];
    if (sameInputs(before, next)) {
      toast(`Already matches ${example.name}.`);
      return;
    }
    ui = { ...ui, appliedFixes: [] };
    timeline.push(next, `Archetype: ${example.name}`);
    fixesAtState.set(timeline.current, ui.appliedFixes);
    render();
    const keys = changedKeys(before, next);
    form?.flash?.(keys);
    toast(`Archetype: ${example.name}. Kept region, project, agent, and existing setups.`, { label: 'Undo', run: actions.undo });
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
const formRoot = byId('form-root');
if (form) formRoot.append(form.el);
const stageRoot = byId('stage-root');
stageRoot.append(lead.el, stage.el);
if (inspector) byId('inspector-root').append(inspector.el);

byId('left-rail-btn').addEventListener('click', () => actions.toggleLeft());
byId('right-rail-btn').addEventListener('click', () => actions.toggleRight());
byId('scrim').addEventListener('click', () => actions.setUi({ leftOpen: false }));

const failure = byId('failure');
const paneButtons = /** @type {HTMLButtonElement[]} */ (Array.from(document.querySelectorAll('[data-pane-button]')));

/**
 * Announces status shifts to screen readers and pulses affected SVG components.
 * @param {Evaluation} before
 * @param {Evaluation} after
 */
function announce(before, after) {
  const movedParts = PART_IDS.filter((part) => {
    const was = before.plan.decisions[part];
    const is = after.plan.decisions[part];
    return was.status !== is.status || was.have !== is.have;
  });
  const shiftedPillars = PILLAR_IDS.filter(
    (pillar) =>
      before.pillars[pillar]?.verdict !== after.pillars[pillar]?.verdict ||
      before.pillars[pillar]?.selectedOption.id !== after.pillars[pillar]?.selectedOption.id,
  );
  stage.flash(changedComponents(before, after));
  const lines = movedParts.map((part) => `${PART_NAMES[part].plain}: now ${STATUS_WORDS[after.plan.decisions[part].status]}.`);
  for (const pillar of shiftedPillars) {
    lines.push(`${PILLAR_NAMES[pillar].title}: ${after.pillars[pillar].selectedOption.shortName}.`);
  }
  const was = headline(before);
  const is = headline(after);
  if (was.recommended !== is.recommended || was.stepsLeft !== is.stepsLeft) {
    lines.push(`${is.recommended} of 10 pillars active, ${is.stepsLeft} ${is.stepsLeft === 1 ? 'step' : 'steps'} to set up.`);
  }
  if (lines.length > 0) live.textContent = lines.join(' ');
}

function render() {
  try {
    clearFlash();
    const model = buildModel();
    root.dataset.pane = model.ui.pane;
    root.dataset.left = model.ui.leftOpen ? 'open' : 'collapsed';
    root.dataset.right = model.ui.rightOpen ? 'open' : 'collapsed';
    root.dataset.present = model.ui.present ? 'true' : 'false';
    for (const view of views) view.update(model);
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
    /** @type {{ __acpBooted?: boolean }} */ (window).__acpBooted = true;
    if (shown && shown.inputs !== model.now.inputs) announce(shown, model.now);
    shown = model.now;
  } catch (error) {
    console.error(error);
    document.title = APP_NAME;
    failure.hidden = false;
  }
}

byId('failure-reset').addEventListener('click', () => {
  userTouched.clear();
  lastCoupled = [];
  baseline = null;
  ui = { ...ui, selected: null, tab: 'blueprint', hop: null, present: false, appliedFixes: [] };
  timeline.push(sanitize({}), 'Reset after an error');
  fixesAtState.set(timeline.current, ui.appliedFixes);
  render();
});

// ---------- browser wiring ----------

document.querySelector('.skip-link')?.addEventListener('click', (event) => {
  event.preventDefault();
  if (!ui.leftOpen) actions.setUi({ leftOpen: true });
  formRoot.focus();
});

for (const button of paneButtons) {
  button.addEventListener('click', () => {
    const pane = /** @type {Ui['pane']} */ (button.dataset.paneButton);
    if (pane === 'inputs') actions.openInputs();
    else actions.setUi({ pane, present: false });
  });
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (document.querySelector('dialog[open], .popover:popover-open')) return;
    if (ui.present) actions.togglePresent(false);
    else if (window.innerWidth <= 1180 && ui.leftOpen) actions.setUi({ leftOpen: false });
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
  lastCoupled = [];
  ui = { ...ui, appliedFixes: [] };
  timeline.push(shared, 'Opened a shared link');
  fixesAtState.set(timeline.current, ui.appliedFixes);
  render();
});

document.addEventListener('click', (event) => {
  const term = event.target instanceof Element ? event.target.closest('[data-term]') : null;
  if (term instanceof HTMLElement && term.dataset.term) actions.openTerm(term.dataset.term);
});
const aboutTermsRoot = byId('about-terms');
let aboutTermsOpen = false;
const aboutTermFilter = /** @type {HTMLInputElement} */ (
  h('input', {
    type: 'search',
    class: 'about-terms-search',
    placeholder: `Find a term (${TERMS.length})`,
    'aria-label': `Find a glossary term across ${TERMS.length} terms`,
    autocomplete: 'off',
    spellcheck: 'false',
  })
);
const aboutTermChips = TERMS.map((term) => h('button', { type: 'button', class: 'chip', dataset: { term: term.id }, text: term.term }));
const aboutTermGrid = h('div', { class: 'about-terms-grid', hidden: true }, ...aboutTermChips);
const aboutTermToggle = /** @type {HTMLButtonElement} */ (
  h('button', {
    type: 'button',
    class: 'link-button about-terms-toggle',
    'aria-expanded': 'false',
    text: `Show all ${TERMS.length} terms`,
    onclick: () => {
      aboutTermsOpen = !aboutTermsOpen;
      syncAboutTerms();
    },
  })
);
const aboutTermEmpty = h('p', { class: 'empty about-terms-empty', text: 'No terms match that search.', hidden: true });
function syncAboutTerms() {
  const q = aboutTermFilter.value.trim().toLowerCase();
  let visible = 0;
  for (let i = 0; i < TERMS.length; i++) {
    const term = TERMS[i];
    const chip = aboutTermChips[i];
    if (!term || !chip) continue;
    const match = !q || term.term.toLowerCase().includes(q) || term.plain.toLowerCase().includes(q);
    chip.hidden = !match;
    if (match) visible++;
  }
  const showGrid = Boolean(q) || aboutTermsOpen;
  aboutTermGrid.hidden = !showGrid;
  aboutTermEmpty.hidden = !q || visible > 0;
  aboutTermToggle.hidden = Boolean(q);
  aboutTermToggle.setAttribute('aria-expanded', String(aboutTermsOpen));
  aboutTermToggle.textContent = aboutTermsOpen ? 'Hide terms' : `Show all ${TERMS.length} terms`;
}
aboutTermFilter.addEventListener('input', syncAboutTerms);
aboutTermsRoot.replaceChildren(h('div', { class: 'about-terms-bar' }, aboutTermFilter, aboutTermToggle), aboutTermGrid, aboutTermEmpty);
about.addEventListener('click', (event) => {
  const target = /** @type {HTMLElement} */ (event.target);
  if (target === about || target.closest('[data-close]')) about.close();
});

toolbar.syncTheme(root.dataset.theme === 'dark');
render();
root.classList.add('is-ready');
