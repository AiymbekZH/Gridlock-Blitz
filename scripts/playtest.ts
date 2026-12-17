import { HANDCRAFTED_MAPS, generateProceduralMap, runPlaytestBatch } from '../src/core';

console.log('==========================================================');
console.log(' GRIDLOCK BLITZ // HEADLESS AI BALANCE & PLAYTEST RUNNER');
console.log('==========================================================\n');

const tiers = [
  ['TACTICIAN', 'RECRUIT'],
  ['OVERLORD', 'TACTICIAN'],
  ['OVERLORD', 'RECRUIT'],
  ['TACTICIAN', 'TACTICIAN'],
] as const;

for (const [p1, p2] of tiers) {
  const report = runPlaytestBatch(p1, p2, 15);
  console.log(
    `[${p1.padEnd(9)} vs ${p2.padEnd(9)}] ` +
      `P1 Win: ${report.p1WinRate.toFixed(1).padStart(5)}% | ` +
      `P2 Win: ${report.p2WinRate.toFixed(1).padStart(5)}% | ` +
      `KO Rate: ${report.knockoutRate.toFixed(1).padStart(5)}% | ` +
      `Avg Time: ${report.avgDurationSec.toFixed(1)}s | ` +
      `(${report.elapsedComputeMs}ms)`,
  );
}

const proc = generateProceduralMap('K7X4P9');
console.log(
  `\nProcedural Sector Check [${proc.callsign}]: ${proc.nodes.length} nodes, ${proc.lanes.length} planar lanes across ${HANDCRAFTED_MAPS.length} presets + seeded generator.`,
);
