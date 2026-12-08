// @ts-check
/** Shows where a statement comes from: the quote, the page link and the launch stage the page states. */
import { popover } from './controls.js';
import { h, icon } from './dom.js';
import { NOT_IN_DOCS } from './names.js';
import { sourceFor } from './sources.js';

/**
 * @typedef {import('./types.js').SourceId} SourceId
 * @typedef {import('./types.js').Source} Source
 * @typedef {import('./types.js').DocSource} DocSource
 */

/** The page's own launch label, in this app's words (SPEC section 2). */
/** @type {Record<DocSource['stage'], string>} */
const STAGE_LABEL = {
  GA: 'generally available',
  Preview: 'Preview',
  'not stated': 'no launch stage stated',
};

/**
 * @param {SourceId} id
 * @returns {Source | null}
 */
function lookUp(id) {
  try {
    return sourceFor(id);
  } catch {
    return null;
  }
}

/**
 * @param {SourceId[]} ids
 * @returns {SourceId[]} the same ids, each once, in first-seen order
 */
export function uniqueIds(ids) {
  return Array.from(new Set(ids));
}

/**
 * The documentation page behind a list of sources: the first one that has a page.
 * @param {SourceId[]} ids
 * @returns {DocSource | null}
 */
export function firstDoc(ids) {
  for (const id of ids) {
    const source = lookUp(id);
    if (source && source.kind === 'doc') return source;
  }
  return null;
}

/**
 * Quote, page link and launch stage for each source. A source that is this tool's own rule
 * is headed "Not in the documentation".
 * @param {SourceId[]} ids
 * @returns {HTMLElement}
 */
export function sourceList(ids) {
  const list = h('ul', { class: 'sources' });
  for (const id of uniqueIds(ids)) {
    const source = lookUp(id);
    if (!source) {
      list.append(h('li', { class: 'source source-missing' }, h('span', { class: 'source-origin', text: `Source not found: ${id}` })));
    } else if (source.kind === 'none') {
      list.append(
        h(
          'li',
          { class: 'source source-none' },
          h('strong', { class: 'source-origin', text: NOT_IN_DOCS }),
          h('span', { class: 'source-quote', text: source.note }),
        ),
      );
    } else {
      const stage = source.note ? `${STAGE_LABEL[source.stage]} · ${source.note}` : STAGE_LABEL[source.stage];
      list.append(
        h(
          'li',
          { class: 'source source-doc' },
          h('q', { class: 'source-quote', text: source.quote }),
          h(
            'a',
            { class: 'source-origin', href: source.url, target: '_blank', rel: 'noopener' },
            `Google Cloud documentation · ${source.page}`,
            icon('open'),
          ),
          h('span', { class: 'source-stage', text: `On that page: ${stage}` }),
        ),
      );
    }
  }
  return list;
}

/**
 * One line that opens to the sources. The quotes are built when it is first opened.
 * @param {string} [label]
 * @returns {{ el: HTMLDetailsElement, set: (ids: SourceId[]) => void }}
 */
export function sourcesToggle(label = 'Sources') {
  const count = h('span', { class: 'why-count' });
  const body = h('div', { class: 'why-sources' });
  const el = h('details', { class: 'why' }, h('summary', null, label, count, icon('chevron')), body);
  /** @type {SourceId[]} */
  let current = [];
  let shown = '';
  const fill = () => {
    const key = current.join(',');
    if (!el.open || shown === key) return;
    shown = key;
    body.replaceChildren(sourceList(current));
  };
  el.addEventListener('toggle', fill);
  return {
    el,
    set(ids) {
      current = uniqueIds(ids);
      el.hidden = current.length === 0;
      const text = current.length > 1 ? ` (${current.length})` : '';
      if (count.textContent !== text) count.textContent = text;
      fill();
    },
  };
}

/**
 * One floating panel for every "Source" button outside the inspector.
 * @returns {{ show: (anchor: HTMLElement, sources: SourceId[]) => void, hide: () => void }}
 */
export function createSourcesPopover() {
  /** @type {{ close(): void } | null} */
  let open = null;
  /** @type {HTMLElement | null} */
  let openFor = null;
  const hide = () => {
    open?.close();
    openFor?.setAttribute('aria-expanded', 'false');
    open = null;
    openFor = null;
  };
  return {
    show(anchor, sources) {
      const same = openFor === anchor && anchor.getAttribute('aria-expanded') === 'true';
      hide();
      if (same || sources.length === 0) return;
      const content = h(
        'div',
        { class: 'sources-popover', role: 'note', 'aria-label': 'Where this comes from' },
        h('h3', { class: 'sources-popover-title', text: 'Where this comes from' }),
        sourceList(sources),
      );
      open = popover(anchor, content);
      openFor = anchor;
      anchor.setAttribute('aria-expanded', 'true');
    },
    hide,
  };
}
