// Ember Pact — the spire map: stages of rooms, branching paths, boss.
// A node: { id, stage, lane, kind, x, y, done, available, next: [ids] }.

import { MAP_STAGES, BOSS_STAGE } from './config.js';
import { rngPick } from './random.js';

export function buildMap(rng) {
  const nodes = [];
  let id = 0;
  const cols = MAP_STAGES.length;
  for (let stage = 0; stage < cols; stage++) {
    for (let lane = 0; lane < MAP_STAGES[stage].length; lane++) {
      nodes.push({
        id: id++,
        stage,
        lane,
        kind: MAP_STAGES[stage][lane],
        x: 0, // filled in by layout()
        y: 0,
        done: false,
        available: stage === 0,
        next: [],
      });
    }
  }
  const boss = {
    id: id++, stage: BOSS_STAGE, lane: 1, kind: 'boss',
    x: 0, y: 0, done: false, available: false, next: [],
  };
  nodes.push(boss);

  // Connect each node to 1–2 nodes in the next stage, nearest lanes first.
  for (const node of nodes) {
    if (node.kind === 'boss') continue;
    const nextStage = node.stage + 1;
    const targets = nodes.filter((n) => n.stage === nextStage);
    targets.sort((a, b) => Math.abs(a.lane - node.lane) - Math.abs(b.lane - node.lane));
    const count = nextStage === BOSS_STAGE ? 1 : (rng() < 0.6 ? 2 : 1);
    node.next = targets.slice(0, count).map((t) => t.id);
  }
  // Every node past stage 0 must have at least one incoming edge.
  for (const node of nodes) {
    if (node.stage === 0) continue;
    const incoming = nodes.some((n) => n.next.includes(node.id));
    if (!incoming) {
      const prev = nodes.filter((n) => n.stage === node.stage - 1);
      const nearest = prev.sort((a, b) => Math.abs(a.lane - node.lane) - Math.abs(b.lane - node.lane))[0];
      if (nearest) nearest.next.push(node.id);
    }
  }
  return { nodes, bossId: boss.id, currentId: null };
}

export function nodeById(map, id) {
  return map.nodes.find((n) => n.id === id) ?? null;
}

// Mark nodes reachable from the node just cleared.
export function openNext(map, clearedId) {
  const cleared = nodeById(map, clearedId);
  if (!cleared) return;
  cleared.done = true;
  for (const n of map.nodes) n.available = false;
  for (const nextId of cleared.next) {
    const n = nodeById(map, nextId);
    if (n) n.available = true;
  }
}

// Encounter composition for a room kind at a stage.
export function encounterFor(kind, stage, rng) {
  const pool = ['imp', 'hound', 'cultist'];
  const pick = () => rngPick(rng, pool);
  switch (kind) {
    case 'elite':
      return stage >= 3 ? ['golem', pick()] : ['golem'];
    case 'boss':
      return ['flame'];
    case 'combat':
    default: {
      if (stage === 0) return [pick()];
      if (stage === 1) return [pick(), pick()];
      // Later stages stay at two enemies: three at once out-damages a
      // starter deck before it has had time to grow.
      return [pick(), pick()];
    }
  }
}
