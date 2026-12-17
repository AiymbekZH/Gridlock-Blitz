import React from 'react';
import { TacticalMapDefinition } from '../core';

interface MapMiniPreviewProps {
  map: TacticalMapDefinition;
  className?: string;
}

export const MapMiniPreview: React.FC<MapMiniPreviewProps> = ({ map, className = '' }) => {
  const bastions = map.nodes.filter((n) => n.archetype === 'FORTRESS').length;
  const forges = map.nodes.filter((n) => n.archetype === 'FORGE').length;
  const relays = map.nodes.filter((n) => n.archetype === 'RELAY').length;

  return (
    <div className={`map-mini-preview ${className}`}>
      <svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid meet">
        <rect width="160" height="96" fill="#0B0D12" />

        {/* Subtle topographic rings */}
        {map.nodes
          .filter((n) => n.archetype === 'HQ' || n.archetype === 'FORGE')
          .map((n) => (
            <circle
              key={`topo-${n.id}`}
              cx={n.x * 100}
              cy={n.y * 96}
              r="14"
              fill="none"
              stroke="rgba(239,236,228,0.045)"
              strokeWidth="0.7"
            />
          ))}

        {/* Corner survey ticks */}
        <path
          d="M 4 12 L 4 4 L 12 4 M 148 4 L 156 4 L 156 12 M 156 84 L 156 92 L 148 92 M 12 92 L 4 92 L 4 84"
          fill="none"
          stroke="rgba(239,236,228,0.22)"
          strokeWidth="1"
        />

        <line
          x1="80"
          y1="6"
          x2="80"
          y2="90"
          stroke="rgba(239,236,228,0.08)"
          strokeWidth="0.8"
          strokeDasharray="2,3"
        />

        {map.lanes.map((lane, idx) => {
          const a = map.nodes[lane.from];
          const b = map.nodes[lane.to];
          if (!a || !b) return null;
          return (
            <line
              key={idx}
              x1={a.x * 100}
              y1={a.y * 96}
              x2={b.x * 100}
              y2={b.y * 96}
              stroke="rgba(213, 208, 197, 0.24)"
              strokeWidth="1.25"
            />
          );
        })}

        {map.nodes.map((node) => {
          const cx = node.x * 100;
          const cy = node.y * 96;
          const color =
            node.owner === 'P1'
              ? '#F26419'
              : node.owner === 'P2'
                ? '#4EA8DE'
                : node.archetype === 'FORGE'
                  ? '#E6AF2E'
                  : '#8F8A80';
          const fill =
            node.owner === 'P1' ? '#2A1408' : node.owner === 'P2' ? '#102436' : '#171A21';
          const r = node.archetype === 'HQ' ? 5.2 : node.archetype === 'FORTRESS' ? 4.5 : 3.7;

          if (node.archetype === 'RELAY') {
            return (
              <polygon
                key={node.id}
                points={`${cx},${cy - r * 1.28} ${cx + r * 1.28},${cy} ${cx},${cy + r * 1.28} ${cx - r * 1.28},${cy}`}
                fill={fill}
                stroke={color}
                strokeWidth="1.4"
              />
            );
          }

          return (
            <g key={node.id}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={fill}
                stroke={color}
                strokeWidth={node.archetype === 'FORTRESS' ? '2.2' : '1.4'}
              />
              {node.archetype === 'HQ' && <circle cx={cx} cy={cy} r={2} fill={color} />}
              {node.archetype === 'FORGE' && <circle cx={cx} cy={cy} r={1.5} fill="#E6AF2E" />}
            </g>
          );
        })}
      </svg>

      <div className="map-mini-meta">
        <span>{map.nodes.length} NODES · {map.lanes.length} CONDUITS</span>
        <span>
          {bastions}B · {forges}F · {relays}R
        </span>
      </div>
    </div>
  );
};
