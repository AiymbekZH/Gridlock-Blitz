import {
  ARCHETYPE_SPECS,
  DispatchCommand,
  Faction,
  FactionStats,
  GAME_CONSTANTS,
  GameEvent,
  GameNode,
  GameStateSnapshot,
  LaneEdge,
  TacticalMapDefinition,
  TelemetrySample,
  TroopPacket,
  WinReason,
} from './types';

export interface RoutePreview {
  sourceId: number;
  nextHopId: number;
  targetId: number;
  isDirect: boolean;
  path: number[];
}

function makeLaneId(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function createEmptyStats(): FactionStats {
  return {
    nodesControlled: 0,
    stationedUnits: 0,
    transitUnits: 0,
    totalUnits: 0,
    score: 0,
    dominanceRatio: 0.5,
    nodesCaptured: 0,
    unitsGenerated: 0,
    unitsLost: 0,
    dispatchesSent: 0,
    surgesTriggered: 0,
    laneInterceptions: 0,
    peakUnits: 0,
  };
}

export class GameEngine {
  readonly map: TacticalMapDefinition;
  nodes: GameNode[] = [];
  lanes: LaneEdge[] = [];
  packets: TroopPacket[] = [];

  tick = 0;
  elapsedSec = 0;
  remainingSec: number = GAME_CONSTANTS.MATCH_DURATION_SEC;
  isOverdrive = false;
  status: 'RUNNING' | 'PAUSED' | 'FINISHED' = 'RUNNING';
  winner: Faction | 'DRAW' | null = null;
  winReason: WinReason | null = null;

  stats: Record<Faction, FactionStats> = {
    P1: createEmptyStats(),
    P2: createEmptyStats(),
  };

  history: TelemetrySample[] = [];

  private nextPacketId = 1;
  private adjacency = new Map<number, number[]>();
  private laneMap = new Map<string, LaneEdge>();
  private pendingEvents: GameEvent[] = [];

  constructor(map: TacticalMapDefinition) {
    this.map = map;
    this.reset();
  }

  reset(): void {
    this.tick = 0;
    this.elapsedSec = 0;
    this.remainingSec = GAME_CONSTANTS.MATCH_DURATION_SEC;
    this.isOverdrive = false;
    this.status = 'RUNNING';
    this.winner = null;
    this.winReason = null;
    this.nextPacketId = 1;
    this.packets = [];
    this.pendingEvents = [];
    this.history = [];
    this.stats = {
      P1: createEmptyStats(),
      P2: createEmptyStats(),
    };

    this.nodes = this.map.nodes.map((bp) => {
      const spec = ARCHETYPE_SPECS[bp.archetype];
      return {
        id: bp.id,
        x: bp.x,
        y: bp.y,
        owner: bp.owner,
        archetype: bp.archetype,
        units: bp.initialUnits,
        maxUnits: spec.maxUnits,
        baseGenPerSec: spec.genPerSec,
        effectiveGenPerSec: bp.owner === 'NEUTRAL' ? 0 : spec.genPerSec,
        defenseMult: spec.defenseMult,
        speedBonusMult: 1,
        forgeLinks: 0,
        relayLinked: bp.archetype === 'RELAY',
        lastCapturedTick: -999,
        lastImpactTick: -999,
      };
    });

    this.adjacency.clear();
    this.laneMap.clear();
    this.lanes = [];

    for (const node of this.nodes) {
      this.adjacency.set(node.id, []);
    }

    for (const l of this.map.lanes) {
      const id = makeLaneId(l.from, l.to);
      if (this.laneMap.has(id)) continue;
      const nA = this.nodes[l.from];
      const nB = this.nodes[l.to];
      if (!nA || !nB) continue;
      const length = Math.hypot(nB.x - nA.x, nB.y - nA.y);
      const edge: LaneEdge = {
        id,
        a: Math.min(l.from, l.to),
        b: Math.max(l.from, l.to),
        length: Math.max(0.08, length),
      };
      this.lanes.push(edge);
      this.laneMap.set(id, edge);
      this.adjacency.get(l.from)!.push(l.to);
      this.adjacency.get(l.to)!.push(l.from);
    }

    this.recomputeNodeBuffs();
    this.recomputeStats();
    this.recordTelemetrySample();
  }

  getNeighbors(nodeId: number): number[] {
    return this.adjacency.get(nodeId) ?? [];
  }

  areConnected(a: number, b: number): boolean {
    return this.laneMap.has(makeLaneId(a, b));
  }

  getLane(a: number, b: number): LaneEdge | undefined {
    return this.laneMap.get(makeLaneId(a, b));
  }

  /**
   * Determines how a selected friendly node routes troops toward targetId:
   * 1. Direct lane if adjacent.
   * 2. Shortest friendly-corridor next-hop if reachable through friendly nodes.
   * 3. Forward staging hop toward the friendly border node closest to targetId.
   */
  resolveDispatchRoute(actor: Faction, sourceId: number, targetId: number): RoutePreview | null {
    if (sourceId === targetId) return null;
    const source = this.nodes[sourceId];
    const target = this.nodes[targetId];
    if (!source || !target || source.owner !== actor) return null;

    if (this.areConnected(sourceId, targetId)) {
      return {
        sourceId,
        nextHopId: targetId,
        targetId,
        isDirect: true,
        path: [sourceId, targetId],
      };
    }

    // Dijkstra through friendly nodes from sourceId
    const distMap = new Map<number, number>();
    const prevMap = new Map<number, number>();
    const visited = new Set<number>();
    distMap.set(sourceId, 0);

    const queue: number[] = [sourceId];
    while (queue.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < queue.length; i++) {
        if ((distMap.get(queue[i]) ?? Infinity) < (distMap.get(queue[bestIdx]) ?? Infinity)) {
          bestIdx = i;
        }
      }
      const cur = queue.splice(bestIdx, 1)[0];
      if (visited.has(cur)) continue;
      visited.add(cur);

      if (cur === targetId) break;
      // Only traverse outward through friendly nodes
      if (cur !== sourceId && this.nodes[cur].owner !== actor) continue;

      const curDist = distMap.get(cur) ?? Infinity;
      for (const nxt of this.getNeighbors(cur)) {
        if (visited.has(nxt)) continue;
        // Can step into friendly nodes OR directly into targetId
        if (this.nodes[nxt].owner !== actor && nxt !== targetId) continue;
        const lane = this.getLane(cur, nxt)!;
        const stepCost = lane.length / Math.max(1, this.nodes[cur].speedBonusMult);
        const cand = curDist + stepCost;
        if (cand < (distMap.get(nxt) ?? Infinity)) {
          distMap.set(nxt, cand);
          prevMap.set(nxt, cur);
          queue.push(nxt);
        }
      }
    }

    const buildPathTo = (goalId: number): number[] => {
      const path: number[] = [];
      let cur: number | undefined = goalId;
      while (cur !== undefined) {
        path.unshift(cur);
        cur = prevMap.get(cur);
      }
      return path;
    };

    if (distMap.has(targetId)) {
      const path = buildPathTo(targetId);
      if (path.length >= 2) {
        return {
          sourceId,
          nextHopId: path[1],
          targetId,
          isDirect: path.length === 2,
          path,
        };
      }
    }

    // Fallback: stage toward the reachable friendly frontier node closest to target
    let bestFrontierId: number | null = null;
    let bestGeoDist = Math.hypot(target.x - source.x, target.y - source.y) - 0.04;

    for (const friendlyId of visited) {
      if (friendlyId === sourceId) continue;
      const fn = this.nodes[friendlyId];
      if (fn.owner !== actor) continue;
      const d = Math.hypot(target.x - fn.x, target.y - fn.y);
      if (d < bestGeoDist) {
        bestGeoDist = d;
        bestFrontierId = friendlyId;
      }
    }

    if (bestFrontierId !== null) {
      const path = buildPathTo(bestFrontierId);
      if (path.length >= 2) {
        return {
          sourceId,
          nextHopId: path[1],
          targetId: bestFrontierId,
          isDirect: false,
          path,
        };
      }
    }

    return null;
  }

  /**
   * Executes a player or AI dispatch command across one or more friendly nodes.
   * Returns number of squadrons launched.
   */
  issueCommand(cmd: DispatchCommand): number {
    if (this.status !== 'RUNNING') return 0;
    const clampedRatio = cmd.ratio >= 0.9 ? 1.0 : 0.5;
    const isSurge = clampedRatio >= 0.95;
    const uniqueSources = Array.from(new Set(cmd.sourceIds));
    let launched = 0;

    for (const srcId of uniqueSources) {
      const route = this.resolveDispatchRoute(cmd.actor, srcId, cmd.targetId);
      if (!route) continue;
      const srcNode = this.nodes[srcId];
      if (!srcNode || srcNode.owner !== cmd.actor) continue;

      const available = Math.floor(srcNode.units);
      if (available < 2) continue;

      const sendCount = isSurge
        ? Math.max(1, available - 1)
        : Math.max(1, Math.floor(srcNode.units * 0.5));

      if (sendCount < 1 || srcNode.units - sendCount < 0.5) continue;

      const lane = this.getLane(srcId, route.nextHopId);
      if (!lane) continue;

      srcNode.units -= sendCount;
      const speed = GAME_CONSTANTS.BASE_PACKET_SPEED * srcNode.speedBonusMult;
      const boosted = srcNode.speedBonusMult > (this.isOverdrive ? GAME_CONSTANTS.OVERDRIVE_SPEED_MULT + 0.05 : 1.05);

      const packet: TroopPacket = {
        id: this.nextPacketId++,
        owner: cmd.actor,
        fromId: srcId,
        toId: route.nextHopId,
        laneId: lane.id,
        units: sendCount,
        progress: 0.04,
        progressPerSec: speed / lane.length,
        speed,
        isSurge,
        boosted,
      };

      this.packets.push(packet);
      this.stats[cmd.actor].dispatchesSent++;
      if (isSurge) {
        this.stats[cmd.actor].surgesTriggered++;
      }

      this.pendingEvents.push({
        type: 'DISPATCH',
        actor: cmd.actor,
        fromId: srcId,
        toId: route.nextHopId,
        units: sendCount,
        isSurge,
        boosted,
      });
      launched++;
    }

    if (launched > 0) {
      this.recomputeStats();
    }
    return launched;
  }

  /**
   * Advances deterministic simulation by 1 fixed tick (0.05s at 20Hz).
   */
  step(): GameEvent[] {
    if (this.status !== 'RUNNING') {
      return [];
    }

    this.tick++;
    this.elapsedSec = Number((this.tick * GAME_CONSTANTS.TICK_DT).toFixed(3));
    this.remainingSec = Math.max(0, Number((GAME_CONSTANTS.MATCH_DURATION_SEC - this.elapsedSec).toFixed(3)));

    if (!this.isOverdrive && this.remainingSec <= GAME_CONSTANTS.OVERDRIVE_REMAINING_SEC) {
      this.isOverdrive = true;
      this.pendingEvents.push({ type: 'OVERDRIVE_START' });
    }

    this.recomputeNodeBuffs();

    // 1. Unit generation on controlled nodes
    for (const node of this.nodes) {
      if (node.owner === 'NEUTRAL') continue;
      if (node.units < node.maxUnits) {
        const delta = Math.min(
          node.maxUnits - node.units,
          node.effectiveGenPerSec * GAME_CONSTANTS.TICK_DT,
        );
        node.units += delta;
        this.stats[node.owner].unitsGenerated += delta;
      } else if (node.units > node.maxUnits * GAME_CONSTANTS.OVERCHARGE_CAP_MULT) {
        node.units = node.maxUnits * GAME_CONSTANTS.OVERCHARGE_CAP_MULT;
      }
    }

    // 2. Advance active troop packets
    for (const pkt of this.packets) {
      pkt.progress += pkt.progressPerSec * GAME_CONSTANTS.TICK_DT;
    }

    // 2b. Merge overlapping friendly squadrons on the same lane & direction so unit badges never hide stacked troops
    this.coalesceFriendlyLanePackets();

    // 3. Resolve head-on mid-lane clashes
    this.resolveMidLaneClashes();

    // 4. Resolve packet arrivals at target nodes
    const remainingPackets: TroopPacket[] = [];
    for (const pkt of this.packets) {
      if (pkt.units <= 0.05) continue;
      if (pkt.progress >= 1.0) {
        this.resolvePacketArrival(pkt);
      } else {
        remainingPackets.push(pkt);
      }
    }
    this.packets = remainingPackets;

    // 5. Recompute faction totals & telemetry
    this.recomputeStats();

    if (this.tick % GAME_CONSTANTS.TICK_RATE === 0) {
      this.recordTelemetrySample();
    }

    // 6. Check victory conditions
    this.checkMatchCompletion();

    const emitted = this.pendingEvents;
    this.pendingEvents = [];
    return emitted;
  }

  drainEvents(): GameEvent[] {
    const out = this.pendingEvents;
    this.pendingEvents = [];
    return out;
  }

  forfeit(loser: Faction): void {
    if (this.status === 'FINISHED') return;
    this.status = 'FINISHED';
    this.winner = loser === 'P1' ? 'P2' : 'P1';
    this.winReason = 'FORFEIT';
    this.recordTelemetrySample();
    this.pendingEvents.push({
      type: 'MATCH_END',
      winner: this.winner,
      reason: 'FORFEIT',
    });
  }

  private recomputeNodeBuffs(): void {
    const genMult = this.isOverdrive ? GAME_CONSTANTS.OVERDRIVE_GEN_MULT : 1.0;
    const overdriveSpd = this.isOverdrive ? GAME_CONSTANTS.OVERDRIVE_SPEED_MULT : 1.0;

    for (const node of this.nodes) {
      if (node.owner === 'NEUTRAL') {
        node.forgeLinks = 0;
        node.relayLinked = false;
        node.effectiveGenPerSec = 0;
        node.speedBonusMult = 1;
        continue;
      }

      let forgeLinks = 0;
      let relayLinked = node.archetype === 'RELAY';
      for (const nbId of this.getNeighbors(node.id)) {
        const nb = this.nodes[nbId];
        if (nb.owner === node.owner) {
          if (nb.archetype === 'FORGE') forgeLinks++;
          if (nb.archetype === 'RELAY') relayLinked = true;
        }
      }

      node.forgeLinks = forgeLinks;
      node.relayLinked = relayLinked;
      node.effectiveGenPerSec =
        node.baseGenPerSec * (1 + forgeLinks * ARCHETYPE_SPECS.FORGE.adjGenBonus) * genMult;
      node.speedBonusMult =
        (relayLinked ? 1 + ARCHETYPE_SPECS.RELAY.speedBonus : 1.0) * overdriveSpd;
    }
  }

  private coalesceFriendlyLanePackets(): void {
    if (this.packets.length < 2) return;

    for (let i = 0; i < this.packets.length; i++) {
      const a = this.packets[i];
      if (a.units <= 0.05) continue;

      for (let j = i + 1; j < this.packets.length; j++) {
        const b = this.packets[j];
        if (b.units <= 0.05) continue;
        if (a.owner !== b.owner) continue;
        if (a.fromId !== b.fromId || a.toId !== b.toId) continue;

        if (Math.abs(a.progress - b.progress) <= 0.14) {
          const combined = a.units + b.units;
          a.progress = (a.progress * a.units + b.progress * b.units) / combined;
          a.progressPerSec =
            (a.progressPerSec * a.units + b.progressPerSec * b.units) / combined;
          a.speed = (a.speed * a.units + b.speed * b.units) / combined;
          a.units = combined;
          a.isSurge = a.isSurge || b.isSurge;
          a.boosted = a.boosted || b.boosted;
          b.units = 0;
        }
      }
    }
  }

  private resolveMidLaneClashes(): void {
    if (this.packets.length < 2) return;

    const byLane = new Map<string, TroopPacket[]>();
    for (const pkt of this.packets) {
      if (pkt.units <= 0.05) continue;
      let list = byLane.get(pkt.laneId);
      if (!list) {
        list = [];
        byLane.set(pkt.laneId, list);
      }
      list.push(pkt);
    }

    for (const [, list] of byLane) {
      if (list.length < 2) continue;
      const p1List = list.filter((p) => p.owner === 'P1').sort((a, b) => b.progress - a.progress);
      const p2List = list.filter((p) => p.owner === 'P2').sort((a, b) => b.progress - a.progress);
      if (p1List.length === 0 || p2List.length === 0) continue;

      let totalLaneClash = 0;
      let clashX = 0;
      let clashY = 0;

      for (const a of p1List) {
        if (a.units <= 0.05) continue;
        for (const b of p2List) {
          if (b.units <= 0.05) continue;
          if (a.fromId === b.toId && a.toId === b.fromId) {
            // Opposing directions on same lane: check crossover
            if (a.progress + b.progress >= 1.0) {
              const fought = Math.min(a.units, b.units);
              a.units -= fought;
              b.units -= fought;
              this.stats.P1.unitsLost += fought;
              this.stats.P2.unitsLost += fought;
              this.stats.P1.laneInterceptions++;
              this.stats.P2.laneInterceptions++;

              const tFromA = Math.max(0.1, Math.min(0.9, (a.progress + (1 - b.progress)) * 0.5));
              const nFrom = this.nodes[a.fromId];
              const nTo = this.nodes[a.toId];
              clashX = nFrom.x + (nTo.x - nFrom.x) * tFromA;
              clashY = nFrom.y + (nTo.y - nFrom.y) * tFromA;
              totalLaneClash += fought;
            }
          }
          if (a.units <= 0.05) break;
        }
      }

      if (totalLaneClash > 0.25) {
        this.pendingEvents.push({
          type: 'LANE_CLASH',
          x: clashX,
          y: clashY,
          unitsDestroyed: totalLaneClash,
        });
      }
    }
  }

  private resolvePacketArrival(pkt: TroopPacket): void {
    const target = this.nodes[pkt.toId];
    if (!target) return;

    if (target.owner === pkt.owner) {
      const capLimit = target.maxUnits * GAME_CONSTANTS.OVERCHARGE_CAP_MULT;
      target.units = Math.min(capLimit, target.units + pkt.units);
      return;
    }

    // Hostile or neutral combat
    target.lastImpactTick = this.tick;
    const effectiveDamage = pkt.units / target.defenseMult;
    const armored = target.defenseMult > 1.15;

    if (target.units > effectiveDamage) {
      target.units -= effectiveDamage;
      this.stats[pkt.owner].unitsLost += pkt.units;
      if (target.owner !== 'NEUTRAL') {
        this.stats[target.owner].unitsLost += effectiveDamage;
      }
      this.pendingEvents.push({
        type: 'NODE_IMPACT',
        nodeId: target.id,
        x: target.x,
        y: target.y,
        attacker: pkt.owner,
        defender: target.owner,
        amount: pkt.units,
        armored,
      });
    } else {
      // Node captured!
      const prevOwner = target.owner;
      const attackersSpent = target.units * target.defenseMult;
      const surviving = Math.max(1, pkt.units - attackersSpent);

      this.stats[pkt.owner].unitsLost += attackersSpent;
      if (prevOwner !== 'NEUTRAL') {
        this.stats[prevOwner].unitsLost += target.units;
      }
      this.stats[pkt.owner].nodesCaptured++;

      target.owner = pkt.owner;
      target.units = surviving;
      target.lastCapturedTick = this.tick;

      this.pendingEvents.push({
        type: 'NODE_CAPTURED',
        nodeId: target.id,
        x: target.x,
        y: target.y,
        newOwner: pkt.owner,
        prevOwner,
        archetype: target.archetype,
        remainingUnits: surviving,
      });
    }
  }

  private recomputeStats(): void {
    for (const faction of ['P1', 'P2'] as const) {
      const st = this.stats[faction];
      st.nodesControlled = 0;
      st.stationedUnits = 0;
      st.transitUnits = 0;
      let territoryPts = 0;

      for (const n of this.nodes) {
        if (n.owner === faction) {
          st.nodesControlled++;
          st.stationedUnits += n.units;
          territoryPts += ARCHETYPE_SPECS[n.archetype].territoryValue;
        }
      }

      for (const p of this.packets) {
        if (p.owner === faction) {
          st.transitUnits += p.units;
        }
      }

      st.totalUnits = st.stationedUnits + st.transitUnits;
      if (st.totalUnits > st.peakUnits) {
        st.peakUnits = st.totalUnits;
      }
      st.score = Math.round(territoryPts + st.totalUnits);
    }

    const totalScore = this.stats.P1.score + this.stats.P2.score;
    if (totalScore > 0) {
      this.stats.P1.dominanceRatio = this.stats.P1.score / totalScore;
      this.stats.P2.dominanceRatio = this.stats.P2.score / totalScore;
    } else {
      this.stats.P1.dominanceRatio = 0.5;
      this.stats.P2.dominanceRatio = 0.5;
    }
  }

  private recordTelemetrySample(): void {
    const last = this.history[this.history.length - 1];
    const timeSec = Math.round(this.elapsedSec * 10) / 10;
    const sample: TelemetrySample = {
      timeSec,
      p1Score: this.stats.P1.score,
      p2Score: this.stats.P2.score,
      p1Units: Math.round(this.stats.P1.totalUnits),
      p2Units: Math.round(this.stats.P2.totalUnits),
      p1Nodes: this.stats.P1.nodesControlled,
      p2Nodes: this.stats.P2.nodesControlled,
      p1Dominance: Number(this.stats.P1.dominanceRatio.toFixed(4)),
    };

    if (last && Math.abs(last.timeSec - timeSec) < 0.05) {
      this.history[this.history.length - 1] = sample;
    } else {
      this.history.push(sample);
    }
  }

  private checkMatchCompletion(): void {
    if (this.status !== 'RUNNING') return;

    if (this.tick > 10) {
      const p1Alive = this.stats.P1.nodesControlled > 0 || this.stats.P1.transitUnits >= 0.9;
      const p2Alive = this.stats.P2.nodesControlled > 0 || this.stats.P2.transitUnits >= 0.9;

      if (!p1Alive && !p2Alive) {
        this.finishMatch('DRAW', 'DRAW');
        return;
      }
      if (!p2Alive) {
        this.finishMatch('P1', 'KNOCKOUT');
        return;
      }
      if (!p1Alive) {
        this.finishMatch('P2', 'KNOCKOUT');
        return;
      }
    }

    if (this.tick >= GAME_CONSTANTS.MATCH_DURATION_SEC * GAME_CONSTANTS.TICK_RATE) {
      const s1 = this.stats.P1.score;
      const s2 = this.stats.P2.score;
      if (s1 > s2) {
        this.finishMatch('P1', 'TIME_DOMINANCE');
      } else if (s2 > s1) {
        this.finishMatch('P2', 'TIME_DOMINANCE');
      } else if (this.stats.P1.totalUnits > this.stats.P2.totalUnits + 0.5) {
        this.finishMatch('P1', 'TIME_DOMINANCE');
      } else if (this.stats.P2.totalUnits > this.stats.P1.totalUnits + 0.5) {
        this.finishMatch('P2', 'TIME_DOMINANCE');
      } else {
        this.finishMatch('DRAW', 'DRAW');
      }
    }
  }

  private finishMatch(winner: Faction | 'DRAW', reason: WinReason): void {
    this.status = 'FINISHED';
    this.winner = winner;
    this.winReason = reason;
    this.recordTelemetrySample();
    this.pendingEvents.push({
      type: 'MATCH_END',
      winner,
      reason,
    });
  }

  getSnapshot(): GameStateSnapshot {
    return {
      mapId: this.map.id,
      mapName: this.map.name,
      tick: this.tick,
      elapsedSec: this.elapsedSec,
      remainingSec: this.remainingSec,
      isOverdrive: this.isOverdrive,
      status: this.status,
      winner: this.winner,
      winReason: this.winReason,
      nodes: this.nodes.map((n) => ({ ...n })),
      lanes: this.lanes.map((l) => ({ ...l })),
      packets: this.packets.map((p) => ({ ...p })),
      stats: {
        P1: { ...this.stats.P1 },
        P2: { ...this.stats.P2 },
      },
      history: [...this.history],
    };
  }

  applySnapshot(snap: GameStateSnapshot): void {
    this.tick = snap.tick;
    this.elapsedSec = snap.elapsedSec;
    this.remainingSec = snap.remainingSec;
    this.isOverdrive = snap.isOverdrive;
    this.status = snap.status;
    this.winner = snap.winner;
    this.winReason = snap.winReason;
    this.nodes = snap.nodes.map((n) => ({ ...n }));
    this.packets = snap.packets.map((p) => ({ ...p }));
    this.stats = {
      P1: { ...snap.stats.P1 },
      P2: { ...snap.stats.P2 },
    };
    if (snap.history && snap.history.length > 0) {
      this.history = [...snap.history];
    }
  }
}
