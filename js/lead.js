// @ts-check
/**
 * Center Posture Strip (44px pinned above the pan & zoom canvas):
 * shows live 10-pillar posture, Blueprint RPO/RTO vs Verified SLA, active Checks, Steps,
 * Pin Diff chip (when Baseline pinned), and Copy Summary trigger.
 */
import { h, icon, setText, tweenNumber } from './dom.js';
import { headline, statusLine } from './summary.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').InputKey} InputKey
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').View} View
 * @typedef {View & { flash: (keys: InputKey[]) => void }} LeadView
 */

/**
 * @param {Actions} actions
 * @returns {LeadView}
 */
export function createLead(actions) {
  const recNum = h('strong');
  const recRest = h('span');
  const defNum = h('strong', { class: 'headline-def-num' });
  const defRest = h('span');

  const head = h(
    'button',
    {
      type: 'button',
      class: 'posture-head',
      title: 'Inspect all 10 pillars in the Blueprint tab',
      onclick: () => {
        actions.select(null);
        actions.setUi({ tab: 'blueprint', pane: 'details' });
      },
    },
    recNum,
    recRest,
    defNum,
    defRest,
  );

  const segmentsEl = h('div', { class: 'posture-segments' });
  let segmentsKey = '';

  const diffChip = h(
    'button',
    {
      type: 'button',
      class: 'posture-diff-chip',
      hidden: true,
      title: 'Open Compare tab to review changes against your pinned Baseline',
      onclick: () => {
        actions.select(null);
        actions.setUi({ tab: 'compare', pane: 'details' });
      },
    },
    h('span'),
  );

  const copyBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-secondary posture-copy-btn',
      title: 'Copy three-line posture summary and link',
      onclick: actions.copySummary,
    },
    icon('copy'),
    h('span', { text: 'Copy brief' }),
  );

  const el = h(
    'section',
    { class: 'posture-strip', 'aria-label': 'Architecture posture summary' },
    h('div', { class: 'posture-left' }, head, segmentsEl),
    h('div', { class: 'posture-actions' }, diffChip, copyBtn),
  );

  return {
    el,
    flash(_keys) {},
    update(model) {
      const { now, diff } = model;
      const answerNow = headline(now);
      tweenNumber(recNum, answerNow.recommended, (n) => String(Math.round(n)));
      setText(recRest, ' of 10 pillars · ');
      tweenNumber(defNum, answerNow.deferred, (n) => String(Math.round(n)));
      setText(defRest, ' deferred');
      head.setAttribute('aria-label', `${answerNow.label}. Click to open Blueprint.`);

      const segments = statusLine(now);
      const nextKey = segments.map((s) => `${s.text}|${s.tab ?? ''}|${s.level ?? ''}`).join('¦');
      if (nextKey !== segmentsKey) {
        segmentsKey = nextKey;
        /** @type {(HTMLElement | string)[]} */
        const nodes = [];
        segments.forEach((segment, index) => {
          if (index > 0) nodes.push(h('span', { class: 'posture-sep', 'aria-hidden': 'true', text: '·' }));
          const level = segment.level === 'error' || segment.level === 'warn' ? ` is-${segment.level}` : '';
          const tab = segment.tab;
          if (!tab) {
            nodes.push(h('span', { class: `status-item${level}`, text: segment.text }));
          } else {
            nodes.push(
              h('button', {
                type: 'button',
                class: `status-item${level}`,
                text: segment.text,
                title: tab === 'checks' ? 'Open Checks tab' : tab === 'compare' ? 'Open Compare tab' : tab === 'setup' ? 'Open Setup tab' : 'Open Blueprint tab',
                onclick: () => {
                  actions.select(null);
                  actions.setUi({ tab, pane: 'details' });
                },
              }),
            );
          }
        });
        segmentsEl.replaceChildren(...nodes);
      }

      if (diff && (diff.pillarChanges.length > 0 || diff.resilienceChanges.length > 0 || diff.stepsDelta.added.length > 0 || diff.stepsDelta.removed.length > 0)) {
        const count = diff.pillarChanges.length + diff.resilienceChanges.length;
        diffChip.firstElementChild && (diffChip.firstElementChild.textContent = count > 0 ? `Baseline diff: ${count}` : 'Baseline pinned');
        diffChip.hidden = false;
      } else if (model.baseline) {
        diffChip.firstElementChild && (diffChip.firstElementChild.textContent = 'Baseline pinned');
        diffChip.hidden = false;
      } else {
        diffChip.hidden = true;
      }
    },
  };
}
