// @ts-check
/** The top bar: examples to start from, history, checking a config, sharing, the theme and the About dialog. */
import { h, icon, setIcon } from './dom.js';
import { popover } from './controls.js';
import { EXAMPLES, matchingExample } from './examples.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Inputs} Inputs
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').View} View
 * @typedef {(typeof EXAMPLES)[number]} Example
 * @typedef {{ openAbout: () => void, toggleTheme: () => void, applyExample: (example: Example) => void }} Extras
 */

/**
 * @param {Actions} actions
 * @param {Partial<Extras>} [extras]  what the bar needs beyond the shared actions
 * @returns {View & { syncTheme: (dark: boolean) => void }}
 */
export function createToolbar(actions, extras = {}) {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const undoKey = mac ? '⌘Z' : 'Ctrl+Z';
  const redoKey = mac ? '⇧⌘Z' : 'Ctrl+Shift+Z';

  // ----- examples: pills when there is room, one menu when there is not -----
  /** @param {Example} example */
  const apply = (example) => {
    if (extras.applyExample) extras.applyExample(example);
    else actions.change(example.patch, { label: `Example: ${example.name}`, flash: true });
  };
  const pills = EXAMPLES.map((example) =>
    h(
      'button',
      {
        type: 'button',
        class: 'chip',
        title: example.about,
        'aria-pressed': 'false',
        dataset: { example: example.id },
        onclick: () => apply(example),
      },
      h('span', { text: example.name }),
    ),
  );
  const menuItems = EXAMPLES.map((example) =>
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        'aria-pressed': 'false',
        dataset: { example: example.id },
        onclick: () => {
          menu?.close();
          apply(example);
        },
      },
      h(
        'span',
        { class: 'menu-item-text' },
        h('span', { text: example.name }),
        h('span', { class: 'menu-item-note', text: example.about }),
      ),
    ),
  );
  const menuContent = h('div', { class: 'examples-menu', role: 'group', 'aria-label': 'Start from an example agent' }, ...menuItems);
  /** @type {{ close: () => void } | null} */
  let menu = null;
  const menuButton = h(
    'button',
    {
      type: 'button',
      class: 'btn-text examples-menu-button',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'Start from an example agent',
      onclick: () => {
        if (menuButton.getAttribute('aria-expanded') === 'true') menu?.close();
        else menu = popover(menuButton, menuContent);
      },
    },
    icon('examples'),
    h('span', { text: 'Examples' }),
  );
  const examples = h(
    'div',
    { class: 'bar-examples' },
    h(
      'div',
      { class: 'examples', role: 'group', 'aria-label': 'Start from an example agent' },
      h('span', { class: 'examples-label', text: 'Examples' }),
      ...pills,
    ),
    menuButton,
  );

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
      title: 'Check a config: paste a setup script or a deploy snippet and see what it sets up',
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
      title: 'Copy a link that opens this exact plan',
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
      h(
        'span',
        { class: 'menu-item-text' },
        h('span', { text: 'Copy link' }),
        h('span', { class: 'menu-item-note', text: 'Opens this exact plan' }),
      ),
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
      h(
        'span',
        { class: 'menu-item-text' },
        h('span', { text: 'Copy summary' }),
        h('span', { class: 'menu-item-note', text: 'The agent, the plan and the link, as three lines' }),
      ),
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
  // The bar itself is in index.html; this view adds to it. `el` holds both parts so they can be placed together.
  const el = h('div', { class: 'bar-parts', style: 'display: contents' }, examples, tools);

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
      for (const button of [...pills, ...menuItems]) {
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
