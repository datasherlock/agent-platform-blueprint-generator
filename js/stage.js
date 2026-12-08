// @ts-check
/**
 * The picture: one request on its way through each control service, laid out with CSS grid.
 * Every box is a button. Its shape and words say whether it is in the plan; a click explains it.
 * "Follow a request" walks the hops in order and shows where nothing checks.
 */
import { h, icon, reconcile, reducedMotion, setIcon, setText } from './dom.js';
import { flash } from './flash.js';
import {
  CALLER_WORDS,
  COVER_NAMES,
  DEST_NODES,
  FRAMEWORK_SHORT,
  MARK_WORDS,
  NODE_NAMES,
  STAGE_WORDS,
  STATUS_WORDS,
  hostShort,
  nodesOf,
  partOf,
} from './names.js';

/**
 * @typedef {import('./types.js').Actions} Actions
 * @typedef {import('./types.js').Check} Check
 * @typedef {import('./types.js').Decision} Decision
 * @typedef {import('./types.js').Destination} Destination
 * @typedef {import('./types.js').Hop} Hop
 * @typedef {import('./types.js').Mark} Mark
 * @typedef {import('./types.js').Model} Model
 * @typedef {import('./types.js').NodeId} NodeId
 * @typedef {import('./types.js').PartId} PartId
 * @typedef {import('./types.js').Plan} Plan
 * @typedef {import('./types.js').Status} Status
 * @typedef {import('./types.js').View} View
 * @typedef {View & { highlight: (node: NodeId | null) => void, flash: (parts: PartId[]) => void }} StageView
 * @typedef {{ el: HTMLButtonElement, mark: HTMLElement, name: HTMLElement, sub: HTMLElement }} NodeView
 */

const PLAY_MS = 2500;

/** The colour family of each node. */
/** @type {Partial<Record<NodeId, string>>} */
const TONES = {
  identity: 'tone-identity',
  auth: 'tone-auth',
  gatewayIn: 'tone-door',
  gatewayOut: 'tone-door',
  armorIn: 'tone-armor',
  armorOut: 'tone-armor',
  access: 'tone-access',
  registry: 'tone-registry',
  governance: 'tone-governance',
  telemetry: 'tone-telemetry',
  agent: 'tone-agent',
  caller: 'tone-dest',
};

/** @type {Record<Status, string>} */
const STATUS_CLASS = {
  needed: 'is-needed',
  optional: 'is-optional',
  notNeeded: 'is-not-needed',
  unavailable: 'is-unavailable',
};
/** @type {Record<Status, string>} */
const MARK_CLASS = {
  needed: 'mark-needed',
  optional: 'mark-optional',
  notNeeded: 'mark-not-needed',
  unavailable: 'mark-unavailable',
};
const ALL_STATUS_CLASSES = Object.values(STATUS_CLASS);
const ALL_MARK_CLASSES = Object.values(MARK_CLASS);

/** Which side of each connector a node is on: 0 caller, 1 front door, 2 agent, 3 exit door, 4 destinations. */
/**
 * @param {NodeId} node
 * @returns {number}
 */
function columnOf(node) {
  if (node === 'caller') return 0;
  if (node === 'gatewayIn' || node === 'armorIn') return 1;
  if (node === 'agent' || node === 'identity' || node === 'auth') return 2;
  if (node === 'telemetry') return -1;
  if (node.startsWith('dest:')) return 4;
  return 3;
}

/** @param {string} text */
function firstSentence(text) {
  const end = text.search(/[.!?](\s|$)/);
  return end === -1 ? text : text.slice(0, end + 1);
}

/** "Agent Gateway (Client-to-Agent)" reads "Agent Gateway" inside a small box; the full name stays in the label. */
/** @param {string} product */
function shortProduct(product) {
  return product.replace(/\s*\(.*\)$/, '');
}

/**
 * The few words on a node that is not simply in the plan (SPEC 7.2).
 * @param {Decision} decision
 * @param {Status} status
 * @param {Plan} plan
 */
function tagFor(decision, status, plan) {
  if (status === 'needed') {
    if (decision.have) return 'set up';
    const stage = decision.availability.stage;
    return stage === 'preview' ? 'Preview' : stage === 'limited' ? 'Limited Preview' : '';
  }
  if (status === 'optional') return STATUS_WORDS.optional;
  if (status === 'notNeeded') return STATUS_WORDS.notNeeded;
  const blocked = decision.availability.blocked;
  if (blocked === 'host') return plan.inputs.host === 'other' ? 'not on this host' : `not on ${hostShort(plan.inputs.host)}`;
  if (blocked === 'region') return `not in ${plan.inputs.region}`;
  if (blocked === 'framework') return 'ADK only';
  if (blocked === 'gaOnly') return 'Preview, ruled out';
  return STATUS_WORDS.unavailable;
}

/**
 * @param {Actions} actions
 * @returns {StageView}
 */
export function createStage(actions) {
  /** @type {Model | null} */
  let model = null;
  /** @type {Map<NodeId, HTMLButtonElement>} */
  const nodeEls = new Map();
  /** @type {NodeId | null} */
  let hovered = null;

  /**
   * @param {NodeId} id
   * @param {string} [extra]
   * @returns {NodeView}
   */
  const makeNode = (id, extra = '') => {
    const mark = h('span', { class: 'mark', 'aria-hidden': 'true' });
    const name = h('span', { class: 'node-name' });
    const sub = h('span', { class: 'node-sub' });
    const el = h(
      'button',
      {
        type: 'button',
        class: `node ${TONES[id] ?? 'tone-dest'} ${extra}`.trim(),
        'aria-pressed': 'false',
        dataset: { node: id },
        onclick: (/** @type {MouseEvent} */ event) => {
          event.stopPropagation();
          actions.select(model?.ui.selected === id ? null : id);
        },
        onpointerenter: () => actions.highlight(id),
        onpointerleave: () => actions.highlight(null),
        onfocus: () => actions.highlight(id),
        onblur: () => actions.highlight(null),
      },
      mark,
      h('span', { class: 'node-text' }, name, sub),
    );
    nodeEls.set(id, el);
    return { el, mark, name, sub };
  };

  // ----- the nodes -----
  const caller = makeNode('caller', 'node-caller is-plain');
  caller.mark.remove();
  const gatewayIn = makeNode('gatewayIn', 'node-head');
  const armorIn = makeNode('armorIn');
  const agent = makeNode('agent', 'node-head is-plain');
  agent.mark.remove();
  const identity = makeNode('identity');
  const auth = makeNode('auth');
  const gatewayOut = makeNode('gatewayOut', 'node-head');
  const access = makeNode('access');
  const registry = makeNode('registry');
  const armorOut = makeNode('armorOut');
  const governance = makeNode('governance');
  const telemetry = makeNode('telemetry', 'node-rail');
  const railTicks = h('span', { class: 'rail-ticks' });
  telemetry.el.append(railTicks);

  /** @type {[NodeId, NodeView][]} */
  const partNodes = [
    ['gatewayIn', gatewayIn],
    ['armorIn', armorIn],
    ['identity', identity],
    ['auth', auth],
    ['gatewayOut', gatewayOut],
    ['access', access],
    ['registry', registry],
    ['armorOut', armorOut],
    ['governance', governance],
    ['telemetry', telemetry],
  ];

  const boxIn = h('div', { class: 'box' }, gatewayIn.el, armorIn.el);
  const boxAgent = h('div', { class: 'box' }, agent.el, identity.el, auth.el);
  const boxOut = h('div', { class: 'box' }, gatewayOut.el, access.el, registry.el, armorOut.el, governance.el);

  /** @param {number} n */
  const connector = (n) => {
    const note = h('span', { class: 'conn-note', text: 'no check' });
    const el = h('div', { class: `conn conn-${n}`, 'aria-hidden': 'true' }, note);
    return el;
  };
  const conns = [connector(1), connector(2), connector(3), connector(4)];

  const destHeads = h(
    'div',
    { class: 'dest-heads', 'aria-hidden': 'true' },
    h('span', { text: 'It reaches' }),
    h('span', { text: COVER_NAMES.allowed.head, title: 'Allowed by an access rule at the exit door' }),
    h('span', { text: COVER_NAMES.screened.head, title: 'Read by content screening at the exit door' }),
    h('span', { text: COVER_NAMES.judged.head, title: 'Judged by action rules before it happens' }),
  );
  const destList = h('div', { class: 'col col-dest' }, destHeads);

  const frameLabel = h('span', { class: 'pic-frame-label' });
  const outsideLabel = h('span', { class: 'pic-outside-label', text: 'outside Google Cloud' });
  const picture = h(
    'div',
    {
      class: 'picture',
      role: 'group',
      'aria-label': 'The path of one request. Every box is a button that explains itself.',
    },
    h('div', { class: 'pic-frame', 'aria-hidden': 'true' }),
    h('div', { class: 'pic-frame pic-frame-2', 'aria-hidden': 'true' }),
    frameLabel,
    outsideLabel,
    h('div', { class: 'col col-caller' }, caller.el),
    conns[0] ?? null,
    h('div', { class: 'col col-in' }, boxIn),
    conns[1] ?? null,
    h('div', { class: 'col col-agent' }, boxAgent),
    conns[2] ?? null,
    h('div', { class: 'col col-out' }, boxOut),
    conns[3] ?? null,
    destList,
    telemetry.el,
  );

  // ----- legend and walk-through controls -----
  const legend = h(
    'div',
    { class: 'legend', role: 'group', 'aria-label': 'What the marks mean' },
    .../** @type {Status[]} */ (['needed', 'optional', 'notNeeded', 'unavailable']).map((status) =>
      h(
        'span',
        { class: 'legend-item' },
        h('span', { class: `mark ${MARK_CLASS[status]}`, 'aria-hidden': 'true' }),
        h('span', { text: STATUS_WORDS[status] }),
      ),
    ),
  );

  let timer = 0;
  let playing = false;
  const stopPlay = () => {
    window.clearInterval(timer);
    timer = 0;
    playing = false;
    setIcon(playIcon, 'play');
    play.setAttribute('aria-label', 'Play: move on every 2.5 seconds');
    play.title = 'Play: move on every 2.5 seconds';
    play.setAttribute('aria-pressed', 'false');
  };
  /** @param {number} delta */
  const move = (delta) => {
    if (!model || model.ui.hop === null) return;
    const last = model.now.plan.flow.length - 1;
    const next = Math.max(0, Math.min(last, model.ui.hop + delta));
    if (next === last) stopPlay();
    if (next !== model.ui.hop) actions.setUi({ hop: next });
  };
  const start = h(
    'button',
    {
      type: 'button',
      class: 'btn-tonal walk-start',
      title: 'Walk through one request, check by check',
      onclick: () => {
        actions.setUi({ hop: 0, pane: 'picture' });
        forward.focus();
      },
    },
    icon('route'),
    h('span', { text: 'Follow a request' }),
  );
  const back = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Back one step', title: 'Back (←)', onclick: () => move(-1) }, icon('back'));
  const forward = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Next step', title: 'Next (→)', onclick: () => move(1) }, icon('next'));
  const count = h('span', { class: 'walk-count', 'aria-live': 'off' });
  const playIcon = icon('play');
  const play = h(
    'button',
    {
      type: 'button',
      class: 'icon-button walk-play',
      'aria-pressed': 'false',
      onclick: () => {
        if (playing) {
          stopPlay();
          return;
        }
        playing = true;
        setIcon(playIcon, 'pause');
        play.setAttribute('aria-label', 'Pause');
        play.title = 'Pause';
        play.setAttribute('aria-pressed', 'true');
        timer = window.setInterval(() => move(1), PLAY_MS);
      },
    },
    playIcon,
  );
  const done = h(
    'button',
    {
      type: 'button',
      class: 'btn-text walk-done',
      title: 'Stop following the request',
      onclick: () => {
        stopPlay();
        actions.setUi({ hop: null });
        start.focus();
      },
    },
    h('span', { text: 'Done' }),
  );
  const walking = h('div', { class: 'walk-steps', style: 'display: contents', hidden: true }, back, count, forward, play, done);
  const walk = h(
    'div',
    {
      class: 'walk',
      role: 'group',
      'aria-label': 'Follow a request',
      onkeydown: (/** @type {KeyboardEvent} */ event) => {
        if (!model || model.ui.hop === null) return;
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          move(1);
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          move(-1);
        }
      },
    },
    start,
    walking,
  );
  stopPlay();

  // ----- caption -----
  const captionGap = h('span', { class: 'caption-gap', text: 'Gap. ' });
  const captionTitle = h('span', { class: 'caption-title' });
  const captionText = h('span', { class: 'caption-text' });
  const captionSource = h('button', {
    type: 'button',
    class: 'source',
    text: 'Source',
    onclick: () => {
      const hop = currentHop();
      if (hop) actions.showSources(captionSource, hop.sources);
    },
  });
  const caption = h(
    'p',
    { class: 'caption is-hint', 'aria-live': 'polite' },
    h('span', null, captionGap, captionTitle, ' ', captionText, ' ', captionSource),
  );

  /** @returns {Hop | null} */
  const currentHop = () => {
    if (!model || model.ui.hop === null) return null;
    const flow = model.now.plan.flow;
    return flow[Math.min(model.ui.hop, flow.length - 1)] ?? null;
  };

  const el = h(
    'div',
    {
      class: 'stage',
      onclick: (/** @type {MouseEvent} */ event) => {
        // A click on the background, not on a control, clears the selection.
        if (event.target instanceof Element && event.target.closest('button, a')) return;
        if (model?.ui.selected) actions.select(null);
      },
    },
    h('header', { class: 'stage-head' }, legend, walk),
    picture,
    caption,
  );

  /**
   * One node that stands for a part.
   * @param {NodeView} view
   * @param {NodeId} id
   * @param {Plan} plan
   * @param {Check[]} checks
   */
  const paintPart = (view, id, plan, checks) => {
    const part = partOf(id);
    if (!part) return;
    const decision = plan.decisions[part];
    const names = NODE_NAMES[id];
    /** @type {Status} */
    let status = decision.status;
    let tag = tagFor(decision, status, plan);
    // Screening is drawn at both doors. Each drawing shows whether screening is attached to that door.
    if (id === 'armorIn' || id === 'armorOut') {
      const here = id === 'armorIn' ? plan.armorOn.in : plan.armorOn.out;
      if (decision.included && !here) {
        status = 'notNeeded';
        tag = 'not at this door';
      }
    }
    view.el.classList.remove(...ALL_STATUS_CLASSES);
    view.el.classList.add(STATUS_CLASS[status]);
    view.el.classList.toggle('is-have', decision.have && status === 'needed');
    view.mark.classList.remove(...ALL_MARK_CLASSES);
    view.mark.classList.add(MARK_CLASS[status]);
    setText(view.name, names.plain);
    const product = names.product ?? '';
    if (id === 'telemetry') {
      setText(view.sub, [tag, product, 'traces, logs, measurements'].filter(Boolean).join(' · '));
    } else {
      view.sub.replaceChildren(
        ...(tag ? [h('span', { class: 'node-tag', text: tag }), ' · '] : []),
        shortProduct(product),
      );
    }

    const mine = checks.filter((check) => check.part === part && check.level !== 'info');
    view.el.classList.toggle('has-problem', mine.length > 0);
    view.el.classList.toggle('is-error', mine.some((check) => check.level === 'error'));
    const words = status === decision.status ? STATUS_WORDS[status] : `${STATUS_WORDS[decision.status]}, ${tag}`;
    const stage = status === 'needed' ? `, ${STAGE_WORDS[decision.availability.stage]}` : '';
    const concerns = mine.map((check) => ` ${check.level === 'error' ? 'Problem' : 'Warning'}: ${check.title}.`).join('');
    const label = `${names.plain} (${product}): ${words}${decision.have ? ', already set up' : ''}${stage}. ${firstSentence(decision.why)}${concerns}`;
    view.el.setAttribute('aria-label', label);
    view.el.title = `${words}${tag && tag !== words && status === decision.status ? ` (${tag})` : ''}. ${firstSentence(decision.why)}`;
  };

  /**
   * @param {Destination} destination
   * @returns {HTMLElement}
   */
  const createDest = (destination) => {
    const id = DEST_NODES[destination.kind];
    const name = h('span', { class: 'node-name' });
    /** @param {string} key */
    const cover = (key) => h('span', { class: 'cover', dataset: { cover: key } }, h('span', { class: 'cover-mark' }));
    const el = h(
      'button',
      {
        type: 'button',
        class: 'node node-dest tone-dest',
        'aria-pressed': 'false',
        dataset: { node: id },
        onclick: (/** @type {MouseEvent} */ event) => {
          event.stopPropagation();
          actions.select(model?.ui.selected === id ? null : id);
        },
        onpointerenter: () => actions.highlight(id),
        onpointerleave: () => actions.highlight(null),
        onfocus: () => actions.highlight(id),
        onblur: () => actions.highlight(null),
      },
      name,
      cover('allowed'),
      cover('screened'),
      cover('judged'),
    );
    return el;
  };

  /**
   * @param {HTMLElement} el
   * @param {Destination} destination
   */
  const paintDest = (el, destination) => {
    const id = DEST_NODES[destination.kind];
    nodeEls.set(id, /** @type {HTMLButtonElement} */ (el));
    const name = el.querySelector('.node-name');
    if (name) setText(name, destination.label);
    el.classList.toggle('is-blocked', destination.kind === 'blocked');
    /** @type {string[]} */
    const spoken = [];
    for (const key of /** @type {const} */ (['allowed', 'screened', 'judged'])) {
      const cover = destination.covers[key];
      const cell = el.querySelector(`[data-cover="${key}"]`);
      const mark = cell?.firstElementChild;
      if (!(cell instanceof HTMLElement) || !mark) continue;
      mark.className = `cover-mark cover-${cover.mark}`;
      cell.title = `${COVER_NAMES[key].head}: ${MARK_WORDS[cover.mark]}. ${cover.text}`.trim();
      cell.style.visibility = destination.kind === 'blocked' ? 'hidden' : '';
      if (cover.mark !== 'na') spoken.push(`${COVER_NAMES[key].head}: ${MARK_WORDS[cover.mark]}`);
    }
    el.setAttribute('aria-label', `${destination.label}. ${spoken.length ? `${spoken.join(', ')}.` : ''}`.trim());
  };

  /** Lights what the walk-through or a hover points at. */
  const paintEmphasis = () => {
    if (!model) return;
    const hop = currentHop();
    const lit = new Set(hop ? hop.nodes : hovered ? [hovered] : []);
    const gap = Boolean(hop && !hop.active);
    for (const [id, node] of nodeEls) {
      if (!node.isConnected) continue;
      const on = lit.has(id);
      node.classList.toggle('is-lit', on);
      node.classList.toggle('is-gap', on && gap);
    }
    picture.classList.toggle('is-walking', hop !== null);
    const columns = new Set(hop ? hop.nodes.map(columnOf) : []);
    conns.forEach((conn, index) => {
      conn.classList.toggle('is-lit', columns.has(index) && columns.has(index + 1));
    });
  };

  return {
    el,
    highlight(node) {
      hovered = node;
      paintEmphasis();
    },
    flash(parts) {
      for (const part of parts) {
        for (const id of nodesOf(part)) flash(nodeEls.get(id));
      }
    },
    update(next) {
      model = next;
      const { plan, checks } = next.now;
      const { inputs, decisions } = plan;

      picture.dataset.host = inputs.host;
      setText(frameLabel, `Your project: ${inputs.project} · ${inputs.region}`);

      setText(caller.name, NODE_NAMES.caller.plain);
      setText(caller.sub, CALLER_WORDS[inputs.callers].node);
      caller.el.setAttribute('aria-label', `${NODE_NAMES.caller.plain}: ${CALLER_WORDS[inputs.callers].node}.`);
      setText(agent.name, NODE_NAMES.agent.plain);
      const agentSub = `${FRAMEWORK_SHORT[inputs.framework]} · ${hostShort(inputs.host)}`;
      setText(agent.sub, agentSub);
      agent.el.title = agentSub;
      agent.el.setAttribute('aria-label', `${NODE_NAMES.agent.plain}: ${agentSub}.`);

      for (const [id, view] of partNodes) paintPart(view, id, plan, checks);
      boxIn.classList.toggle('is-off', !decisions.gatewayIn.included);
      boxOut.classList.toggle('is-off', !decisions.gatewayOut.included);
      conns[0]?.classList.toggle('is-open', !decisions.gatewayIn.included);
      conns[2]?.classList.toggle('is-open', !decisions.gatewayOut.included);

      // The doors report the traffic they see; the agent sends its own traces and logs.
      const from = decisions.telemetry.included
        ? [
            decisions.gatewayIn.included ? 'front door' : '',
            'agent',
            decisions.gatewayOut.included ? 'exit door' : '',
          ].filter(Boolean)
        : [];
      const ticksKey = from.join('|');
      if (railTicks.dataset.key !== ticksKey) {
        railTicks.dataset.key = ticksKey;
        railTicks.replaceChildren(...from.map((name) => h('span', { class: 'rail-tick', text: name })));
      }

      // Destinations. The head row stays first; rows are reused by kind.
      for (const kind of /** @type {(keyof typeof DEST_NODES)[]} */ (Object.keys(DEST_NODES))) {
        if (!plan.destinations.some((destination) => destination.kind === kind)) nodeEls.delete(DEST_NODES[kind]);
      }
      destHeads.dataset.key = 'heads';
      reconcile(
        destList,
        /** @type {(Destination | null)[]} */ ([null, ...plan.destinations]),
        (item) => (item ? item.kind : 'heads'),
        (item) => (item ? createDest(item) : destHeads),
        (node, item) => {
          if (item) paintDest(node, item);
        },
      );

      // Selection.
      for (const [id, node] of nodeEls) {
        const selected = next.ui.selected === id;
        node.classList.toggle('is-selected', selected);
        node.setAttribute('aria-pressed', String(selected));
      }

      // Walk-through.
      const hop = currentHop();
      const flow = plan.flow;
      start.hidden = hop !== null;
      walking.hidden = hop === null;
      play.hidden = reducedMotion();
      if (hop === null && playing) stopPlay();
      if (hop && next.ui.hop !== null) {
        const index = Math.min(next.ui.hop, flow.length - 1);
        setText(count, `${index + 1} of ${flow.length}`);
        back.disabled = index === 0;
        forward.disabled = index === flow.length - 1;
        caption.classList.remove('is-hint');
        caption.classList.toggle('is-gap', !hop.active);
        captionGap.hidden = hop.active;
        setText(captionTitle, `${hop.title}.`);
        setText(captionText, hop.text);
        captionSource.hidden = hop.sources.length === 0;
      } else {
        caption.classList.add('is-hint');
        caption.classList.remove('is-gap');
        captionGap.hidden = true;
        setText(captionTitle, '');
        setText(captionText, 'Click any box to see why it is in the plan or not. Follow a request walks through every check in order.');
        captionSource.hidden = true;
      }
      paintEmphasis();
    },
  };
}
