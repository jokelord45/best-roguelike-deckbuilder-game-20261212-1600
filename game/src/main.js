// Ashen Sigils — run state machine. Screens: title → map → battle / rest /
// shop / event → card reward → map … → boss → run end. Clicks and keys are
// routed here; battle.js owns combat rules, render.js owns the HTML.

import { CARDS, STARTER_DECK, rollRewards, cardPrice } from './cards.js';
import { encounterFor } from './enemies.js';
import { generateMap } from './map.js';
import { startBattle, playCard, endTurn, isPlayable } from './battle.js';
import {
  topStatsHtml, titleHtml, mapHtml, battleHtml, rewardHtml,
  restHtml, shopHtml, eventHtml, endHtml, deckOverlayHtml, RELICS,
} from './render.js';
import { sfx, setSoundEnabled, soundEnabled } from './audio.js';

// Seeded RNG so ?seed= runs (and screenshot scenes) are reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
const rng = mulberry32(Number(params.get('seed') ?? Date.now() % 100000));

const stage = document.getElementById('stage');
const statsBar = document.getElementById('run-stats');
const overlay = document.getElementById('deck-overlay');

let run = null;      // the whole run: hp, gold, deck, map, relics…
let screen = 'title';
let battle = null;
let selected = null; // hand index of a card awaiting an enemy target
let reward = null;
let shop = null;
let mystery = null;
let busy = false;    // brief lock while the enemy turn animates

function newRun() {
  run = {
    hp: 72, maxHp: 72, gold: 60, deck: [...STARTER_DECK], relics: [],
    map: generateMap(rng), currentNodeId: null, visited: new Set(),
    floor: 0, kills: 0, maxEnergy: 3, roomKind: null,
  };
  battle = null; selected = null; reward = null;
  screen = 'map';
  render();
}

function render() {
  statsBar.innerHTML = topStatsHtml(run);
  if (screen === 'title') stage.innerHTML = titleHtml();
  else if (screen === 'map') stage.innerHTML = mapHtml(run);
  else if (screen === 'battle') stage.innerHTML = battleHtml(run, battle, selected);
  else if (screen === 'reward') stage.innerHTML = rewardHtml(run, reward);
  else if (screen === 'rest') stage.innerHTML = restHtml(run);
  else if (screen === 'shop') stage.innerHTML = shopHtml(run, shop);
  else if (screen === 'event') stage.innerHTML = eventHtml(mystery);
  else if (screen === 'end') stage.innerHTML = endHtml(run, run.won);
  window.__ashen = { screen, hp: run?.hp, gold: run?.gold, floor: run?.floor,
    deck: run?.deck.length, hand: battle?.hand.length, energy: battle?.energy,
    enemies: battle?.enemies.map((e) => e.hp), kills: run?.kills };
}

function enterNode(nodeId) {
  const node = run.map.nodes.find((n) => n.id === nodeId);
  run.currentNodeId = nodeId;
  run.visited.add(nodeId);
  run.floor = node.row;
  run.roomKind = node.kind;
  selected = null;
  if (node.kind === 'battle' || node.kind === 'elite' || node.kind === 'boss') {
    battle = startBattle(run, encounterFor(node.kind, node.row, rng), rng);
    screen = 'battle';
    sfx.hit();
  } else if (node.kind === 'rest') {
    screen = 'rest';
  } else if (node.kind === 'shop') {
    shop = { items: rollRewards(rng, 3, node.row).map((id) => ({ id, price: cardPrice(id, rng), sold: false })) };
    screen = 'shop';
  } else {
    mystery = rollEvent();
    screen = 'event';
  }
  render();
}

const EVENTS = [
  { icon: '⛲', title: 'EMBER FOUNTAIN', text: 'A fountain of warm embers bubbles in a cracked basin. Drinking might mend you — or mark you.',
    options: [
      { icon: '🥤', name: 'Drink deep', text: 'Heal 14 HP.', apply: () => { run.hp = Math.min(run.maxHp, run.hp + 14); } },
      { icon: '🪙', name: 'Fish for coins', text: 'Gain 45 gold, lose 5 HP to the heat.', apply: () => { run.gold += 45; run.hp = Math.max(1, run.hp - 5); } },
    ] },
  { icon: '🗿', title: 'SIGIL STATUE', text: 'A headless statue holds two sigils: one of iron, one of fire. It will part with only one.',
    options: [
      { icon: '🛡️', name: 'Iron sigil', text: 'Add Iron Wall to your deck.', apply: () => run.deck.push('iron_wall') },
      { icon: '🔥', name: 'Fire sigil', text: 'Add Immolate to your deck.', apply: () => run.deck.push('immolate') },
    ] },
  { icon: '🎲', title: 'THE CINDER GAMBLER', text: '“Double or nothing, keeper?” A soot-covered gambler rattles bone dice.',
    options: [
      { icon: '🎲', name: 'Roll the bones', text: '50%: gain 70 gold. Otherwise lose 30 gold.', apply: () => { run.gold = Math.max(0, run.gold + (rng() < 0.5 ? 70 : -30)); } },
      { icon: '🚶', name: 'Walk away', text: 'Keep your gold. And your dignity.', apply: () => {} },
    ] },
];

function rollEvent() {
  return EVENTS[Math.floor(rng() * EVENTS.length)];
}

function afterBattle() {
  run.kills += battle.enemies.length;
  if (!battle.won) {
    run.won = false;
    screen = 'end';
    sfx.lose();
    render();
    return;
  }
  if (run.roomKind === 'boss') {
    run.won = true;
    screen = 'end';
    sfx.win();
    render();
    return;
  }
  let gold = 18 + Math.floor(rng() * 16) + run.floor * 3;
  if (run.roomKind === 'elite') gold += 30;
  if (run.relics.includes('gilded_pouch')) gold = Math.floor(gold * 1.4);
  run.gold += gold;
  if (run.relics.includes('phoenix_down')) run.hp = Math.min(run.maxHp, run.hp + 6);
  let relic = null;
  if (run.roomKind === 'elite') {
    const unowned = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
    if (unowned.length > 0) {
      relic = unowned[Math.floor(rng() * unowned.length)];
      run.relics.push(relic);
    }
  }
  reward = { gold, relic, cards: rollRewards(rng, 3, run.floor) };
  screen = 'reward';
  sfx.win();
  render();
}

function backToMap() {
  battle = null; selected = null; reward = null; shop = null; mystery = null;
  screen = 'map';
  render();
}

function tryPlayCard(handIndex, targetIndex = null) {
  if (screen !== 'battle' || busy || !isPlayable(battle, handIndex)) return;
  const card = CARDS[battle.hand[handIndex]];
  if (card.target === 'enemy' && targetIndex === null) {
    selected = selected === handIndex ? null : handIndex;
    sfx.click();
    render();
    return;
  }
  const heroHpBefore = run.hp;
  if (playCard(run, battle, handIndex, targetIndex, rng)) {
    selected = null;
    if (card.kind === 'attack') sfx.hit();
    else if (card.heal) sfx.heal();
    else if (card.block) sfx.block();
    else sfx.card();
    render();
    if (battle.over) setTimeout(afterBattle, 900);
  }
  void heroHpBefore;
}

function doEndTurn() {
  if (screen !== 'battle' || busy || battle.over) return;
  busy = true;
  selected = null;
  const hpBefore = run.hp;
  endTurn(run, battle, rng);
  if (run.hp < hpBefore) sfx.hurt();
  render();
  const heroEl = document.getElementById('hero-fighter');
  if (heroEl && run.hp < hpBefore) heroEl.classList.add('shake');
  setTimeout(() => {
    busy = false;
    if (battle.over) afterBattle();
    else render();
  }, 650);
}

stage.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (!el || busy) return;
  const action = el.dataset.action;
  if (action === 'start-run') { sfx.card(); newRun(); }
  else if (action === 'enter-node') { sfx.click(); enterNode(Number(el.dataset.node)); }
  else if (action === 'play-card') tryPlayCard(Number(el.dataset.hand));
  else if (action === 'target-enemy' && selected !== null) tryPlayCard(selected, Number(el.dataset.enemy));
  else if (action === 'end-turn') doEndTurn();
  else if (action === 'take-card') { run.deck.push(el.dataset.card); sfx.gold(); backToMap(); }
  else if (action === 'skip-card') backToMap();
  else if (action === 'rest-heal') { run.hp = Math.min(run.maxHp, run.hp + Math.floor(run.maxHp * 0.3)); sfx.heal(); backToMap(); }
  else if (action === 'rest-forge') { run.maxHp += 6; run.hp = Math.min(run.maxHp, run.hp + 6); sfx.block(); backToMap(); }
  else if (action === 'buy-card') {
    const item = shop.items[Number(el.dataset.item)];
    if (!item.sold && run.gold >= item.price) {
      run.gold -= item.price; item.sold = true; run.deck.push(item.id); sfx.gold(); render();
    }
  }
  else if (action === 'leave-room') backToMap();
  else if (action === 'event-choice') { mystery.options[Number(el.dataset.choice)].apply(); sfx.gold(); backToMap(); }
});

document.getElementById('deck-btn').addEventListener('click', () => {
  if (!run) return;
  overlay.innerHTML = deckOverlayHtml(run);
  overlay.classList.remove('hidden');
});
overlay.addEventListener('click', (event) => {
  if (event.target === overlay || event.target.closest('[data-action="close-deck"]')) {
    overlay.classList.add('hidden');
  }
});
document.getElementById('restart-btn').addEventListener('click', () => { if (run) newRun(); });
document.getElementById('sound-btn').addEventListener('click', (event) => {
  setSoundEnabled(!soundEnabled());
  event.target.textContent = `Sound: ${soundEnabled() ? 'on' : 'off'}`;
});

document.addEventListener('keydown', (event) => {
  if (screen === 'title' && (event.code === 'Enter' || event.code === 'Space')) { newRun(); return; }
  if (screen !== 'battle' || busy) return;
  if (event.code === 'Space') { event.preventDefault(); doEndTurn(); }
  const digit = Number(event.key);
  if (digit >= 1 && digit <= 9 && digit <= battle.hand.length) {
    const card = CARDS[battle.hand[digit - 1]];
    if (card.target === 'enemy') {
      const firstAlive = battle.enemies.findIndex((e) => e.hp > 0);
      tryPlayCard(digit - 1, firstAlive >= 0 ? firstAlive : null);
    } else {
      tryPlayCard(digit - 1);
    }
  }
});

// --- screenshot scenes (?shot=battle|map|reward|boss): real runs, staged ---
function stageShot(shot) {
  newRun();
  if (shot === 'map') {
    // Walk two floors so the map shows visited + reachable rooms.
    enterNode(run.map.startIds[0]);
    run.currentNodeId = run.map.nodes.find((n) => n.row === 1).id;
    run.visited.add(run.currentNodeId);
    run.floor = 1;
    battle = null; screen = 'map';
    render();
    return;
  }
  if (shot === 'reward') {
    run.deck.push('twin_fangs', 'cleave');
    run.gold += 34; run.kills = 3; run.floor = 2;
    reward = { gold: 34, relic: 'ember_core', cards: ['immolate', 'ash_storm', 'dragonheart'] };
    screen = 'reward';
    render();
    return;
  }
  // battle / boss: a mid-climb deck against a real encounter, one card played.
  run.deck.push('twin_fangs', 'immolate', 'iron_wall', 'cleave', 'frenzy');
  run.hp = shot === 'boss' ? 58 : 64;
  run.gold = 132; run.floor = shot === 'boss' ? 7 : 3; run.kills = shot === 'boss' ? 9 : 4;
  run.relics = ['ember_core'];
  run.roomKind = shot === 'boss' ? 'boss' : 'battle';
  battle = startBattle(run, encounterFor(run.roomKind, run.floor, rng), rng);
  if (shot === 'battle' && battle.enemies.length === 1) {
    battle.enemies.push(...encounterFor('battle', run.floor, rng));
  }
  screen = 'battle';
  // Play the first affordable attack so energy, discard and damage all show.
  const idx = battle.hand.findIndex((id) => CARDS[id].target === 'enemy' && CARDS[id].cost <= battle.energy);
  if (idx >= 0) playCard(run, battle, idx, 0, rng);
  const guardIdx = battle.hand.findIndex((id) => CARDS[id].block && CARDS[id].cost <= battle.energy);
  if (guardIdx >= 0) playCard(run, battle, guardIdx, null, rng);
  render();
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else render();
window.__shotReady = true;
