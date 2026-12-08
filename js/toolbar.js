// @ts-check
/** The top bar: Starter Presets menu, What-If menu, history, config audit, sharing, theme, and About. */
import { popover } from './controls.js';
import { h, icon, setIcon } from './dom.js';
import { EXAMPLES, WHAT_IF_PRESETS, matchingExample } from './examples.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').View} View
 * @typedef {(typeof EXAMPLES)[number]} Example
 * @typedef {{ openAbout: () => void, toggleTheme: () => void, applyExample: (example: Example) => void }} Extras
 */

/**
 * @param {Actions} actions
 * @param {Partial<Extras>} [extras]
 * @returns {View & { syncTheme: (dark: boolean) => void }}
 */
export function createToolbar(actions, extras = {}) {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const undoKey = mac ? '⌘Z' : 'Ctrl+Z';
  const redoKey = mac ? '⇧⌘Z' : 'Ctrl+Shift+Z';

  // ----- Starter Presets menu -----
  /** @param {Example} example */
  const apply = (example) => {
    if (extras.applyExample) extras.applyExample(example);
    else actions.change(example.patch, { label: `Preset: ${example.name}`, flash: true });
  };
  const presetItems = EXAMPLES.map((example) =>
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        'aria-pressed': 'false',
        dataset: { example: example.id },
        onclick: () => {
          presetsMenu?.close();
          apply(example);
        },
      },
      h('span', { class: 'menu-item-text' }, h('span', { text: example.name }), h('span', { class: 'menu-item-note', text: example.about })),
    ),
  );
  const presetsContent = h('div', { class: 'examples-menu', role: 'group', 'aria-label': 'Starter presets' }, ...presetItems);
  /** @type {{ close: () => void } | null} */
  let presetsMenu = null;
  const presetsBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-text bar-menu-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'Start from an example agent',
      onclick: () => {
        if (presetsBtn.getAttribute('aria-expanded') === 'true') presetsMenu?.close();
        else presetsMenu = popover(presetsBtn, presetsContent);
      },
    },
    icon('examples'),
    h('span', { text: 'Presets' }),
    icon('chevron'),
  );

  // ----- 1-Click What-If menu -----
  const whatIfItems = WHAT_IF_PRESETS.map((preset) =>
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          whatIfMenu?.close();
          actions.runWhatIf(preset.patch, preset.label);
        },
      },
      icon('whatif'),
      h('span', { class: 'menu-item-text' }, h('span', { text: preset.label }), h('span', { class: 'menu-item-note', text: preset.about })),
    ),
  );
  const whatIfContent = h('div', { class: 'examples-menu', role: 'group', 'aria-label': 'What-If scenarios' }, ...whatIfItems);
  /** @type {{ close: () => void } | null} */
  let whatIfMenu = null;
  const whatIfBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-text bar-menu-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'Run a 1-click What-If comparison against your current plan',
      onclick: () => {
        if (whatIfBtn.getAttribute('aria-expanded') === 'true') whatIfMenu?.close();
        else whatIfMenu = popover(whatIfBtn, whatIfContent);
      },
    },
    icon('whatif'),
    h('span', { text: 'What-If' }),
    icon('chevron'),
  );

  const scenarios = h('div', { class: 'bar-examples' }, presetsBtn, whatIfBtn);

  // ----- history -----
  const undo = h('button', { type: 'button', class: 'icon-button', onclick: actions.undo }, icon('undo'));
  const redo = h('button', { type: 'button', class: 'icon-button', onclick: actions.redo }, icon('redo'));
  const reset = h(
    'button',
    {
      type: 'button',
      class: 'icon-button bar-reset',
      onclick: actions.reset,
      'aria-label': 'Reset to the starting values',
      title: 'Reset to the starting values',
    },
    icon('reset'),
  );

  // ----- check a config, share -----
  const check = h(
    'button',
    {
      type: 'button',
      class: 'icon-button',
      id: 'import-open',
      'aria-label': 'Check a config',
      title: 'Check a config: paste a setup script or deploy snippet',
      onclick: actions.openImport,
    },
    icon('paste'),
  );
  const shareIcon = icon('link');
  let copiedTimer = 0;
  const share = h(
    'button',
    {
      type: 'button',
      class: 'icon-button',
      'aria-label': 'Copy a link to this plan',
      title: 'Copy a link that opens this exact architecture',
      onclick: () => {
        actions.copyLink();
        window.clearTimeout(copiedTimer);
        setIcon(shareIcon, 'check');
        copiedTimer = window.setTimeout(() => setIcon(shareIcon, 'link'), 1600);
      },
    },
    shareIcon,
  );
  /** @type {{ close: () => void } | null} */
  let shareMenu = null;
  const shareContent = h(
    'div',
    { class: 'share-menu' },
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          shareMenu?.close();
          actions.copyLink();
        },
      },
      icon('link'),
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Copy link' }), h('span', { class: 'menu-item-note', text: 'Opens this exact architecture' })),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          shareMenu?.close();
          actions.copySummary();
        },
      },
      icon('copy'),
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Copy summary' }), h('span', { class: 'menu-item-note', text: 'The agent, posture and link as three lines' })),
    ),
  );
  const shareMore = h(
    'button',
    {
      type: 'button',
      class: 'icon-button share-more',
      'aria-label': 'More ways to share',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'More ways to share',
      onclick: () => {
        if (shareMore.getAttribute('aria-expanded') === 'true') shareMenu?.close();
        else shareMenu = popover(shareMore, shareContent);
      },
    },
    icon('chevron'),
  );

  // ----- theme, about -----
  const themeIcon = icon('dark');
  const theme = h('button', { type: 'button', class: 'icon-button', onclick: () => extras.toggleTheme?.() }, themeIcon);
  const about = h(
    'button',
    {
      type: 'button',
      class: 'icon-button',
      'aria-label': 'How it works',
      title: 'How it works',
      onclick: () => extras.openAbout?.(),
    },
    icon('help'),
  );

  const tools = h(
    'div',
    { class: 'bar-tools', role: 'toolbar', 'aria-label': 'History, checking a config and sharing' },
    h('div', { class: 'bar-group' }, undo, redo, reset),
    h('div', { class: 'bar-group' }, check, share, shareMore),
    h('div', { class: 'bar-group' }, theme, about),
  );
  const el = h('div', { class: 'bar-parts', style: 'display: contents' }, scenarios, tools);

  return {
    el,
    update(model) {
      const { history } = model;
      undo.disabled = !history.canUndo;
      redo.disabled = !history.canRedo;
      reset.disabled = model.isDefault;
      const undoLabel = history.canUndo ? `Undo: ${history.undoLabel}` : 'Nothing to undo';
      const redoLabel = history.canRedo ? `Redo: ${history.redoLabel}` : 'Nothing to redo';
      undo.title = `${undoLabel} (${undoKey})`;
      undo.setAttribute('aria-label', undoLabel);
      redo.title = `${redoLabel} (${redoKey})`;
      redo.setAttribute('aria-label', redoLabel);
      const match = matchingExample(model.now.inputs);
      for (const button of presetItems) {
        button.setAttribute('aria-pressed', String(button.dataset.example === match));
      }
    },
    syncTheme(dark) {
      setIcon(themeIcon, dark ? 'light' : 'dark');
      const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
      theme.title = label;
      theme.setAttribute('aria-label', label);
    },
  };
}
