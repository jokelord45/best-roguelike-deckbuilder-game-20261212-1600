// DOM rendering for every screen: title, map, battle (deck, hand, energy,
// enemy intents), card rewards, rest, shop, mystery event and the run's end.
// Render functions return HTML strings; main.js owns state and clicks.

import { CARDS } from './cards.js';
import { intentLabel } from './enemies.js';
import { ROOM_ICONS, ROOM_NAMES, reachableIds } from './map.js';
import { isPlayable } from './battle.js';

export const RELICS = {
  ember_core: { name: 'Ember Core', art: '🔶', text: 'Start each battle with +1 Strength.' },
  stone_heart: { name: 'Stone Heart', art: '🪨', text: 'Gain 4 Block at the start of each turn.' },
  gilded_pouch: { name: 'Gilded Pouch', art: '👛', text: 'Earn 40% more gold from battles.' },
  phoenix_down: { name: 'Phoenix Down', art: '🪶', text: 'Heal 6 HP after every battle.' },
};

export function cardHtml(id, extraClass = '', dataAttrs = '') {
  const card = CARDS[id];
  return `<div class="card ${card.kind} ${card.rarity} ${extraClass}" ${dataAttrs}>
    <div class="cost">${card.cost}</div>
    <div class="card-name">${card.name}</div>
    <div class="card-art">${card.art}</div>
    <div class="card-type">${card.kind}</div>
    <div class="card-text">${card.text}</div>
    <div class="rarity">${card.rarity}</div>
  </div>`;
}

export function topStatsHtml(run) {
  if (!run) return '<span>Climb the ashen tower. Draft your deck. Slay the Tyrant.</span>';
  const relics = run.relics.map((id) => `<span title="${RELICS[id].name}: ${RELICS[id].text}">${RELICS[id].art}</span>`).join(' ');
  return `<span class="stat-hp">❤️ <b>${run.hp}/${run.maxHp}</b></span>
    <span class="stat-gold">🪙 <b>${run.gold}</b> gold</span>
    <span class="stat-floor">🗼 Floor <b>${run.floor + 1}</b></span>
    <span>🃏 Deck <b>${run.deck.length}</b> cards</span>
    <span>${relics}</span>`;
}

export function titleHtml() {
  return `<div class="panel-wrap">
    <div class="game-title">ASHEN SIGILS</div>
    <div class="tagline">A roguelike deckbuilder. Climb a branching map of battles, elites,
      rests and shops; draft a card after every victory; read each enemy's intent and spend
      your 3 energy wisely. At the top waits <b>The Ashen Tyrant</b> 👹 — one run, one deck, no second chances.</div>
    <button class="big-btn" data-action="start-run">▶ &nbsp;BEGIN THE CLIMB</button>
    <div class="panel-sub">🃏 Draft cards &nbsp;·&nbsp; ⚡ 3 energy a turn &nbsp;·&nbsp; ⚔️ Enemy intents shown &nbsp;·&nbsp; 🗺️ Branching map &nbsp;·&nbsp; 💀 Elites guard relics</div>
  </div>`;
}

export function mapHtml(run) {
  const reachable = new Set(reachableIds(run.map, run.currentNodeId));
  const byId = new Map(run.map.nodes.map((n) => [n.id, n]));
  const lines = [];
  for (const node of run.map.nodes) {
    for (const nextId of node.next) {
      const up = byId.get(nextId);
      const live = reachable.has(nextId) && (run.currentNodeId === node.id || run.currentNodeId === null);
      lines.push(`<line x1="${node.x}" y1="${node.y}" x2="${up.x}" y2="${up.y}"
        stroke="${live ? '#39d0c4' : 'rgba(184,168,136,.4)'}" stroke-width="${live ? 0.7 : 0.45}"
        stroke-dasharray="1.6 1.2" vector-effect="non-scaling-stroke"/>`);
    }
  }
  const nodes = run.map.nodes.map((node) => {
    const state = node.id === run.currentNodeId ? 'current'
      : reachable.has(node.id) ? 'reachable'
      : run.visited.has(node.id) ? 'done' : '';
    const click = state === 'reachable' ? `data-action="enter-node" data-node="${node.id}"` : '';
    return `<div class="map-node ${node.kind === 'boss' ? 'boss' : ''} ${state}"
      style="left:${node.x}%;top:${node.y}%" title="${ROOM_NAMES[node.kind]}" ${click}>${ROOM_ICONS[node.kind]}</div>`;
  }).join('');
  const legend = Object.keys(ROOM_ICONS)
    .map((kind) => `<span>${ROOM_ICONS[kind]} ${ROOM_NAMES[kind]}</span>`).join('');
  return `<div class="map-wrap">
    <div class="map-title">🗺️ CHOOSE YOUR PATH</div>
    <div class="map-sub">Floor ${run.floor + 1} of the ashen tower — glowing rooms are within reach. Elites 💀 guard relics; rests 🔥 heal.</div>
    <div class="map-board"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join('')}</svg>${nodes}</div>
    <div class="map-legend">${legend}</div>
  </div>`;
}

function badgesHtml(fighter, isHero, battle) {
  const badges = [];
  const block = isHero ? battle.block : fighter.block;
  if (block > 0) badges.push(`<span class="badge block">🛡️ Block ${block}</span>`);
  const strength = isHero ? battle.strength : fighter.strength;
  if (strength > 0) badges.push(`<span class="badge str">💢 Strength ${strength}</span>`);
  if (!isHero && fighter.burn > 0) badges.push(`<span class="badge burn">🔥 Burn ${fighter.burn}</span>`);
  const weak = isHero ? battle.weak : fighter.weak;
  if (weak > 0) badges.push(`<span class="badge weak">🌀 Weak ${weak}</span>`);
  if (!isHero && fighter.vulnerable > 0) badges.push(`<span class="badge vuln">👁️ Vulnerable ${fighter.vulnerable}</span>`);
  return `<div class="badges">${badges.join('')}</div>`;
}

function floatersHtml(battle, target) {
  return battle.events
    .filter((e) => e.target === target)
    .map((e) => `<div class="float-num ${e.cls}">${e.text}</div>`).join('');
}

export function battleHtml(run, battle, selected) {
  const hero = `<div class="fighter hero" id="hero-fighter">
      ${floatersHtml(battle, 'hero')}
      <div class="sprite">🧝</div>
      <div class="name">Sigil Keeper</div>
      <div class="hpbar"><div class="fill" style="width:${(100 * run.hp) / run.maxHp}%"></div>
        <div class="hptext">❤️ ${run.hp} / ${run.maxHp}</div></div>
      ${badgesHtml(null, true, battle)}
    </div>`;
  const enemies = battle.enemies.map((enemy, i) => {
    const targetable = selected !== null && enemy.hp > 0;
    const intent = enemy.hp > 0
      ? `<div class="intent ${intentLabel(enemy).startsWith('⚔️') ? '' : 'calm'}">${intentLabel(enemy)}</div>` : '';
    return `<div class="fighter enemy ${enemy.hp <= 0 ? 'dead' : ''} ${targetable ? 'targetable' : ''}"
        data-action="target-enemy" data-enemy="${i}">
      ${floatersHtml(battle, i)}
      ${intent}
      <div class="sprite">${enemy.art}</div>
      <div class="name">${enemy.elite ? '💀 ' : ''}${enemy.name}</div>
      <div class="hpbar"><div class="fill" style="width:${(100 * enemy.hp) / enemy.maxHp}%"></div>
        <div class="hptext">❤️ ${enemy.hp} / ${enemy.maxHp}</div></div>
      ${badgesHtml(enemy, false, battle)}
    </div>`;
  }).join('');
  const hand = battle.hand.map((id, i) => cardHtml(
    id,
    `${selected === i ? 'selected' : ''} ${isPlayable(battle, i) ? '' : 'unplayable'}`,
    `data-action="play-card" data-hand="${i}" title="Key ${i + 1}"`,
  )).join('');
  return `<div class="battle">
    <div class="arena">${hero}<div class="enemies">${enemies}</div></div>
    <div class="log-line">${battle.log} <span style="color:var(--dim)">— Turn ${battle.turn}</span></div>
    <div class="hand-row">
      <div class="pile"><div class="stack">🂠</div><div class="pile-label">Draw pile<br><b>${battle.drawPile.length}</b></div></div>
      <div class="energy-orb"><div class="energy-num">${battle.energy}/${run.maxEnergy}</div><div class="energy-word">ENERGY</div></div>
      <div class="hand">${hand || '<div class="panel-sub">No cards in hand.</div>'}</div>
      <button class="end-turn" data-action="end-turn" ${battle.over ? 'disabled' : ''}>END<br>TURN ⏭</button>
      <div class="pile"><div class="stack">🗑️</div><div class="pile-label">Discard<br><b>${battle.discardPile.length}</b></div></div>
    </div>
  </div>`;
}

export function rewardHtml(run, reward) {
  const cards = reward.cards.map((id) => cardHtml(id, '', `data-action="take-card" data-card="${id}"`)).join('');
  const relic = reward.relic
    ? `<div class="panel-sub">💀 Elite slain! Relic gained: ${RELICS[reward.relic].art} <b>${RELICS[reward.relic].name}</b> — ${RELICS[reward.relic].text}</div>` : '';
  return `<div class="panel-wrap">
    <div class="panel-title">🏆 VICTORY</div>
    <div class="panel-sub">You loot <b style="color:var(--gold)">🪙 ${reward.gold} gold</b>. Draft one card into your deck (${run.deck.length} cards), or skip.</div>
    ${relic}
    <div class="choice-row">${cards}</div>
    <button class="ghost-btn" data-action="skip-card" style="font-size:17px;padding:10px 26px">Skip — keep the deck lean</button>
  </div>`;
}

export function restHtml(run) {
  const heal = Math.floor(run.maxHp * 0.3);
  return `<div class="panel-wrap">
    <div class="panel-title">🔥 REST SITE</div>
    <div class="panel-sub">Embers crackle. The tower waits. (❤️ ${run.hp}/${run.maxHp})</div>
    <div class="choice-row">
      <div class="option-card" data-action="rest-heal"><div class="opt-icon">🛌</div>
        <div class="opt-name">Rest</div><div class="opt-text">Heal ${heal} HP (30% of max).</div></div>
      <div class="option-card" data-action="rest-forge"><div class="opt-icon">⚒️</div>
        <div class="opt-name">Forge</div><div class="opt-text">Gain +6 max HP and heal 6. A bigger heart for the climb.</div></div>
    </div>
  </div>`;
}

export function shopHtml(run, shop) {
  const cards = shop.items.map((item, i) => {
    const afford = run.gold >= item.price && !item.sold;
    return `<div style="text-align:center;${item.sold ? 'opacity:.3' : ''}">
      ${cardHtml(item.id, afford ? '' : 'unplayable', `data-action="buy-card" data-item="${i}"`)}
      <div style="margin-top:8px;font-size:17px;color:var(--gold)">${item.sold ? 'SOLD' : `🪙 ${item.price} gold`}</div>
    </div>`;
  }).join('');
  return `<div class="panel-wrap">
    <div class="panel-title">🪙 SIGIL MERCHANT</div>
    <div class="panel-sub">“Fine cards, keeper. No refunds past the boss door.” You carry <b style="color:var(--gold)">🪙 ${run.gold}</b>.</div>
    <div class="choice-row">${cards}</div>
    <button class="big-btn" data-action="leave-room">LEAVE SHOP →</button>
  </div>`;
}

export function eventHtml(event) {
  const options = event.options.map((opt, i) => `
    <div class="option-card" data-action="event-choice" data-choice="${i}">
      <div class="opt-icon">${opt.icon}</div><div class="opt-name">${opt.name}</div>
      <div class="opt-text">${opt.text}</div></div>`).join('');
  return `<div class="panel-wrap">
    <div class="panel-title">${event.icon} ${event.title}</div>
    <div class="tagline">${event.text}</div>
    <div class="choice-row">${options}</div>
  </div>`;
}

export function endHtml(run, won) {
  const score = run.floor * 100 + run.kills * 25 + run.gold + run.deck.length * 5 + (won ? 500 : 0);
  return `<div class="panel-wrap">
    <div class="game-title" style="font-size:52px">${won ? '👑 THE TYRANT FALLS' : '💀 THE RUN ENDS'}</div>
    <div class="tagline">${won
      ? 'The Ashen Tyrant crumbles to cinders. Your deck — every drafted sigil — carried you to the top of the tower.'
      : `You fell on floor ${run.floor + 1}. The tower keeps your deck; the next keeper starts from ash.`}</div>
    <div class="score-line">
      🗼 Floors climbed <b>${run.floor + 1}</b> &nbsp;·&nbsp; ⚔️ Enemies slain <b>${run.kills}</b><br>
      🃏 Final deck <b>${run.deck.length} cards</b> &nbsp;·&nbsp; 🪙 Gold <b>${run.gold}</b> &nbsp;·&nbsp; 🏆 Score <b>${score}</b>
    </div>
    <button class="big-btn" data-action="start-run">▶ &nbsp;NEW RUN</button>
  </div>`;
}

export function deckOverlayHtml(run) {
  const counts = {};
  for (const id of run.deck) counts[id] = (counts[id] ?? 0) + 1;
  const cards = Object.entries(counts)
    .sort((a, b) => CARDS[a[0]].cost - CARDS[b[0]].cost || CARDS[a[0]].name.localeCompare(CARDS[b[0]].name))
    .map(([id, n]) => `<div style="text-align:center">${cardHtml(id)}<div style="margin-top:5px;color:var(--dim)">× ${n}</div></div>`)
    .join('');
  return `<h2>🃏 YOUR DECK — ${run.deck.length} CARDS</h2><div class="deck-grid">${cards}</div>
    <button class="big-btn" data-action="close-deck" style="margin-top:20px">CLOSE</button>`;
}
