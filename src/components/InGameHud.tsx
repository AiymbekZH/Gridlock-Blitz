import React from 'react';
import { AIDifficulty, Faction, GameStateSnapshot } from '../core';
import { TransportKind } from '../network/protocol';
import { IconPause, IconSound, IconTelemetry } from './TacticalIcons';

export type ActiveGameMode = 'SOLO' | 'MULTIPLAYER' | 'SPECTATE';

export interface InGameHudProps {
  mode: ActiveGameMode;
  snapshot: GameStateSnapshot;
  localFaction: Faction | null;
  aiDifficulty: AIDifficulty;
  spectateP1Ai: AIDifficulty;
  spectateP2Ai: AIDifficulty;
  simSpeed: 1 | 2 | 4 | 8;
  dispatchRatio: 0.5 | 1.0;
  selectedIds: ReadonlySet<number>;
  muted: boolean;
  paused: boolean;
  showTelemetry: boolean;
  fps: number;
  p1Apm: number;
  p2Apm: number;
  latencyMs: number | null;
  transport: TransportKind | null;
  roomCode: string | null;
  onToggleRatio: () => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleTelemetry: () => void;
  onSetSimSpeed: (speed: 1 | 2 | 4 | 8) => void;
  onOpenBatchRunner: () => void;
  onExitToMenu: () => void;
}

function formatCountdown(remainingSec: number): string {
  const clamped = Math.max(0, remainingSec);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  if (clamped < 20) {
    return `${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const InGameHud: React.FC<InGameHudProps> = ({
  mode,
  snapshot,
  localFaction,
  aiDifficulty,
  spectateP1Ai,
  spectateP2Ai,
  simSpeed,
  dispatchRatio,
  selectedIds,
  muted,
  paused,
  showTelemetry,
  fps,
  p1Apm,
  p2Apm,
  latencyMs,
  transport,
  roomCode,
  onToggleRatio,
  onSelectAll,
  onClearSelection,
  onToggleMute,
  onTogglePause,
  onToggleTelemetry,
  onSetSimSpeed,
  onOpenBatchRunner,
  onExitToMenu,
}) => {
  const p1Pct = Math.max(4, Math.min(96, Math.round(snapshot.stats.P1.dominanceRatio * 100)));
  const totalNodes = snapshot.nodes.length;
  const p1Held = snapshot.stats.P1.nodesControlled;
  const p2Held = snapshot.stats.P2.nodesControlled;

  const p1Title =
    mode === 'SPECTATE'
      ? `SIGNAL · ${spectateP1Ai}`
      : localFaction === 'P1'
        ? 'SIGNAL · YOU'
        : 'SIGNAL · HOST';

  const p2Title =
    mode === 'SPECTATE'
      ? `BALTIC · ${spectateP2Ai}`
      : mode === 'SOLO'
        ? `BALTIC · ${aiDifficulty}`
        : localFaction === 'P2'
          ? 'BALTIC · YOU'
          : 'BALTIC · RIVAL';

  // Calculate exact deployable troop strength across armed nodes
  let readyPayload = 0;
  for (const id of selectedIds) {
    const n = snapshot.nodes[id];
    if (!n) continue;
    const avail = Math.floor(n.units);
    if (avail >= 2) {
      readyPayload += dispatchRatio >= 0.95 ? avail - 1 : Math.max(1, Math.floor(n.units * 0.5));
    }
  }

  return (
    <>
      {/* UNIFIED TOP SCOREBOARD WING */}
      <header className="scoreboard-wing">
        <div className="wing-side wing-p1">
          <div className="wing-identity">
            <span className="wing-callsign">{p1Title}</span>
            <div className="node-pips-row" title={`${p1Held} of ${totalNodes} nodes controlled`}>
              {snapshot.nodes.map((_, idx) => (
                <span
                  key={idx}
                  className={`territory-pip ${idx < p1Held ? 'pip-p1' : ''}`}
                />
              ))}
            </div>
          </div>
          <div className="wing-force-num txt-p1">
            {Math.round(snapshot.stats.P1.totalUnits)}
          </div>
        </div>

        <div className={`wing-center-clock ${snapshot.isOverdrive ? 'is-overdrive' : ''}`}>
          {snapshot.isOverdrive ? (
            <span className="overdrive-shutter">OVERDRIVE ×1.75</span>
          ) : (
            <span className="clock-sector-eyebrow">
              {roomCode ? `ROOM ${roomCode}` : snapshot.mapName}
            </span>
          )}

          <div className="chronometer-digits">{formatCountdown(snapshot.remainingSec)}</div>

          <div className="tug-track" aria-label="Territory balance of power">
            <div className="tug-fill-p1" style={{ width: `${p1Pct}%` }} />
            <div className="tug-caret" style={{ left: `${p1Pct}%` }} />
          </div>
        </div>

        <div className="wing-side wing-p2">
          <div className="wing-force-num txt-p2">
            {Math.round(snapshot.stats.P2.totalUnits)}
          </div>
          <div className="wing-identity align-end">
            <span className="wing-callsign">{p2Title}</span>
            <div className="node-pips-row" title={`${p2Held} of ${totalNodes} nodes controlled`}>
              {snapshot.nodes.map((_, idx) => (
                <span
                  key={idx}
                  className={`territory-pip ${idx >= totalNodes - p2Held ? 'pip-p2' : ''}`}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* HARDWARE UTILITY KEYS */}
      <div className="hud-corner-tools">
        <button
          type="button"
          className={`tool-key-btn ${showTelemetry ? 'is-active' : ''}`}
          onClick={onToggleTelemetry}
          title="Simulation Telemetry [F3]"
          aria-label="Toggle telemetry"
        >
          <IconTelemetry />
        </button>
        <button
          type="button"
          className="tool-key-btn"
          onClick={onToggleMute}
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        >
          <IconSound muted={muted} />
        </button>
        {mode !== 'MULTIPLAYER' ? (
          <button
            type="button"
            className={`tool-key-btn ${paused ? 'is-active' : ''}`}
            onClick={onTogglePause}
            title={paused ? 'Resume' : 'Pause'}
            aria-label="Pause or open menu"
          >
            <IconPause paused={paused} />
          </button>
        ) : (
          <button
            type="button"
            className="tool-abort-btn"
            onClick={onExitToMenu}
            title="Forfeit & Leave Room"
          >
            ABORT
          </button>
        )}
      </div>

      {/* TELEMETRY PLATE */}
      {showTelemetry && (
        <aside className="telemetry-plate">
          <div className="telemetry-head">SIMULATION TELEMETRY · 20Hz</div>
          <div className="telemetry-rows">
            <span>FRAME RATE</span>
            <strong>{fps} FPS</strong>
            <span>TICK</span>
            <strong>#{snapshot.tick} ({simSpeed}×)</strong>
            <span>SQUADRONS</span>
            <strong>{snapshot.packets.length} ACTIVE</strong>
            <span>SCORE</span>
            <strong>
              {snapshot.stats.P1.score} : {snapshot.stats.P2.score}
            </strong>
            <span>APM</span>
            <strong>
              P1 {p1Apm} · P2 {p2Apm}
            </strong>
            <span>CLASHES</span>
            <strong>{snapshot.stats.P1.laneInterceptions}</strong>
            {mode === 'MULTIPLAYER' && (
              <>
                <span>LINK</span>
                <strong>
                  {transport === 'WS_SERVER' ? 'AUTH WS' : 'P2P'}{' '}
                  {latencyMs !== null ? `${latencyMs}ms` : ''}
                </strong>
              </>
            )}
          </div>
        </aside>
      )}

      {/* BOTTOM TACTILE FIELD CONTROLLER DOCK */}
      {mode === 'SPECTATE' ? (
        <footer className="controller-dock">
          <span className="eyebrow-tag" style={{ paddingLeft: '6px' }}>
            <span className="reg-square" />
            BOT ARENA
          </span>
          <div className="rocker-switch">
            {([1, 2, 4, 8] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                className={`rocker-opt ${simSpeed === spd ? 'is-active' : ''}`}
                onClick={() => onSetSimSpeed(spd)}
              >
                {spd}×
              </button>
            ))}
          </div>
          <button type="button" className="keycap-btn" onClick={onOpenBatchRunner}>
            20-MATCH SIM
          </button>
          <button type="button" className="keycap-btn" onClick={onExitToMenu}>
            MAIN MENU
          </button>
        </footer>
      ) : (
        <footer className="controller-dock">
          <div className="rocker-switch" role="group" aria-label="Dispatch strength toggle">
            <button
              type="button"
              className={`rocker-opt ${dispatchRatio === 0.5 ? 'is-active' : ''}`}
              onClick={() => dispatchRatio !== 0.5 && onToggleRatio()}
            >
              <span className="led-pip" />
              50% SPLIT
            </button>
            <button
              type="button"
              className={`rocker-opt opt-surge ${dispatchRatio === 1.0 ? 'is-active' : ''}`}
              onClick={() => dispatchRatio !== 1.0 && onToggleRatio()}
            >
              <span className="led-pip" />
              100% SURGE
            </button>
          </div>

          <div className="dock-status-display">
            {selectedIds.size > 0 ? (
              <>
                <span className="armed-highlight">
                  {selectedIds.size} ARMED · {readyPayload} READY
                </span>
                <button
                  type="button"
                  className="drawer-close-btn"
                  style={{ padding: '2px 7px', fontSize: '10px' }}
                  onClick={onClearSelection}
                >
                  CLEAR
                </button>
              </>
            ) : (
              <span>SWIPE NODES TO ARM · DBL-TAP TARGET FOR SURGE</span>
            )}
          </div>

          <button
            type="button"
            className="keycap-btn"
            onClick={onSelectAll}
            title="Arm all friendly nodes [A or Space]"
          >
            <span>ALL NODES</span>
            <span className="kbd-tag">[A]</span>
          </button>
        </footer>
      )}
    </>
  );
};
