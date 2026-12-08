// @ts-check
/**
 * The inputs drawer: every input, in groups, built once from fields.js and updated in place.
 * Also the two controls that sit beside a control service's explanation: its override and its "already set up" tick.
 */
import { fieldView, segmented } from './controls.js';
import { h, icon } from './dom.js';
import { DEFAULT_INPUTS, GROUPS, HAVE_PARTS, fieldFor, overrideKey } from './fields.js';
import { flash } from './flash.js';
import { OVERRIDE_NAMES, PART_IN_SENTENCE, PART_NAMES, STATUS_WORDS, capitalize, joinWords } from './names.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').HavePart} HavePart
 * @typedef {import('./types.js').Override} Override
 * @typedef {import('./types.js').View} View
 */

/**
 * Automatic / Include / Leave out, for one control service. It says what leaving the part out
 * would break before the click, and what the tool would decide by itself.
 * @param {Exclude<PartId, 'access'>} part
 * @param {Actions} actions
 * @returns {View}
 */
export function overrideSwitch(part, actions) {
  const key = /** @type {InputKey} */ (overrideKey(part));
  const names = PART_NAMES[part];
  const options = /** @type {Override[]} */ (['auto', 'on', 'off']).map((value) => ({ value, label: OVERRIDE_NAMES[value] }));
  const seg = segmented(options, (value) => {
    const choice = /** @type {Override} */ (value);
    actions.change(/** @type {Partial<Inputs>} */ ({ [key]: choice }), { label: `${names.plain}: ${OVERRIDE_NAMES[choice].toLowerCase()}` });
  });
  seg.el.setAttribute('aria-label', `Decide ${names.plain.toLowerCase()} yourself`);
  const note = h('p', { class: 'override-note' });
  const warn = h('p', { class: 'override-warn', hidden: true });
  const el = h('div', { class: 'override', dataset: { field: key } }, h('span', { class: 'override-label', text: 'In the plan?' }), seg.el, warn, note);
  return {
    el,
    update(model) {
      const decision = model.now.plan.decisions[part];
      seg.set(decision.override);
      const dependants = decision.neededBy.map((other) => PART_IN_SENTENCE[other]);
      const breaks = dependants.length > 0;
      warn.hidden = !breaks;
      if (breaks) {
        const text = `${capitalize(joinWords(dependants))} would stop working without it.`;
        if (warn.textContent !== text) warn.textContent = text;
        seg.el.querySelector('[data-value="off"]')?.setAttribute('title', text);
      } else {
        seg.el.querySelector('[data-value="off"]')?.removeAttribute('title');
      }
      const text = decision.override === 'auto' ? '' : `Your choice. Automatic would say: ${STATUS_WORDS[decision.auto]}.`;
      note.hidden = text === '';
      if (note.textContent !== text) note.textContent = text;
    },
  };
}

/**
 * "Already set up in this project", for one of the four things a platform team sets up once.
 * @param {HavePart} part
 * @param {Actions} actions
 * @returns {View}
 */
export function haveTick(part, actions) {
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
    h('span', { text: 'Already set up in this project' }),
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
    'aria-label': 'All inputs',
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
        h('p', { class: 'group-note', text: 'Each control service is decided for you. Overrule one here, or beside its explanation.' }),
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

  // As a drawer the list needs a way out, and a way to stay.
  const pinLabel = h('span', { text: 'Keep open' });
  const pin = h(
    'button',
    {
      type: 'button',
      class: 'btn-tonal drawer-pin',
      'aria-pressed': 'false',
      title: 'Dock the inputs beside the picture. The choice is remembered.',
      onclick: () => actions.setUi({ inputs: pin.getAttribute('aria-pressed') === 'true' ? 'open' : 'docked' }),
    },
    icon('pin'),
    pinLabel,
  );
  const close = h(
    'button',
    { type: 'button', class: 'icon-button drawer-close', 'aria-label': 'Close the inputs', title: 'Close the inputs', onclick: () => actions.closeInputs() },
    icon('close'),
  );
  const reset = h(
    'button',
    { type: 'button', class: 'link-button drawer-reset', title: 'Undo brings them back.', onclick: () => actions.reset() },
    icon('reset'),
    'Back to the starting values',
  );
  const head = h('header', { class: 'drawer-head' }, h('h2', { id: 'drawer-title', text: 'All inputs' }), pin, close);
  const el = h('div', { class: 'form-wrap', role: 'region', 'aria-labelledby': 'drawer-title' }, head, root, h('footer', { class: 'drawer-foot' }, reset));

  el.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && pin.getAttribute('aria-pressed') !== 'true') {
      event.preventDefault();
      actions.closeInputs();
    }
  });

  return {
    el,
    update(model) {
      for (const view of views) view.update(model);
      const docked = model.ui.inputs === 'docked';
      pin.setAttribute('aria-pressed', String(docked));
      const label = docked ? 'Docked' : 'Keep open';
      if (pinLabel.textContent !== label) pinLabel.textContent = label;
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
