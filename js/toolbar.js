// @ts-check
/**
 * The top bar: 5 Customer Archetype Quick-Starts, What-If menu, Pin Baseline, Commands,
 * Download menu (SVG / PNG 2x / Brief .md / draw.io), Check Config, Present Mode, history, share, theme, About.
 */
import { BUILD } from './build-config.js';
import { popover } from './controls.js';
import { h, icon, setIcon, setText } from './dom.js';
import { EXAMPLES, WHAT_IF_PRESETS, matchingExample } from './examples.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').View} View
 * @typedef {(typeof EXAMPLES)[number]} Example
 * @typedef {typeof BUILD} BuildConfig
 * @typedef {{ openAbout: () => void, toggleTheme: () => void, applyExample: (example: Example) => void, downloadSvgLandscape?: () => void, downloadPngLandscape?: () => void, build?: BuildConfig }} Extras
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

  /** @param {Example} example */
  const apply = (example) => {
    if (extras.applyExample) extras.applyExample(example);
    else actions.change(example.patch, { label: `Archetype: ${example.name}`, flash: true });
  };

  // ----- 5 Customer Archetype Quick-Starts (single dynamic dropdown at all widths; 0 overlaps) -----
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
  const presetsContent = h('div', { class: 'examples-menu', role: 'group', 'aria-label': 'Customer archetypes' }, ...presetItems);
  /** @type {{ close: () => void } | null} */
  let presetsMenu = null;
  const presetsLabel = h('span', { class: 'bar-archetype-label', text: 'Archetypes' });
  const presetsBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-text bar-menu-btn archetype-menu-btn',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      dataset: { active: 'false' },
      title: 'Start from a customer archetype quick-start',
      onclick: () => {
        if (presetsBtn.getAttribute('aria-expanded') === 'true') presetsMenu?.close();
        else presetsMenu = popover(presetsBtn, presetsContent);
      },
    },
    icon('examples'),
    presetsLabel,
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
      class: 'btn-text bar-menu-btn bar-whatif-btn',
      'aria-label': 'What-If scenarios',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: 'Run a 1-click What-If comparison against your current plan',
      onclick: () => {
        if (whatIfBtn.getAttribute('aria-expanded') === 'true') whatIfMenu?.close();
        else whatIfMenu = popover(whatIfBtn, whatIfContent);
      },
    },
    icon('whatif'),
    h('span', { class: 'bar-whatif-label', text: 'What-If' }),
    icon('chevron'),
  );

  const scenarios = h('div', { class: 'bar-examples' }, presetsBtn, whatIfBtn);

  // ----- primary workbench actions: Commands (1 primary CTA) + secondary Pin/Download/Check/Present -----
  /** @type {Model | null} */
  let currentModel = null;
  const pinLabel = h('span', { class: 'bar-action-label-hide-compact', text: 'Pin Baseline' });
  const pinBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-secondary bar-action-btn bar-pin-btn',
      'aria-pressed': 'false',
      title: 'Pin current architecture as Baseline for What-If comparison',
      onclick: () => {
        if (currentModel?.baseline) actions.unpinBaseline();
        else actions.pinBaseline();
      },
    },
    icon('pin'),
    pinLabel,
  );

  const commandsBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn bar-action-btn bar-commands-btn',
      'aria-label': 'Commands',
      title: 'Setup script, deploy snippet, checklist, and Architecture Brief',
      onclick: actions.openCommands,
    },
    icon('code'),
    h('span', { text: 'Commands' }),
  );

  const build = extras.build ?? BUILD;
  const hasDendrite = Boolean(build?.dendrite?.appUrl);

  /** @type {{ close: () => void } | null} */
  let dlMenu = null;
  const dlItems = [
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
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Download SVG' }), h('span', { class: 'menu-item-note', text: 'Full uncropped vector diagram' })),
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
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Download PNG (2x)' }), h('span', { class: 'menu-item-note', text: 'High-resolution full-diagram raster' })),
    ),
    ...(extras.downloadSvgLandscape
      ? [
          h(
            'button',
            {
              type: 'button',
              class: 'menu-item',
              onclick: () => {
                dlMenu?.close();
                extras.downloadSvgLandscape?.();
              },
            },
            icon('image'),
            h('span', { class: 'menu-item-text' }, h('span', { text: 'SVG (landscape)' }), h('span', { class: 'menu-item-note', text: '16:9 widescreen vector diagram' })),
          ),
        ]
      : []),
    ...(extras.downloadPngLandscape
      ? [
          h(
            'button',
            {
              type: 'button',
              class: 'menu-item',
              onclick: () => {
                dlMenu?.close();
                extras.downloadPngLandscape?.();
              },
            },
            icon('image'),
            h('span', { class: 'menu-item-text' }, h('span', { text: 'PNG (landscape, for slides)' }), h('span', { class: 'menu-item-note', text: '16:9 high-resolution raster for decks' })),
          ),
        ]
      : []),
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
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Architecture Brief (.md)' }), h('span', { class: 'menu-item-note', text: 'Full 10-pillar decision record and SLAs' })),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          dlMenu?.close();
          actions.downloadDrawio();
        },
      },
      icon('route'),
      h('span', { class: 'menu-item-text' }, h('span', { text: 'draw.io (.drawio)' }), h('span', { class: 'menu-item-note', text: 'Editable diagram XML for draw.io / diagrams.net' })),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'menu-item',
        onclick: () => {
          dlMenu?.close();
          actions.openDrawio();
        },
      },
      icon('open'),
      h('span', { class: 'menu-item-text' }, h('span', { text: 'Open in draw.io' }), h('span', { class: 'menu-item-note', text: 'Opens diagrams.net in a new tab with this diagram' })),
    ),
  ];
  if (hasDendrite) {
    dlItems.push(
      h(
        'button',
        {
          type: 'button',
          class: 'menu-item',
          onclick: () => {
            dlMenu?.close();
            actions.downloadDendrite();
          },
        },
        icon('code'),
        h('span', { class: 'menu-item-text' }, h('span', { text: 'Dendrite (.dendrite)' }), h('span', { class: 'menu-item-note', text: 'Requires Dendrite Studio (internal Google tool)' })),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'menu-item',
          onclick: () => {
            dlMenu?.close();
            actions.openDendrite();
          },
        },
        icon('open'),
        h('span', { class: 'menu-item-text' }, h('span', { text: 'Open in Dendrite' }), h('span', { class: 'menu-item-note', text: 'Opens Dendrite Studio in a new tab with this diagram' })),
      ),
    );
  }
  const dlContent = h('div', { class: 'download-menu' }, ...dlItems);
  const downloadBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-secondary bar-action-btn bar-download-btn',
      'aria-label': 'Download architecture exports',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      title: hasDendrite
        ? 'Download or open SVG, 2x PNG, Brief (.md), draw.io, or Dendrite'
        : 'Download or open SVG, 2x PNG, Brief (.md), or draw.io',
      onclick: () => {
        if (downloadBtn.getAttribute('aria-expanded') === 'true') dlMenu?.close();
        else dlMenu = popover(downloadBtn, dlContent);
      },
    },
    icon('download'),
    h('span', { class: 'bar-action-label-hide-compact', text: 'Download' }),
    icon('chevron'),
  );

  const check = h(
    'button',
    {
      type: 'button',
      class: 'btn-secondary bar-action-btn bar-check-btn',
      id: 'import-open',
      'aria-label': 'Check Config',
      title: 'Check Config: paste a setup script or deploy snippet',
      onclick: actions.openImport,
    },
    icon('paste'),
    h('span', { class: 'bar-action-label-hide-compact', text: 'Check Config' }),
  );

  const presentIcon = icon('present');
  const presentLabel = h('span', { class: 'bar-action-label-hide-compact', text: 'Present' });
  const presentBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn-secondary bar-action-btn bar-present-btn',
      'aria-pressed': 'false',
      title: 'Toggle Present Mode: collapse side rails to fill screen with the canvas (Esc exits)',
      onclick: () => actions.togglePresent(),
    },
    presentIcon,
    presentLabel,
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

  // ----- share -----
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
  let themeSwitchTimer = 0;
  const toggleThemeAtomic = () => {
    const root = document.documentElement;
    root.classList.add('is-theme-switching');
    if (themeSwitchTimer) window.clearTimeout(themeSwitchTimer);
    try {
      extras.toggleTheme?.();
    } finally {
      themeSwitchTimer = window.setTimeout(() => {
        root.classList.remove('is-theme-switching');
        themeSwitchTimer = 0;
      }, 350);
    }
  };
  const themeIcon = icon('dark');
  const theme = h('button', { type: 'button', class: 'icon-button', onclick: toggleThemeAtomic }, themeIcon);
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
    { class: 'bar-tools', role: 'toolbar', 'aria-label': 'Workbench actions, history, sharing, and theme' },
    h('div', { class: 'bar-group' }, pinBtn, commandsBtn, downloadBtn, check, presentBtn),
    h('div', { class: 'bar-group' }, undo, redo, reset),
    h('div', { class: 'bar-group' }, share, shareMore),
    h('div', { class: 'bar-group' }, theme, about),
  );
  const el = h('div', { class: 'bar-parts', style: 'display: contents' }, scenarios, tools);

  return {
    el,
    update(model) {
      currentModel = model;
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
      const matchedExample = match ? EXAMPLES.find((ex) => ex.id === match) : undefined;
      for (const button of presetItems) {
        button.setAttribute('aria-pressed', String(button.dataset.example === match));
      }
      presetsBtn.dataset.active = matchedExample ? 'true' : 'false';
      setText(presetsLabel, matchedExample ? matchedExample.name : 'Archetypes');

      const pinned = Boolean(model.baseline);
      pinBtn.setAttribute('aria-pressed', String(pinned));
      setText(pinLabel, pinned ? 'Pinned' : 'Pin Baseline');
      pinBtn.title = pinned ? 'Unpin Baseline' : 'Pin current architecture as Baseline for What-If comparison';

      const presenting = model.ui.present;
      presentBtn.setAttribute('aria-pressed', String(presenting));
      setIcon(presentIcon, presenting ? 'exitPresent' : 'present');
      setText(presentLabel, presenting ? 'Exit Present' : 'Present');
    },
    syncTheme(dark) {
      setIcon(themeIcon, dark ? 'light' : 'dark');
      const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
      theme.title = label;
      theme.setAttribute('aria-label', label);
    },
  };
}
