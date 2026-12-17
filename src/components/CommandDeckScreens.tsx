import React, { useState } from 'react';
import {
  AIDifficulty,
  ARCHETYPE_SPECS,
  Faction,
  GameStateSnapshot,
  HANDCRAFTED_MAPS,
  NodeArchetype,
  PlaytestBatchReport,
  TacticalMapDefinition,
} from '../core';
import { LobbySnapshot } from '../network/multiplayerClient';
import { normalizeRoomCode, TransportPreference } from '../network/protocol';
import { DominanceChart } from './DominanceChart';
import { MapMiniPreview } from './MapMiniPreview';
import {
  ArchetypeGlyph,
  IconCopy,
  IconDeploy,
  IconNetwork,
  IconReseed,
  IconSound,
  IconTelemetry,
} from './TacticalIcons';

export type DeckTab = 'SOLO' | 'MULTI' | 'ARENA' | 'MANUAL';

interface TitleCommandDeckProps {
  activeTab: DeckTab;
  onTabChange: (tab: DeckTab) => void;
  selectedMap: TacticalMapDefinition;
  useProcedural: boolean;
  proceduralSeed: string;
  aiDifficulty: AIDifficulty;
  muted: boolean;
  lobby: LobbySnapshot | null;
  mpError: string | null;
  mpBusy: boolean;
  joinCodeInput: string;
  transportPref: TransportPreference;
  arenaP1: AIDifficulty;
  arenaP2: AIDifficulty;
  batchReport: PlaytestBatchReport | null;
  onSelectPresetMap: (mapId: string) => void;
  onToggleProcedural: () => void;
  onChangeProceduralSeed: (seed: string) => void;
  onRerollSeed: () => void;
  onSelectDifficulty: (diff: AIDifficulty) => void;
  onLaunchSolo: () => void;
  onToggleMute: () => void;
  onSetJoinCodeInput: (val: string) => void;
  onSetTransportPref: (pref: TransportPreference) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code?: string) => void;
  onLeaveRoom: () => void;
  onStartMpMatch: () => void;
  onSetArenaP1: (d: AIDifficulty) => void;
  onSetArenaP2: (d: AIDifficulty) => void;
  onLaunchSpectate: () => void;
  onRunHeadlessBatch: () => void;
}

const DIFFICULTY_SPEC: Record<AIDifficulty, { label: string; pips: number; note: string }> = {
  RECRUIT: {
    label: 'Recruit',
    pips: 1,
    note: 'Relaxed 24 APM cadence. Expands along single lanes with zero all-in surges.',
  },
  TACTICIAN: {
    label: 'Tactician',
    pips: 2,
    note: 'Balanced 36 APM commander. Prioritizes Forges & reinforces threatened chokes.',
  },
  OVERLORD: {
    label: 'Overlord',
    pips: 3,
    note: 'Aggressive 75 APM strategist. Stages supply chains & executes multi-prong surges.',
  },
};

const ARCHETYPE_ORDER: NodeArchetype[] = ['HQ', 'FORTRESS', 'FORGE', 'RELAY', 'OUTPOST'];

export const TitleCommandDeck: React.FC<TitleCommandDeckProps> = ({
  activeTab,
  onTabChange,
  selectedMap,
  useProcedural,
  proceduralSeed,
  aiDifficulty,
  muted,
  lobby,
  mpError,
  mpBusy,
  joinCodeInput,
  transportPref,
  arenaP1,
  arenaP2,
  batchReport,
  onSelectPresetMap,
  onToggleProcedural,
  onChangeProceduralSeed,
  onRerollSeed,
  onSelectDifficulty,
  onLaunchSolo,
  onToggleMute,
  onSetJoinCodeInput,
  onSetTransportPref,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartMpMatch,
  onSetArenaP1,
  onSetArenaP2,
  onLaunchSpectate,
  onRunHeadlessBatch,
}) => {
  const [copiedType, setCopiedType] = useState<'CODE' | 'LINK' | null>(null);

  const copyToClipboard = async (text: string, kind: 'CODE' | 'LINK') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const inviteUrl =
    lobby && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${lobby.roomCode}`
      : '';

  const stepPresetMap = (dir: -1 | 1) => {
    if (useProcedural) {
      onRerollSeed();
      return;
    }
    const idx = HANDCRAFTED_MAPS.findIndex((m) => m.id === selectedMap.id);
    const nextIdx = (idx + dir + HANDCRAFTED_MAPS.length) % HANDCRAFTED_MAPS.length;
    onSelectPresetMap(HANDCRAFTED_MAPS[nextIdx].id);
  };

  const toggleDrawer = (target: DeckTab) => {
    onTabChange(activeTab === target ? 'SOLO' : target);
  };

  return (
    <div className="title-stage">
      {/* LEFT WARGAME COMMAND SPINE */}
      <aside className="command-spine">
        <div className="spine-header">
          <div className="eyebrow-row">
            <span className="eyebrow-tag">
              <span className="reg-square" />
              90-SECOND TACTICAL RTS
            </span>
          </div>

          <div className="wordmark-stack">
            <h1 className="wordmark-main">
              GRIDLOCK <span>BLITZ</span>
            </h1>
            <div className="hazard-bar" />
          </div>

          <p className="spine-tagline">
            Seize high-yield Forges, hold armored Bastions, and shatter enemy command lines before the 90s clock expires.
          </p>
        </div>

        {/* PRIMARY PHYSICAL DEPLOY MODULE */}
        <section className="launch-module" aria-label="Solo Blitz Deployment">
          <button type="button" className="trigger-launch-btn" onClick={onLaunchSolo}>
            <div className="trigger-left">
              <span className="trigger-kicker">
                VS {aiDifficulty} · {selectedMap.name.toUpperCase()}
              </span>
              <span className="trigger-label">DEPLOY SOLO BLITZ</span>
            </div>
            <span className="trigger-arrow">
              <IconDeploy size={18} />
            </span>
          </button>

          <div className="hardware-field-label">
            <span>AI OPPONENT PROFILE</span>
            <span className="txt-p1">{DIFFICULTY_SPEC[aiDifficulty].label.toUpperCase()}</span>
          </div>

          <div className="detent-group" role="radiogroup" aria-label="AI Difficulty">
            {(['RECRUIT', 'TACTICIAN', 'OVERLORD'] as const).map((diff) => {
              const info = DIFFICULTY_SPEC[diff];
              const active = aiDifficulty === diff;
              return (
                <button
                  key={diff}
                  type="button"
                  className={`detent-btn ${active ? 'is-active' : ''}`}
                  onClick={() => onSelectDifficulty(diff)}
                >
                  <span className="detent-title">{info.label}</span>
                  <span className="detent-meter">
                    {[1, 2, 3].map((p) => (
                      <span
                        key={p}
                        className={`meter-pip ${p <= info.pips ? 'is-lit' : ''}`}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="block-copy">{DIFFICULTY_SPEC[aiDifficulty].note}</p>
        </section>

        {/* CARTOGRAPHY SECTOR PLATE */}
        <section className="sector-plate" aria-label="Tactical Sector">
          <div className="sector-stepper-bar">
            <button
              type="button"
              className="stepper-arrow-btn"
              onClick={() => stepPresetMap(-1)}
              aria-label="Previous sector"
            >
              ◀
            </button>
            <div className="sector-title-block">
              <div className="sector-name-display">{selectedMap.name}</div>
              <div className="sector-sub-tag">{selectedMap.difficultyTag.replace('//', '·')}</div>
            </div>
            <button
              type="button"
              className="stepper-arrow-btn"
              onClick={() => stepPresetMap(1)}
              aria-label="Next sector"
            >
              ▶
            </button>
          </div>

          <MapMiniPreview map={selectedMap} />

          <div className="sector-mode-strip">
            <button
              type="button"
              className={`proc-toggle-chip ${!useProcedural ? 'is-active' : ''}`}
              onClick={() => onSelectPresetMap(HANDCRAFTED_MAPS[0].id)}
            >
              5 HANDCRAFTED MAPS
            </button>
            <button
              type="button"
              className={`proc-toggle-chip ${useProcedural ? 'is-active' : ''}`}
              onClick={onToggleProcedural}
            >
              PROCEDURAL SEED
            </button>
          </div>

          {useProcedural && (
            <div className="seed-inline-row">
              <input
                type="text"
                className="hw-input"
                style={{ flex: 1, letterSpacing: '0.14em' }}
                value={proceduralSeed}
                maxLength={10}
                aria-label="Procedural map seed"
                onChange={(e) => onChangeProceduralSeed(e.target.value.toUpperCase())}
              />
              <button type="button" className="hw-btn hw-btn-sm" onClick={onRerollSeed}>
                <IconReseed /> REROLL
              </button>
            </div>
          )}
        </section>

        {/* CONSOLE SECONDARY DRAWER TRIGGERS */}
        <nav className="spine-menu-list" aria-label="Game Modes and Codex">
          <button
            type="button"
            className={`spine-nav-btn ${activeTab === 'MULTI' ? 'is-open' : ''}`}
            onClick={() => toggleDrawer('MULTI')}
          >
            <span className="nav-btn-left">
              <IconNetwork size={17} />
              <span>1V1 MULTIPLAYER</span>
            </span>
            <span className="nav-btn-meta">
              {lobby ? `ROOM ${lobby.roomCode}` : '4-CHAR CODE'}
            </span>
          </button>

          <button
            type="button"
            className={`spine-nav-btn ${activeTab === 'ARENA' ? 'is-open' : ''}`}
            onClick={() => toggleDrawer('ARENA')}
          >
            <span className="nav-btn-left">
              <IconTelemetry size={17} />
              <span>AI PLAYTEST LAB</span>
            </span>
            <span className="nav-btn-meta">SPECTATE &amp; SIM</span>
          </button>

          <button
            type="button"
            className={`spine-nav-btn ${activeTab === 'MANUAL' ? 'is-open' : ''}`}
            onClick={() => toggleDrawer('MANUAL')}
          >
            <span className="nav-btn-left">
              <span>FIELD MANUAL</span>
            </span>
            <span className="nav-btn-meta">5 ARCHETYPES</span>
          </button>
        </nav>
      </aside>

      {/* SLIDE-OUT HARDWARE DRAWER BLADES */}
      {activeTab === 'MULTI' && (
        <section className="sub-drawer-blade" aria-label="1v1 Multiplayer Lobby">
          <div className="drawer-head">
            <h2 className="drawer-title">1V1 TACTICAL LINK</h2>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => onTabChange('SOLO')}
            >
              CLOSE [ESC]
            </button>
          </div>

          {!lobby ? (
            <>
              <div className="hw-panel-block">
                <div className="hardware-field-label">
                  <span>TRANSPORT PROTOCOL</span>
                  <span className="txt-brass">{transportPref}</span>
                </div>
                <div className="detent-group">
                  {(
                    [
                      ['AUTO', 'Auto Hybrid'],
                      ['P2P', 'WebRTC P2P'],
                      ['WS', 'Auth Server'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`detent-btn ${transportPref === key ? 'is-active' : ''}`}
                      onClick={() => onSetTransportPref(key)}
                    >
                      <span className="detent-title">{label}</span>
                    </button>
                  ))}
                </div>
                <p className="block-copy">
                  Auto Hybrid links via dedicated 20Hz WebSocket server when present and falls back to global WebRTC P2P on static Vercel or itch.io hosts.
                </p>
              </div>

              <div className="hw-panel-block">
                <h3 className="block-heading">HOST NEW SECTOR ROOM</h3>
                <p className="block-copy">
                  Stamp a 4-character callsign for <strong>{selectedMap.name}</strong> and invite a rival commander.
                </p>
                <button
                  type="button"
                  className="trigger-launch-btn"
                  disabled={mpBusy}
                  onClick={onCreateRoom}
                >
                  <div className="trigger-left">
                    <span className="trigger-kicker">HOST AS SIGNAL AMBER</span>
                    <span className="trigger-label">
                      {mpBusy ? 'OPENING CHANNEL...' : 'CREATE ROOM'}
                    </span>
                  </div>
                  <span className="trigger-arrow">
                    <IconNetwork size={18} />
                  </span>
                </button>
              </div>

              <div className="hw-panel-block">
                <h3 className="block-heading">JOIN BY 4-CHARACTER CALLSIGN</h3>
                <p className="block-copy">Click the punch-cells below and type your opponent&apos;s room code.</p>

                <div className="code-entry-wrap">
                  <div className="code-cells-visual">
                    {[0, 1, 2, 3].map((idx) => {
                      const ch = joinCodeInput[idx] || '';
                      return (
                        <div
                          key={idx}
                          className={`code-cell ${ch ? 'is-filled' : ''}`}
                        >
                          {ch || '·'}
                        </div>
                      );
                    })}
                    <input
                      type="text"
                      className="code-hidden-input"
                      aria-label="4-character room code"
                      maxLength={4}
                      value={joinCodeInput}
                      onChange={(e) => onSetJoinCodeInput(normalizeRoomCode(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && joinCodeInput.length === 4) {
                          onJoinRoom();
                        }
                      }}
                    />
                  </div>

                  <button
                    type="button"
                    className="hw-btn hw-btn-accent"
                    style={{ height: '54px', flex: 1 }}
                    disabled={mpBusy || joinCodeInput.length !== 4}
                    onClick={() => onJoinRoom()}
                  >
                    JOIN ROOM
                  </button>
                </div>
              </div>

              {mpError && <div className="error-callout">{mpError}</div>}
            </>
          ) : (
            <>
              <div className="room-ticket-card">
                <div>
                  <div className="hardware-field-label">
                    <span>
                      {lobby.transport === 'WS_SERVER' ? '20Hz AUTHORITATIVE WS' : 'WEBRTC P2P DIRECT'}
                    </span>
                  </div>
                  <div className="ticket-callsign">{lobby.roomCode}</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <button
                    type="button"
                    className="hw-btn hw-btn-sm"
                    onClick={() => copyToClipboard(lobby.roomCode, 'CODE')}
                  >
                    <IconCopy /> {copiedType === 'CODE' ? 'COPIED' : 'COPY CODE'}
                  </button>
                  <button
                    type="button"
                    className="hw-btn hw-btn-sm"
                    onClick={() => copyToClipboard(inviteUrl, 'LINK')}
                  >
                    <IconCopy /> {copiedType === 'LINK' ? 'COPIED' : 'INVITE URL'}
                  </button>
                </div>
              </div>

              <div className="roster-pair">
                <div className="roster-slot slot-amber">
                  <div>
                    <strong className="txt-p1">SIGNAL AMBER (P1)</strong>
                    <div className="block-copy">
                      {lobby.role === 'P1' ? 'You · Room Host' : 'Host Connected'}
                    </div>
                  </div>
                  <span className="nav-btn-meta">READY</span>
                </div>

                <div className={`roster-slot slot-steel ${lobby.opponentConnected ? 'is-linked' : ''}`}>
                  <div>
                    <strong className="txt-p2">BALTIC STEEL (P2)</strong>
                    <div className="block-copy">
                      {lobby.opponentConnected
                        ? lobby.role === 'P2'
                          ? 'You · Challenger'
                          : 'Challenger Linked'
                        : 'Waiting for opponent to enter code...'}
                    </div>
                  </div>
                  <span className="nav-btn-meta">
                    {lobby.opponentConnected ? 'LINKED' : 'STANDBY'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="trigger-launch-btn"
                disabled={!lobby.opponentConnected}
                onClick={onStartMpMatch}
              >
                <div className="trigger-left">
                  <span className="trigger-kicker">SECTOR: {selectedMap.name.toUpperCase()}</span>
                  <span className="trigger-label">
                    {lobby.opponentConnected ? 'LAUNCH 1V1 BLITZ' : 'AWAITING RIVAL'}
                  </span>
                </div>
                <span className="trigger-arrow">
                  <IconDeploy size={18} />
                </span>
              </button>

              <button type="button" className="hw-btn" onClick={onLeaveRoom}>
                DISCONNECT ROOM
              </button>

              {mpError && <div className="error-callout">{mpError}</div>}
            </>
          )}
        </section>
      )}

      {activeTab === 'ARENA' && (
        <section className="sub-drawer-blade" aria-label="AI Playtest Lab">
          <div className="drawer-head">
            <h2 className="drawer-title">AI PLAYTEST LAB</h2>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => onTabChange('SOLO')}
            >
              CLOSE [ESC]
            </button>
          </div>

          <div className="hw-panel-block">
            <div className="hardware-field-label">
              <span className="txt-p1">SIGNAL BOT (P1)</span>
            </div>
            <div className="detent-group">
              {(['RECRUIT', 'TACTICIAN', 'OVERLORD'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`detent-btn ${arenaP1 === d ? 'is-active' : ''}`}
                  onClick={() => onSetArenaP1(d)}
                >
                  <span className="detent-title">{d}</span>
                </button>
              ))}
            </div>

            <div className="hardware-field-label" style={{ marginTop: '6px' }}>
              <span className="txt-p2">BALTIC BOT (P2)</span>
            </div>
            <div className="detent-group">
              {(['RECRUIT', 'TACTICIAN', 'OVERLORD'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`detent-btn ${arenaP2 === d ? 'is-active' : ''}`}
                  onClick={() => onSetArenaP2(d)}
                >
                  <span className="detent-title">{d}</span>
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="trigger-launch-btn" onClick={onLaunchSpectate}>
            <div className="trigger-left">
              <span className="trigger-kicker">1× TO 8× TIME COMPRESSION</span>
              <span className="trigger-label">SPECTATE LIVE BOT ARENA</span>
            </div>
            <span className="trigger-arrow">
              <IconDeploy size={18} />
            </span>
          </button>

          <button
            type="button"
            className="hw-btn hw-btn-accent"
            onClick={onRunHeadlessBatch}
          >
            RUN 20-MATCH HEADLESS BALANCE SUITE
          </button>

          {batchReport && (
            <div className="batch-visual-card">
              <div className="hardware-field-label">
                <span>
                  {batchReport.totalMatches} MATCHES SIMULATED IN {batchReport.elapsedComputeMs}ms
                </span>
                <span className="txt-brass">AVG {batchReport.avgDurationSec}s</span>
              </div>

              <div className="winrate-split-bar">
                <div
                  className="winrate-p1-fill"
                  style={{ width: `${batchReport.p1WinRate}%` }}
                />
              </div>

              <div className="lab-stat-grid">
                <div className="lab-stat-cell">
                  <span>P1 ({batchReport.p1Difficulty}) WIN</span>
                  <strong className="txt-p1">{batchReport.p1WinRate}%</strong>
                </div>
                <div className="lab-stat-cell">
                  <span>P2 ({batchReport.p2Difficulty}) WIN</span>
                  <strong className="txt-p2">{batchReport.p2WinRate}%</strong>
                </div>
                <div className="lab-stat-cell">
                  <span>KNOCKOUT RATE</span>
                  <strong>{batchReport.knockoutRate}%</strong>
                </div>
                <div className="lab-stat-cell">
                  <span>AVG NODE CAPTURES</span>
                  <strong>{batchReport.avgTotalCaptures}</strong>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'MANUAL' && (
        <section className="sub-drawer-blade" aria-label="Tactical Field Manual">
          <div className="drawer-head">
            <h2 className="drawer-title">TACTICAL CODEX</h2>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => onTabChange('SOLO')}
            >
              CLOSE [ESC]
            </button>
          </div>

          <div className="codex-list">
            {ARCHETYPE_ORDER.map((arch) => {
              const spec = ARCHETYPE_SPECS[arch];
              return (
                <div key={arch} className="codex-item">
                  <div className="codex-icon-well">
                    <ArchetypeGlyph
                      archetype={arch}
                      color={arch === 'FORGE' ? '#E6AF2E' : '#F26419'}
                      size={26}
                    />
                  </div>
                  <div>
                    <div className="codex-item-head">
                      <strong>{spec.name}</strong>
                      <span className="codex-stats-tag">
                        CAP {spec.maxUnits} · +{spec.genPerSec}/s
                      </span>
                    </div>
                    <p>{spec.summary}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hw-panel-block">
            <h3 className="block-heading">COMBAT DOCTRINE</h3>
            <p className="block-copy">
              <strong>Swipe Multi-Select:</strong> Drag across several friendly nodes in one motion and release on an enemy to launch coordinated pincer attacks.
            </p>
            <p className="block-copy">
              <strong>100% Blitz Surge:</strong> Double-tap a target, hold <strong>Shift</strong>, right-drag, or flip the bottom <strong>100% SURGE</strong> rocker to commit full strength against armored Bastions.
            </p>
            <p className="block-copy">
              <strong>Overdrive (00:20):</strong> Final 20 seconds boost all troop output by <strong>1.75×</strong>.
            </p>
          </div>
        </section>
      )}

      {/* TOP-RIGHT OPEN STAGE BEACON & AUDIO SWITCH */}
      <div className="stage-corner-status">
        <div className="live-battle-tag">
          <span className="beacon-dot" />
          <span>LIVE TABLE · {selectedMap.name.toUpperCase()}</span>
        </div>
        <button
          type="button"
          className="tool-key-btn"
          onClick={onToggleMute}
          title={muted ? 'Unmute Tactical Audio' : 'Mute Tactical Audio'}
          aria-label="Toggle audio"
        >
          <IconSound muted={muted} />
        </button>
      </div>
    </div>
  );
};

interface PauseModalProps {
  mapName: string;
  onResume: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  mapName,
  onResume,
  onRestart,
  onExit,
}) => (
  <div className="modal-stage">
    <div className="report-sheet pause-sheet">
      <div className="eyebrow-tag">
        <span className="reg-square" />
        SECTOR PAUSED · {mapName.toUpperCase()}
      </div>
      <h2 className="debrief-outcome-title" style={{ margin: '8px 0 18px' }}>
        COMMAND HOLD
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button type="button" className="trigger-launch-btn" onClick={onResume}>
          <div className="trigger-left">
            <span className="trigger-kicker">RETURN TO BATTLEFIELD</span>
            <span className="trigger-label">RESUME COMBAT</span>
          </div>
          <span className="trigger-arrow">
            <IconDeploy size={18} />
          </span>
        </button>
        <button type="button" className="hw-btn" onClick={onRestart}>
          RESTART SECTOR
        </button>
        <button type="button" className="hw-btn" onClick={onExit}>
          EXIT TO MAIN MENU
        </button>
      </div>
    </div>
  </div>
);

interface PostMatchDebriefModalProps {
  snapshot: GameStateSnapshot;
  localFaction: Faction | null;
  p1Label: string;
  p2Label: string;
  isMultiplayer: boolean;
  onRematch: () => void;
  onNextMap: () => void;
  onExit: () => void;
}

export const PostMatchDebriefModal: React.FC<PostMatchDebriefModalProps> = ({
  snapshot,
  localFaction,
  p1Label,
  p2Label,
  isMultiplayer,
  onRematch,
  onNextMap,
  onExit,
}) => {
  const winner = snapshot.winner;
  const isSpectate = localFaction === null;
  const playerWon = !isSpectate && winner === localFaction;
  const isDraw = winner === 'DRAW';

  let headline = 'TACTICAL STALEMATE';
  let subline = 'Sector contested to 90.0s expiration with equal command score.';

  if (!isDraw && winner) {
    const reasonTag =
      snapshot.winReason === 'KNOCKOUT'
        ? 'Total Knockout Elimination'
        : snapshot.winReason === 'FORFEIT'
          ? 'Opponent Disconnected'
          : '90s Territory Dominance';

    if (isSpectate) {
      headline = `${winner === 'P1' ? p1Label : p2Label} VICTORY`;
      subline = `${reasonTag} in ${snapshot.elapsedSec.toFixed(1)}s`;
    } else if (playerWon) {
      headline = snapshot.winReason === 'KNOCKOUT' ? 'KNOCKOUT VICTORY' : 'SECTOR SECURED';
      subline = `${reasonTag} · Achieved in ${snapshot.elapsedSec.toFixed(1)}s`;
    } else {
      headline = 'SECTOR LOST';
      subline = `${reasonTag} · Rival forces seized decisive superiority.`;
    }
  }

  const s1 = snapshot.stats.P1;
  const s2 = snapshot.stats.P2;

  const metrics: Array<{ label: string; v1: number; v2: number; suffix?: string }> = [
    { label: 'NODES CAPTURED', v1: s1.nodesCaptured, v2: s2.nodesCaptured },
    { label: 'TROOPS PRODUCED', v1: Math.round(s1.unitsGenerated), v2: Math.round(s2.unitsGenerated) },
    { label: 'COMBAT CASUALTIES', v1: Math.round(s1.unitsLost), v2: Math.round(s2.unitsLost) },
    { label: 'SQUADRONS LAUNCHED', v1: s1.dispatchesSent, v2: s2.dispatchesSent },
  ];

  return (
    <div className="modal-stage">
      <div className="report-sheet debrief-sheet">
        <div className="debrief-banner">
          <div>
            <div className="eyebrow-tag">
              <span className="reg-square" />
              AFTER-ACTION REPORT · {snapshot.mapName.toUpperCase()}
            </div>
            <h2
              className={`debrief-outcome-title ${
                isDraw
                  ? ''
                  : isSpectate
                    ? winner === 'P1'
                      ? 'txt-p1'
                      : 'txt-p2'
                    : playerWon
                      ? 'txt-p1'
                      : 'txt-defeat'
              }`}
            >
              {headline}
            </h2>
            <p className="debrief-summary-line">{subline}</p>
          </div>

          <div className="score-stamp-box">
            <div className="stamp-col">
              <span className="txt-p1">{p1Label}</span>
              <strong>{s1.score}</strong>
            </div>
            <span style={{ color: 'var(--bone-600)', fontFamily: 'var(--font-mono)' }}>VS</span>
            <div className="stamp-col">
              <span className="txt-p2">{p2Label}</span>
              <strong>{s2.score}</strong>
            </div>
          </div>
        </div>

        <DominanceChart history={snapshot.history} p1Label={p1Label} p2Label={p2Label} />

        {/* Visual Tug-of-War Metric Bars */}
        <div className="comparison-bars-stack">
          {metrics.map((m) => {
            const total = m.v1 + m.v2;
            const p1Share = total > 0 ? Math.round((m.v1 / total) * 100) : 50;
            return (
              <div key={m.label} className="comp-metric-row">
                <div className="comp-metric-labels">
                  <strong className="txt-p1">{m.v1}</strong>
                  <span className="comp-metric-name">{m.label}</span>
                  <strong className="txt-p2">{m.v2}</strong>
                </div>
                <div className="comp-bar-track">
                  <div className="comp-bar-p1" style={{ width: `${p1Share}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="debrief-footer-btns">
          <button type="button" className="trigger-launch-btn" onClick={onRematch}>
            <div className="trigger-left">
              <span className="trigger-kicker">{snapshot.mapName.toUpperCase()}</span>
              <span className="trigger-label">INSTANT REMATCH</span>
            </div>
            <span className="trigger-arrow">
              <IconDeploy size={18} />
            </span>
          </button>

          {!isMultiplayer ? (
            <button type="button" className="hw-btn hw-btn-accent" onClick={onNextMap}>
              NEXT SECTOR
            </button>
          ) : (
            <div />
          )}

          <button type="button" className="hw-btn" onClick={onExit}>
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
};
