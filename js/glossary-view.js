// @ts-check
/** Terms in plain words: the links inside running text, and the card a link opens. */
import { h, icon } from './dom.js';
import { TERMS, splitTerms, termFor } from './glossary.js';
import { PART_NAMES, VERDICT_WORDS, nodesOf, pillarOfComponent } from './names.js';
import { sourceList } from './sources-view.js';

/**
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Status} Status
 */

/** @type {Record<Status, string>} */
export const STATUS_CLASS = {
  needed: 'needed',
  optional: 'optional',
  notNeeded: 'not-needed',
  unavailable: 'unavailable',
};

/**
 * A sentence as nodes, with each known term turned into a button that opens its card.
 * @param {string} text
 * @param {Actions} actions
 * @returns {(Node | string)[]}
 */
export function linkTerms(text, actions) {
  return splitTerms(text).map((piece) => {
    if (typeof piece === 'string') return piece;
    return h('button', {
      type: 'button',
      class: 'term-link',
      text: piece.text,
      title: 'What does this mean?',
      onclick: (/** @type {Event} */ event) => {
        event.stopPropagation();
        actions.openTerm(piece.id);
      },
    });
  });
}

/**
 * Writes a sentence with its term links. Does nothing when the sentence is already shown.
 * @param {HTMLElement} el
 * @param {string} text
 * @param {Actions} actions
 * @returns {boolean} true when the text changed
 */
export function setTermText(el, text, actions) {
  if (el.dataset.text === text) return false;
  el.dataset.text = text;
  el.replaceChildren(...linkTerms(text, actions));
  return true;
}

/**
 * Fills a dialog with a head (title, optional note, close button) and a body.
 * A click on the backdrop closes it; Esc and the return of focus are the browser's own.
 * @param {HTMLDialogElement} dialogEl
 * @param {{ titleId: string, title: string, note?: string }} head
 * @param {...(Node | null)} body
 * @returns {{ title: HTMLElement, note: HTMLElement, body: HTMLElement }}
 */
export function dialogFrame(dialogEl, head, ...body) {
  const title = h('h2', { id: head.titleId, class: 'dialog-title', text: head.title });
  const note = h('p', { class: 'dialog-note', text: head.note ?? '', hidden: !head.note });
  const bodyEl = h('div', { class: 'dialog-body' }, ...body);
  dialogEl.classList.add('dialog');
  dialogEl.removeAttribute('aria-label');
  dialogEl.setAttribute('aria-labelledby', head.titleId);
  dialogEl.replaceChildren(
    h(
      'header',
      { class: 'dialog-head' },
      h('div', { class: 'dialog-head-text' }, title, note),
      h('button', { type: 'button', class: 'icon-button dialog-close', 'aria-label': 'Close', title: 'Close', onclick: () => dialogEl.close() }, icon('close')),
    ),
    bodyEl,
  );
  dialogEl.addEventListener('click', (event) => {
    if (event.target === dialogEl) dialogEl.close();
  });
  return { title, note, body: bodyEl };
}

/**
 * The term card.
 * @param {HTMLDialogElement} dialogEl
 * @param {Actions} actions
 * @returns {{ open: (id: string) => void, update: (model: Model) => void }}
 */
export function createGlossary(dialogEl, actions) {
  /** @type {Model | null} */
  let model = null;
  let shown = '';

  const plain = h('p', { class: 'term-plain' });
  const more = h('p', { class: 'term-more' });
  const mark = h('span', { class: 'mark', 'aria-hidden': 'true' });
  const partText = h('span', { class: 'term-part-text' });
  const partButton = h('button', {
    type: 'button',
    class: 'btn-tonal term-part-show',
    text: 'Show it in the picture',
    onclick: () => {
      const part = termFor(shown)?.part;
      dialogEl.close();
      const node = part ? nodesOf(part)[0] : undefined;
      if (node) actions.select(node);
    },
  });
  const partRow = h('div', { class: 'term-part' }, mark, partText, partButton);
  const sourcesHead = h('h3', { class: 'section-label', text: 'Where this comes from' });
  const sources = h('div', { class: 'term-sources' });
  const others = h('div', { class: 'term-others', role: 'group', 'aria-label': 'Other terms' });
  for (const term of TERMS) {
    others.append(
      h('button', {
        type: 'button',
        class: 'chip term-chip',
        text: term.term,
        'aria-pressed': 'false',
        dataset: { term: term.id },
        onclick: () => show(term.id),
      }),
    );
  }
  const frame = dialogFrame(
    dialogEl,
    { titleId: 'term-title', title: '' },
    plain,
    more,
    partRow,
    sourcesHead,
    sources,
    h('h3', { class: 'section-label', text: 'Other terms' }),
    others,
  );

  const syncPart = () => {
    const part = termFor(shown)?.part;
    const node = part ? nodesOf(part)[0] : undefined;
    const pillar = node && model ? pillarOfComponent(node, model.now.inputs) : null;
    partRow.hidden = !part || !pillar || !model;
    if (!part || !pillar || !model) return;
    const rec = model.now.pillars[pillar];
    mark.className = rec.verdict === 'recommended' ? 'mark mark-needed' : 'mark mark-not-needed';
    partText.textContent =
      rec.verdict === 'recommended'
        ? `${PART_NAMES[part].plain}: ${VERDICT_WORDS[rec.verdict]} (${rec.selectedOption.shortName}).`
        : `${PART_NAMES[part].plain}: ${VERDICT_WORDS[rec.verdict]} (${rec.deferTrigger}).`;
  };

  /** @param {string} id */
  function show(id) {
    const term = termFor(id);
    if (!term) return false;
    shown = id;
    frame.title.textContent = term.term;
    plain.replaceChildren(...linkTermsExcept(term.plain, id));
    more.hidden = !term.more;
    more.replaceChildren(...linkTermsExcept(term.more ?? '', id));
    sourcesHead.hidden = sources.hidden = term.sources.length === 0;
    sources.replaceChildren(sourceList(term.sources));
    for (const chip of Array.from(others.children)) {
      chip.setAttribute('aria-pressed', String(chip instanceof HTMLElement && chip.dataset.term === id));
    }
    syncPart();
    frame.body.scrollTop = 0;
    return true;
  }

  /**
   * A term's own card does not link to itself.
   * @param {string} text
   * @param {string} self
   */
  function linkTermsExcept(text, self) {
    return splitTerms(text).map((piece) => {
      if (typeof piece === 'string') return piece;
      if (piece.id === self) return piece.text;
      return h('button', { type: 'button', class: 'term-link', text: piece.text, onclick: () => show(piece.id) });
    });
  }

  return {
    open(id) {
      if (!show(id)) return;
      if (!dialogEl.open) dialogEl.showModal();
    },
    update(next) {
      model = next;
      if (dialogEl.open) syncPart();
    },
  };
}
