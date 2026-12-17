import { GameEngine } from './engine';
import { SeededRNG } from './rng';
import { AIDifficulty, DispatchCommand, Faction, GameNode } from './types';

interface AIProfileTuning {
  initialDelayTicks: [number, number];
  decisionIntervalTicks: number;
  maxCommandsPerCycle: number;
  minReserveUnits: number;
  attackSafetyMargin: number;
  maxCoordinatedSources: number;
  allowSurge: boolean;
  surgeMinElapsedSec: number;
  backlineForwardThreshold: number;
  defendAwareness: number;
  jitter: number;
}

const AI_TUNING: Record<AIDifficulty, AIProfileTuning> = {
  RECRUIT: {
    initialDelayTicks: [48, 62], // 2.4s - 3.1s opening grace period
    decisionIntervalTicks: 50, // ~2.50s (~24 APM)
    maxCommandsPerCycle: 1,
    minReserveUnits: 14,
    attackSafetyMargin: 1.42,
    maxCoordinatedSources: 1,
    allowSurge: false,
    surgeMinElapsedSec: 999,
    backlineForwardThreshold: 50,
    defendAwareness: 0.25,
    jitter: 0.35,
  },
  TACTICIAN: {
    initialDelayTicks: [32, 44], // 1.6s - 2.2s human reaction start
    decisionIntervalTicks: 33, // ~1.65s (~36 APM — fair skilled human pace)
    maxCommandsPerCycle: 1,
    minReserveUnits: 10,
    attackSafetyMargin: 1.24,
    maxCoordinatedSources: 2,
    allowSurge: true,
    surgeMinElapsedSec: 55, // Only uses 100% surge in endgame / Overdrive!
    backlineForwardThreshold: 30,
    defendAwareness: 0.72,
    jitter: 0.16,
  },
  OVERLORD: {
    initialDelayTicks: [18, 26], // 0.9s - 1.3s sharp start
    decisionIntervalTicks: 18, // ~0.90s (~75 APM — tough boss, still human-beatable)
    maxCommandsPerCycle: 2,
    minReserveUnits: 6,
    attackSafetyMargin: 1.07,
    maxCoordinatedSources: 3,
    allowSurge: true,
    surgeMinElapsedSec: 20, // No frame-1 HQ all-in neutral cheese
    backlineForwardThreshold: 18,
    defendAwareness: 0.95,
    jitter: 0.05,
  },
};

export class TacticalAIController {
  readonly faction: Faction;
  difficulty: AIDifficulty;
  private rng: SeededRNG;
  private nextThinkTick = 0;
  private actionTimestamps: number[] = [];

  constructor(faction: Faction, difficulty: AIDifficulty, seed: string | number = 'AI_DEFAULT') {
    this.faction = faction;
    this.difficulty = difficulty;
    this.rng = new SeededRNG(`${seed}_${faction}_${difficulty}`);
    const [minDelay, maxDelay] = AI_TUNING[difficulty].initialDelayTicks;
    this.nextThinkTick = this.rng.int(minDelay, maxDelay);
  }

  setDifficulty(difficulty: AIDifficulty): void {
    this.difficulty = difficulty;
  }

  /** Rolling actions-per-minute telemetry over last 15s of match time */
  getAPM(currentElapsedSec: number): number {
    const cutoff = currentElapsedSec - 15;
    this.actionTimestamps = this.actionTimestamps.filter((t) => t >= cutoff);
    const windowSec = Math.max(3, Math.min(15, currentElapsedSec));
    return Math.round((this.actionTimestamps.length / windowSec) * 60);
  }

  update(engine: GameEngine): DispatchCommand[] {
    if (engine.status !== 'RUNNING') return [];
    if (engine.tick < this.nextThinkTick) return [];

    const tuning = AI_TUNING[this.difficulty];
    this.nextThinkTick =
      engine.tick + tuning.decisionIntervalTicks + this.rng.int(-3, 4);

    const commands = this.computeDecisions(engine, tuning);
    for (const cmd of commands) {
      const sent = engine.issueCommand(cmd);
      if (sent > 0) {
        this.actionTimestamps.push(engine.elapsedSec);
      }
    }
    return commands;
  }

  private computeDecisions(engine: GameEngine, tuning: AIProfileTuning): DispatchCommand[] {
    const me = this.faction;
    const enemy: Faction = me === 'P1' ? 'P2' : 'P1';
    const myNodes = engine.nodes.filter((n) => n.owner === me);
    if (myNodes.length === 0) return [];

    const incomingFriendly = new Array<number>(engine.nodes.length).fill(0);
    const incomingEnemy = new Array<number>(engine.nodes.length).fill(0);
    for (const pkt of engine.packets) {
      if (pkt.owner === me) {
        incomingFriendly[pkt.toId] += pkt.units;
      } else {
        incomingEnemy[pkt.toId] += pkt.units;
      }
    }

    const distToFront = this.computeDistanceToFront(engine, me);
    const committedSources = new Set<number>();
    const commands: DispatchCommand[] = [];
    const canSurgeNow = tuning.allowSurge && engine.elapsedSec >= tuning.surgeMinElapsedSec;

    const getDeployable = (node: GameNode, ratio: 0.5 | 1.0): number => {
      const threatNeed = (incomingEnemy[node.id] / node.defenseMult) * 1.1;
      const touchesEnemy = engine.getNeighbors(node.id).some((id) => engine.nodes[id].owner === enemy);
      const minKeep = touchesEnemy ? Math.max(tuning.minReserveUnits, threatNeed) : Math.max(2, threatNeed);
      if (node.units - minKeep < 3) return 0;

      if (ratio >= 0.95) {
        const maxAdjEnemy = Math.max(
          0,
          ...engine
            .getNeighbors(node.id)
            .filter((id) => engine.nodes[id].owner === enemy)
            .map((id) => engine.nodes[id].units),
        );
        if (maxAdjEnemy > 14 && engine.remainingSec > 12) return 0;
        return Math.max(0, Math.floor(node.units) - 1);
      }

      const half = Math.floor(node.units * 0.5);
      return node.units - half >= minKeep * 0.75 ? half : 0;
    };

    // 1. DEFENSIVE REINFORCEMENT: Rescue threatened friendly frontline nodes
    if (commands.length < tuning.maxCommandsPerCycle && this.rng.next() <= tuning.defendAwareness) {
      const threatened = myNodes
        .filter((n) => {
          const net = n.units + incomingFriendly[n.id] - incomingEnemy[n.id] / n.defenseMult;
          return incomingEnemy[n.id] > 4 && net < 4;
        })
        .sort((a, b) => ARCHETYPE_SPECS_WEIGHT(b) - ARCHETYPE_SPECS_WEIGHT(a));

      for (const defNode of threatened) {
        if (commands.length >= tuning.maxCommandsPerCycle) break;
        const deficit =
          incomingEnemy[defNode.id] / defNode.defenseMult -
          (defNode.units + incomingFriendly[defNode.id]) +
          5;
        if (deficit <= 0) continue;

        const helpers = engine
          .getNeighbors(defNode.id)
          .map((id) => engine.nodes[id])
          .filter((n) => n.owner === me && !committedSources.has(n.id) && incomingEnemy[n.id] < 3)
          .sort((a, b) => b.units - a.units)
          .slice(0, tuning.maxCoordinatedSources);

        const chosenHelpers: number[] = [];
        let gathered = 0;
        for (const h of helpers) {
          const send = getDeployable(h, 0.5);
          if (send >= 4) {
            chosenHelpers.push(h.id);
            gathered += send;
            committedSources.add(h.id);
            if (gathered >= deficit) break;
          }
        }

        if (chosenHelpers.length > 0) {
          commands.push({
            actor: me,
            sourceIds: chosenHelpers,
            targetId: defNode.id,
            ratio: 0.5,
          });
        }
      }
    }

    // 2. OFFENSIVE EXPANSION & COORDINATED STRIKES
    if (commands.length < tuning.maxCommandsPerCycle) {
      const candidateTargets = new Set<number>();
      for (const n of myNodes) {
        for (const nbId of engine.getNeighbors(n.id)) {
          if (engine.nodes[nbId].owner !== me) {
            candidateTargets.add(nbId);
          }
        }
      }

      interface TargetPlan {
        targetId: number;
        sourceIds: number[];
        ratio: 0.5 | 1.0;
        priority: number;
      }

      const plans: TargetPlan[] = [];

      for (const targetId of candidateTargets) {
        const target = engine.nodes[targetId];
        const effectiveCost =
          Math.max(1, target.units * target.defenseMult + incomingEnemy[targetId] * target.defenseMult) -
          incomingFriendly[targetId];

        if (effectiveCost <= 0) continue;

        const adjSources = engine
          .getNeighbors(targetId)
          .map((id) => engine.nodes[id])
          .filter((n) => n.owner === me && !committedSources.has(n.id))
          .sort((a, b) => b.units - a.units)
          .slice(0, tuning.maxCoordinatedSources);

        if (adjSources.length === 0) continue;

        const splitSources: number[] = [];
        let splitPower = 0;
        for (const s of adjSources) {
          const pwr = getDeployable(s, 0.5);
          if (pwr >= 3) {
            splitSources.push(s.id);
            splitPower += pwr;
          }
        }

        let selectedSources: number[] = [];
        let selectedRatio: 0.5 | 1.0 = 0.5;
        const requiredPower = effectiveCost * tuning.attackSafetyMargin;

        if (splitPower >= requiredPower) {
          let acc = 0;
          for (const sId of splitSources) {
            selectedSources.push(sId);
            acc += getDeployable(engine.nodes[sId], 0.5);
            if (acc >= requiredPower) break;
          }
        } else if (canSurgeNow) {
          const surgeSources: number[] = [];
          let surgePower = 0;
          for (const s of adjSources) {
            const pwr = getDeployable(s, 1.0);
            if (pwr >= 6) {
              surgeSources.push(s.id);
              surgePower += pwr;
              if (surgePower >= requiredPower * 1.06) break;
            }
          }
          if (surgePower >= requiredPower * 1.06) {
            selectedSources = surgeSources;
            selectedRatio = 1.0;
          }
        }

        if (selectedSources.length > 0) {
          const strategicValue = this.evaluateTargetValue(engine, target, effectiveCost);
          const noise = 1 + (this.rng.next() * 2 - 1) * tuning.jitter;
          plans.push({
            targetId,
            sourceIds: selectedSources,
            ratio: selectedRatio,
            priority: strategicValue * noise,
          });
        }
      }

      plans.sort((a, b) => b.priority - a.priority);

      for (const plan of plans) {
        if (commands.length >= tuning.maxCommandsPerCycle) break;
        const availableSources = plan.sourceIds.filter((id) => !committedSources.has(id));
        if (availableSources.length < plan.sourceIds.length) continue;
        for (const id of availableSources) committedSources.add(id);
        commands.push({
          actor: me,
          sourceIds: availableSources,
          targetId: plan.targetId,
          ratio: plan.ratio,
        });
      }
    }

    // 3. BACKLINE SUPPLY STAGING (only if command budget remains in this cycle!)
    if (commands.length < tuning.maxCommandsPerCycle) {
      const backlineCandidates = myNodes
        .filter((node) => {
          if (committedSources.has(node.id)) return false;
          const myFrontDist = distToFront.get(node.id) ?? 0;
          if (myFrontDist <= 1) return false;
          return node.units >= tuning.backlineForwardThreshold || node.units >= node.maxUnits * 0.8;
        })
        .sort((a, b) => b.units - a.units);

      for (const node of backlineCandidates) {
        if (commands.length >= tuning.maxCommandsPerCycle) break;
        const myFrontDist = distToFront.get(node.id) ?? 0;
        const forwardNeighbors = engine
          .getNeighbors(node.id)
          .map((id) => engine.nodes[id])
          .filter(
            (nb) =>
              nb.owner === me &&
              (distToFront.get(nb.id) ?? 99) < myFrontDist &&
              nb.units < nb.maxUnits * 1.1,
          )
          .sort((a, b) => {
            const dDiff = (distToFront.get(a.id) ?? 99) - (distToFront.get(b.id) ?? 99);
            if (dDiff !== 0) return dDiff;
            return a.units - b.units;
          });

        if (forwardNeighbors.length > 0) {
          const useSurge = canSurgeNow && this.difficulty === 'OVERLORD' && myFrontDist >= 2;
          commands.push({
            actor: me,
            sourceIds: [node.id],
            targetId: forwardNeighbors[0].id,
            ratio: useSurge ? 1.0 : 0.5,
          });
          committedSources.add(node.id);
        }
      }
    }

    return commands;
  }

  private evaluateTargetValue(engine: GameEngine, target: GameNode, effectiveCost: number): number {
    let baseVal = 40;
    switch (target.archetype) {
      case 'HQ':
        baseVal = 95;
        break;
      case 'FORGE':
        baseVal = 70 + engine.getNeighbors(target.id).length * 3;
        break;
      case 'RELAY':
        baseVal = 58;
        break;
      case 'FORTRESS':
        baseVal = 60;
        break;
      case 'OUTPOST':
        baseVal = 48;
        break;
    }

    const ownerMult =
      target.owner === 'NEUTRAL'
        ? engine.elapsedSec < 28
          ? 1.25
          : 1.0
        : engine.isOverdrive
          ? 1.4
          : 1.2;

    return (baseVal * ownerMult) / Math.max(6, effectiveCost + 6);
  }

  private computeDistanceToFront(engine: GameEngine, me: Faction): Map<number, number> {
    const dist = new Map<number, number>();
    const queue: number[] = [];

    for (const n of engine.nodes) {
      if (n.owner !== me) {
        dist.set(n.id, 0);
        queue.push(n.id);
      }
    }

    while (queue.length > 0) {
      const cur = queue.shift()!;
      const d = dist.get(cur)!;
      for (const nb of engine.getNeighbors(cur)) {
        if (!dist.has(nb)) {
          dist.set(nb, d + 1);
          queue.push(nb);
        }
      }
    }
    return dist;
  }
}

function ARCHETYPE_SPECS_WEIGHT(node: GameNode): number {
  switch (node.archetype) {
    case 'HQ':
      return 100;
    case 'FORTRESS':
      return 85;
    case 'FORGE':
      return 80;
    case 'RELAY':
      return 65;
    default:
      return 50;
  }
}
