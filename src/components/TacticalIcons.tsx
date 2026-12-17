import React from 'react';
import { NodeArchetype } from '../core';

export const IconDeploy: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
    <polygon points="5,4 20,12 5,20 8.5,12" fill="currentColor" stroke="none" />
  </svg>
);

export const IconSound: React.FC<{ muted: boolean; size?: number }> = ({ muted, size = 17 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="currentColor" opacity="0.25" />
    <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" />
    {muted ? (
      <>
        <line x1="22" y1="9" x2="16" y2="15" />
        <line x1="16" y1="9" x2="22" y2="15" />
      </>
    ) : (
      <>
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M18.8 5.8a9 9 0 0 1 0 12.4" />
      </>
    )}
  </svg>
);

export const IconPause: React.FC<{ paused?: boolean; size?: number }> = ({ paused, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
    {paused ? (
      <polygon points="6,4 20,12 6,20" fill="currentColor" stroke="none" />
    ) : (
      <>
        <rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none" />
        <rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none" />
      </>
    )}
  </svg>
);

export const IconTelemetry: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="3,17 8,11 13,14 21,6" />
    <polyline points="16,6 21,6 21,11" />
  </svg>
);

export const IconNetwork: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="6" r="3" />
    <circle cx="18" cy="18" r="3" />
    <line x1="8.7" y1="10.7" x2="15.3" y2="7.3" />
    <line x1="8.7" y1="13.3" x2="15.3" y2="16.7" />
  </svg>
);

export const IconCopy: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const IconReseed: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

export const ArchetypeGlyph: React.FC<{ archetype: NodeArchetype; color?: string; size?: number }> = ({
  archetype,
  color = '#FF7A1A',
  size = 24,
}) => {
  switch (archetype) {
    case 'HQ':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <polygon
            points="16,3 25,7 29,16 25,25 16,29 7,25 3,16 7,7"
            stroke={color}
            strokeWidth="2.2"
            fill="rgba(255,122,26,0.12)"
          />
          <circle cx="16" cy="16" r="5" fill={color} />
        </svg>
      );
    case 'FORTRESS':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="10" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
          <path d="M16 3 A13 13 0 0 1 27 11" stroke={color} strokeWidth="3.5" />
          <path d="M27 21 A13 13 0 0 1 16 29" stroke={color} strokeWidth="3.5" />
          <path d="M16 29 A13 13 0 0 1 5 21" stroke={color} strokeWidth="3.5" />
          <path d="M5 11 A13 13 0 0 1 16 3" stroke={color} strokeWidth="3.5" />
          <circle cx="16" cy="16" r="4.5" fill={color} />
        </svg>
      );
    case 'FORGE':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <polygon
            points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5"
            stroke={color}
            strokeWidth="2.2"
            fill="rgba(255,122,26,0.1)"
          />
          <line x1="16" y1="7" x2="16" y2="13" stroke={color} strokeWidth="2.2" />
          <line x1="23.8" y1="20.5" x2="18.6" y2="17.5" stroke={color} strokeWidth="2.2" />
          <line x1="8.2" y1="20.5" x2="13.4" y2="17.5" stroke={color} strokeWidth="2.2" />
        </svg>
      );
    case 'RELAY':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <polygon
            points="16,3 29,16 16,29 3,16"
            stroke={color}
            strokeWidth="2.2"
            fill="rgba(99,179,237,0.1)"
          />
          <polyline points="13,11 19,16 13,21" stroke={color} strokeWidth="2.2" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="11" stroke={color} strokeWidth="2" fill="rgba(255,255,255,0.04)" />
          <circle cx="16" cy="16" r="4" fill={color} />
        </svg>
      );
  }
};
