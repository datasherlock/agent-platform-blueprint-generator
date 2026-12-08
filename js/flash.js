// @ts-check
/**
 * An outline pulse on what a change just moved, so the eye finds it. It fades by itself.
 * With reduced motion it is a still outline that clears on the next change.
 */
import { pulse, reducedMotion } from './dom.js';

/** A little longer than the pulse in styles.css takes (1.2 s). */
const FADE_MS = 1300;

/** @type {Set<Element>} */
const still = new Set();

/** @param {Element | null | undefined} el */
export function flash(el) {
  if (!el) return;
  if (reducedMotion()) {
    el.classList.add('flash');
    still.add(el);
    return;
  }
  pulse(el, 'flash');
  // Take the class off when the pulse is over, or it would play again each time the element is shown.
  // A timer, not animationend: an element that is hidden never runs the animation.
  const stamp = String(performance.now());
  /** @type {HTMLElement} */ (el).dataset.flash = stamp;
  window.setTimeout(() => {
    if (/** @type {HTMLElement} */ (el).dataset.flash === stamp) el.classList.remove('flash');
  }, FADE_MS);
}

/** Removes the still outlines left by the change before this one. */
export function clearFlash() {
  for (const el of still) el.classList.remove('flash');
  still.clear();
}
