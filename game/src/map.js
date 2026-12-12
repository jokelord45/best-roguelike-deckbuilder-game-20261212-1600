// The run map: a branching climb of rooms from the first fight to the boss.
// Rows are floors; each node links to one or two nodes on the row above, so
// every run offers a real route choice (elite for a relic, rest to heal…).

export const ROOM_ICONS = {
  battle: '⚔️', elite: '💀', rest: '🔥', shop: '🪙', event: '❓', boss: '👹',
};
export const ROOM_NAMES = {
  battle: 'Battle', elite: 'Elite', rest: 'Rest site', shop: 'Shop', event: 'Mystery', boss: 'The Ashen Tyrant',
};

const ROWS = 8;

/** Generate a fresh map. Node: { id, row, col, x, y, kind, next: [ids] }. */
export function generateMap(rng) {
  const nodes = [];
  let id = 0;
  const rows = [];
  for (let row = 0; row < ROWS; row += 1) {
    const count = row === ROWS - 1 ? 1 : 2 + Math.floor(rng() * 2); // 2–3, boss alone
    const rowNodes = [];
    for (let col = 0; col < count; col += 1) {
      const kind = row === ROWS - 1 ? 'boss' : roomKind(row, rng);
      const node = {
        id: id++, row, col, kind, next: [],
        x: count === 1 ? 50 : 16 + (68 * col) / (count - 1) + (rng() * 6 - 3),
        y: 92 - (84 * row) / (ROWS - 1),
      };
      nodes.push(node);
      rowNodes.push(node);
    }
    rows.push(rowNodes);
  }
  // Link each node upward to the nearest node(s) above it.
  for (let row = 0; row < ROWS - 1; row += 1) {
    const above = rows[row + 1];
    for (const node of rows[row]) {
      const sorted = [...above].sort((a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x));
      node.next.push(sorted[0].id);
      if (sorted[1] && rng() < 0.55) node.next.push(sorted[1].id);
    }
    // No orphan above: every upper node needs at least one path in.
    for (const up of above) {
      if (!rows[row].some((n) => n.next.includes(up.id))) {
        const nearest = [...rows[row]].sort((a, b) => Math.abs(a.x - up.x) - Math.abs(b.x - up.x))[0];
        nearest.next.push(up.id);
      }
    }
  }
  return { nodes, rows: ROWS, startIds: rows[0].map((n) => n.id) };
}

function roomKind(row, rng) {
  if (row === 0) return 'battle';
  if (row === ROWS - 2) return rng() < 0.6 ? 'rest' : 'shop'; // breather before the boss
  const roll = rng();
  if (roll < 0.48) return 'battle';
  if (roll < 0.62) return 'elite';
  if (roll < 0.76) return 'event';
  if (roll < 0.88) return 'rest';
  return 'shop';
}

/** Nodes the player may enter next: the start row, or links from `currentId`. */
export function reachableIds(map, currentId) {
  if (currentId === null) return map.startIds;
  const current = map.nodes.find((n) => n.id === currentId);
  return current ? current.next : [];
}
