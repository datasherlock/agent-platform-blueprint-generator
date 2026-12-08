// @ts-check
/**
 * The Left Requirements Workbench: five visible requirement groups plus a collapsible overrides group,
 * built from fields.js and updated in place with coupling flashes and inline badges.
 */
import { fieldView, segmented } from './controls.js';
import { h, icon } from './dom.js';
import { DEFAULT_INPUTS, GROUPS, HAVE_PARTS, fieldFor, pillarOverrideKey } from './fields.js';
import { flash } from './flash.js';
import { PART_NAMES, PILLAR_NAMES, PILLAR_OVERRIDE_NAMES } from './names.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./types.js').HavePart} HavePart
 * @typedef {import('./types.js').PillarOverride} PillarOverride
 * @typedef {import('./types.js').View} View
 */

/**
 * Automatic (#1) / Option #1 / #2 / #3 / Defer for one overridable architectural pillar.
 * Only offers options that exist on this pillar's ranked list.
 * @param {Exclude<PillarId, 'deploy' | 'model' | 'resilience'>} pillar
 * @param {Actions} actions
 * @returns {View}
 */
export function overrideSwitch(pillar, actions) {
  const key = /** @type {InputKey} */ (pillarOverrideKey(pillar));
  const names = PILLAR_NAMES[pillar];
  /** @type {PillarOverride[]} */
  const allChoices = ['auto', 'opt1', 'opt2', 'opt3', 'defer'];
  const options = allChoices.map((value) => ({ value, label: PILLAR_OVERRIDE_NAMES[value] }));
  const seg = segmented(options, (value) => {
    const choice = /** @type {PillarOverride} */ (value);
    actions.change(/** @type {Partial<Inputs>} */ ({ [key]: choice }), { label: `${names.short}: ${PILLAR_OVERRIDE_NAMES[choice].toLowerCase()}` });
  });
  seg.el.classList.add('seg-list');
  seg.el.setAttribute('aria-label', `Override ${names.title.toLowerCase()}`);
  const note = h('p', { class: 'override-note' });
  const el = h('div', { class: 'override', dataset: { field: key } }, h('span', { class: 'override-label', text: 'Your choice' }), seg.el, note);
  return {
    el,
    update(model) {
      const rec = model.now.pillars[pillar];
      seg.set(rec.override);
      const hasOpt3 = rec.options.some((opt) => opt.rank === 3);
      const opt3Btn = seg.el.querySelector('[data-value="opt3"]');
      if (opt3Btn instanceof HTMLElement) opt3Btn.hidden = !hasOpt3;
      const text =
        rec.override === 'auto'
          ? 'Automatic picks the #1 option for your inputs.'
          : `Overridden to ${PILLAR_OVERRIDE_NAMES[rec.override]}. Set to Automatic (#1) to follow recommendations.`;
      note.hidden = rec.override === 'auto';
      if (note.textContent !== text) note.textContent = text;
    },
  };
}

/**
 * "Already set up in this project", for one of the four things a platform team sets up once.
 * @param {HavePart} part
 * @param {Actions} actions
 * @param {string} [label]
 * @returns {View}
 */
export function haveTick(part, actions, label = 'Already set up in this project') {
  /** @type {HavePart[]} */
  let have = [];
  const box = h('input', { type: 'checkbox' });
  box.addEventListener('change', () => {
    const next = HAVE_PARTS.filter((other) => (other === part ? box.checked : have.includes(other)));
    actions.change({ have: next }, { label: `${PART_NAMES[part].plain}: ${box.checked ? 'already set up' : 'not set up yet'}` });
  });
  const el = h(
    'label',
    { class: 'have-tick', title: 'Its steps are struck out of the setup and left out of the script.' },
    box,
    h('span', { text: label }),
  );
  return {
    el,
    update(model) {
      have = model.now.inputs.have;
      box.checked = have.includes(part);
    },
  };
}

/**
 * How many inputs of a group differ from the starting values.
 * @param {InputKey[]} keys
 * @param {Inputs} inputs
 */
function changedIn(keys, inputs) {
  return keys.filter((key) => JSON.stringify(inputs[key]) !== JSON.stringify(DEFAULT_INPUTS[key])).length;
}

/**
 * @param {Actions} actions
 * @returns {View & { reveal: (group?: string, keys?: InputKey[]) => void, flash: (keys: InputKey[]) => void }}
 */
export function createForm(actions) {
  /** @type {View[]} */
  const views = [];
  /** @type {Map<string, { section: HTMLElement, open: () => void }>} */
  const sections = new Map();
  /** @type {Map<InputKey, HTMLElement>} */
  const rows = new Map();

  const root = h('form', {
    class: 'form',
    novalidate: true,
    'aria-label': 'Requirements',
    onsubmit: (/** @type {Event} */ event) => event.preventDefault(),
  });

  for (const group of GROUPS) {
    const list = h('div', { class: 'form-rows' });
    for (const key of group.keys) {
      const view = fieldView(fieldFor(key), actions);
      views.push(view);
      rows.set(key, view.el);
      list.append(view.el);
    }
    const headId = `group-${group.id}`;
    const changed = h('span', { class: 'group-changed' });
    /** @type {HTMLElement} */
    let section;
    let open = () => {};
    if (group.collapsed) {
      // "Your choices" repeats what sits beside each explanation, so it starts closed.
      const details = h(
        'details',
        { class: 'group is-collapsible', dataset: { group: group.id } },
        h('summary', { class: 'group-head' }, h('h3', { id: headId, text: group.label }), changed, icon('chevron')),
        h('p', { class: 'group-note', text: 'Each pillar is recommended for you. Pick #1, #2, #3, or Defer here, or beside its explanation.' }),
        list,
      );
      section = details;
      open = () => {
        details.open = true;
      };
    } else {
      section = h(
        'section',
        { class: 'group', 'aria-labelledby': headId, dataset: { group: group.id } },
        h('header', { class: 'group-head' }, h('h3', { id: headId, text: group.label }), changed),
        list,
      );
    }
    sections.set(group.id, { section, open });
    views.push({
      el: changed,
      update(model) {
        const n = changedIn(group.keys, model.now.inputs);
        const text = n ? `${n} changed` : '';
        if (changed.textContent !== text) changed.textContent = text;
      },
    });
    root.append(section);
  }

  const collapse = h(
    'button',
    {
      type: 'button',
      class: 'icon-button drawer-close',
      'aria-label': 'Collapse requirements panel',
      title: 'Collapse requirements panel',
      onclick: () => actions.toggleLeft(),
    },
    icon('panelLeft'),
  );
  const reset = h(
    'button',
    { type: 'button', class: 'link-button drawer-reset', title: 'Undo brings them back.', onclick: () => actions.reset() },
    icon('reset'),
    'Back to the starting values',
  );
  const head = h('header', { class: 'drawer-head' }, h('h2', { id: 'drawer-title', text: 'Requirements' }), collapse);
  const el = h('div', { class: 'form-wrap', role: 'region', 'aria-labelledby': 'drawer-title' }, head, root, h('footer', { class: 'drawer-foot' }, reset));

  el.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && window.innerWidth <= 1023 && window.innerWidth > 860) {
      event.preventDefault();
      actions.toggleLeft();
    }
  });

  /** @type {Inputs | null} */
  let prevInputs = null;

  return {
    el,
    update(model) {
      for (const view of views) view.update(model);
      const inputsChanged = prevInputs !== null && model.now.inputs !== prevInputs;
      prevInputs = model.now.inputs;
      if (inputsChanged && model.lastCoupled.length > 0) {
        for (const key of model.lastCoupled) {
          const row = rows.get(key);
          if (!row) continue;
          flash(row);
          row.classList.add('is-coupled');
          const stamp = String(performance.now());
          row.dataset.coupled = stamp;
          window.setTimeout(() => {
            if (row.dataset.coupled === stamp) row.classList.remove('is-coupled');
          }, 1400);
        }
      }
      reset.hidden = model.isDefault;
    },
    flash(keys) {
      for (const key of keys) flash(rows.get(key));
    },
    reveal(group, keys = []) {
      const wanted = keys.map((key) => rows.get(key)).filter((row) => row instanceof HTMLElement);
      const target = group ? sections.get(group) : undefined;
      target?.open();
      // A row inside the collapsed group is of no use while the group is shut.
      for (const key of keys) sections.get(fieldFor(key).group)?.open();
      requestAnimationFrame(() => {
        const first = wanted[0] ?? target?.section;
        if (!first) return;
        (target?.section ?? first).scrollIntoView({ block: 'nearest' });
        wanted[wanted.length - 1]?.scrollIntoView({ block: 'nearest' });
        first.scrollIntoView({ block: 'nearest' });
        for (const row of wanted) flash(row);
        const control = first.querySelector('input, select, button:not(.source)');
        if (control instanceof HTMLElement) control.focus({ preventScroll: true });
      });
    },
  };
}
