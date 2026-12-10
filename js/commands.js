// @ts-check
/** The dialog that hands the plan over as things to copy: a setup script, the deploy snippet and a checklist. */
import { inlineNameFields } from './controls.js';
import { h, icon } from './dom.js';
import { buildExports } from './export.js';
import { dialogFrame } from './glossary-view.js';
import { checkItem } from './inspector.js';
import { count, hostShort } from './names.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Export} Export
 */

/** @type {Record<Export['id'], string>} */
const COPIED = {
  script: 'Script copied.',
  deploy: 'Deploy snippet copied.',
  checklist: 'Checklist copied.',
  brief: 'Architecture brief copied.',
};

/**
 * One line of code. Comments are tinted, warnings more so; the copied text is untouched.
 * @param {string} line
 * @param {Export['language']} language
 * @returns {HTMLElement}
 */
function codeLine(line, language) {
  const comment = language !== 'markdown' && /^\s*#/.test(line);
  const warning = comment && /^\s*# WARNING:/.test(line);
  const heading = (comment && /^\s*# Step \d+ of \d+/.test(line)) || (language === 'markdown' && /^#+ /.test(line));
  const name = warning ? 'code-line is-warning' : heading ? 'code-line is-heading' : comment ? 'code-line is-comment' : 'code-line';
  return h('span', { class: name, text: `${line}\n` });
}

/** The page address without anything the user did not put there. */
function shareUrl() {
  return typeof location === 'undefined' ? '' : location.href;
}

/**
 * @param {HTMLDialogElement} dialogEl
 * @param {Actions} actions
 * @returns {{ open: (model: Model) => void, update: (model: Model) => void }}
 */
export function createCommands(dialogEl, actions) {
  /** @type {Model | null} */
  let model = null;
  /** @type {Export[]} */
  let exports = [];
  let shownCode = '';
  let shownChecks = '';
  let shownTabs = '';

  const nameFields = inlineNameFields(actions);
  const hostNote = h('p', { class: 'commands-host-note', hidden: true });
  const checks = h('ul', { class: 'findings commands-checks', tabindex: '0', 'aria-label': 'Problems and warnings for this plan' });
  const checksSummaryText = h('span', { class: 'commands-checks-text' });
  const checksAction = h('span', { class: 'commands-checks-action', text: 'Show' });
  const checksWrap = h(
    'details',
    { class: 'commands-checks-wrap', hidden: true },
    h('summary', { class: 'commands-checks-summary' }, icon('warning'), checksSummaryText, checksAction, icon('chevron')),
    checks,
  );
  checksWrap.addEventListener('toggle', () => {
    checksAction.textContent = checksWrap.open ? 'Hide' : 'Show';
  });
  const tabs = h('div', { class: 'commands-tabs', role: 'tablist', 'aria-label': 'What to copy' });
  const skipBox = h('input', {
    type: 'checkbox',
    id: 'commands-skip-done',
    onchange: () => actions.setUi({ skipDone: skipBox.checked }),
  });
  const skip = h('label', { class: 'commands-skip', for: 'commands-skip-done' }, skipBox, 'Leave out steps already set up');
  const copyLabel = h('span', { text: 'Copy' });
  const copy = h(
    'button',
    {
      type: 'button',
      class: 'btn commands-copy',
      onclick: () => {
        const current = shown();
        if (current) actions.copy(current.code, COPIED[current.id]);
      },
    },
    icon('copy'),
    copyLabel,
  );
  const code = h('code');
  const pre = h('pre', { class: 'code', tabindex: '0', role: 'tabpanel', id: 'commands-panel' }, code);
  const reminder = h('p', {
    class: 'commands-reminder',
    text: 'Read every line before you run it. Nothing here has touched your project.',
  });

  dialogFrame(
    dialogEl,
    {
      titleId: 'commands-title',
      title: 'Get the commands',
      note: 'Everything the plan decided, in the order it has to be set up.',
    },
    nameFields.el,
    hostNote,
    checksWrap,
    h('div', { class: 'commands-bar' }, tabs, skip, copy),
    pre,
    reminder,
  );

  const shown = () => exports.find((item) => item.id === model?.ui.exportId) ?? exports[0];

  const render = () => {
    if (!model) return;
    const { now, ui } = model;
    nameFields.update(model);
    exports = buildExports(now, { skipDone: ui.skipDone, url: shareUrl() });

    const host = now.inputs.host;
    hostNote.hidden = host === 'runtime';
    if (host !== 'runtime') {
      hostNote.textContent = `Full setup scripts target ${hostShort('runtime')}. For ${hostShort(host)}, documented commands are included where verified and remaining steps link to the documentation.`;
    }

    const serious = now.checks.filter((check) => check.level !== 'info');
    const checkKey = serious.map((check) => `${check.id}:${check.title}:${check.fixes.map((fix) => fix.label).join('/')}`).join('|');
    if (checkKey !== shownChecks) {
      shownChecks = checkKey;
      checks.replaceChildren(...serious.map((check) => checkItem(check, actions, { compact: true })));
    }
    checksWrap.hidden = serious.length === 0;
    if (serious.length) {
      const errors = serious.filter((c) => c.level === 'error').length;
      const warns = serious.length - errors;
      const parts = [];
      if (errors) parts.push(count(errors, 'problem'));
      if (warns) parts.push(count(warns, 'warning'));
      checksSummaryText.textContent = `${parts.join(', ')} before running`;
      checksWrap.classList.toggle('is-error', errors > 0);
    }

    const tabKey = exports.map((item) => `${item.id}:${item.label}`).join('|');
    if (tabKey !== shownTabs) {
      shownTabs = tabKey;
      tabs.replaceChildren(
        ...exports.map((item) =>
          h('button', {
            type: 'button',
            class: 'commands-tab',
            role: 'tab',
            id: `commands-tab-${item.id}`,
            'aria-controls': 'commands-panel',
            text: item.label,
            dataset: { id: item.id },
            onclick: () => actions.setUi({ exportId: item.id }),
          }),
        ),
      );
    }
    const current = shown();
    for (const tab of Array.from(tabs.children)) {
      const selected = tab instanceof HTMLElement && tab.dataset.id === current?.id;
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
    }
    skipBox.checked = ui.skipDone;
    skip.hidden = !now.steps.some((step) => step.done);
    copyLabel.textContent = current ? `Copy ${current.label}` : 'Copy';
    copy.disabled = !current;
    if (current) pre.setAttribute('aria-labelledby', `commands-tab-${current.id}`);

    const codeKey = current ? `${current.id}\n${current.code}` : '';
    if (codeKey !== shownCode) {
      shownCode = codeKey;
      code.replaceChildren(...(current ? current.code.split('\n').map((line) => codeLine(line, current.language)) : []));
      pre.scrollTop = 0;
    }
  };

  // Arrow keys move between the tabs, as in any tab list.
  tabs.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const index = exports.findIndex((item) => item.id === shown()?.id);
    const next = exports[(index + (event.key === 'ArrowRight' ? 1 : exports.length - 1)) % exports.length];
    if (!next) return;
    event.preventDefault();
    actions.setUi({ exportId: next.id });
    const button = tabs.querySelector(`[data-id="${next.id}"]`);
    if (button instanceof HTMLElement) button.focus();
  });

  return {
    open(next) {
      model = next;
      render();
      if (!dialogEl.open) dialogEl.showModal();
    },
    update(next) {
      model = next;
      if (dialogEl.open) render();
    },
  };
}
