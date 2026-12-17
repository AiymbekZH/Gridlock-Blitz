export type Faction = 'P1' | 'P2';
export type Owner = Faction | 'NEUTRAL';

export type NodeArchetype = 'HQ' | 'FORGE' | 'RELAY' | 'FORTRESS' | 'OUTPOST';

export type AIDifficulty = 'RECRUIT' | 'TACTICIAN' | 'OVERLORD';

export interface ArchetypeSpec {
  archetype: NodeArchetype;
  name: string;
  shortTag: string;
  summary: string;
  maxUnits: number;
  genPerSec: number;
  defenseMult: number;
  speedBonus: number;
  adjGenBonus: number;
  radiusFactor: number;
  territoryValue: number;
}

export const ARCHETYPE_SPECS: Record<NodeArchetype, ArchetypeSpec> = {
  HQ: {
    archetype: 'HQ',
    name: 'Command Core',
    shortTag: 'CORE',
    summary: 'High capacity (120) & steady +2.1/s unit generation.',
    maxUnits: 120,
    genPerSec: 2.1,
    defenseMult: 1.1,
    speedBonus: 0,
    adjGenBonus: 0,
    radiusFactor: 1.28,
    territoryValue: 60,
  },
  FORGE: {
    archetype: 'FORGE',
    name: 'Munitions Forge',
    shortTag: 'FORGE',
    summary: 'Boosts troop production by +25% for connected friendly nodes.',
    maxUnits: 85,
    genPerSec: 1.15,
    defenseMult: 1.0,
    speedBonus: 0,
    adjGenBonus: 0.25,
    radiusFactor: 1.12,
    territoryValue: 50,
  },
  RELAY: {
    archetype: 'RELAY',
    name: 'Vector Relay',
    shortTag: 'RELAY',
    summary: 'Accelerates outbound & connected friendly dispatches by +45%.',
    maxUnits: 70,
    genPerSec: 0.85,
    defenseMult: 0.95,
    speedBonus: 0.45,
    adjGenBonus: 0,
    radiusFactor: 1.04,
    territoryValue: 45,
  },
  FORTRESS: {
    archetype: 'FORTRESS',
    name: 'Bastion Choke',
    shortTag: 'BASTION',
    summary: '1.45x defensive armor multiplier against incoming assaults.',
    maxUnits: 110,
    genPerSec: 0.65,
    defenseMult: 1.45,
    speedBonus: 0,
    adjGenBonus: 0,
    radiusFactor: 1.2,
    territoryValue: 55,
  },
  OUTPOST: {
    archetype: 'OUTPOST',
    name: 'Tactical Outpost',
    shortTag: 'OUTPOST',
    summary: 'Balanced sector anchor (+0.9/s once claimed from Neutral).',
    maxUnits: 65,
    genPerSec: 0.9,
    defenseMult: 1.0,
    speedBonus: 0,
    adjGenBonus: 0,
    radiusFactor: 0.96,
    territoryValue: 40,
  },
};

export const GAME_CONSTANTS = {
  /** Canonical tactical arena aspect space: X in [0, 1.6], Y in [0, 1.0] */
  ARENA_WIDTH: 1.6,
  ARENA_HEIGHT: 1.0,
  MATCH_DURATION_SEC: 90,
  OVERDRIVE_REMAINING_SEC: 20,
  OVERDRIVE_GEN_MULT: 1.75,
  OVERDRIVE_SPEED_MULT: 1.15,
  TICK_RATE: 20,
  TICK_DT: 0.05,
  BASE_PACKET_SPEED: 0.31,
  OVERCHARGE_CAP_MULT: 1.35,
} as const;

export interface MapNodeBlueprint {
  id: number;
  /** X coordinate in [0.10, 1.50] */
  x: number;
  /** Y coordinate in [0.10, 0.90] */
  y: number;
  owner: Owner;
  archetype: NodeArchetype;
  initialUnits: number;
}

export interface MapLaneBlueprint {
  from: number;
  to: number;
}

export interface TacticalMapDefinition {
  id: string;
  name: string;
  callsign: string;
  description: string;
  difficultyTag: string;
  isProcedural?: boolean;
  seed?: string;
  nodes: MapNodeBlueprint[];
  lanes: MapLaneBlueprint[];
}

export interface GameNode {
  id: number;
  x: number;
  y: number;
  owner: Owner;
  archetype: NodeArchetype;
  units: number;
  maxUnits: number;
  baseGenPerSec: number;
  effectiveGenPerSec: number;
  defenseMult: number;
  speedBonusMult: number;
  forgeLinks: number;
  relayLinked: boolean;
  lastCapturedTick: number;
  lastImpactTick: number;
}

export interface LaneEdge {
  id: string;
  a: number;
  b: number;
  length: number;
}

export interface TroopPacket {
  id: number;
  owner: Faction;
  fromId: number;
  toId: number;
  laneId: string;
  units: number;
  /** Progress from 0.0 (at fromId) to 1.0 (at toId) */
  progress: number;
  /** Normalized progress delta per second (speed / laneLength) */
  progressPerSec: number;
  speed: number;
  isSurge: boolean;
  boosted: boolean;
}

export interface DispatchCommand {
  actor: Faction;
  sourceIds: number[];
  targetId: number;
  /** 0.5 for standard 50% split, 1.0 for 100% blitz surge */
  ratio: number;
}

export type GameEvent =
  | {
      type: 'DISPATCH';
      actor: Faction;
      fromId: number;
      toId: number;
      units: number;
      isSurge: boolean;
      boosted: boolean;
    }
  | {
      type: 'LANE_CLASH';
      x: number;
      y: number;
      unitsDestroyed: number;
    }
  | {
      type: 'NODE_IMPACT';
      nodeId: number;
      x: number;
      y: number;
      attacker: Faction;
      defender: Owner;
      amount: number;
      armored: boolean;
    }
  | {
      type: 'NODE_CAPTURED';
      nodeId: number;
      x: number;
      y: number;
      newOwner: Faction;
      prevOwner: Owner;
      archetype: NodeArchetype;
      remainingUnits: number;
    }
  | {
      type: 'OVERDRIVE_START';
    }
  | {
      type: 'MATCH_END';
      winner: Faction | 'DRAW';
      reason: WinReason;
    };

export type WinReason = 'KNOCKOUT' | 'TIME_DOMINANCE' | 'DRAW' | 'FORFEIT';

export interface FactionStats {
  nodesControlled: number;
  stationedUnits: number;
  transitUnits: number;
  totalUnits: number;
  score: number;
  dominanceRatio: number;
  nodesCaptured: number;
  unitsGenerated: number;
  unitsLost: number;
  dispatchesSent: number;
  surgesTriggered: number;
  laneInterceptions: number;
  peakUnits: number;
}

export interface TelemetrySample {
  timeSec: number;
  p1Score: number;
  p2Score: number;
  p1Units: number;
  p2Units: number;
  p1Nodes: number;
  p2Nodes: number;
  p1Dominance: number;
}

export interface GameStateSnapshot {
  mapId: string;
  mapName: string;
  tick: number;
  elapsedSec: number;
  remainingSec: number;
  isOverdrive: boolean;
  status: 'RUNNING' | 'PAUSED' | 'FINISHED';
  winner: Faction | 'DRAW' | null;
  winReason: WinReason | null;
  nodes: GameNode[];
  lanes: LaneEdge[];
  packets: TroopPacket[];
  stats: Record<Faction, FactionStats>;
  history: TelemetrySample[];
}
