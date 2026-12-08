// @ts-check
/**
 * The band across the top: the 7-blank agent sentence on the left,
 * and the architectural posture, baseline/download actions, and SLA status on the right.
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
  criticality: 'Agent criticality',
  framework: 'Built with',
  host: 'Where it runs',
  callers: 'Who uses it',
  destinations: 'What it reaches',
  sensitivity: 'The data it handles',
  actions: 'What it can do',
};

/** The inputs edited behind each blank (SPEC-v2 §4.1). */
/** @type {Record<BlankId, InputKey[]>} */
const BLANK_KEYS = {
  criticality: ['criticality'],
  framework: ['framework'],
  host: ['host', 'region', 'multiRegion'],
  callers: ['callers'],
  destinations: ['mcpServers', 'otherAgents', 'apis', 'googleData', 'model', 'creds'],
  sensitivity: ['sensitivity'],
  actions: ['actions', 'untrusted', 'enableGovernance'],
};

const BLANK_IDS = /** @type {BlankId[]} */ (Object.keys(BLANK_KEYS));

/**
 * @param {Actions} actions
 * @returns {LeadView}
 */
export function createLead(actions) {
  /** @type {Model | null} */
  let model = null;

  // ----- pop-overs behind each blank -----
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

  // ----- the 7-blank sentence -----
  const sentence = h('p', { class: 'sentence' });
  let sentenceKey = '';
  /** @type {Map<BlankId, HTMLButtonElement>} */
  const blanks = new Map();
  /** @param {BlankId} id */
  const blankButton = (id) => {
    let button = blanks.get(id);
    if (!button) {
      // A span, not a <button>: a button cannot break across lines, and long blanks must wrap cleanly.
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

  // ----- posture headline + actions -----
  const recNum = h('strong');
  const recRest = h('span');
  const defNum = h('strong', { class: 'headline-def-num' });
  const defRest = h('span');
  const subText = h('span', { class: 'headline-sub' });
  const head = h(
    'button',
    {
      type: 'button',
      class: 'headline',
      title: 'Inspect the 8 architectural pillars and derivation',
      onclick: () => {
        actions.select(null);
        actions.setUi({ tab: 'plan', pane: 'details' });
      },
    },
    h('span', { class: 'headline-main' }, recNum, recRest, defNum, defRest),
    subText,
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
  const pinLabel = h('span', { text: 'Pin Baseline' });
  const pinBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-tonal lead-pin',
      'aria-pressed': 'false',
      title: 'Pin current architecture as a Baseline for What-If comparison',
      onclick: () => {
        if (model?.baseline) actions.unpinBaseline();
        else actions.pinBaseline();
      },
    },
    icon('pin'),
    pinLabel,
  );
  const commands = h(
    'button',
    {
      type: 'button',
      class: 'btn lead-commands',
      title: 'Setup script, deploy snippet, checklist, and Architecture Brief',
      onclick: actions.openCommands,
    },
    icon('code'),
    h('span', { text: 'Get commands' }),
  );

  /** @type {{ close: () => void } | null} */
  let dlMenu = null;
  const dlContent = h(
    'div',
    { class: 'download-menu' },
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          dlMenu?.close();
          actions.downloadSvg();
        },
      },
      icon('image'),
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Download SVG' }), h('span', { class: 'menu-item-note', text: 'Vector diagram for slides and docs' })),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          dlMenu?.close();
          actions.downloadPng();
        },
      },
      icon('image'),
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Download PNG (2x)' }), h('span', { class: 'menu-item-note', text: 'High-resolution raster image' })),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          dlMenu?.close();
          actions.downloadBrief();
        },
      },
      icon('doc'),
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Architecture Brief (.md)' }), h('span', { class: 'menu-item-note', text: 'Full 8-pillar decision record and SLAs' })),
    ),
  );
  const downloadBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-tonal lead-download',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'Download SVG diagram, 2x PNG, or Architecture Brief (.md)',
      onclick: () => {
        if (downloadBtn.getAttribute('aria-expanded') === 'true') dlMenu?.close();
        else dlMenu = popover(downloadBtn, dlContent);
      },
    },
    icon('download'),
    h('span', { text: 'Download' }),
    icon('chevron'),
  );

  const mobileToggleLabel = h('span', { text: 'Edit agent' });
  let mobileOpen = false;
  const mobileToggle = h(
    'button',
    {
      type: 'button',
      class: 'lead-mobile-toggle',
      'aria-expanded': 'false',
      title: 'Expand or collapse the agent sentence and status on small screens',
      onclick: () => {
        mobileOpen = !mobileOpen;
        el.classList.toggle('is-mobile-open', mobileOpen);
        mobileToggle.setAttribute('aria-expanded', String(mobileOpen));
        setText(mobileToggleLabel, mobileOpen ? 'Done editing' : 'Edit agent');
      },
    },
    icon('tune'),
    mobileToggleLabel,
  );

  const answer = h(
    'div',
    { class: 'lead-answer' },
    h('h2', { class: 'visually-hidden', text: 'The architecture plan' }),
    head,
    h('div', { class: 'lead-buttons' }, commands, downloadBtn, allInputs, pinBtn, mobileToggle),
    status,
  );

  const el = h('section', { class: 'lead', 'aria-label': 'Your agent, and the prescriptive architecture for it' }, ask, answer);

  return {
    el,
    openBlank,
    flash(keys) {
      for (const id of BLANK_IDS) {
        if (BLANK_KEYS[id].some((key) => keys.includes(key))) flash(blanks.get(id));
      }
    },
    update(next) {
      model = next;
      const { now } = next;

      // Sentence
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

      // Headline & posture
      const answerNow = headline(now);
      tweenNumber(recNum, answerNow.recommended, (n) => String(Math.round(n)));
      setText(recRest, ' recommended · ');
      tweenNumber(defNum, answerNow.deferred, (n) => String(Math.round(n)));
      setText(defRest, ' deferred');
      setText(subText, `Blueprint ${answerNow.rpoTarget} / ${answerNow.rtoTarget} (non-SLA) · ${answerNow.stepsLeft} ${answerNow.stepsLeft === 1 ? 'step' : 'steps'}`);
      head.setAttribute('aria-label', `${answerNow.label}. Click to open the 8-pillar Plan tab.`);

      const pinned = Boolean(next.baseline);
      pinBtn.setAttribute('aria-pressed', String(pinned));
      setText(pinLabel, pinned ? 'Pinned' : 'Pin Baseline');
      pinBtn.title = pinned ? 'Unpin Baseline' : 'Pin current architecture as a Baseline for What-If comparison';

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
              title: tab === 'checks' ? 'Open Checks' : tab === 'compare' ? 'Open Compare' : 'Open Setup',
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
