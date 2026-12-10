// @ts-check
/**
 * Client-side downloads for the Reference Architecture SVG, a 2x PNG raster via <canvas>,
 * and the Markdown Architecture Brief. Zero server calls; resolves every CSS custom property
 * (including node-scoped --tone/--tone-bg) into explicit literal values so standalone SVG/PNG
 * files render identically outside the page.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Tone suffix keys matching `.tone-<name>` classes on SVG nodes (v2 part tones + v3 10-pillar tones). */
const TONE_KEYS = [
  'identity',
  'door',
  'registry',
  'access',
  'armor',
  'governance',
  'auth',
  'telemetry',
  'agent',
  'dest',
  'deploy',
  'model',
  'secrets',
  'gateway',
  'guardrails',
  'memory',
  'tools',
  'eval',
  'resilience',
];

/** CSS tokens embedded inside exported SVGs, resolved from the active theme. */
const EXPORT_TOKENS = [
  '--font',
  '--font-mono',
  '--bg',
  '--surface',
  '--surface-2',
  '--surface-3',
  '--line',
  '--line-strong',
  '--text',
  '--text-2',
  '--accent',
  '--accent-ink',
  '--accent-bg',
  '--accent-bg-ink',
  '--focus',
  '--error',
  '--error-bg',
  '--warn',
  '--warn-bg',
  '--info',
  '--info-bg',
  '--ok',
  '--ok-bg',
  '--hatch',
  '--tone-identity',
  '--tone-identity-bg',
  '--tone-door',
  '--tone-door-bg',
  '--tone-registry',
  '--tone-registry-bg',
  '--tone-access',
  '--tone-access-bg',
  '--tone-armor',
  '--tone-armor-bg',
  '--tone-governance',
  '--tone-governance-bg',
  '--tone-auth',
  '--tone-auth-bg',
  '--tone-telemetry',
  '--tone-telemetry-bg',
  '--tone-agent',
  '--tone-agent-bg',
  '--tone-dest',
  '--tone-dest-bg',
  '--tone-deploy',
  '--tone-deploy-bg',
  '--tone-model',
  '--tone-model-bg',
  '--tone-secrets',
  '--tone-secrets-bg',
  '--tone-gateway',
  '--tone-gateway-bg',
  '--tone-guardrails',
  '--tone-guardrails-bg',
  '--tone-memory',
  '--tone-memory-bg',
  '--tone-tools',
  '--tone-tools-bg',
  '--tone-eval',
  '--tone-eval-bg',
  '--tone-resilience',
  '--tone-resilience-bg',
  '--gcp-blue',
  '--gcp-blue-ink',
  '--gcp-zone-bg',
  '--gcp-zone-border',
  '--gcp-project-bg',
  '--gcp-band-hdr',
  '--gcp-ext-bg',
  '--gcp-ext-border',
  '--gcp-grey',
  '--gcp-red',
  '--glyph-official-bg',
];

/**
 * Triggers a browser download for a Blob. Keeps `<a>` mounted briefly so headless download managers catch it.
 * @param {Blob} blob
 * @param {string} filename
 */
function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 4000);
}

/**
 * Inserts compact system sans fallbacks (`Roboto`, `Liberation Sans`) before generic `system-ui`/`sans-serif`
 * so isolated SVG blob rasterization matches webfont metrics instead of widening to `DejaVu Sans`.
 * @param {string} fontStack
 * @returns {string}
 */
function withExportFallbackFonts(fontStack) {
  const clean = String(fontStack || '').trim();
  if (!clean) return "'Google Sans Flex', 'Google Sans', 'Roboto', 'Liberation Sans', Arial, sans-serif";
  if (/Roboto/i.test(clean)) return clean;
  if (/,\s*system-ui\b/i.test(clean)) {
    return clean.replace(/,\s*system-ui\b/i, ", 'Roboto', 'Liberation Sans', Arial, system-ui");
  }
  return `${clean.replace(/\s*,\s*sans-serif\s*$/i, '')}, 'Roboto', 'Liberation Sans', Arial, sans-serif`;
}

/**
 * Resolves every `var(--token)` reference inside CSS text to literal computed values.
 * Leaves zero `var(--...)` tokens in exported SVGs.
 * @param {string} cssText
 * @param {Map<string, string>} resolved
 * @returns {string}
 */
function resolveCssVars(cssText, resolved) {
  const defaultFont = withExportFallbackFonts(
    resolved.get('--font') || "'Google Sans Flex', 'Google Sans', system-ui, -apple-system, 'Segoe UI'",
  );
  const defaultMono = resolved.get('--font-mono') || "'Google Sans Code', 'Roboto Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";

  /** @param {string} input */
  const resolvePass = (input) => {
    let out = '';
    let i = 0;
    while (i < input.length) {
      const idx = input.indexOf('var(', i);
      if (idx === -1) {
        out += input.slice(i);
        break;
      }
      out += input.slice(i, idx);
      let depth = 1;
      let j = idx + 4;
      let commaIdx = -1;
      while (j < input.length && depth > 0) {
        const ch = input[j];
        if (ch === '(') depth += 1;
        else if (ch === ')') depth -= 1;
        else if (ch === ',' && depth === 1 && commaIdx === -1) commaIdx = j;
        j += 1;
      }
      if (depth !== 0) {
        out += input.slice(idx);
        break;
      }
      const rawName = (commaIdx === -1 ? input.slice(idx + 4, j - 1) : input.slice(idx + 4, commaIdx)).trim();
      const rawFallback = commaIdx === -1 ? '' : input.slice(commaIdx + 1, j - 1).trim();
      if (!rawName.startsWith('--')) {
        out += input.slice(idx, j);
      } else if (rawName === '--font') {
        out += defaultFont;
      } else if (rawName === '--font-mono') {
        out += defaultMono;
      } else if (resolved.has(rawName) && resolved.get(rawName)) {
        out += resolved.get(rawName);
      } else if (rawFallback) {
        out += resolvePass(rawFallback);
      } else {
        out += 'currentColor';
      }
      i = j;
    }
    return out;
  };

  return resolvePass(resolvePass(cssText));
}

/**
 * Generates concrete per-tone rules so exported SVGs/PNGs preserve full category colors with zero `var()`.
 * @param {Map<string, string>} tokens
 * @returns {string}
 */
function buildStaticToneCss(tokens) {
  const lines = [];
  for (const key of TONE_KEYS) {
    const tone = tokens.get(`--tone-${key}`) || '#1a73e8';
    const toneBg = tokens.get(`--tone-${key}-bg`) || '#e0ecff';
    lines.push(
      `.tone-${key}.is-recommended .svg-accent-bar { fill: ${tone}; }`,
      `.tone-${key} .svg-status-dot { fill: ${tone}; }`,
      `.tone-${key} .svg-glyph-bg { fill: ${toneBg}; stroke: ${tone}; }`,
      `.tone-${key} .svg-glyph-stroke { stroke: ${tone}; }`,
      `.tone-${key} .svg-glyph-fill { fill: ${tone}; }`,
      `.tone-${key} .svg-region-box { stroke: ${tone}; }`,
    );
  }
  return lines.join('\n');
}

/**
 * Reads active theme tokens from the document root.
 * @returns {Map<string, string>}
 */
function readThemeTokens() {
  const computed = getComputedStyle(document.documentElement);
  /** @type {Map<string, string>} */
  const map = new Map();
  for (const name of EXPORT_TOKENS) {
    const val = computed.getPropertyValue(name).trim();
    if (val) map.set(name, val);
  }
  return map;
}

/**
 * Creates an SVG element cleanly.
 * @param {string} tag
 * @param {Record<string, string | number>} attrs
 * @param {string} [text]
 * @returns {SVGElement}
 */
function el(tag, attrs, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Produces a presentation-ready, self-contained SVG string with an executive title banner,
 * clean single bottom legend, resolved literal colors (zero `var(--...)`), explicit 2x
 * dimensions, static arrows, no leaked selection/walk states, and zero `<foreignObject>` elements.
 * @param {SVGSVGElement} svgEl
 * @returns {{ svg: string, width: number, height: number }}
 */
export function serializeArchitectureSvg(svgEl) {
  const clone = /** @type {SVGSVGElement} */ (svgEl.cloneNode(true));
  // Reset any interactive pan/zoom transform so exports always capture the complete uncropped viewBox.
  clone.removeAttribute('style');
  const panGroup = clone.querySelector('[data-pan-zoom]');
  if (panGroup) panGroup.removeAttribute('transform');
  for (const node of Array.from(clone.querySelectorAll('foreignObject, animateMotion, animate, .svg-pulse, [data-live-only]'))) {
    node.remove();
  }
  for (const node of Array.from(clone.querySelectorAll('.is-selected, .is-lit, .is-gap'))) {
    node.classList.remove('is-selected', 'is-lit', 'is-gap');
  }

  const vb = (clone.getAttribute('viewBox') ?? '0 0 1008 760').trim().split(/\s+/).map(Number);
  const vw = vb[2] && vb[2] > 0 ? vb[2] : 1008;
  const origVh = vb[3] && vb[3] > 0 ? vb[3] : 760;
  const isDesktop = vw >= 620;
  const headerH = 52;
  const bodyAttr = Number(svgEl.getAttribute('data-export-body-height'));
  // On desktop, internal live footer bar sits below bodyHeight; prefer explicit attribute when present.
  const diagramH = Number.isFinite(bodyAttr) && bodyAttr > 0 ? bodyAttr : isDesktop ? origVh - 42 : origVh;
  const legendH = isDesktop ? 32 : 0;
  const totalVh = headerH + diagramH + legendH;
  const width = vw * 2;
  const height = totalVh * 2;

  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('viewBox', `0 0 ${vw} ${totalVh}`);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.removeAttribute('class');

  const tokens = readThemeTokens();
  const bg = tokens.get('--surface') || '#ffffff';
  const surface2 = tokens.get('--surface-2') || '#f8fafd';
  const border = tokens.get('--line') || '#dadce0';
  const textMain = tokens.get('--text') || '#202124';
  const textSub = tokens.get('--text-2') || '#5f6368';
  const gcpBlue = tokens.get('--gcp-blue') || '#1a73e8';
  const gcpRed = tokens.get('--gcp-red') || '#d93025';
  const gcpGrey = tokens.get('--gcp-grey') || '#5f6368';

  const exportTitle = svgEl.getAttribute('data-export-title') || 'Google Cloud Reference Architecture';
  const exportSub = svgEl.getAttribute('data-export-subtitle') || '';

  const styleEl = clone.querySelector('style[data-svg-styles]');
  if (styleEl) {
    // Strip `.tone-*` local-var lines before resolving tokens so zero `var(--...)` remains.
    let rawCss = (styleEl.textContent ?? '').replace(/\.tone-[a-z-]+\s*\{[^}]*\}\s*/g, '');
    let css = resolveCssVars(rawCss, tokens);
    css += `\n${buildStaticToneCss(tokens)}\n.svg-wire-flow { stroke-dasharray: none !important; animation: none !important; }\n.svg-wire-control, .svg-wire-gap { animation: none !important; }\n`;
    styleEl.textContent = css;
  }

  // Move existing diagram nodes (excluding style/defs/base bg rect) beneath the title bar.
  const bodyGroup = el('g', { transform: `translate(0, ${headerH})` });
  for (const child of Array.from(clone.childNodes)) {
    if (!(child instanceof Element)) continue;
    if (child.tagName === 'style' || child.tagName === 'defs') continue;
    if (child.classList.contains('svg-bg')) {
      child.setAttribute('width', String(vw));
      child.setAttribute('height', String(totalVh));
      continue;
    }
    bodyGroup.append(child);
  }
  clone.append(bodyGroup);

  const fontStack = tokens.get('--font') || "'Google Sans Flex', 'Google Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";
  const banner = el('g', {});
  banner.append(
    el('rect', { x: 0, y: 0, width: vw, height: headerH, fill: surface2 }),
    el('line', { x1: 0, y1: headerH - 0.5, x2: vw, y2: headerH - 0.5, stroke: border, 'stroke-width': 1 }),
    el('circle', { cx: 18, cy: 19, r: 3.5, fill: '#4285f4' }),
    el('circle', { cx: 28, cy: 19, r: 3.5, fill: '#ea4335' }),
    el('circle', { cx: 18, cy: 29, r: 3.5, fill: '#fbbc04' }),
    el('circle', { cx: 28, cy: 29, r: 3.5, fill: '#34a853' }),
    el(
      'text',
      { x: 42, y: 22, style: `font: 600 ${isDesktop ? 14 : 11.5}px/1.2 ${fontStack}; fill: ${textMain};` },
      exportTitle,
    ),
    el(
      'text',
      { x: 42, y: 40, style: `font: 400 ${isDesktop ? 11.5 : 9.5}px/1.2 ${fontStack}; fill: ${textSub};` },
      exportSub,
    ),
  );
  clone.append(banner);

  if (legendH > 0) {
    const ly = headerH + diagramH + 3;
    const leg = el('g', {});
    leg.append(
      el('rect', { x: 6, y: ly, width: vw - 12, height: 24, rx: 5, fill: bg, stroke: border, 'stroke-width': 1 }),
      el('circle', { cx: 18, cy: ly + 12, r: 4, fill: gcpBlue }),
      el('text', { x: 27, y: ly + 15.5, style: `font: 500 10.5px/1 ${fontStack}; fill: ${textSub};` }, 'Active'),
      el('rect', { x: 70, y: ly + 7, width: 10, height: 10, rx: 2, fill: bg, stroke: textSub, 'stroke-dasharray': '3 2' }),
      el('text', { x: 85, y: ly + 15.5, style: `font: 500 10.5px/1 ${fontStack}; fill: ${textSub};` }, 'Deferred'),
      el('line', { x1: 142, y1: ly + 12, x2: 166, y2: ly + 12, stroke: gcpBlue, 'stroke-width': 2.25 }),
      el('text', { x: 172, y: ly + 15.5, style: `font: 500 10.5px/1 ${fontStack}; fill: ${textSub};` }, 'Primary request flow'),
      el('line', { x1: 292, y1: ly + 12, x2: 316, y2: ly + 12, stroke: gcpGrey, 'stroke-width': 1.15, 'stroke-dasharray': '4 3', opacity: '0.68' }),
      el('text', { x: 322, y: ly + 15.5, style: `font: 500 10.5px/1 ${fontStack}; fill: ${textSub};` }, 'Control & telemetry'),
      el('line', { x1: 438, y1: ly + 12, x2: 462, y2: ly + 12, stroke: gcpRed, 'stroke-width': 1.8, 'stroke-dasharray': '5 4' }),
      el('text', { x: 468, y: ly + 15.5, style: `font: 500 10.5px/1 ${fontStack}; fill: ${textSub};` }, 'Unscreened / gap'),
      el('text', { x: vw - 16, y: ly + 15.5, 'text-anchor': 'end', style: `font: 500 10.5px/1 ${fontStack}; fill: ${textSub};` }, 'A = Allowed · S = Screened · J = Judged'),
    );
    clone.append(leg);
  }

  for (const node of Array.from(clone.querySelectorAll('[style]'))) {
    const inline = node.getAttribute('style');
    if (inline && inline.includes('var(')) node.setAttribute('style', resolveCssVars(inline, tokens));
  }

  for (const node of Array.from(clone.querySelectorAll('[fill*="var("], [stroke*="var("]'))) {
    for (const attr of ['fill', 'stroke']) {
      const val = node.getAttribute(attr);
      if (val && val.includes('var(')) node.setAttribute(attr, resolveCssVars(val, tokens));
    }
  }

  const serialized = new XMLSerializer().serializeToString(clone);
  return { svg: `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`, width, height };
}

/**
 * Downloads the live Reference Architecture SVG.
 * @param {SVGSVGElement} svgEl
 * @param {string} [filename]
 */
export function downloadSvg(svgEl, filename = 'gemini-agent-blueprints-architecture.svg') {
  const { svg } = serializeArchitectureSvg(svgEl);
  saveBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
}

/** @type {Promise<void> | null} */
let pendingPng = null;

/**
 * Loads an SVG string into an HTMLImageElement via Blob URL with UTF-8 data URI fallback.
 * @param {string} svg
 * @param {number} width
 * @param {number} height
 * @returns {Promise<HTMLImageElement>}
 */
async function loadSvgImage(svg, width, height) {
  const tryLoad = (/** @type {string} */ src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.width = width;
      img.height = height;
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not render SVG to image'));
      img.src = src;
    });

  const blobUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await tryLoad(blobUrl);
    if (img.decode) {
      try {
        await img.decode();
      } catch {
        // `onload` already fired with valid image pixels; proceed cleanly.
      }
    }
    return img;
  } catch {
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const img = await tryLoad(dataUrl);
    if (img.decode) {
      try {
        await img.decode();
      } catch {
        // `onload` already fired with valid image pixels; proceed cleanly.
      }
    }
    return img;
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }
}

/**
 * Rasterizes the self-contained SVG to a 2x PNG via `<canvas>` and downloads it reliably in Light and Dark themes.
 * @param {SVGSVGElement} svgEl
 * @param {string} [filename]
 * @returns {Promise<void>}
 */
export async function downloadPng(svgEl, filename = 'gemini-agent-blueprints-architecture.png') {
  if (pendingPng) return pendingPng;
  pendingPng = (async () => {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((resolve) => window.setTimeout(resolve, 400))]);
    }
    const tokens = readThemeTokens();
    const { svg, width, height } = serializeArchitectureSvg(svgEl);
    const img = await loadSvgImage(svg, width, height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = tokens.get('--surface') || '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    /** @type {Blob} */
    const pngBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG encoding failed'));
      }, 'image/png');
    });
    saveBlob(pngBlob, filename);
  })();
  try {
    await pendingPng;
  } finally {
    pendingPng = null;
  }
}

/**
 * Downloads the Markdown Architecture Brief.
 * @param {string} markdown
 * @param {string} [filename]
 */
export function downloadBrief(markdown, filename = 'gemini-agent-blueprints-brief.md') {
  saveBlob(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), filename);
}
