// @ts-check
/**
 * The band across the top: the agent as one sentence, and the answer beside it.
 * Each blank in the sentence opens the control for that input. Everything else is one click
 * away in the full list of inputs, or on the picture.
 */
import { fieldView, popover } from './controls.js';
import { h, icon, setText, tweenNumber } from './dom.js';
import { fieldFor } from './fields.js';
import { flash } from './flash.js';
import { headline, sentenceParts, statusLine } from './summary.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').BlankId} BlankId
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').View} View
 * @typedef {View & { flash: (keys: InputKey[]) => void, openBlank: (blank: BlankId, anchor: HTMLElement) => void }} LeadView
 */

/** What each blank is called when read out, and what its pop-over is titled. */
/** @type {Record<BlankId, string>} */
const BLANK_TITLES = {
  framework: 'Built with',
  host: 'Where it runs',
  callers: 'Who uses it',
  destinations: 'What it reaches',
  sensitivity: 'The data it handles',
  actions: 'What it can do',
};

/** The inputs edited behind each blank (SPEC 4.1). */
/** @type {Record<BlankId, InputKey[]>} */
const BLANK_KEYS = {
  framework: ['framework'],
  host: ['host', 'region'],
  callers: ['callers'],
  destinations: ['mcpServers', 'otherAgents', 'apis', 'googleData', 'model', 'creds'],
  sensitivity: ['sensitivity'],
  actions: ['actions', 'untrusted'],
};

const BLANK_IDS = /** @type {BlankId[]} */ (Object.keys(BLANK_KEYS));

/**
 * @param {Actions} actions
 * @returns {LeadView}
 */
export function createLead(actions) {
  // ----- the pop-over behind each blank: built once, shown under the blank that was clicked -----
  /** @type {View[]} */
  const views = [];
  /** @type {{ close: () => void } | null} */
  let open = null;
  /** @type {HTMLElement | null} */
  let opener = null;
  /** @type {Record<string, HTMLElement>} */
  const sections = {};
  for (const id of BLANK_IDS) {
    const keys = BLANK_KEYS[id];
    const rows = keys.map((key) => {
      const view = fieldView(fieldFor(key), actions);
      views.push(view);
      return view.el;
    });
    const first = keys[0];
    const more = h(
      'button',
      {
        type: 'button',
        class: 'btn-text blank-more',
        title: 'Open the full list of inputs at this group',
        onclick: () => {
          open?.close();
          actions.openInputs(first ? fieldFor(first).group : undefined, keys);
        },
      },
      icon('tune'),
      h('span', { text: 'More inputs' }),
    );
    sections[id] = h('div', { class: 'blank-panel' }, h('h2', { class: 'popover-title', text: BLANK_TITLES[id] }), ...rows, more);
  }

  /**
   * @param {BlankId} id
   * @param {HTMLElement} anchor
   */
  const openBlank = (id, anchor) => {
    const wasOpen = anchor.getAttribute('aria-expanded') === 'true';
    open?.close();
    open = null;
    if (wasOpen && opener === anchor) return;
    const section = sections[id];
    if (!section) return;
    opener = anchor;
    open = popover(anchor, section);
  };

  // ----- the sentence -----
  const sentence = h('p', { class: 'sentence' });
  let sentenceKey = '';
  /** @type {Map<BlankId, HTMLButtonElement>} */
  const blanks = new Map();
  /** @param {BlankId} id */
  const blankButton = (id) => {
    let button = blanks.get(id);
    if (!button) {
      // A span, not a <button>: a button cannot break across lines, and a long blank must wrap with the sentence.
      const made = /** @type {HTMLButtonElement} */ (
        /** @type {HTMLElement} */ (
          h('span', {
            role: 'button',
            tabindex: '0',
            class: 'blank',
            'aria-haspopup': 'dialog',
            'aria-expanded': 'false',
            dataset: { blank: id },
            onclick: () => actions.openBlank(id, made),
            onkeydown: (/** @type {KeyboardEvent} */ event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              actions.openBlank(id, made);
            },
          })
        )
      );
      blanks.set(id, made);
      button = made;
    }
    return button;
  };
  const ask = h('div', { class: 'lead-ask', id: 'lead-ask', tabindex: '-1' }, h('h2', { class: 'visually-hidden', text: 'Your agent' }), sentence);

  // ----- the answer -----
  const needed = h('strong');
  const neededRest = h('span');
  const steps = h('strong');
  const stepsRest = h('span');
  const head = h(
    'button',
    {
      type: 'button',
      class: 'headline',
      title: 'How this plan was worked out',
      onclick: () => {
        actions.select(null);
        actions.setUi({ tab: 'plan', pane: 'details' });
      },
    },
    h('span', { class: 'headline-main' }, needed, neededRest),
    h('span', { class: 'headline-sub' }, steps, stepsRest),
  );
  const status = h('div', { class: 'status-line' });
  let statusKey = '';
  const allInputs = h(
    'button',
    {
      type: 'button',
      class: 'btn-tonal lead-all',
      title: 'Open the full list of inputs',
      'aria-expanded': 'false',
      onclick: () => actions.openInputs(),
    },
    icon('tune'),
    h('span', { text: 'All inputs' }),
  );
  const commands = h(
    'button',
    {
      type: 'button',
      class: 'btn lead-commands',
      title: 'A setup script, the deploy snippet and a checklist',
      onclick: actions.openCommands,
    },
    icon('code'),
    h('span', { text: 'Get the commands' }),
  );
  const answer = h(
    'div',
    { class: 'lead-answer' },
    h('h2', { class: 'visually-hidden', text: 'The plan' }),
    head,
    h('div', { class: 'lead-buttons' }, commands, allInputs),
    status,
  );

  const el = h('section', { class: 'lead', 'aria-label': 'Your agent, and the plan for it' }, ask, answer);

  return {
    el,
    openBlank,
    flash(keys) {
      for (const id of BLANK_IDS) {
        if (BLANK_KEYS[id].some((key) => keys.includes(key))) flash(blanks.get(id));
      }
    },
    update(model) {
      const { now } = model;

      // Sentence. The buttons are kept, so focus and the open pop-over survive a change.
      const parts = sentenceParts(now.inputs);
      const key = parts.map((part) => `${part.blank ?? ''}|${part.text}`).join('¦');
      if (key !== sentenceKey) {
        sentenceKey = key;
        sentence.replaceChildren(
          ...parts.map((part) => {
            if (!part.blank) return h('span', { text: part.text });
            const button = blankButton(part.blank);
            button.textContent = part.text;
            button.setAttribute('aria-label', `${BLANK_TITLES[part.blank]}: ${part.text}. Change it`);
            return button;
          }),
        );
      }
      for (const view of views) view.update(model);

      // Answer.
      const answerNow = headline(now);
      tweenNumber(needed, answerNow.needed, (n) => String(Math.round(n)));
      setText(neededRest, ` of ${answerNow.of} control services in your plan`);
      tweenNumber(steps, answerNow.stepsLeft, (n) => String(Math.round(n)));
      setText(stepsRest, answerNow.stepsLeft === 1 ? ' step to set up' : ' steps to set up');
      head.setAttribute(
        'aria-label',
        `${answerNow.needed} of ${answerNow.of} control services in your plan, ${answerNow.stepsLeft} ${answerNow.stepsLeft === 1 ? 'step' : 'steps'} to set up. How this plan was worked out`,
      );

      const segments = statusLine(now);
      const nextKey = segments.map((segment) => `${segment.text}|${segment.tab ?? ''}|${segment.level ?? ''}`).join('¦');
      if (nextKey !== statusKey) {
        statusKey = nextKey;
        status.replaceChildren(
          ...segments.map((segment) => {
            const level = segment.level === 'error' || segment.level === 'warn' ? ` is-${segment.level}` : '';
            const tab = segment.tab;
            if (!tab) return h('span', { class: `status-item${level}`, text: segment.text });
            return h('button', {
              type: 'button',
              class: `status-item${level}`,
              text: segment.text,
              title: tab === 'checks' ? 'Open Checks' : 'Open Setup',
              onclick: () => {
                actions.select(null);
                actions.setUi({ tab, pane: 'details' });
              },
            });
          }),
        );
      }
      allInputs.setAttribute('aria-expanded', String(model.ui.inputs !== 'closed'));
    },
  };
}
