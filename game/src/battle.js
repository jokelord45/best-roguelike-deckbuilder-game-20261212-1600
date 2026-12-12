// Battle rules: draw a hand, spend energy on cards, read enemy intents,
// survive their turn. Pure state transitions — render.js draws the result,
// main.js feeds it clicks. Every action appends a line to the battle log.

import { CARDS } from './cards.js';
import { currentIntent } from './enemies.js';

export function shuffle(deck, rng) {
  const pile = [...deck];
  for (let i = pile.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pile[i], pile[j]] = [pile[j], pile[i]];
  }
  return pile;
}

/** Start a battle: shuffle the run deck, reset per-battle hero state. */
export function startBattle(run, enemies, rng) {
  const battle = {
    enemies,
    drawPile: shuffle(run.deck, rng),
    hand: [],
    discardPile: [],
    exhaustPile: [],
    energy: run.maxEnergy,
    block: 0,
    strength: run.relics.includes('ember_core') ? 1 : 0,
    weak: 0,
    turn: 1,
    log: enemies.some((e) => e.boss)
      ? 'The Ashen Tyrant rises from the cinders!'
      : `${enemies.map((e) => e.name).join(' and ')} block${enemies.length > 1 ? '' : 's'} the way!`,
    over: false,
    won: false,
    events: [], // { target: 'hero'|enemyIndex, text, cls } floating numbers
  };
  drawCards(run, battle, 5, rng);
  return battle;
}

export function drawCards(run, battle, count, rng) {
  for (let i = 0; i < count; i += 1) {
    if (battle.drawPile.length === 0) {
      if (battle.discardPile.length === 0) return;
      battle.drawPile = shuffle(battle.discardPile, rng);
      battle.discardPile = [];
      battle.log = 'The discard pile is shuffled back into the deck.';
    }
    if (battle.hand.length < 10) battle.hand.push(battle.drawPile.pop());
  }
}

function damageEnemy(run, battle, enemy, raw) {
  let amount = raw + battle.strength;
  if (enemy.vulnerable > 0) amount = Math.floor(amount * 1.5);
  const blocked = Math.min(enemy.block, amount);
  enemy.block -= blocked;
  const dealt = amount - blocked;
  enemy.hp = Math.max(0, enemy.hp - dealt);
  battle.events.push({
    target: battle.enemies.indexOf(enemy),
    text: blocked > 0 && dealt === 0 ? 'Blocked' : `-${dealt}`,
    cls: 'hurt',
  });
  return dealt;
}

function damageHero(run, battle, raw) {
  const blocked = Math.min(battle.block, raw);
  battle.block -= blocked;
  const dealt = raw - blocked;
  run.hp = Math.max(0, run.hp - dealt);
  battle.events.push({
    target: 'hero',
    text: blocked > 0 && dealt === 0 ? 'Blocked' : `-${dealt}`,
    cls: dealt > 0 ? 'hurt' : 'guard',
  });
  return dealt;
}

/** Can this hand card be played right now (energy is the only gate)? */
export function isPlayable(battle, handIndex) {
  const card = CARDS[battle.hand[handIndex]];
  return !battle.over && card && card.cost <= battle.energy;
}

/**
 * Play hand[handIndex]. Enemy-targeted cards need `targetIndex`.
 * Returns true when the card resolved.
 */
export function playCard(run, battle, handIndex, targetIndex, rng) {
  if (!isPlayable(battle, handIndex)) return false;
  const id = battle.hand[handIndex];
  const card = CARDS[id];
  const target = targetIndex !== null ? battle.enemies[targetIndex] : null;
  if (card.target === 'enemy' && (!target || target.hp <= 0)) return false;

  battle.energy -= card.cost;
  battle.hand.splice(handIndex, 1);
  (card.exhaust ? battle.exhaustPile : battle.discardPile).push(id);
  battle.events = [];

  const hits = card.hits ?? 1;
  if (card.damage && target) {
    let dmg = card.damage;
    if (card.bonusLow && target.hp <= target.maxHp / 2) dmg += card.bonusLow;
    for (let h = 0; h < hits; h += 1) damageEnemy(run, battle, target, dmg);
  }
  if (card.damageAll) {
    for (const enemy of battle.enemies) if (enemy.hp > 0) damageEnemy(run, battle, enemy, card.damageAll);
  }
  if (target && card.burn) target.burn += card.burn;
  if (target && card.weak) target.weak += card.weak;
  if (target && card.vulnerable) target.vulnerable += card.vulnerable;
  if (card.burnAll) for (const enemy of battle.enemies) if (enemy.hp > 0) enemy.burn += card.burnAll;
  if (card.block) {
    battle.block += card.block;
    battle.events.push({ target: 'hero', text: `+${card.block} 🛡️`, cls: 'guard' });
  }
  if (card.strength) battle.strength += card.strength;
  if (card.energy) battle.energy += card.energy;
  if (card.heal) {
    const healed = Math.min(run.maxHp - run.hp, card.heal);
    run.hp += healed;
    battle.events.push({ target: 'hero', text: `+${healed} HP`, cls: 'heal' });
  }
  if (card.draw) drawCards(run, battle, card.draw, rng);
  battle.log = `${card.name}${target ? ` → ${target.name}` : ''}.`;
  checkBattleEnd(run, battle);
  return true;
}

/** End the hero turn: enemies act on their intents, then a fresh hand. */
export function endTurn(run, battle, rng) {
  if (battle.over) return;
  battle.events = [];
  battle.discardPile.push(...battle.hand);
  battle.hand = [];
  if (battle.weak > 0) battle.weak -= 1;

  for (const enemy of battle.enemies) {
    if (enemy.hp <= 0) continue;
    // Burn ticks before the enemy acts — a kill here cancels its intent.
    if (enemy.burn > 0) {
      enemy.hp = Math.max(0, enemy.hp - enemy.burn);
      battle.events.push({ target: battle.enemies.indexOf(enemy), text: `🔥-${enemy.burn}`, cls: 'hurt' });
      enemy.burn = Math.max(0, enemy.burn - 1);
      if (enemy.hp <= 0) continue;
    }
    enemy.block = 0;
    const intent = currentIntent(enemy);
    if (intent.kind === 'attack') {
      let perHit = intent.amount + enemy.strength;
      if (enemy.weak > 0) perHit = Math.ceil(perHit * 0.75);
      for (let h = 0; h < (intent.hits ?? 1); h += 1) damageHero(run, battle, perHit);
      battle.log = `${enemy.name} attacks for ${perHit}${intent.hits ? `×${intent.hits}` : ''}!`;
    } else if (intent.kind === 'guard') {
      enemy.block += intent.amount;
      battle.log = `${enemy.name} guards (+${intent.amount} Block).`;
    } else if (intent.kind === 'buff') {
      enemy.strength += intent.amount;
      battle.log = `${enemy.name} grows stronger (+${intent.amount} Strength).`;
    } else if (intent.kind === 'hex') {
      battle.weak += intent.amount;
      battle.log = `${enemy.name} hexes you: Weak ${intent.amount}.`;
    }
    if (enemy.weak > 0) enemy.weak -= 1;
    if (enemy.vulnerable > 0) enemy.vulnerable -= 1;
    enemy.intentIndex += 1;
    if (run.hp <= 0) break;
  }

  checkBattleEnd(run, battle);
  if (battle.over) return;
  battle.turn += 1;
  battle.block = run.relics.includes('stone_heart') ? 4 : 0;
  battle.energy = run.maxEnergy;
  drawCards(run, battle, 5, rng);
}

function checkBattleEnd(run, battle) {
  if (run.hp <= 0) {
    battle.over = true;
    battle.won = false;
    battle.log = 'The sigils gutter and go dark…';
  } else if (battle.enemies.every((e) => e.hp <= 0)) {
    battle.over = true;
    battle.won = true;
    battle.log = 'Victory! The way upward is clear.';
  }
}
