import React, { useState } from 'react';
import { GAME_CONSTANTS, TelemetrySample } from '../core';

interface DominanceChartProps {
  history: TelemetrySample[];
  p1Label: string;
  p2Label: string;
}

export const DominanceChart: React.FC<DominanceChartProps> = ({ history, p1Label, p2Label }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const samples =
    history.length >= 2
      ? history
      : [
          {
            timeSec: 0,
            p1Score: 96,
            p2Score: 96,
            p1Units: 36,
            p2Units: 36,
            p1Nodes: 1,
            p2Nodes: 1,
            p1Dominance: 0.5,
          },
          ...(history.length === 1
            ? [{ ...history[0], timeSec: Math.max(1, history[0].timeSec) }]
            : []),
        ];

  const width = 600;
  const height = 165;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxTime = Math.max(10, samples[samples.length - 1]?.timeSec ?? 90);
  const maxScore = Math.max(120, ...samples.map((s) => Math.max(s.p1Score, s.p2Score)));

  const xFor = (t: number) => padL + (t / maxTime) * plotW;
  const yFor = (score: number) => padT + plotH - (score / (maxScore * 1.08)) * plotH;

  const p1Line = samples
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${xFor(s.timeSec).toFixed(1)} ${yFor(s.p1Score).toFixed(1)}`)
    .join(' ');
  const p2Line = samples
    .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${xFor(s.timeSec).toFixed(1)} ${yFor(s.p2Score).toFixed(1)}`)
    .join(' ');

  const p1Area = `${p1Line} L ${xFor(samples[samples.length - 1].timeSec).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`;
  const p2Area = `${p2Line} L ${xFor(samples[samples.length - 1].timeSec).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`;

  const overdriveSec = GAME_CONSTANTS.MATCH_DURATION_SEC - GAME_CONSTANTS.OVERDRIVE_REMAINING_SEC;
  const showOverdriveMarker = maxTime >= overdriveSec;

  const activeSample = hoverIdx !== null ? samples[hoverIdx] : samples[samples.length - 1];

  return (
    <div className="dominance-chart-card">
      <div className="chart-header-row">
        <span>TERRITORY &amp; FORCE TRAJECTORY</span>
        {activeSample && (
          <span>
            T+{activeSample.timeSec.toFixed(0)}s ·{' '}
            <strong className="txt-p1">
              {p1Label}: {activeSample.p1Score} ({activeSample.p1Nodes}N)
            </strong>{' '}
            vs{' '}
            <strong className="txt-p2">
              {p2Label}: {activeSample.p2Score} ({activeSample.p2Nodes}N)
            </strong>
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="dominance-svg"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const clamped = Math.max(0, Math.min(1, (relX - padL) / plotW));
          const targetT = clamped * maxTime;
          let best = 0;
          let bestDiff = Infinity;
          samples.forEach((s, i) => {
            const d = Math.abs(s.timeSec - targetT);
            if (d < bestDiff) {
              bestDiff = d;
              best = i;
            }
          });
          setHoverIdx(best);
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="p1Grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F26419" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#F26419" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="p2Grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4EA8DE" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#4EA8DE" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((frac, idx) => {
          const y = padT + plotH * (1 - frac);
          const val = Math.round(maxScore * 1.08 * frac);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(239,236,228,0.07)"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#9B968C"
                fontSize="9.5"
                fontFamily="IBM Plex Mono, monospace"
              >
                {val}
              </text>
            </g>
          );
        })}

        {showOverdriveMarker && (
          <g>
            <line
              x1={xFor(overdriveSec)}
              y1={padT}
              x2={xFor(overdriveSec)}
              y2={padT + plotH}
              stroke="#E6AF2E"
              strokeDasharray="3,3"
              strokeWidth="1.2"
            />
            <text
              x={xFor(overdriveSec) - 5}
              y={padT + 10}
              textAnchor="end"
              fill="#E6AF2E"
              fontSize="8.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              OVERDRIVE ×1.75
            </text>
          </g>
        )}

        <path d={p2Area} fill="url(#p2Grad)" />
        <path d={p1Area} fill="url(#p1Grad)" />

        <path d={p2Line} fill="none" stroke="#4EA8DE" strokeWidth="2.3" />
        <path d={p1Line} fill="none" stroke="#F26419" strokeWidth="2.5" />

        {hoverIdx !== null && samples[hoverIdx] && (
          <g>
            <line
              x1={xFor(samples[hoverIdx].timeSec)}
              y1={padT}
              x2={xFor(samples[hoverIdx].timeSec)}
              y2={padT + plotH}
              stroke="rgba(239,236,228,0.38)"
              strokeWidth="1"
            />
            <circle
              cx={xFor(samples[hoverIdx].timeSec)}
              cy={yFor(samples[hoverIdx].p1Score)}
              r="4"
              fill="#F26419"
              stroke="#0C0E13"
              strokeWidth="1.3"
            />
            <circle
              cx={xFor(samples[hoverIdx].timeSec)}
              cy={yFor(samples[hoverIdx].p2Score)}
              r="4"
              fill="#4EA8DE"
              stroke="#0C0E13"
              strokeWidth="1.3"
            />
          </g>
        )}

        <text x={padL} y={height - 6} fill="#9B968C" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          0s
        </text>
        <text
          x={padL + plotW * 0.5}
          y={height - 6}
          textAnchor="middle"
          fill="#9B968C"
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          {Math.round(maxTime * 0.5)}s
        </text>
        <text
          x={width - padR}
          y={height - 6}
          textAnchor="end"
          fill="#9B968C"
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          {Math.round(maxTime)}s
        </text>
      </svg>
    </div>
  );
};
