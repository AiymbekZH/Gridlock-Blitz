import { describe, expect, it } from 'vitest';
import {
  ARCHETYPE_SPECS,
  GAME_CONSTANTS,
  GameEngine,
  generateProceduralMap,
  HANDCRAFTED_MAPS,
  runPlaytestBatch,
  segmentsIntersect,
  TacticalMapDefinition,
} from '../src/core';

function assertPlanarAndConnected(map: TacticalMapDefinition) {
  // 1. Equal starting unit parity between P1 and P2
  const p1Units = map.nodes.filter((n) => n.owner === 'P1').reduce((s, n) => s + n.initialUnits, 0);
  const p2Units = map.nodes.filter((n) => n.owner === 'P2').reduce((s, n) => s + n.initialUnits, 0);
  expect(p1Units).toBeGreaterThan(0);
  expect(p1Units).toBe(p2Units);

  // 2. Full graph connectivity via BFS
  const visited = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const lane of map.lanes) {
      const next = lane.from === cur ? lane.to : lane.to === cur ? lane.from : -1;
      if (next !== -1 && !visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  expect(visited.size).toBe(map.nodes.length);

  // 3. Planarity: no two non-incident lanes cross
  for (let i = 0; i < map.lanes.length; i++) {
    for (let j = i + 1; j < map.lanes.length; j++) {
      const l1 = map.lanes[i];
      const l2 = map.lanes[j];
      if (
        l1.from === l2.from ||
        l1.from === l2.to ||
        l1.to === l2.from ||
        l1.to === l2.to
      ) {
        continue;
      }
      const crosses = segmentsIntersect(
        map.nodes[l1.from],
        map.nodes[l1.to],
        map.nodes[l2.from],
        map.nodes[l2.to],
      );
      expect(crosses, `Crossing lanes in ${map.id}: (${l1.from}-${l1.to}) x (${l2.from}-${l2.to})`).toBe(
        false,
      );
    }
  }
}

describe('Tactical Maps & Procedural Generator', () => {
  it('validates all 5 handcrafted tactical maps are symmetric, connected, and planar', () => {
    expect(HANDCRAFTED_MAPS.length).toBeGreaterThanOrEqual(5);
    for (const map of HANDCRAFTED_MAPS) {
      assertPlanarAndConnected(map);
    }
  });

  it('generates deterministic, planar, rotationally symmetric procedural maps', () => {
    const seeds = ['ALPHA1', 'K7X4P9', 'OMEGA9', 'SECTOR7', 'BLITZ90', 'IRON88', 'ZETA42'];
    for (const seed of seeds) {
      const m1 = generateProceduralMap(seed);
      const m2 = generateProceduralMap(seed);
      expect(m1).toEqual(m2);
      assertPlanarAndConnected(m1);

      // Verify 180-degree point symmetry for every node
      for (const n of m1.nodes) {
        const mx = Number((GAME_CONSTANTS.ARENA_WIDTH - n.x).toFixed(3));
        const my = Number((GAME_CONSTANTS.ARENA_HEIGHT - n.y).toFixed(3));
        const partner = m1.nodes.find(
          (cand) => Math.abs(cand.x - mx) < 0.005 && Math.abs(cand.y - my) < 0.005,
        );
        expect(partner).toBeDefined();
        expect(partner!.archetype).toBe(n.archetype);
        expect(partner!.initialUnits).toBe(n.initialUnits);
      }
    }
  });
});

describe('GameEngine Core Mechanics', () => {
  it('dispatches 50% on standard split and all-but-1 on 100% blitz surge', () => {
    const engine = new GameEngine(HANDCRAFTED_MAPS[0]);
    const hq = engine.nodes[0]; // P1 HQ with 36 units
    expect(hq.units).toBe(36);

    const sentSplit = engine.issueCommand({
      actor: 'P1',
      sourceIds: [0],
      targetId: 2,
      ratio: 0.5,
    });
    expect(sentSplit).toBe(1);
    expect(hq.units).toBe(18);
    expect(engine.packets[0].units).toBe(18);
    expect(engine.packets[0].isSurge).toBe(false);

    const sentSurge = engine.issueCommand({
      actor: 'P1',
      sourceIds: [0],
      targetId: 4,
      ratio: 1.0,
    });
    expect(sentSurge).toBe(1);
    expect(hq.units).toBe(1);
    expect(engine.packets[1].units).toBe(17);
    expect(engine.packets[1].isSurge).toBe(true);
  });

  it('coalesces overlapping friendly squadrons on the same lane so badges never hide stacked units', () => {
    const engine = new GameEngine(HANDCRAFTED_MAPS[0]);
    engine.nodes[0].units = 42;
    // Dispatch 21 units (50%), then immediately dispatch 10 units (50% of remaining 21) on the exact same lane
    engine.issueCommand({ actor: 'P1', sourceIds: [0], targetId: 2, ratio: 0.5 });
    engine.issueCommand({ actor: 'P1', sourceIds: [0], targetId: 2, ratio: 0.5 });
    expect(engine.packets.length).toBe(2);

    engine.step();
    // Both packets merge into 1 squadron carrying the exact combined sum (31 units)
    expect(engine.packets.length).toBe(1);
    expect(engine.packets[0].units).toBe(31);
  });

  it('applies Forge +25% production buff, Relay +45% speed buff, and Fortress 1.45x defense armor', () => {
    const testMap: TacticalMapDefinition = {
      id: 'unit-test-arena',
      name: 'Unit Test Arena',
      callsign: 'TEST-01',
      difficultyTag: 'TEST',
      description: 'Controlled archetype test graph',
      nodes: [
        { id: 0, x: 0.2, y: 0.5, owner: 'P1', archetype: 'OUTPOST', initialUnits: 40 },
        { id: 1, x: 0.4, y: 0.2, owner: 'P1', archetype: 'FORGE', initialUnits: 20 },
        { id: 2, x: 0.4, y: 0.8, owner: 'P1', archetype: 'RELAY', initialUnits: 20 },
        { id: 3, x: 0.8, y: 0.5, owner: 'P2', archetype: 'FORTRESS', initialUnits: 16 },
        { id: 4, x: 0.8, y: 0.8, owner: 'P2', archetype: 'OUTPOST', initialUnits: 16 },
      ],
      lanes: [
        { from: 0, to: 1 },
        { from: 0, to: 2 },
        { from: 0, to: 3 },
        { from: 2, to: 4 },
      ],
    };

    const engine = new GameEngine(testMap);
    // Node 0 is connected to friendly FORGE (id 1) and friendly RELAY (id 2)
    const n0 = engine.nodes[0];
    expect(n0.forgeLinks).toBe(1);
    expect(n0.relayLinked).toBe(true);
    expect(n0.effectiveGenPerSec).toBeCloseTo(
      ARCHETYPE_SPECS.OUTPOST.genPerSec * (1 + ARCHETYPE_SPECS.FORGE.adjGenBonus),
      4,
    );
    expect(n0.speedBonusMult).toBeCloseTo(1 + ARCHETYPE_SPECS.RELAY.speedBonus, 4);

    // Send 20 units at Fortress (16 units * 1.45 armor = 23.2 effective HP -> Fortress holds!)
    n0.units = 40;
    engine.issueCommand({ actor: 'P1', sourceIds: [0], targetId: 3, ratio: 0.5 });
    // Send 19 units from Relay (20 -> 19 surge) at standard Outpost (16 units * 1.0 armor -> Captured!)
    engine.issueCommand({ actor: 'P1', sourceIds: [2], targetId: 4, ratio: 1.0 });

    for (let t = 0; t < 60; t++) {
      engine.step();
    }

    expect(engine.nodes[3].owner).toBe('P2'); // Fortress survived 20 attackers!
    expect(engine.nodes[4].owner).toBe('P1'); // Standard Outpost fell to 19 attackers!
  });

  it('resolves head-on mid-lane squadron interceptions 1-for-1', () => {
    const duelMap: TacticalMapDefinition = {
      id: 'duel-lane',
      name: 'Duel Lane',
      callsign: 'TEST-02',
      difficultyTag: 'TEST',
      description: 'Single lane clash test',
      nodes: [
        { id: 0, x: 0.3, y: 0.5, owner: 'P1', archetype: 'HQ', initialUnits: 40 },
        { id: 1, x: 0.9, y: 0.5, owner: 'P2', archetype: 'HQ', initialUnits: 20 },
      ],
      lanes: [{ from: 0, to: 1 }],
    };

    const engine = new GameEngine(duelMap);
    engine.issueCommand({ actor: 'P1', sourceIds: [0], targetId: 1, ratio: 0.5 }); // 20 units
    engine.issueCommand({ actor: 'P2', sourceIds: [1], targetId: 0, ratio: 0.5 }); // 10 units

    let sawClashEvent = false;
    for (let i = 0; i < 35; i++) {
      const events = engine.step();
      if (events.some((e) => e.type === 'LANE_CLASH')) {
        sawClashEvent = true;
        break;
      }
    }

    expect(sawClashEvent).toBe(true);
    expect(engine.stats.P1.laneInterceptions).toBeGreaterThan(0);
    // P2's 10-unit packet should be wiped out, leaving P1's packet with ~10 surviving units
    const p1Pkt = engine.packets.find((p) => p.owner === 'P1');
    const p2Pkt = engine.packets.find((p) => p.owner === 'P2' && p.units > 0.1);
    expect(p2Pkt).toBeUndefined();
    expect(p1Pkt?.units).toBeCloseTo(10, 1);
  });

  it('activates 1.75x Overdrive in the final 20 seconds and ends at 90s clock expiration', () => {
    const engine = new GameEngine(HANDCRAFTED_MAPS[0]);
    let overdriveTriggered = false;

    const totalTicks = GAME_CONSTANTS.MATCH_DURATION_SEC * GAME_CONSTANTS.TICK_RATE;
    for (let t = 0; t < totalTicks; t++) {
      const events = engine.step();
      if (events.some((e) => e.type === 'OVERDRIVE_START')) {
        overdriveTriggered = true;
        expect(engine.remainingSec).toBeLessThanOrEqual(20);
      }
    }

    expect(overdriveTriggered).toBe(true);
    expect(engine.status).toBe('FINISHED');
    expect(engine.elapsedSec).toBe(90);
  });

  it('awards instant Knockout Victory when all enemy nodes and packets are eliminated', () => {
    const koMap: TacticalMapDefinition = {
      id: 'ko-map',
      name: 'KO Arena',
      callsign: 'TEST-03',
      difficultyTag: 'TEST',
      description: 'Knockout test',
      nodes: [
        { id: 0, x: 0.3, y: 0.5, owner: 'P1', archetype: 'HQ', initialUnits: 80 },
        { id: 1, x: 0.6, y: 0.5, owner: 'P2', archetype: 'OUTPOST', initialUnits: 8 },
      ],
      lanes: [{ from: 0, to: 1 }],
    };

    const engine = new GameEngine(koMap);
    engine.issueCommand({ actor: 'P1', sourceIds: [0], targetId: 1, ratio: 1.0 });

    for (let i = 0; i < 60 && engine.status === 'RUNNING'; i++) {
      engine.step();
    }

    expect(engine.status).toBe('FINISHED');
    expect(engine.winner).toBe('P1');
    expect(engine.winReason).toBe('KNOCKOUT');
    expect(engine.elapsedSec).toBeLessThan(5);
  });
});

describe('Tactical AI Profiles & Headless Arena', () => {
  it('demonstrates clear skill superiority of OVERLORD over RECRUIT across maps', () => {
    const report = runPlaytestBatch('OVERLORD', 'RECRUIT', 10);
    expect(report.totalMatches).toBe(10);
    expect(report.p1Wins).toBeGreaterThanOrEqual(8);
  });
});
