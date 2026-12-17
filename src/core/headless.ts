import { TacticalAIController } from './ai';
import { GameEngine } from './engine';
import { getMapByIdOrSeed, HANDCRAFTED_MAPS } from './maps';
import { AIDifficulty, Faction, GAME_CONSTANTS, TacticalMapDefinition, WinReason } from './types';

export interface HeadlessMatchOptions {
  map: TacticalMapDefinition | string;
  p1Difficulty: AIDifficulty;
  p2Difficulty: AIDifficulty;
  seed?: string;
  maxDurationSec?: number;
}

export interface HeadlessMatchSummary {
  mapId: string;
  mapName: string;
  p1Difficulty: AIDifficulty;
  p2Difficulty: AIDifficulty;
  winner: Faction | 'DRAW';
  winReason: WinReason;
  durationSec: number;
  ticks: number;
  p1Score: number;
  p2Score: number;
  p1Captures: number;
  p2Captures: number;
  p1Dispatches: number;
  p2Dispatches: number;
  interceptions: number;
}

export interface PlaytestBatchReport {
  totalMatches: number;
  p1Difficulty: AIDifficulty;
  p2Difficulty: AIDifficulty;
  p1Wins: number;
  p2Wins: number;
  draws: number;
  p1WinRate: number;
  p2WinRate: number;
  knockoutRate: number;
  avgDurationSec: number;
  avgTotalCaptures: number;
  elapsedComputeMs: number;
  matches: HeadlessMatchSummary[];
}

export function runHeadlessMatch(options: HeadlessMatchOptions): HeadlessMatchSummary {
  const mapDef = typeof options.map === 'string' ? getMapByIdOrSeed(options.map) : options.map;
  const engine = new GameEngine(mapDef);
  const seed = options.seed ?? `${mapDef.id}_DEFAULT`;
  const ai1 = new TacticalAIController('P1', options.p1Difficulty, `${seed}_P1`);
  const ai2 = new TacticalAIController('P2', options.p2Difficulty, `${seed}_P2`);

  const maxTicks = Math.round(
    (options.maxDurationSec ?? GAME_CONSTANTS.MATCH_DURATION_SEC) * GAME_CONSTANTS.TICK_RATE,
  );

  while (engine.status === 'RUNNING' && engine.tick < maxTicks) {
    ai1.update(engine);
    ai2.update(engine);
    engine.step();
  }

  return {
    mapId: mapDef.id,
    mapName: mapDef.name,
    p1Difficulty: options.p1Difficulty,
    p2Difficulty: options.p2Difficulty,
    winner: engine.winner ?? 'DRAW',
    winReason: engine.winReason ?? 'DRAW',
    durationSec: engine.elapsedSec,
    ticks: engine.tick,
    p1Score: engine.stats.P1.score,
    p2Score: engine.stats.P2.score,
    p1Captures: engine.stats.P1.nodesCaptured,
    p2Captures: engine.stats.P2.nodesCaptured,
    p1Dispatches: engine.stats.P1.dispatchesSent,
    p2Dispatches: engine.stats.P2.dispatchesSent,
    interceptions: engine.stats.P1.laneInterceptions,
  };
}

export function runPlaytestBatch(
  p1Difficulty: AIDifficulty,
  p2Difficulty: AIDifficulty,
  matchCount = 20,
  mapFilter?: string,
): PlaytestBatchReport {
  const startMs = performance.now();
  const matches: HeadlessMatchSummary[] = [];

  for (let i = 0; i < matchCount; i++) {
    const map = mapFilter
      ? getMapByIdOrSeed(mapFilter)
      : HANDCRAFTED_MAPS[i % HANDCRAFTED_MAPS.length];
    const summary = runHeadlessMatch({
      map,
      p1Difficulty,
      p2Difficulty,
      seed: `BATCH_${i}_${map.id}`,
    });
    matches.push(summary);
  }

  const p1Wins = matches.filter((m) => m.winner === 'P1').length;
  const p2Wins = matches.filter((m) => m.winner === 'P2').length;
  const draws = matches.filter((m) => m.winner === 'DRAW').length;
  const knockouts = matches.filter((m) => m.winReason === 'KNOCKOUT').length;
  const avgDurationSec =
    matches.reduce((acc, m) => acc + m.durationSec, 0) / Math.max(1, matches.length);
  const avgTotalCaptures =
    matches.reduce((acc, m) => acc + m.p1Captures + m.p2Captures, 0) / Math.max(1, matches.length);

  return {
    totalMatches: matches.length,
    p1Difficulty,
    p2Difficulty,
    p1Wins,
    p2Wins,
    draws,
    p1WinRate: Number(((p1Wins / Math.max(1, matches.length)) * 100).toFixed(1)),
    p2WinRate: Number(((p2Wins / Math.max(1, matches.length)) * 100).toFixed(1)),
    knockoutRate: Number(((knockouts / Math.max(1, matches.length)) * 100).toFixed(1)),
    avgDurationSec: Number(avgDurationSec.toFixed(1)),
    avgTotalCaptures: Number(avgTotalCaptures.toFixed(1)),
    elapsedComputeMs: Number((performance.now() - startMs).toFixed(1)),
    matches,
  };
}
