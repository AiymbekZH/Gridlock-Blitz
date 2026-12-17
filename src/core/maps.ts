import { SeededRNG } from './rng';
import {
  GAME_CONSTANTS,
  MapLaneBlueprint,
  MapNodeBlueprint,
  NodeArchetype,
  TacticalMapDefinition,
} from './types';

export const HANDCRAFTED_MAPS: TacticalMapDefinition[] = [
  {
    id: 'iron-corridor',
    name: 'Iron Corridor',
    callsign: 'SECTOR-01',
    difficultyTag: 'BALANCED // 3-LANE',
    description:
      'Classic three-corridor clash anchored by twin Bastion chokes and a high-yield central Munitions Forge.',
    nodes: [
      { id: 0, x: 0.17, y: 0.5, owner: 'P1', archetype: 'HQ', initialUnits: 36 },
      { id: 1, x: 1.43, y: 0.5, owner: 'P2', archetype: 'HQ', initialUnits: 36 },
      { id: 2, x: 0.38, y: 0.23, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 12 },
      { id: 3, x: 1.22, y: 0.77, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 12 },
      { id: 4, x: 0.38, y: 0.77, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 15 },
      { id: 5, x: 1.22, y: 0.23, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 15 },
      { id: 6, x: 0.55, y: 0.5, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 13 },
      { id: 7, x: 1.05, y: 0.5, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 13 },
      { id: 8, x: 0.8, y: 0.21, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 22 },
      { id: 9, x: 0.8, y: 0.79, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 22 },
      { id: 10, x: 0.8, y: 0.5, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 24 },
    ],
    lanes: [
      { from: 0, to: 2 },
      { from: 0, to: 6 },
      { from: 0, to: 4 },
      { from: 2, to: 6 },
      { from: 4, to: 6 },
      { from: 1, to: 3 },
      { from: 1, to: 7 },
      { from: 1, to: 5 },
      { from: 3, to: 7 },
      { from: 5, to: 7 },
      { from: 2, to: 8 },
      { from: 8, to: 5 },
      { from: 4, to: 9 },
      { from: 9, to: 3 },
      { from: 6, to: 8 },
      { from: 6, to: 10 },
      { from: 6, to: 9 },
      { from: 7, to: 9 },
      { from: 7, to: 10 },
      { from: 7, to: 8 },
      { from: 8, to: 10 },
      { from: 9, to: 10 },
    ],
  },
  {
    id: 'the-crucible',
    name: 'The Crucible',
    callsign: 'SECTOR-02',
    difficultyTag: 'AGGRESSIVE // RING',
    description:
      'Dual-node vanguard start feeding into a volatile inner Forge diamond. Control outer Relays to outflank enemy Bastions.',
    nodes: [
      { id: 0, x: 0.16, y: 0.72, owner: 'P1', archetype: 'HQ', initialUnits: 32 },
      { id: 1, x: 1.44, y: 0.28, owner: 'P2', archetype: 'HQ', initialUnits: 32 },
      { id: 2, x: 0.35, y: 0.44, owner: 'P1', archetype: 'OUTPOST', initialUnits: 16 },
      { id: 3, x: 1.25, y: 0.56, owner: 'P2', archetype: 'OUTPOST', initialUnits: 16 },
      { id: 4, x: 0.34, y: 0.82, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 14 },
      { id: 5, x: 1.26, y: 0.18, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 14 },
      { id: 6, x: 0.5, y: 0.18, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 12 },
      { id: 7, x: 1.1, y: 0.82, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 12 },
      { id: 8, x: 0.66, y: 0.37, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 20 },
      { id: 9, x: 0.94, y: 0.63, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 20 },
      { id: 10, x: 0.66, y: 0.69, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 18 },
      { id: 11, x: 0.94, y: 0.31, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 18 },
    ],
    lanes: [
      { from: 0, to: 2 },
      { from: 0, to: 4 },
      { from: 2, to: 4 },
      { from: 2, to: 6 },
      { from: 2, to: 8 },
      { from: 2, to: 10 },
      { from: 4, to: 10 },
      { from: 1, to: 3 },
      { from: 1, to: 5 },
      { from: 3, to: 5 },
      { from: 3, to: 7 },
      { from: 3, to: 9 },
      { from: 3, to: 11 },
      { from: 5, to: 11 },
      { from: 6, to: 8 },
      { from: 6, to: 11 },
      { from: 7, to: 9 },
      { from: 7, to: 10 },
      { from: 8, to: 10 },
      { from: 8, to: 11 },
      { from: 9, to: 11 },
      { from: 9, to: 10 },
      { from: 8, to: 9 },
    ],
  },
  {
    id: 'shattered-bulwark',
    name: 'Shattered Bulwark',
    callsign: 'SECTOR-03',
    difficultyTag: 'SIEGE // CITADEL',
    description:
      'A dormant second Command Core sits in the dead center behind armored Bastions, while perimeter Relays invite rapid raids.',
    nodes: [
      { id: 0, x: 0.17, y: 0.3, owner: 'P1', archetype: 'HQ', initialUnits: 36 },
      { id: 1, x: 1.43, y: 0.7, owner: 'P2', archetype: 'HQ', initialUnits: 36 },
      { id: 2, x: 0.23, y: 0.68, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 14 },
      { id: 3, x: 1.37, y: 0.32, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 14 },
      { id: 4, x: 0.45, y: 0.19, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 12 },
      { id: 5, x: 1.15, y: 0.81, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 12 },
      { id: 6, x: 0.47, y: 0.5, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 14 },
      { id: 7, x: 1.13, y: 0.5, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 14 },
      { id: 8, x: 0.53, y: 0.82, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 12 },
      { id: 9, x: 1.07, y: 0.18, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 12 },
      { id: 10, x: 0.75, y: 0.28, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 22 },
      { id: 11, x: 0.85, y: 0.72, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 22 },
      { id: 12, x: 0.8, y: 0.5, owner: 'NEUTRAL', archetype: 'HQ', initialUnits: 28 },
    ],
    lanes: [
      { from: 0, to: 4 },
      { from: 0, to: 6 },
      { from: 0, to: 2 },
      { from: 2, to: 6 },
      { from: 2, to: 8 },
      { from: 4, to: 6 },
      { from: 4, to: 10 },
      { from: 6, to: 8 },
      { from: 6, to: 10 },
      { from: 6, to: 12 },
      { from: 8, to: 11 },
      { from: 1, to: 5 },
      { from: 1, to: 7 },
      { from: 1, to: 3 },
      { from: 3, to: 7 },
      { from: 3, to: 9 },
      { from: 5, to: 7 },
      { from: 5, to: 11 },
      { from: 7, to: 9 },
      { from: 7, to: 11 },
      { from: 7, to: 12 },
      { from: 9, to: 10 },
      { from: 10, to: 12 },
      { from: 11, to: 12 },
    ],
  },
  {
    id: 'twin-spires',
    name: 'Twin Spires',
    callsign: 'SECTOR-04',
    difficultyTag: 'BLITZ // SPLIT-START',
    description:
      'Split-command deployment: each faction begins with an HQ and an active Vector Relay across two parallel theaters.',
    nodes: [
      { id: 0, x: 0.18, y: 0.25, owner: 'P1', archetype: 'HQ', initialUnits: 30 },
      { id: 1, x: 1.42, y: 0.75, owner: 'P2', archetype: 'HQ', initialUnits: 30 },
      { id: 2, x: 0.22, y: 0.75, owner: 'P1', archetype: 'RELAY', initialUnits: 18 },
      { id: 3, x: 1.38, y: 0.25, owner: 'P2', archetype: 'RELAY', initialUnits: 18 },
      { id: 4, x: 0.42, y: 0.5, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 15 },
      { id: 5, x: 1.18, y: 0.5, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 15 },
      { id: 6, x: 0.56, y: 0.2, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 12 },
      { id: 7, x: 1.04, y: 0.8, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 12 },
      { id: 8, x: 0.58, y: 0.8, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 20 },
      { id: 9, x: 1.02, y: 0.2, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 20 },
      { id: 10, x: 0.8, y: 0.36, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 14 },
      { id: 11, x: 0.8, y: 0.64, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 14 },
    ],
    lanes: [
      { from: 0, to: 2 },
      { from: 0, to: 4 },
      { from: 0, to: 6 },
      { from: 2, to: 4 },
      { from: 2, to: 8 },
      { from: 4, to: 6 },
      { from: 4, to: 8 },
      { from: 4, to: 10 },
      { from: 4, to: 11 },
      { from: 1, to: 3 },
      { from: 1, to: 5 },
      { from: 1, to: 7 },
      { from: 3, to: 5 },
      { from: 3, to: 9 },
      { from: 5, to: 7 },
      { from: 5, to: 9 },
      { from: 5, to: 11 },
      { from: 5, to: 10 },
      { from: 6, to: 9 },
      { from: 6, to: 10 },
      { from: 7, to: 8 },
      { from: 7, to: 11 },
      { from: 8, to: 11 },
      { from: 9, to: 10 },
      { from: 10, to: 11 },
    ],
  },
  {
    id: 'blackout-grid',
    name: 'Blackout Grid',
    callsign: 'SECTOR-05',
    difficultyTag: 'TACTICAL // LATTICE',
    description:
      'High-density 15-node command lattice. Multi-node swipe dispatches and supply chain staging decide control of the grid.',
    nodes: [
      { id: 0, x: 0.14, y: 0.5, owner: 'P1', archetype: 'HQ', initialUnits: 38 },
      { id: 1, x: 1.46, y: 0.5, owner: 'P2', archetype: 'HQ', initialUnits: 38 },
      { id: 2, x: 0.32, y: 0.24, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 11 },
      { id: 3, x: 1.28, y: 0.76, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 11 },
      { id: 4, x: 0.32, y: 0.76, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 11 },
      { id: 5, x: 1.28, y: 0.24, owner: 'NEUTRAL', archetype: 'OUTPOST', initialUnits: 11 },
      { id: 6, x: 0.44, y: 0.5, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 16 },
      { id: 7, x: 1.16, y: 0.5, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 16 },
      { id: 8, x: 0.62, y: 0.2, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 13 },
      { id: 9, x: 0.98, y: 0.8, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 13 },
      { id: 10, x: 0.62, y: 0.8, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 13 },
      { id: 11, x: 0.98, y: 0.2, owner: 'NEUTRAL', archetype: 'RELAY', initialUnits: 13 },
      { id: 12, x: 0.68, y: 0.5, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 20 },
      { id: 13, x: 0.92, y: 0.5, owner: 'NEUTRAL', archetype: 'FORTRESS', initialUnits: 20 },
      { id: 14, x: 0.8, y: 0.5, owner: 'NEUTRAL', archetype: 'FORGE', initialUnits: 24 },
    ],
    lanes: [
      { from: 0, to: 2 },
      { from: 0, to: 6 },
      { from: 0, to: 4 },
      { from: 2, to: 6 },
      { from: 4, to: 6 },
      { from: 2, to: 8 },
      { from: 4, to: 10 },
      { from: 6, to: 8 },
      { from: 6, to: 12 },
      { from: 6, to: 10 },
      { from: 8, to: 12 },
      { from: 10, to: 12 },
      { from: 1, to: 3 },
      { from: 1, to: 7 },
      { from: 1, to: 5 },
      { from: 3, to: 7 },
      { from: 5, to: 7 },
      { from: 3, to: 9 },
      { from: 5, to: 11 },
      { from: 7, to: 9 },
      { from: 7, to: 13 },
      { from: 7, to: 11 },
      { from: 9, to: 13 },
      { from: 11, to: 13 },
      { from: 8, to: 11 },
      { from: 10, to: 9 },
      { from: 8, to: 14 },
      { from: 11, to: 14 },
      { from: 10, to: 14 },
      { from: 9, to: 14 },
      { from: 12, to: 14 },
      { from: 13, to: 14 },
    ],
  },
];

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function ccw(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/** Strict segment intersection test (excluding shared endpoints) */
export function segmentsIntersect(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  p4: { x: number; y: number },
): boolean {
  const d1 = ccw(p3, p4, p1);
  const d2 = ccw(p3, p4, p2);
  const d3 = ccw(p1, p2, p3);
  const d4 = ccw(p1, p2, p4);

  if (((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) &&
      ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))) {
    return true;
  }
  return false;
}

function pointToSegmentDistance(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (l2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
  return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

/**
 * Generates a 100% rotationally symmetric, planar, fully connected tactical node map from any seed.
 */
export function generateProceduralMap(seedInput: string): TacticalMapDefinition {
  const cleanSeed = (seedInput || 'BLITZ1').trim().toUpperCase().slice(0, 12);
  const rng = new SeededRNG(`GRIDLOCK_MAP_${cleanSeed}`);
  const cx = GAME_CONSTANTS.ARENA_WIDTH / 2; // 0.80
  const cy = GAME_CONSTANTS.ARENA_HEIGHT / 2; // 0.50

  const pairCount = rng.int(5, 7); // 10 to 15 total nodes
  const includeCenterNode = rng.next() < 0.65;
  const minSpacing = 0.215;

  const nodes: MapNodeBlueprint[] = [];
  const mirrorOf = new Map<number, number>();

  // 1. Place HQ pair on far wings
  const hqY = rng.range(0.24, 0.76);
  const hqX = rng.range(0.15, 0.21);
  nodes.push({ id: 0, x: hqX, y: hqY, owner: 'P1', archetype: 'HQ', initialUnits: 36 });
  nodes.push({
    id: 1,
    x: Number((GAME_CONSTANTS.ARENA_WIDTH - hqX).toFixed(3)),
    y: Number((GAME_CONSTANTS.ARENA_HEIGHT - hqY).toFixed(3)),
    owner: 'P2',
    archetype: 'HQ',
    initialUnits: 36,
  });
  mirrorOf.set(0, 1);
  mirrorOf.set(1, 0);

  // Optional center prize node
  let centerId: number | null = null;
  if (includeCenterNode) {
    centerId = 2;
    const centerArchetype: NodeArchetype = rng.pick(['FORGE', 'FORTRESS', 'HQ']);
    nodes.push({
      id: centerId,
      x: cx,
      y: cy,
      owner: 'NEUTRAL',
      archetype: centerArchetype,
      initialUnits: centerArchetype === 'HQ' ? 28 : 22,
    });
    mirrorOf.set(centerId, centerId);
  }

  // Archetype pool for symmetric neutral pairs (guarantees strategic variety)
  const pairArchetypes: NodeArchetype[] = ['FORGE', 'RELAY', 'FORTRESS', 'OUTPOST', 'OUTPOST', 'RELAY'];

  let attempts = 0;
  let placedPairs = 1;
  while (placedPairs < pairCount && attempts < 500) {
    attempts++;
    const x = Number(rng.range(0.24, 0.73).toFixed(3));
    const y = Number(rng.range(0.16, 0.84).toFixed(3));
    const mx = Number((GAME_CONSTANTS.ARENA_WIDTH - x).toFixed(3));
    const my = Number((GAME_CONSTANTS.ARENA_HEIGHT - y).toFixed(3));

    const pA = { x, y };
    const pB = { x: mx, y: my };
    if (dist(pA, pB) < minSpacing) continue;

    let tooClose = false;
    for (const existing of nodes) {
      if (dist(pA, existing) < minSpacing || dist(pB, existing) < minSpacing) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const arch = pairArchetypes[(placedPairs - 1) % pairArchetypes.length];
    const initUnits =
      arch === 'FORTRESS'
        ? rng.int(19, 23)
        : arch === 'FORGE'
          ? rng.int(14, 18)
          : rng.int(11, 15);

    const idA = nodes.length;
    const idB = nodes.length + 1;
    nodes.push({ id: idA, x: pA.x, y: pA.y, owner: 'NEUTRAL', archetype: arch, initialUnits: initUnits });
    nodes.push({ id: idB, x: pB.x, y: pB.y, owner: 'NEUTRAL', archetype: arch, initialUnits: initUnits });
    mirrorOf.set(idA, idB);
    mirrorOf.set(idB, idA);
    placedPairs++;
  }

  // 2. Construct planar symmetric lane graph
  interface CandidateEdge {
    u: number;
    v: number;
    mu: number;
    mv: number;
    d: number;
    gabrielScore: number;
  }

  const seenKeys = new Set<string>();
  const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const candidates: CandidateEdge[] = [];

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = dist(nodes[i], nodes[j]);
      if (d > 0.68) continue;

      const mi = mirrorOf.get(i)!;
      const mj = mirrorOf.get(j)!;
      const k1 = edgeKey(i, j);
      const k2 = edgeKey(mi, mj);
      const canonical = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (seenKeys.has(canonical)) continue;
      seenKeys.add(canonical);

      // Gabriel-like emptiness score: penalize edges where third nodes sit inside the diameter circle
      const mid = { x: (nodes[i].x + nodes[j].x) / 2, y: (nodes[i].y + nodes[j].y) / 2 };
      const rad = d / 2;
      let intruders = 0;
      for (let k = 0; k < nodes.length; k++) {
        if (k === i || k === j) continue;
        if (dist(nodes[k], mid) < rad * 0.92) {
          intruders++;
        }
      }

      candidates.push({
        u: i,
        v: j,
        mu: mi,
        mv: mj,
        d,
        gabrielScore: d + intruders * 0.28,
      });
    }
  }

  candidates.sort((a, b) => a.gabrielScore - b.gabrielScore);

  const lanes: MapLaneBlueprint[] = [];
  const laneSet = new Set<string>();
  const degrees = new Array<number>(nodes.length).fill(0);

  const canAddSingleSegment = (aId: number, bId: number, extraSeg?: [number, number]): boolean => {
    const pA = nodes[aId];
    const pB = nodes[bId];

    // Reject if segment passes right through another node's body
    for (const n of nodes) {
      if (n.id === aId || n.id === bId) continue;
      if (pointToSegmentDistance(n, pA, pB) < 0.085) {
        return false;
      }
    }

    // Reject if segment intersects any existing lane
    for (const l of lanes) {
      if (l.from === aId || l.from === bId || l.to === aId || l.to === bId) continue;
      if (segmentsIntersect(pA, pB, nodes[l.from], nodes[l.to])) {
        return false;
      }
    }

    if (extraSeg) {
      const [eA, eB] = extraSeg;
      if (eA !== aId && eA !== bId && eB !== aId && eB !== bId) {
        if (segmentsIntersect(pA, pB, nodes[eA], nodes[eB])) {
          return false;
        }
      }
    }

    return true;
  };

  for (const cand of candidates) {
    const k1 = edgeKey(cand.u, cand.v);
    const k2 = edgeKey(cand.mu, cand.mv);
    if (laneSet.has(k1)) continue;

    // Limit max degree to 4 so the graph stays crisp and readable
    if (degrees[cand.u] >= 4 || degrees[cand.v] >= 4) continue;
    if (degrees[cand.mu] >= 4 || degrees[cand.mv] >= 4) continue;

    // Skip overly long edges if both endpoints are already well connected
    if (cand.gabrielScore > 0.55 && degrees[cand.u] >= 2 && degrees[cand.v] >= 2) continue;

    const sameEdge = k1 === k2;
    if (sameEdge) {
      if (canAddSingleSegment(cand.u, cand.v)) {
        lanes.push({ from: cand.u, to: cand.v });
        laneSet.add(k1);
        degrees[cand.u]++;
        degrees[cand.v]++;
      }
    } else {
      if (
        canAddSingleSegment(cand.u, cand.v, [cand.mu, cand.mv]) &&
        canAddSingleSegment(cand.mu, cand.mv, [cand.u, cand.v])
      ) {
        lanes.push({ from: cand.u, to: cand.v });
        lanes.push({ from: cand.mu, to: cand.mv });
        laneSet.add(k1);
        laneSet.add(k2);
        degrees[cand.u]++;
        degrees[cand.v]++;
        degrees[cand.mu]++;
        degrees[cand.mv]++;
      }
    }
  }

  // 3. Ensure full graph connectivity (bridge components symmetrically if needed)
  const ensureConnected = () => {
    for (let guard = 0; guard < 10; guard++) {
      const visited = new Set<number>([0]);
      const queue = [0];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const l of lanes) {
          const nxt = l.from === cur ? l.to : l.to === cur ? l.from : -1;
          if (nxt !== -1 && !visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      if (visited.size === nodes.length) break;

      // Find shortest planar bridge between visited and unvisited
      let bestBridge: { u: number; v: number; d: number } | null = null;
      for (const u of visited) {
        for (let v = 0; v < nodes.length; v++) {
          if (visited.has(v)) continue;
          const d = dist(nodes[u], nodes[v]);
          const mu = mirrorOf.get(u)!;
          const mv = mirrorOf.get(v)!;
          const same = edgeKey(u, v) === edgeKey(mu, mv);
          const ok = same
            ? canAddSingleSegment(u, v)
            : canAddSingleSegment(u, v, [mu, mv]) && canAddSingleSegment(mu, mv, [u, v]);
          if (ok && (!bestBridge || d < bestBridge.d)) {
            bestBridge = { u, v, d };
          }
        }
      }

      if (!bestBridge) break;
      const { u, v } = bestBridge;
      const mu = mirrorOf.get(u)!;
      const mv = mirrorOf.get(v)!;
      const k1 = edgeKey(u, v);
      const k2 = edgeKey(mu, mv);
      if (!laneSet.has(k1)) {
        lanes.push({ from: u, to: v });
        laneSet.add(k1);
      }
      if (!laneSet.has(k2)) {
        lanes.push({ from: mu, to: mv });
        laneSet.add(k2);
      }
    }
  };

  ensureConnected();

  return {
    id: `proc-${cleanSeed.toLowerCase()}`,
    name: `Sector ${cleanSeed}`,
    callsign: `PROC-${cleanSeed}`,
    difficultyTag: 'PROCEDURAL // SYMMETRIC',
    description: `Seeded 180-degree symmetric tactical sector (${nodes.length} nodes, ${lanes.length} lanes).`,
    isProcedural: true,
    seed: cleanSeed,
    nodes,
    lanes,
  };
}

export function getMapByIdOrSeed(idOrSeed: string): TacticalMapDefinition {
  const preset = HANDCRAFTED_MAPS.find((m) => m.id === idOrSeed);
  if (preset) return preset;
  if (idOrSeed.startsWith('proc-')) {
    return generateProceduralMap(idOrSeed.slice(5));
  }
  return generateProceduralMap(idOrSeed);
}
