// @ts-check
/**
 * Live controls shared by every view: one input with its label and help, a segmented choice,
 * and a small floating panel anchored to a button. Used in the sentence, the drawer and beside each reason.
 */
import { h, icon } from './dom.js';
import { blankBadges } from './examples.js';
import { HAVE_PARTS, coerce, fieldFor } from './fields.js';
import { PART_NAMES } from './names.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Field} Field
 * @typedef {import('./types.js').HavePart} HavePart
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').View} View
 * @typedef {{ value: string, label: string }} Option
 * @typedef {{ tag: string, tone: 'accent' | 'warn' | 'muted', note?: string }} ChoiceBadge
 */

let nextId = 0;
/** @param {string} prefix */
const uid = (prefix) => `${prefix}-${++nextId}`;

/**
 * A row of mutually exclusive choices. Arrow keys move the choice, as in a radio group.
 * @param {Option[]} options
 * @param {(value: string) => void} onPick
 * @returns {{ el: HTMLElement, set: (value: string, badges?: Record<string, ChoiceBadge>) => void }}
 */
export function segmented(options, onPick) {
  const el = h('div', { class: 'seg', role: 'radiogroup' });
  const buttons = options.map((option, index) => {
    const label = h('span', { text: option.label });
    const badge = h('span', { class: 'choice-badge', hidden: true });
    return {
      option,
      badge,
      btn: h(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: 'seg-option',
          'aria-checked': 'false',
          tabindex: '-1',
          dataset: { value: option.value },
          onclick: () => onPick(option.value),
          onkeydown: (/** @type {KeyboardEvent} */ event) => {
            const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
            const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
            if (!forward && !back) return;
            event.preventDefault();
            const target = options[(index + (forward ? 1 : -1) + options.length) % options.length];
            if (!target) return;
            onPick(target.value);
            buttons.find((item) => item.option.value === target.value)?.btn.focus();
          },
        },
        h('span', { class: 'seg-label-wrap' }, label, badge),
      ),
    };
  });
  el.append(...buttons.map((item) => item.btn));
  return {
    el,
    set(value, badges = {}) {
      let any = false;
      for (const item of buttons) {
        const active = item.option.value === value;
        any ||= active;
        item.btn.setAttribute('aria-checked', String(active));
        item.btn.tabIndex = active ? 0 : -1;
        const info = badges[item.option.value];
        if (info) {
          item.badge.textContent = info.tag;
          item.badge.className = `choice-badge is-${info.tone}`;
          item.badge.hidden = false;
          item.btn.title = info.note ?? info.tag;
        } else {
          item.badge.hidden = true;
          item.btn.removeAttribute('title');
        }
      }
      // With no match the group must still be reachable by Tab.
      if (!any && buttons[0]) buttons[0].btn.tabIndex = 0;
    },
  };
}

/**
 * Shows content in a floating panel under a button. Esc, a click outside or `close()` shuts it,
 * and focus returns to the button when it was inside the panel.
 * @param {HTMLElement} anchor
 * @param {HTMLElement} content
 * @returns {{ close: () => void }}
 */
export function popover(anchor, content) {
  const panel = h('div', { class: 'popover', popover: 'auto', role: 'dialog' }, content);
  const label = anchor.getAttribute('aria-label') ?? anchor.textContent ?? '';
  if (label) panel.setAttribute('aria-label', label.trim());
  document.body.append(panel);
  let closed = false;

  const place = () => {
    const box = anchor.getBoundingClientRect();
    const margin = 12;
    const panelW = panel.offsetWidth;
    const panelH = panel.offsetHeight;
    const left = Math.max(margin, Math.min(box.left, window.innerWidth - panelW - margin));
    const below = box.bottom + 8;
    const above = box.top - 8 - panelH;
    const fitsBelow = below + panelH <= window.innerHeight - margin;
    const useAbove = !fitsBelow && box.top - margin > window.innerHeight - box.bottom;
    const rawTop = useAbove ? above : below;
    const top = Math.max(margin, Math.min(rawTop, window.innerHeight - panelH - margin));
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
  };
  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('resize', close);
    const hadFocus = panel.contains(document.activeElement);
    try {
      if (panel.matches(':popover-open')) panel.hidePopover();
    } catch {
      // Without the Popover API the panel is simply removed below.
    }
    anchor.setAttribute('aria-expanded', 'false');
    // The content belongs to the caller and may be shown again; only the frame is thrown away.
    content.remove();
    panel.remove();
    if (hadFocus) anchor.focus();
  };
  panel.addEventListener('toggle', (event) => {
    if (/** @type {ToggleEvent} */ (event).newState === 'closed') close();
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) close();
  });
  window.addEventListener('resize', close);

  anchor.setAttribute('aria-expanded', 'true');
  try {
    panel.showPopover();
  } catch {
    panel.classList.add('is-open');
  }
  place();
  const first =
    panel.querySelector('[role="radio"][aria-checked="true"], [aria-pressed="true"]') ??
    panel.querySelector('input, select, button');
  if (first instanceof HTMLElement) first.focus({ preventScroll: true });
  return { close };
}

/**
 * @param {Field} field
 * @returns {Option[]}
 */
function optionsOf(field) {
  return field.choices ?? [];
}

/** A choice is drawn as a segmented row when its labels are short enough to sit side by side. */
/** @param {Option[]} options */
function fitsInRow(options) {
  return options.length <= 3 && options.reduce((sum, option) => sum + option.label.length, 0) <= 30;
}

/**
 * One live control with its label and help. The same field can be shown in several places at once;
 * each view follows the model.
 * @param {Field} field
 * @param {Actions} actions
 * @returns {View}
 */
export function fieldView(field, actions) {
  const id = uid(`f-${field.key}`);
  const labelId = `${id}-label`;
  const helpId = `${id}-help`;
  const key = field.key;
  /** @param {unknown} value */
  const commit = (value, merge = false) =>
    actions.change(/** @type {Partial<Inputs>} */ ({ [key]: value }), merge ? { mergeKey: key } : undefined);

  const usesNativeLabel =
    field.type === 'integer' ||
    field.type === 'text' ||
    (field.type !== 'boolean' &&
      field.type !== 'parts' &&
      (() => {
        const opts = optionsOf(field);
        return !fitsInRow(opts) && opts.length > 8;
      })());
  const label = usesNativeLabel
    ? h('label', { class: 'field-label', id: labelId, for: id, text: field.label })
    : h('span', { class: 'field-label', id: labelId, text: field.label });
  const help = h('p', { class: 'field-help', id: helpId }, field.help);
  if (field.sources.length > 0) {
    const source = h('button', {
      type: 'button',
      class: 'source',
      text: 'Source',
      'aria-label': `Source for ${field.label}`,
      onclick: () => actions.showSources(source, field.sources),
    });
    help.append(' ', source);
  }
  if (!field.help && field.sources.length === 0) help.hidden = true;

  /** @type {HTMLElement} */
  let control;
  /** @type {(inputs: Inputs, badges: Record<string, ChoiceBadge>) => void} */
  let sync;
  let wide = false;
  const noteEl = h('p', { class: 'blank-note', hidden: true });

  if (field.type === 'boolean') {
    const button = h(
      'button',
      {
        type: 'button',
        class: 'switch',
        role: 'switch',
        id,
        'aria-checked': 'false',
        'aria-labelledby': labelId,
        'aria-describedby': helpId,
        onclick: () => commit(button.getAttribute('aria-checked') !== 'true'),
      },
      h('span', { class: 'switch-thumb' }),
    );
    control = button;
    sync = (inputs) => button.setAttribute('aria-checked', String(Boolean(inputs[key])));
  } else if (field.type === 'integer') {
    const min = field.min ?? 0;
    const max = field.max ?? 999;
    const input = h('input', {
      type: 'text',
      inputmode: 'numeric',
      id,
      autocomplete: 'off',
      'aria-labelledby': labelId,
      'aria-describedby': helpId,
    });
    let current = min;
    /** @param {number} delta */
    const step = (delta) => commit(Math.max(min, Math.min(max, current + delta)), true);
    const less = h('button', { type: 'button', class: 'icon-button num-step', 'aria-label': `One fewer: ${field.label}`, onclick: () => step(-1) }, icon('remove'));
    const more = h('button', { type: 'button', class: 'icon-button num-step', 'aria-label': `One more: ${field.label}`, onclick: () => step(1) }, icon('add'));
    input.addEventListener('input', () => {
      const value = coerce(field, input.value);
      input.setAttribute('aria-invalid', String(value === undefined));
      if (value !== undefined) commit(value, true);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        step(event.key === 'ArrowUp' ? 1 : -1);
      }
    });
    input.addEventListener('blur', () => {
      input.value = String(current);
      input.setAttribute('aria-invalid', 'false');
    });
    control = h('span', { class: 'num' }, less, input, more);
    sync = (inputs) => {
      current = Number(inputs[key]);
      if (document.activeElement !== input || coerce(field, input.value) !== current) input.value = String(current);
      less.disabled = current <= min;
      more.disabled = current >= max;
    };
  } else if (field.type === 'text') {
    const input = h('input', {
      type: 'text',
      class: 'text-input',
      id,
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-labelledby': labelId,
      'aria-describedby': helpId,
    });
    let current = '';
    input.addEventListener('input', () => {
      const value = coerce(field, input.value);
      input.setAttribute('aria-invalid', String(value === undefined));
      if (value !== undefined) commit(value, true);
    });
    input.addEventListener('blur', () => {
      input.value = current;
      input.setAttribute('aria-invalid', 'false');
    });
    control = input;
    sync = (inputs) => {
      current = String(inputs[key]);
      if (document.activeElement !== input) input.value = current;
    };
  } else if (field.type === 'parts') {
    wide = true;
    const boxes = HAVE_PARTS.map((part) => {
      const box = h('input', { type: 'checkbox', id: `${id}-${part}` });
      box.addEventListener('change', () => {
        const chosen = HAVE_PARTS.filter((other, index) => (other === part ? box.checked : boxes[index]?.box.checked));
        commit(chosen);
      });
      return { part, box, el: h('label', { class: 'check', for: `${id}-${part}` }, box, h('span', { text: PART_NAMES[part].plain })) };
    });
    control = h('div', { class: 'checks', role: 'group', 'aria-labelledby': labelId, 'aria-describedby': helpId }, ...boxes.map((item) => item.el));
    sync = (inputs) => {
      const have = /** @type {HavePart[]} */ (inputs[key]);
      for (const item of boxes) item.box.checked = have.includes(item.part);
    };
  } else {
    const options = optionsOf(field);
    if (fitsInRow(options) && !field.wide) {
      const seg = segmented(options, (value) => commit(value));
      seg.el.setAttribute('aria-labelledby', labelId);
      seg.el.setAttribute('aria-describedby', helpId);
      control = seg.el;
      sync = (inputs, badges) => seg.set(String(inputs[key]), badges);
    } else if (field.wide && fitsInRow(options)) {
      wide = true;
      const seg = segmented(options, (value) => commit(value));
      seg.el.classList.add('seg-grid');
      seg.el.setAttribute('aria-labelledby', labelId);
      seg.el.setAttribute('aria-describedby', helpId);
      control = seg.el;
      sync = (inputs, badges) => seg.set(String(inputs[key]), badges);
    } else if (options.length <= 8) {
      // Long labels: a list, one choice to a line, so every word can be read.
      wide = true;
      const list = segmented(options, (value) => commit(value));
      list.el.classList.add('seg-list');
      list.el.setAttribute('aria-labelledby', labelId);
      list.el.setAttribute('aria-describedby', helpId);
      control = list.el;
      sync = (inputs, badges) => list.set(String(inputs[key]), badges);
    } else {
      const optionEls = options.map((option) => h('option', { value: option.value, text: option.label }));
      const select = h(
        'select',
        { class: 'select', id, 'aria-labelledby': labelId, 'aria-describedby': helpId },
        ...optionEls,
      );
      select.addEventListener('change', () => commit(coerce(field, select.value) ?? select.value));
      control = select;
      sync = (inputs, badges) => {
        for (const optEl of optionEls) {
          const base = options.find((o) => o.value === optEl.value)?.label ?? optEl.value;
          const b = badges[optEl.value];
          optEl.textContent = b ? `${base} (${b.tag})` : base;
        }
        select.value = String(inputs[key]);
      };
    }
  }

  const el = h(
    'div',
    { class: `field field-${field.type}${wide ? ' is-wide' : ''}`, dataset: { field: key } },
    h('div', { class: 'field-row' }, label, wide ? null : control),
    wide ? control : null,
    noteEl,
    help,
  );
  return {
    el,
    update(model) {
      /** @type {Record<string, ChoiceBadge>} */
      const badges = blankBadges(model.now.inputs)[key] ?? {};
      sync(model.now.inputs, badges);
      const selectedVal = String(model.now.inputs[key]);
      const activeBadge = badges[selectedVal];
      const fieldBadge = badges['*'];
      if (fieldBadge) {
        noteEl.textContent = fieldBadge.note ? `${fieldBadge.tag}: ${fieldBadge.note}` : fieldBadge.tag;
        noteEl.className = `blank-note is-${fieldBadge.tone}`;
        noteEl.hidden = false;
      } else if (activeBadge?.note) {
        noteEl.textContent = `${activeBadge.tag}: ${activeBadge.note}`;
        noteEl.className = `blank-note is-${activeBadge.tone}`;
        noteEl.hidden = false;
      } else {
        noteEl.hidden = true;
      }
    },
  };
}

/**
 * Compact shared inline editors for `Project ID` and `Agent name` (`project`, `agent`),
 * used directly in the diagram header bar, Commands header, and Setup tab header.
 * Accepts empty string (`''`) as unset (`placeholder="your-project-id"` / `"your-agent-name"`),
 * validates non-empty inputs using `coerce()`, and commits bursts via `mergeKey`.
 * @param {Actions} actions
 * @returns {View}
 */
export function inlineNameFields(actions) {
  const projectField = fieldFor('project');
  const agentField = fieldFor('agent');
  const errorEl = h('span', { class: 'inline-meta-error', role: 'status', 'aria-live': 'polite', hidden: true });

  /**
   * @param {Field} field
   * @param {string} placeholder
   * @param {string} errorHint
   */
  const makeEntry = (field, placeholder, errorHint) => {
    const inputId = uid(`inline-${field.key}`);
    const input = /** @type {HTMLInputElement} */ (
      h('input', {
        type: 'text',
        class: 'inline-meta-input',
        id: inputId,
        placeholder,
        autocomplete: 'off',
        spellcheck: 'false',
        'aria-label': field.label,
        'aria-invalid': 'false',
        dataset: { inlineField: field.key },
      })
    );
    let current = '';
    const commitInput = () => {
      const value = coerce(field, input.value);
      const valid = value !== undefined;
      input.setAttribute('aria-invalid', String(!valid));
      if (valid) {
        errorEl.hidden = true;
        errorEl.textContent = '';
        if (value !== current) {
          current = String(value);
          actions.change(/** @type {Partial<Inputs>} */ ({ [field.key]: value }), { mergeKey: field.key });
        }
      } else {
        errorEl.textContent = `${field.label}: ${errorHint}`;
        errorEl.hidden = false;
      }
    };
    input.addEventListener('input', commitInput);
    input.addEventListener('change', commitInput);
    input.addEventListener('blur', () => {
      input.value = current;
      input.setAttribute('aria-invalid', 'false');
      errorEl.hidden = true;
      errorEl.textContent = '';
    });
    const wrap = h(
      'label',
      { class: 'inline-meta-field', for: inputId },
      h('span', { class: 'inline-meta-label', text: field.label }),
      input,
    );
    return {
      wrap,
      sync(/** @type {Inputs} */ inputs) {
        current = String(inputs[field.key] ?? '');
        if (typeof document === 'undefined' || document.activeElement !== input) {
          input.value = current;
          input.setAttribute('aria-invalid', 'false');
        }
      },
    };
  };

  const projEntry = makeEntry(
    projectField,
    'your-project-id',
    '6–30 lowercase letters, digits, or hyphens (start with a-z, end with a-z/0-9).',
  );
  const agentEntry = makeEntry(
    agentField,
    'your-agent-name',
    '2–43 lowercase letters, digits, or hyphens (start with a-z, end with a-z/0-9).',
  );

  const el = h('div', { class: 'inline-meta-fields' }, projEntry.wrap, agentEntry.wrap, errorEl);
  return {
    el,
    update(model) {
      projEntry.sync(model.now.inputs);
      agentEntry.sync(model.now.inputs);
    },
  };
}
