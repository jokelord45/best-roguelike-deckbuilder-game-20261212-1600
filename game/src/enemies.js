// Enemy roster and their intent cycles. An intent is what the enemy will do
// on its next turn, shown above its head so the player can plan around it:
// attack for N, guard, buff its strength, or hex the hero with Weak.

export const ENEMIES = {
  cinder_imp:    { name: 'Cinder Imp',     art: '👺', hp: 22, cycle: [
    { kind: 'attack', amount: 6 }, { kind: 'attack', amount: 6 }, { kind: 'buff', amount: 2 } ] },
  grave_hound:   { name: 'Grave Hound',    art: '🐺', hp: 26, cycle: [
    { kind: 'attack', amount: 7 }, { kind: 'attack', amount: 4, hits: 2 }, { kind: 'attack', amount: 8 } ] },
  hollow_acolyte:{ name: 'Hollow Acolyte', art: '🧙', hp: 24, cycle: [
    { kind: 'hex', amount: 1 }, { kind: 'attack', amount: 8 }, { kind: 'guard', amount: 8 } ] },
  thorn_brute:   { name: 'Thorn Brute',    art: '🦍', hp: 38, cycle: [
    { kind: 'attack', amount: 9 }, { kind: 'guard', amount: 10 }, { kind: 'attack', amount: 12 } ] },
  ash_wraith:    { name: 'Ash Wraith',     art: '👻', hp: 30, cycle: [
    { kind: 'attack', amount: 5, hits: 2 }, { kind: 'hex', amount: 1 }, { kind: 'attack', amount: 11 } ] },
  magma_golem:   { name: 'Magma Golem',    art: '🗿', hp: 46, cycle: [
    { kind: 'guard', amount: 12 }, { kind: 'attack', amount: 13 }, { kind: 'buff', amount: 2 } ] },
  // Elites: tougher, guard a relic.
  ember_knight:  { name: 'Ember Knight',   art: '♞', hp: 58, elite: true, cycle: [
    { kind: 'attack', amount: 10 }, { kind: 'attack', amount: 6, hits: 2 },
    { kind: 'guard', amount: 14 }, { kind: 'buff', amount: 3 } ] },
  widow_queen:   { name: 'Widow Queen',    art: '🕷️', hp: 52, elite: true, cycle: [
    { kind: 'hex', amount: 2 }, { kind: 'attack', amount: 12 },
    { kind: 'attack', amount: 5, hits: 3 }, { kind: 'guard', amount: 10 } ] },
  // The boss at the top of the map.
  ashen_tyrant:  { name: 'The Ashen Tyrant', art: '👹', hp: 118, boss: true, cycle: [
    { kind: 'attack', amount: 13 }, { kind: 'buff', amount: 3 },
    { kind: 'attack', amount: 7, hits: 2 }, { kind: 'guard', amount: 18 },
    { kind: 'attack', amount: 17 } ] },
};

const NORMAL_POOL = ['cinder_imp', 'grave_hound', 'hollow_acolyte', 'thorn_brute', 'ash_wraith', 'magma_golem'];
const ELITE_POOL = ['ember_knight', 'widow_queen'];

/** Build the enemy line-up for a room: 1–2 normals, one elite, or the boss. */
export function encounterFor(roomKind, floor, rng) {
  if (roomKind === 'boss') return [spawn('ashen_tyrant', floor, rng)];
  if (roomKind === 'elite') return [spawn(ELITE_POOL[Math.floor(rng() * ELITE_POOL.length)], floor, rng)];
  const count = floor >= 3 && rng() < 0.55 ? 2 : 1;
  const foes = [];
  for (let i = 0; i < count; i += 1) {
    const id = NORMAL_POOL[Math.floor(rng() * Math.min(NORMAL_POOL.length, 3 + floor))];
    foes.push(spawn(id, floor, rng));
  }
  return foes;
}

function spawn(id, floor, rng) {
  const base = ENEMIES[id];
  const scale = base.boss ? 1 : 1 + floor * 0.05; // the boss is already tuned for a full deck
  const hp = Math.round(base.hp * scale) + Math.floor(rng() * 5);
  return {
    id, name: base.name, art: base.art, elite: !!base.elite, boss: !!base.boss,
    hp, maxHp: hp, block: 0, strength: 0, burn: 0, weak: 0, vulnerable: 0,
    cycle: base.cycle, intentIndex: Math.floor(rng() * base.cycle.length),
  };
}

/** The intent an enemy shows right now. */
export function currentIntent(enemy) {
  return enemy.cycle[enemy.intentIndex % enemy.cycle.length];
}

/** Human-readable intent, e.g. "⚔️ Attack 7×2" — the number the hero faces. */
export function intentLabel(enemy) {
  const intent = currentIntent(enemy);
  if (intent.kind === 'attack') {
    const perHit = Math.max(0, intent.amount + enemy.strength - (enemy.weak > 0 ? Math.ceil((intent.amount + enemy.strength) * 0.25) : 0));
    return `⚔️ Attack ${perHit}${intent.hits ? `×${intent.hits}` : ''}`;
  }
  if (intent.kind === 'guard') return `🛡️ Guard ${intent.amount}`;
  if (intent.kind === 'buff') return `💢 Strength +${intent.amount}`;
  return `🌀 Hex: Weak ${intent.amount}`;
}
