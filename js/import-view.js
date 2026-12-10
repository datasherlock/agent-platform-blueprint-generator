// @ts-check
/**
 * "Check a config": paste a setup script or a deploy snippet and read what it sets up.
 * It reports only. It never changes the plan, and nothing leaves the browser.
 */
import { h } from './dom.js';
import { dialogFrame } from './glossary-view.js';
import { IMPORT_SAMPLES, parseConfig } from './import.js';
import { checkItem } from './inspector.js';
import { PART_NAMES, count } from './names.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').ImportResult} ImportResult
 */

/**
 * @param {HTMLDialogElement} dialogEl
 * @param {Actions} actions
 * @returns {{ open: () => void }}
 */
export function createImportDialog(dialogEl, actions) {
  // Undo inside the text box is the browser's own, not the plan's.
  dialogEl.setAttribute('data-native-undo', '');

  const textarea = h('textarea', {
    id: 'import-text',
    class: 'import-textarea',
    rows: '8',
    spellcheck: 'false',
    autocomplete: 'off',
    autocapitalize: 'off',
    placeholder: 'gcloud ... agent-gateways import ...\ngcloud kms keys create ...\nclient.agent_engines.create(...)',
  });

  const sampleButtons = IMPORT_SAMPLES.map((sample) =>
    h('button', {
      type: 'button',
      class: 'chip import-sample',
      text: sample.label,
      'aria-pressed': 'false',
      onclick: () => {
        textarea.value = sample.text;
        render();
        textarea.scrollTop = 0;
      },
    }),
  );
  const samples = h(
    'div',
    { class: 'import-samples', role: 'group', 'aria-label': 'Sample configs' },
    h('span', { class: 'import-samples-label', text: 'Try a sample:' }),
    ...sampleButtons,
  );

  const clear = h('button', {
    type: 'button',
    class: 'btn-tonal import-clear',
    text: 'Clear',
    disabled: true,
    onclick: () => {
      textarea.value = '';
      render();
      textarea.focus();
    },
  });

  const status = h('p', { class: 'import-status' });
  const foundHead = h('h3', { class: 'section-label', id: 'import-found-head', text: 'What this sets up' });
  const foundList = h('ul', { class: 'import-found', 'aria-labelledby': 'import-found-head' });
  const foundNone = h('p', { class: 'empty', text: 'No control service recognised in this text.' });
  const findingsHead = h('h3', { class: 'section-label', id: 'import-findings-head', text: 'What to look at' });
  const findingsList = h('ul', { class: 'findings import-findings', 'aria-labelledby': 'import-findings-head' });
  const findingsNone = h('p', { class: 'empty', text: 'Nothing to flag in what was read.' });
  const unreadHead = h('h3', { class: 'section-label', id: 'import-unread-head', text: 'Lines not read' });
  const unreadList = h('ul', { class: 'import-unread', tabindex: '0', 'aria-labelledby': 'import-unread-head' });
  const unreadNone = h('p', { class: 'empty', text: 'Every line was read.' });
  const result = h(
    'div',
    { class: 'import-result', hidden: true },
    h('section', { class: 'import-list' }, foundHead, foundList, foundNone),
    h('section', { class: 'import-list' }, findingsHead, findingsList, findingsNone),
    h('section', { class: 'import-list' }, unreadHead, unreadList, unreadNone),
  );

  dialogFrame(
    dialogEl,
    {
      titleId: 'import-title',
      title: 'Check a config',
      note: 'Paste gcloud commands, gateway or policy YAML, or the code that creates the agent. It is read here in your browser. Your plan stays as it is.',
    },
    samples,
    h('label', { class: 'visually-hidden', for: 'import-text', text: 'Config to check' }),
    textarea,
    h('div', { class: 'import-actions' }, status, clear),
    result,
  );

  /** @param {ImportResult} parsed */
  const renderResult = (parsed) => {
    // One row per control service, with every line that shows it.
    /** @type {Map<string, string[]>} */
    const lines = new Map();
    for (const item of parsed.found) lines.set(item.part, [...(lines.get(item.part) ?? []), item.line]);
    foundList.replaceChildren(
      ...Array.from(lines, ([part, shownBy]) => {
        const names = PART_NAMES[/** @type {import('./types.js').PartId} */ (part)];
        return h(
          'li',
          { class: 'import-found-item' },
          h('span', { class: 'mark mark-needed', 'aria-hidden': 'true' }),
          h(
            'div',
            { class: 'import-found-body' },
            h('span', { class: 'import-found-name' }, names.plain, h('span', { class: 'import-found-product', text: names.product })),
            ...shownBy.map((line) => h('code', { class: 'import-line', tabindex: '0', text: line.trim() })),
          ),
        );
      }),
    );
    foundNone.hidden = lines.size > 0;
    findingsList.replaceChildren(...parsed.findings.map((finding) => checkItem(finding, actions, { compact: true, noFixes: true })));
    findingsNone.hidden = parsed.findings.length > 0;
    unreadList.replaceChildren(...parsed.unread.map((line) => h('li', null, h('code', { class: 'import-line', tabindex: '0', text: line }))));
    unreadNone.hidden = parsed.unread.length > 0;
    setHead(foundHead, 'What this sets up', lines.size);
    setHead(findingsHead, 'What to look at', parsed.findings.length);
    setHead(unreadHead, 'Lines not read', parsed.unread.length);
    status.textContent = `${count(lines.size, 'control service')} recognised · ${count(parsed.findings.length, 'thing')} to look at · ${count(parsed.unread.length, 'line')} not read`;
  };

  /**
   * @param {HTMLElement} head
   * @param {string} text
   * @param {number} n
   */
  const setHead = (head, text, n) => {
    head.replaceChildren(text, h('span', { class: 'import-count', text: String(n) }));
  };

  function render() {
    const text = textarea.value;
    const hasText = text.trim().length > 0;
    clear.disabled = !hasText;
    IMPORT_SAMPLES.forEach((sample, index) => {
      sampleButtons[index]?.setAttribute('aria-pressed', String(hasText && text.trim() === sample.text.trim()));
    });
    result.hidden = !hasText;
    if (!hasText) {
      status.textContent = 'Paste a config above, or pick a sample.';
      return;
    }
    renderResult(parseConfig(text));
  }

  textarea.addEventListener('input', render);
  render();

  return {
    open() {
      render();
      if (!dialogEl.open) dialogEl.showModal();
      textarea.focus();
    },
  };
}
