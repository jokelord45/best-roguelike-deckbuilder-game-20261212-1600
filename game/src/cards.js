// The card pool: every card the hero can draft, with its cost, kind and effect.
// Effects are data, not code — battle.js interprets them, so new cards are one
// line here. `target: 'enemy'` cards need a clicked enemy; the rest resolve
// the moment they are played.

export const CARDS = {
  // --- starter deck ---
  strike:      { name: 'Ember Strike',   cost: 1, kind: 'attack', rarity: 'starter', art: '🗡️', target: 'enemy', damage: 6,
                 text: 'Deal 6 damage.' },
  guard:       { name: 'Ashen Guard',    cost: 1, kind: 'skill',  rarity: 'starter', art: '🛡️', block: 5,
                 text: 'Gain 5 Block.' },
  spark:       { name: 'Kindle Spark',   cost: 0, kind: 'attack', rarity: 'starter', art: '✨', target: 'enemy', damage: 3, burn: 1,
                 text: 'Deal 3 damage. Apply 1 Burn.' },
  // --- common rewards ---
  twin_fangs:  { name: 'Twin Fangs',     cost: 1, kind: 'attack', rarity: 'common', art: '🐺', target: 'enemy', damage: 4, hits: 2,
                 text: 'Deal 4 damage twice.' },
  iron_wall:   { name: 'Iron Wall',      cost: 1, kind: 'skill',  rarity: 'common', art: '🧱', block: 9,
                 text: 'Gain 9 Block.' },
  shove:       { name: 'Rune Shove',     cost: 1, kind: 'attack', rarity: 'common', art: '🌀', target: 'enemy', damage: 5, weak: 1,
                 text: 'Deal 5 damage. Apply 1 Weak.' },
  expose:      { name: 'Expose Sigil',   cost: 1, kind: 'skill',  rarity: 'common', art: '👁️', target: 'enemy', vulnerable: 2,
                 text: 'Apply 2 Vulnerable.' },
  cleave:      { name: 'Cinder Cleave',  cost: 1, kind: 'attack', rarity: 'common', art: '🌋', damageAll: 5,
                 text: 'Deal 5 damage to ALL enemies.' },
  breath:      { name: 'Second Breath',  cost: 0, kind: 'skill',  rarity: 'common', art: '🍃', draw: 2, exhaust: true,
                 text: 'Draw 2 cards. Exhaust.' },
  siphon:      { name: 'Soul Siphon',    cost: 1, kind: 'attack', rarity: 'common', art: '🩸', target: 'enemy', damage: 5, heal: 3,
                 text: 'Deal 5 damage. Heal 3 HP.' },
  // --- uncommon rewards ---
  immolate:    { name: 'Immolate',       cost: 2, kind: 'attack', rarity: 'uncommon', art: '🔥', target: 'enemy', damage: 10, burn: 3,
                 text: 'Deal 10 damage. Apply 3 Burn.' },
  bulwark:     { name: 'Sigil Bulwark',  cost: 2, kind: 'skill',  rarity: 'uncommon', art: '🏰', block: 14, draw: 1,
                 text: 'Gain 14 Block. Draw 1 card.' },
  frenzy:      { name: 'Ember Frenzy',   cost: 1, kind: 'power',  rarity: 'uncommon', art: '💢', strength: 2,
                 text: 'Gain 2 Strength for this battle.' },
  ash_storm:   { name: 'Ash Storm',      cost: 2, kind: 'attack', rarity: 'uncommon', art: '🌪️', damageAll: 8, burnAll: 2,
                 text: 'Deal 8 damage and 2 Burn to ALL enemies.' },
  quicksilver: { name: 'Quicksilver',    cost: 0, kind: 'skill',  rarity: 'uncommon', art: '⚗️', energy: 1, draw: 1, exhaust: true,
                 text: 'Gain 1 Energy. Draw 1 card. Exhaust.' },
  executioner: { name: 'Executioner',    cost: 2, kind: 'attack', rarity: 'uncommon', art: '🪓', target: 'enemy', damage: 9, bonusLow: 9,
                 text: 'Deal 9 damage. +9 if the enemy is below half HP.' },
  // --- rare rewards ---
  dragonheart: { name: 'Dragonheart',    cost: 2, kind: 'power',  rarity: 'rare', art: '🐉', strength: 3, block: 8,
                 text: 'Gain 3 Strength and 8 Block.' },
  supernova:   { name: 'Supernova',      cost: 3, kind: 'attack', rarity: 'rare', art: '☄️', damageAll: 16,
                 text: 'Deal 16 damage to ALL enemies.' },
  phoenix:     { name: 'Phoenix Sigil',  cost: 1, kind: 'skill',  rarity: 'rare', art: '🦅', heal: 8, draw: 2, exhaust: true,
                 text: 'Heal 8 HP. Draw 2 cards. Exhaust.' },
  void_lance:  { name: 'Void Lance',     cost: 2, kind: 'attack', rarity: 'rare', art: '🔱', target: 'enemy', damage: 18, weak: 2,
                 text: 'Deal 18 damage. Apply 2 Weak.' },
};

export const STARTER_DECK = [
  'strike', 'strike', 'strike', 'strike', 'strike',
  'guard', 'guard', 'guard', 'guard',
  'spark', 'spark',
];

const REWARD_POOL = Object.keys(CARDS).filter((id) => CARDS[id].rarity !== 'starter');

/** Pick `count` distinct reward cards, weighted toward commons early on. */
export function rollRewards(rng, count, floor) {
  const picks = [];
  const pool = [...REWARD_POOL];
  while (picks.length < count && pool.length > 0) {
    const roll = rng();
    const want = roll < 0.08 + floor * 0.012 ? 'rare'
      : roll < 0.42 ? 'uncommon' : 'common';
    const ofRarity = pool.filter((id) => CARDS[id].rarity === want);
    const from = ofRarity.length > 0 ? ofRarity : pool;
    const id = from[Math.floor(rng() * from.length)];
    picks.push(id);
    pool.splice(pool.indexOf(id), 1);
  }
  return picks;
}

/** Gold price of a card in the shop, by rarity with a little wobble. */
export function cardPrice(id, rng) {
  const base = { common: 45, uncommon: 75, rare: 130 }[CARDS[id].rarity] ?? 50;
  return base + Math.floor(rng() * 16) - 8;
}
