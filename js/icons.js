// @ts-check
/**
 * Architecture icon lookup and neutral generic glyphs.
 *
 * Zero proprietary Google Cloud icon artwork lives in this file; official icons
 * load solely from `ICON_PACK` (`./icon-pack.js`) when an overlay is present.
 */

import { ICON_PACK } from './icon-pack.js';

/**
 * @typedef {import('./types.js').ComponentId} ComponentId
 * @typedef {import('./types.js').PillarId} PillarId
 * @typedef {import('./icon-pack.js').IconSource} IconSource
 * @typedef {import('./icon-pack.js').IconEntry} IconEntry
 * @typedef {import('./icon-pack.js').IconPack} IconPack
 * @typedef {import('./icon-pack.js').IconStyle} IconStyle
 * @typedef {IconEntry & { id: string }} ResolvedIcon
 */

const GENERIC_VIEWBOX = '0 0 20 20';

const GLYPH_ARROWS =
  '<path d="M 4.5 7 H 15 M 12.2 4.5 L 15 7 L 12.2 9.5" class="svg-glyph-stroke"/><path d="M 15.5 13 H 5 M 7.8 10.5 L 5 13 L 7.8 15.5" class="svg-glyph-stroke"/>';
const GLYPH_HEX =
  '<path d="M 10 3.2 L 15.8 6.5 V 13.5 L 10 16.8 L 4.2 13.5 V 6.5 Z" class="svg-glyph-stroke"/><circle cx="10" cy="10" r="2.3" class="svg-glyph-fill"/>';
const GLYPH_PEERS =
  '<circle cx="6.5" cy="10" r="2.4" class="svg-glyph-stroke"/><circle cx="13.5" cy="10" r="2.4" class="svg-glyph-stroke"/><path d="M 8.4 6.6 Q 10 4.5 11.6 6.6 M 11.6 13.4 Q 10 15.5 8.4 13.4" class="svg-glyph-stroke"/>';
const GLYPH_KEY =
  '<circle cx="7" cy="10" r="2.7" class="svg-glyph-stroke"/><path d="M 9.8 10 H 16.2 V 12.6 M 13.6 10 V 12" class="svg-glyph-stroke"/>';
const GLYPH_LOCK =
  '<rect x="5.5" y="9" width="9" height="7" rx="1.5" class="svg-glyph-stroke"/><path d="M 7.5 9 V 6.8 A 2.5 2.5 0 0 1 12.5 6.8 V 9" class="svg-glyph-stroke"/>';
const GLYPH_SHIELD =
  '<path d="M 10 3.3 L 15.5 5.4 V 10 C 15.5 13.4 13.1 15.7 10 16.9 C 6.9 15.7 4.5 13.4 4.5 10 V 5.4 Z" class="svg-glyph-stroke"/><path d="M 7.5 10.2 L 9.3 12 L 12.8 8.3" class="svg-glyph-stroke"/>';
const GLYPH_DB =
  '<ellipse cx="10" cy="6.2" rx="5.2" ry="2.2" class="svg-glyph-stroke"/><path d="M 4.8 6.2 V 13.8 C 4.8 15 7.1 16 10 16 C 12.9 16 15.2 15 15.2 13.8 V 6.2 M 4.8 10 C 4.8 11.2 7.1 12.2 10 12.2 C 12.9 12.2 15.2 11.2 15.2 10" class="svg-glyph-stroke"/>';
const GLYPH_SEARCH =
  '<circle cx="8.6" cy="8.6" r="4.1" class="svg-glyph-stroke"/><path d="M 11.7 11.7 L 15.8 15.8" class="svg-glyph-stroke"/><circle cx="14.5" cy="5.2" r="1.3" class="svg-glyph-fill"/>';
const GLYPH_CHIP =
  '<rect x="6.5" y="6.5" width="7" height="7" rx="1.5" class="svg-glyph-stroke"/><path d="M 10 3.5 V 6.5 M 10 13.5 V 16.5 M 3.5 10 H 6.5 M 13.5 10 H 16.5" class="svg-glyph-stroke"/>';
const GLYPH_GRID =
  '<rect x="4.5" y="4.5" width="4.5" height="4.5" rx="1" class="svg-glyph-stroke"/><rect x="11" y="4.5" width="4.5" height="4.5" rx="1" class="svg-glyph-stroke"/><rect x="4.5" y="11" width="4.5" height="4.5" rx="1" class="svg-glyph-stroke"/><rect x="11" y="11" width="4.5" height="4.5" rx="1" class="svg-glyph-fill"/>';
const GLYPH_PULSE =
  '<path d="M 3.5 11 H 6.4 L 8.5 5.4 L 11.4 14.6 L 13.4 9.5 H 16.5" class="svg-glyph-stroke"/>';
const GLYPH_PERSON =
  '<circle cx="10" cy="7.2" r="2.5" class="svg-glyph-stroke"/><path d="M 5.2 15.5 C 5.2 12.8 7.3 11.5 10 11.5 C 12.7 11.5 14.8 12.8 14.8 15.5" class="svg-glyph-stroke"/>';
const GLYPH_SPARK =
  '<path d="M 10 3.6 L 11.6 8.4 L 16.4 10 L 11.6 11.6 L 10 16.4 L 8.4 11.6 L 3.6 10 L 8.4 8.4 Z" class="svg-glyph-stroke"/>';
const GLYPH_GLOBE =
  '<circle cx="10" cy="10" r="5.5" class="svg-glyph-stroke"/><path d="M 4.5 10 H 15.5 M 10 4.5 C 11.8 7 11.8 13 10 15.5 C 8.2 13 8.2 7 10 4.5" class="svg-glyph-stroke"/>';
const GLYPH_DATA =
  '<rect x="4.5" y="5" width="11" height="3.5" rx="1" class="svg-glyph-stroke"/><rect x="4.5" y="11.5" width="11" height="3.5" rx="1" class="svg-glyph-stroke"/>';

/** @param {string} svg @returns {IconEntry} */
const genericEntry = (svg) => ({ viewBox: GENERIC_VIEWBOX, svg, source: 'generic' });

/**
 * Neutral generic icons keyed by every canonical icon ID (`public` default and 3P fallback).
 * @type {Readonly<Record<string, IconEntry>>}
 */
export const GENERIC_ICONS = Object.freeze({
  'apigee-edge': genericEntry(GLYPH_ARROWS),
  'apigee-api-hub': genericEntry(GLYPH_GRID),
  'cloud-run': genericEntry(GLYPH_HEX),
  'cloudrun-facade': genericEntry(GLYPH_HEX),
  gke: genericEntry(GLYPH_HEX),
  'gke-mcg': genericEntry(GLYPH_PEERS),
  'spanner-dr': genericEntry(GLYPH_DB),
  firestore: genericEntry(GLYPH_DB),
  'byo-vector': genericEntry(GLYPH_DB),
  'rag-engine': genericEntry(GLYPH_SEARCH),
  'memory-bank': genericEntry(GLYPH_DB),
  'model-vertex': genericEntry(GLYPH_SPARK),
  'model-gemini': genericEntry(GLYPH_SPARK),
  'eval-vertex': genericEntry(GLYPH_PULSE),
  'dest:data': genericEntry(GLYPH_DATA),
  'cloud-storage': genericEntry(GLYPH_DATA),
  'agent-runtime': genericEntry(GLYPH_HEX),
  'agent-registry': genericEntry(GLYPH_GRID),
  sessions: genericEntry(GLYPH_DB),
  'rag-agent-search': genericEntry(GLYPH_SEARCH),
  'sandbox-exec': genericEntry(GLYPH_CHIP),
  'gateway-in': genericEntry(GLYPH_ARROWS),
  'gateway-out': genericEntry(GLYPH_ARROWS),
  swp: genericEntry(GLYPH_SHIELD),
  'cloud-armor': genericEntry(GLYPH_SHIELD),
  'global-alb': genericEntry(GLYPH_ARROWS),
  identity: genericEntry(GLYPH_KEY),
  'identity-iam': genericEntry(GLYPH_KEY),
  'identity-wif': genericEntry(GLYPH_KEY),
  'auth-manager': genericEntry(GLYPH_KEY),
  'secret-manager': genericEntry(GLYPH_KEY),
  'kms-ekm': genericEntry(GLYPH_LOCK),
  'cloud-ekm': genericEntry(GLYPH_LOCK),
  'access-uap': genericEntry(GLYPH_SHIELD),
  'model-armor': genericEntry(GLYPH_SHIELD),
  'semantic-gov': genericEntry(GLYPH_SHIELD),
  'cloud-trace-log': genericEntry(GLYPH_PULSE),
  'cloud-logging': genericEntry(GLYPH_PULSE),
  'log-router-pubsub': genericEntry(GLYPH_ARROWS),
  resilience: genericEntry(GLYPH_PEERS),
  caller: genericEntry(GLYPH_PERSON),
  'idp-byo': genericEntry(GLYPH_KEY),
  'hashicorp-vault': genericEntry(GLYPH_KEY),
  'ekm-custody': genericEntry(GLYPH_LOCK),
  'external-siem': genericEntry(GLYPH_PULSE),
  'external-compute': genericEntry(GLYPH_HEX),
  'gateway-custom': genericEntry(GLYPH_ARROWS),
  'external-llm': genericEntry(GLYPH_SPARK),
  'external-vector': genericEntry(GLYPH_DB),
  'google-search': genericEntry(GLYPH_SEARCH),
  'eval-byo': genericEntry(GLYPH_PULSE),
  'tools-mcp': genericEntry(GLYPH_CHIP),
  'dest:a2a': genericEntry(GLYPH_PEERS),
  'dest:api': genericEntry(GLYPH_GLOBE),
});

/** IDs that represent third-party or customer-owned endpoints and always remain generic. */
export const ALWAYS_GENERIC_IDS = new Set([
  'caller',
  'idp-byo',
  'hashicorp-vault',
  'ekm-custody',
  'external-siem',
  'external-compute',
  'gateway-custom',
  'external-llm',
  'external-vector',
  'google-search',
  'eval-byo',
  'tools-mcp',
  'dest:a2a',
  'dest:api',
]);

/**
 * Resolves a component/pillar kind and optional product string to a canonical icon ID.
 * @param {ComponentId | PillarId | 'resilience' | 'ekm-custody' | 'dest' | string} kind
 * @param {string} [product]
 * @returns {string}
 */
export function iconIdFor(kind, product = '') {
  const p = product.trim().toLowerCase();
  switch (kind) {
    case 'caller':
      return 'caller';
    case 'idp-byo':
      return 'idp-byo';
    case 'cloud-armor':
      return 'cloud-armor';
    case 'global-alb':
      return 'global-alb';
    case 'gke-mcg':
      return 'gke-mcg';
    case 'cloudrun-facade':
      return 'cloudrun-facade';
    case 'apigee-edge':
      return 'apigee-edge';
    case 'gateway-in':
      if (p.includes('apigee')) return 'apigee-edge';
      if (p.includes('custom')) return 'gateway-custom';
      if (p.includes('alb') || p.includes('load balanc')) return 'global-alb';
      return 'gateway-in';
    case 'gateway-out':
      if (p.includes('apigee')) return 'apigee-edge';
      if (p.includes('custom')) return 'gateway-custom';
      if (p.includes('secure web proxy') || p.includes('swp')) return 'swp';
      return 'gateway-out';
    case 'gateway':
      return p.includes('apigee') ? 'apigee-edge' : 'gateway-in';
    case 'access-uap':
      return 'access-uap';
    case 'model-armor':
    case 'guardrails':
      return 'model-armor';
    case 'semantic-gov':
      return 'semantic-gov';
    case 'compute':
    case 'deploy':
      if (p.includes('external')) return 'external-compute';
      if (p.includes('cloud run')) return 'cloud-run';
      if (p.includes('gke') || p.includes('kubernetes')) return 'gke';
      return 'agent-runtime';
    case 'identity':
      if (p.includes('wif') || p.includes('workload identity')) return 'identity-wif';
      if (p.includes('service account') || p.includes('iam sa') || p === 'iam') return 'identity-iam';
      return 'identity';
    case 'auth-manager':
      return 'auth-manager';
    case 'secret-manager':
    case 'secrets':
      return 'secret-manager';
    case 'hashicorp-vault':
      return 'hashicorp-vault';
    case 'kms-ekm':
      if (/fortanix|futurex|thales|custody/.test(p)) return 'ekm-custody';
      if (p.includes('ekm') || p.includes('external key')) return 'cloud-ekm';
      return 'kms-ekm';
    case 'ekm-custody':
      return 'ekm-custody';
    case 'sessions':
    case 'memory':
      return 'sessions';
    case 'memory-bank':
      return 'memory-bank';
    case 'spanner-dr':
      if (p.includes('spanner')) return 'spanner-dr';
      if (p.includes('firestore')) return 'firestore';
      return 'spanner-dr';
    case 'rag-grounding':
      if (/external vector|pinecone|weaviate|qdrant|atlas/.test(p)) return 'external-vector';
      if (p.includes('google search') || p.includes('web search')) return 'google-search';
      if (p.includes('rag engine')) return 'rag-engine';
      if (p.includes('alloydb') || p.includes('byo vector')) return 'byo-vector';
      if (p.includes('spanner')) return 'spanner-dr';
      return 'rag-agent-search';
    case 'sandbox-exec':
      return 'sandbox-exec';
    case 'catalog':
      return p.includes('apigee') || p.includes('api hub') ? 'apigee-api-hub' : 'agent-registry';
    case 'model-endpoint':
    case 'model':
      if (/external llm|external api|claude|openai|anthropic/.test(p)) return 'external-llm';
      if (p.includes('model garden')) return 'model-vertex';
      return 'model-gemini';
    case 'eval-engine':
    case 'eval':
      return /deepeval|\(byo\)|offline byo/.test(p) ? 'eval-byo' : 'eval-vertex';
    case 'cloud-trace-log':
      if (p.includes('trace')) return 'cloud-trace-log';
      if (p.includes('log')) return 'cloud-logging';
      return 'cloud-trace-log';
    case 'log-router-pubsub':
      return 'log-router-pubsub';
    case 'external-siem':
      return 'external-siem';
    case 'tools-mcp':
    case 'tools':
      return 'tools-mcp';
    case 'dest:a2a':
      return 'dest:a2a';
    case 'dest:api':
      return 'dest:api';
    case 'dest:data':
    case 'dest':
      if ((p.includes('cloud storage') || p.includes('gcs')) && !p.includes('bq') && !p.includes('bigquery')) {
        return 'cloud-storage';
      }
      return 'dest:data';
    case 'resilience':
      return 'resilience';
    default:
      return kind in GENERIC_ICONS ? kind : 'dest:data';
  }
}

/**
 * Merges an optional overlay pack onto the neutral generic baseline, keeping
 * third-party and customer-side nodes generic even if an overlay includes them.
 * @param {IconPack | null | undefined} pack
 * @returns {Readonly<Record<string, IconEntry>>}
 */
export function buildIconMap(pack) {
  if (!pack) return GENERIC_ICONS;
  /** @type {Record<string, IconEntry>} */
  const merged = { ...GENERIC_ICONS };
  for (const [id, entry] of Object.entries(pack)) {
    if (ALWAYS_GENERIC_IDS.has(id)) continue;
    if (entry && typeof entry.viewBox === 'string' && typeof entry.svg === 'string' && entry.svg.trim()) {
      merged[id] = entry;
    }
  }
  return Object.freeze(merged);
}

/**
 * Canonical icon lookup table for the active build (`ICON_PACK` overlay + `GENERIC_ICONS`).
 * @type {Readonly<Record<string, IconEntry>>}
 */
export const ICONS = buildIconMap(ICON_PACK);

/**
 * Resolves a component/pillar kind and optional product string to the active icon entry.
 * Always returns a valid entry (`gcp-official` | `gcp-category` | `generic`).
 *
 * @param {ComponentId | PillarId | 'resilience' | 'ekm-custody' | 'dest' | string} kind
 * @param {string} [product]
 * @param {IconPack | null} [pack]
 * @returns {ResolvedIcon}
 */
export function resolveIcon(kind, product = '', pack = ICON_PACK) {
  const id = iconIdFor(kind, product);
  if (pack && !ALWAYS_GENERIC_IDS.has(id)) {
    const custom = pack[id];
    if (custom && typeof custom.viewBox === 'string' && typeof custom.svg === 'string' && custom.svg.trim()) {
      return { id, ...custom };
    }
  }
  const base = GENERIC_ICONS[id] ?? GENERIC_ICONS['dest:data'];
  return {
    id,
    viewBox: base ? base.viewBox : GENERIC_VIEWBOX,
    svg: base ? base.svg : GLYPH_DATA,
    source: base ? base.source : 'generic',
  };
}

/**
 * Serializes an icon entry as a standalone `<svg>` document string (suitable for
 * draw.io inline data-URI images and unit checks). Resolves `.svg-glyph-stroke` and
 * `.svg-glyph-fill` CSS classes on generic glyphs to explicit attributes.
 *
 * @param {IconEntry} entry
 * @param {{ size?: number, color?: string }} [opts]
 * @returns {string}
 */
export function iconSvgString(entry, opts = {}) {
  const size = opts.size ?? 24;
  const color = opts.color ?? '#1a73e8';
  const body = entry.svg
    .replace(/class="svg-glyph-stroke"/g, `fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`)
    .replace(/class="svg-glyph-fill"/g, `fill="${color}"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${entry.viewBox}">${body}</svg>`;
}
