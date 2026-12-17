import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { BattlefieldCanvas } from './components/BattlefieldCanvas';
import {
  DeckTab,
  PauseModal,
  PostMatchDebriefModal,
  TitleCommandDeck,
} from './components/CommandDeckScreens';
import { ActiveGameMode, InGameHud } from './components/InGameHud';
import {
  AIDifficulty,
  Faction,
  GAME_CONSTANTS,
  GameEngine,
  GameStateSnapshot,
  generateProceduralMap,
  generateSeedCode,
  getMapByIdOrSeed,
  HANDCRAFTED_MAPS,
  PlaytestBatchReport,
  runPlaytestBatch,
  TacticalAIController,
  TacticalMapDefinition,
} from './core';
import { LobbySnapshot, MultiplayerClient } from './network/multiplayerClient';
import { normalizeRoomCode, TransportKind, TransportPreference } from './network/protocol';
import { BattlefieldRenderer } from './renderer/battlefieldRenderer';

export const App: React.FC = () => {
  // Navigation & Mode state
  const [screen, setScreen] = useState<'MENU' | 'PLAYING'>('MENU');
  const [deckTab, setDeckTab] = useState<DeckTab>('SOLO');
  const [mode, setMode] = useState<ActiveGameMode>('SOLO');

  // Map & AI settings
  const [presetMapId, setPresetMapId] = useState<string>(HANDCRAFTED_MAPS[0].id);
  const [useProcedural, setUseProcedural] = useState<boolean>(false);
  const [proceduralSeed, setProceduralSeed] = useState<string>('K7X4P9');
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>('RECRUIT');

  // AI Playtest Arena settings
  const [arenaP1, setArenaP1] = useState<AIDifficulty>('OVERLORD');
  const [arenaP2, setArenaP2] = useState<AIDifficulty>('TACTICIAN');
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4 | 8>(1);
  const [batchReport, setBatchReport] = useState<PlaytestBatchReport | null>(null);

  // In-game interactive controls & HUD state
  const [localFaction, setLocalFaction] = useState<Faction | null>('P1');
  const [dispatchRatio, setDispatchRatio] = useState<0.5 | 1.0>(0.5);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [paused, setPaused] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [showTelemetry, setShowTelemetry] = useState<boolean>(false);
  const [fps, setFps] = useState<number>(60);
  const [playerActionTimes, setPlayerActionTimes] = useState<number[]>([]);

  // Multiplayer state
  const [transportPref, setTransportPref] = useState<TransportPreference>('AUTO');
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [mpTransport, setMpTransport] = useState<TransportKind | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState<boolean>(false);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const selectedMap: TacticalMapDefinition = useMemo(() => {
    if (useProcedural) {
      return generateProceduralMap(proceduralSeed || 'BLITZ1');
    }
    return HANDCRAFTED_MAPS.find((m) => m.id === presetMapId) ?? HANDCRAFTED_MAPS[0];
  }, [useProcedural, proceduralSeed, presetMapId]);

  // Core Engine, AI, Renderer & Multiplayer refs
  const engineRef = useRef<GameEngine>(new GameEngine(HANDCRAFTED_MAPS[0]));
  const rendererRef = useRef<BattlefieldRenderer>(new BattlefieldRenderer());
  const interpSecRef = useRef<number>(0);
  const aiP1Ref = useRef<TacticalAIController | null>(
    new TacticalAIController('P1', 'TACTICIAN', 'AMBIENT_P1'),
  );
  const aiP2Ref = useRef<TacticalAIController | null>(
    new TacticalAIController('P2', 'TACTICIAN', 'AMBIENT_P2'),
  );
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const lastCountdownSecondRef = useRef<number>(99);
  const lastNetSyncMsRef = useRef<number>(performance.now());

  const [snapshot, setSnapshot] = useState<GameStateSnapshot>(() =>
    engineRef.current.getSnapshot(),
  );

  // Start ambient background battle whenever returning to MENU or switching map in MENU
  const bootAmbientBattle = useCallback((mapDef: TacticalMapDefinition) => {
    const eng = new GameEngine(mapDef);
    engineRef.current = eng;
    rendererRef.current.clearEffects();
    const seed = `AMB_${Date.now()}`;
    aiP1Ref.current = new TacticalAIController('P1', 'TACTICIAN', `${seed}_1`);
    aiP2Ref.current = new TacticalAIController('P2', 'OVERLORD', `${seed}_2`);
    interpSecRef.current = 0;
    setSnapshot(eng.getSnapshot());
  }, []);

  useEffect(() => {
    if (screen === 'MENU') {
      bootAmbientBattle(selectedMap);
    }
  }, [screen, selectedMap, bootAmbientBattle]);

  // Initialize MultiplayerClient lifecycle
  useEffect(() => {
    const client = new MultiplayerClient({
      onLobbyUpdate: (nextLobby) => {
        setMpBusy(false);
        setMpError(null);
        setLobby(nextLobby);
        setMpTransport(nextLobby.transport);
        // Sync guest's map view to host's chosen map
        const preset = HANDCRAFTED_MAPS.find((m) => m.id === nextLobby.mapId);
        if (preset) {
          setUseProcedural(false);
          setPresetMapId(preset.id);
        } else if (nextLobby.mapId.startsWith('proc-')) {
          setUseProcedural(true);
          setProceduralSeed(nextLobby.mapId.slice(5).toUpperCase());
        }
      },
      onMatchStarted: ({ role, mapId, snapshot: initialSnap, transport }) => {
        const mapDef = getMapByIdOrSeed(mapId);
        const eng = new GameEngine(mapDef);
        eng.applySnapshot(initialSnap);
        engineRef.current = eng;
        rendererRef.current.clearEffects();
        aiP1Ref.current = null;
        aiP2Ref.current = null;
        lastCountdownSecondRef.current = 99;
        lastNetSyncMsRef.current = performance.now();
        interpSecRef.current = 0;

        setMode('MULTIPLAYER');
        setLocalFaction(role);
        setMpTransport(transport);
        setSelectedIds(new Set());
        setPaused(false);
        setSimSpeed(1);
        setSnapshot(initialSnap);
        setScreen('PLAYING');
        soundEngine.playSelect(2);
      },
      onStateSync: (remoteSnap, events) => {
        const eng = engineRef.current;
        eng.applySnapshot(remoteSnap);
        lastNetSyncMsRef.current = performance.now();
        interpSecRef.current = 0;
        rendererRef.current.ingestEvents(events, false);
        soundEngine.handleGameEvents(
          events.filter((ev) => ev.type !== 'DISPATCH'),
          localFactionRef.current ?? 'P1',
          false,
        );
        setSnapshot(remoteSnap);
      },
      onOpponentLeft: (message) => {
        setMpError(message);
      },
      onError: (message) => {
        setMpBusy(false);
        setMpError(message);
      },
      onLatencyUpdate: (rtt) => {
        setLatencyMs(rtt);
      },
    });

    mpClientRef.current = client;

    // Auto-detect ?room=XXXX shareable invite link!
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom) {
      const clean = normalizeRoomCode(urlRoom);
      if (clean.length === 4) {
        setDeckTab('MULTI');
        setJoinCodeInput(clean);
        setMpBusy(true);
        void client.joinRoom(clean, 'AUTO');
      }
    }

    return () => {
      client.disconnect();
    };
  }, []);

  // Route audio events during multiplayer syncs using current localFaction
  const localFactionRef = useRef<Faction | null>(localFaction);
  localFactionRef.current = localFaction;

  // Deterministic fixed-timestep game loop for MENU (ambient), SOLO, and SPECTATE
  useEffect(() => {
    let rafId = 0;
    let lastTimeMs = performance.now();
    let accumulatorSec = 0;
    let hudSyncTimer = 0;
    let ambientRestartDelay = 0;

    const frame = (nowMs: number) => {
      const rawDt = Math.min(0.1, Math.max(0, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;

      const isAmbient = screen === 'MENU';
      const eng = engineRef.current;

      if (mode === 'MULTIPLAYER' && screen === 'PLAYING') {
        // Authoritative snapshots come from network; interpolate smoothly between 20Hz packets
        const sinceSyncSec = Math.min(
          GAME_CONSTANTS.TICK_DT,
          Math.max(0, (nowMs - lastNetSyncMsRef.current) / 1000),
        );
        interpSecRef.current = eng.status === 'RUNNING' ? sinceSyncSec : 0;

        if (eng.status === 'RUNNING' && eng.remainingSec <= 15 && eng.remainingSec > 0) {
          const secInt = Math.ceil(eng.remainingSec);
          if (secInt < lastCountdownSecondRef.current) {
            lastCountdownSecondRef.current = secInt;
            soundEngine.playCountdownTick(secInt);
          }
        }
      } else if (!paused || isAmbient) {
        const effectiveSpeed = isAmbient ? 1 : mode === 'SPECTATE' ? simSpeed : 1;
        accumulatorSec += rawDt * effectiveSpeed;

        let stepped = false;
        let matchJustEnded = false;

        while (accumulatorSec >= GAME_CONSTANTS.TICK_DT) {
          accumulatorSec -= GAME_CONSTANTS.TICK_DT;

          if (eng.status === 'RUNNING') {
            if (aiP1Ref.current) aiP1Ref.current.update(eng);
            if (aiP2Ref.current) aiP2Ref.current.update(eng);

            const preEvents = eng.drainEvents();
            const tickEvents = eng.step();
            const allEvents = [...preEvents, ...tickEvents];

            if (allEvents.length > 0) {
              rendererRef.current.ingestEvents(allEvents, isAmbient);
              if (!isAmbient) {
                soundEngine.handleGameEvents(allEvents, localFactionRef.current ?? 'P1', false);
              }
              if (allEvents.some((ev) => ev.type === 'MATCH_END')) {
                matchJustEnded = true;
              }
            }

            // Final 15s precision countdown sonar ticks
            if (!isAmbient && mode === 'SOLO' && eng.remainingSec <= 15 && eng.remainingSec > 0) {
              const secInt = Math.ceil(eng.remainingSec);
              if (secInt < lastCountdownSecondRef.current) {
                lastCountdownSecondRef.current = secInt;
                soundEngine.playCountdownTick(secInt);
              }
            }
            stepped = true;
          } else if (isAmbient) {
            ambientRestartDelay += GAME_CONSTANTS.TICK_DT;
            if (ambientRestartDelay >= 2.0) {
              ambientRestartDelay = 0;
              eng.reset();
              rendererRef.current.clearEffects();
            }
          }
        }

        interpSecRef.current = eng.status === 'RUNNING' ? accumulatorSec : 0;
        hudSyncTimer += rawDt;

        if (!isAmbient && (matchJustEnded || (stepped && hudSyncTimer >= 0.08))) {
          hudSyncTimer = 0;
          setSnapshot(eng.getSnapshot());
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [screen, mode, paused, simSpeed]);

  // Launch Solo Match (<50ms instant transition!)
  const launchSoloMatch = useCallback(
    (overrideMap?: TacticalMapDefinition) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      const targetMap = overrideMap ?? selectedMap;
      const eng = new GameEngine(targetMap);
      engineRef.current = eng;
      rendererRef.current.clearEffects();

      aiP1Ref.current = null;
      aiP2Ref.current = new TacticalAIController(
        'P2',
        aiDifficulty,
        `SOLO_${targetMap.id}_${Date.now()}`,
      );
      lastCountdownSecondRef.current = 99;
      interpSecRef.current = 0;

      setMode('SOLO');
      setLocalFaction('P1');
      setSelectedIds(new Set());
      setDispatchRatio(0.5);
      setPaused(false);
      setSimSpeed(1);
      setPlayerActionTimes([]);
      setSnapshot(eng.getSnapshot());
      setScreen('PLAYING');
    },
    [selectedMap, aiDifficulty],
  );

  // Launch Bot-vs-Bot Live Spectate Arena
  const launchSpectateArena = useCallback(
    (overrideMap?: TacticalMapDefinition) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      const targetMap = overrideMap ?? selectedMap;
      const eng = new GameEngine(targetMap);
      engineRef.current = eng;
      rendererRef.current.clearEffects();

      const seed = `ARENA_${Date.now()}`;
      aiP1Ref.current = new TacticalAIController('P1', arenaP1, `${seed}_1`);
      aiP2Ref.current = new TacticalAIController('P2', arenaP2, `${seed}_2`);
      lastCountdownSecondRef.current = 99;
      interpSecRef.current = 0;

      setMode('SPECTATE');
      setLocalFaction(null);
      setSelectedIds(new Set());
      setPaused(false);
      setSimSpeed(2);
      setShowTelemetry(true);
      setSnapshot(eng.getSnapshot());
      setScreen('PLAYING');
    },
    [selectedMap, arenaP1, arenaP2],
  );

  const handleIssueDispatch = useCallback(
    (sourceIds: number[], targetId: number, ratio: 0.5 | 1.0) => {
      if (!localFaction) return;
      if (mode === 'MULTIPLAYER') {
        mpClientRef.current?.sendDispatch(sourceIds, targetId, ratio);
        soundEngine.playDispatch(ratio >= 0.95, false);
        setPlayerActionTimes((prev) => [...prev.slice(-30), engineRef.current.elapsedSec]);
        return;
      }

      const eng = engineRef.current;
      const launched = eng.issueCommand({
        actor: localFaction,
        sourceIds,
        targetId,
        ratio,
      });

      if (launched > 0) {
        const events = eng.drainEvents();
        rendererRef.current.ingestEvents(events, false);
        soundEngine.handleGameEvents(events, localFaction, false);
        setPlayerActionTimes((prev) => [...prev.slice(-30), eng.elapsedSec]);
        setSnapshot(eng.getSnapshot());
      }
    },
    [localFaction, mode],
  );

  const handleSelectAll = useCallback(() => {
    if (!localFaction) return;
    const all = new Set(
      engineRef.current.nodes.filter((n) => n.owner === localFaction).map((n) => n.id),
    );
    setSelectedIds(all);
    if (all.size > 0) {
      soundEngine.playSelect(all.size);
    }
  }, [localFaction]);

  const handleToggleRatio = useCallback(() => {
    soundEngine.playUiClick();
    setDispatchRatio((r) => (r === 0.5 ? 1.0 : 0.5));
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  }, []);

  const handleExitToMenu = useCallback(() => {
    soundEngine.playUiClick();
    if (mode === 'MULTIPLAYER' && engineRef.current.status === 'RUNNING') {
      mpClientRef.current?.forfeit();
    }
    setPaused(false);
    setSelectedIds(new Set());
    setScreen('MENU');
  }, [mode]);

  const handleRematch = useCallback(() => {
    if (mode === 'MULTIPLAYER') {
      mpClientRef.current?.startMatch(selectedMap.id);
    } else if (mode === 'SPECTATE') {
      launchSpectateArena();
    } else {
      launchSoloMatch();
    }
  }, [mode, selectedMap.id, launchSpectateArena, launchSoloMatch]);

  const handleNextSector = useCallback(() => {
    if (useProcedural) {
      const nextSeed = generateSeedCode(6);
      setProceduralSeed(nextSeed);
      const nextMap = generateProceduralMap(nextSeed);
      if (mode === 'SPECTATE') launchSpectateArena(nextMap);
      else launchSoloMatch(nextMap);
    } else {
      const idx = HANDCRAFTED_MAPS.findIndex((m) => m.id === presetMapId);
      const nextPreset = HANDCRAFTED_MAPS[(idx + 1) % HANDCRAFTED_MAPS.length];
      setPresetMapId(nextPreset.id);
      if (mode === 'SPECTATE') launchSpectateArena(nextPreset);
      else launchSoloMatch(nextPreset);
    }
  }, [useProcedural, presetMapId, mode, launchSpectateArena, launchSoloMatch]);

  const handleRunHeadlessBatch = useCallback(() => {
    soundEngine.playUiClick();
    const report = runPlaytestBatch(arenaP1, arenaP2, 20);
    setBatchReport(report);
    if (screen === 'PLAYING') {
      setScreen('MENU');
      setDeckTab('ARENA');
    }
  }, [arenaP1, arenaP2, screen]);

  // Keyboard tactical hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (screen === 'MENU') {
        if (e.code === 'Escape' && deckTab !== 'SOLO') {
          e.preventDefault();
          setDeckTab('SOLO');
        }
        return;
      }

      if (e.code === 'KeyA' || e.code === 'Space') {
        e.preventDefault();
        handleSelectAll();
      } else if (e.code === 'KeyS' || e.code === 'Tab') {
        e.preventDefault();
        handleToggleRatio();
      } else if (e.code === 'F3' || e.code === 'KeyT') {
        e.preventDefault();
        setShowTelemetry((v) => !v);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        if (selectedIds.size > 0) {
          setSelectedIds(new Set());
        } else if (mode !== 'MULTIPLAYER' && snapshot.status === 'RUNNING') {
          setPaused((p) => !p);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, deckTab, mode, selectedIds.size, snapshot.status, handleSelectAll, handleToggleRatio]);

  // Compute APM telemetry for HUD overlay
  const p1Apm = useMemo(() => {
    if (mode === 'SPECTATE' && aiP1Ref.current) {
      return aiP1Ref.current.getAPM(snapshot.elapsedSec);
    }
    const cutoff = snapshot.elapsedSec - 15;
    const recent = playerActionTimes.filter((t) => t >= cutoff).length;
    const windowSec = Math.max(3, Math.min(15, snapshot.elapsedSec));
    return Math.round((recent / windowSec) * 60);
  }, [mode, snapshot.elapsedSec, playerActionTimes]);

  const p2Apm = useMemo(() => {
    if (aiP2Ref.current) {
      return aiP2Ref.current.getAPM(snapshot.elapsedSec);
    }
    return 0;
  }, [snapshot.elapsedSec]);

  const p1DebriefLabel =
    mode === 'SPECTATE'
      ? `SIGNAL (${arenaP1})`
      : localFaction === 'P1'
        ? 'SIGNAL (YOU)'
        : 'SIGNAL (HOST)';

  const p2DebriefLabel =
    mode === 'SPECTATE'
      ? `BALTIC (${arenaP2})`
      : mode === 'SOLO'
        ? `BALTIC (${aiDifficulty})`
        : localFaction === 'P2'
          ? 'BALTIC (YOU)'
          : 'BALTIC (RIVAL)';

  return (
    <main className="app-viewport">
      <BattlefieldCanvas
        engineRef={engineRef}
        rendererRef={rendererRef}
        interpSecRef={interpSecRef}
        localFaction={screen === 'PLAYING' ? localFaction : null}
        interactive={screen === 'PLAYING' && mode !== 'SPECTATE' && !paused && snapshot.status === 'RUNNING'}
        ambientMode={screen === 'MENU'}
        dispatchRatio={dispatchRatio}
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
        onIssueDispatch={handleIssueDispatch}
        onFpsSample={setFps}
      />

      {screen === 'MENU' && (
        <TitleCommandDeck
          activeTab={deckTab}
          onTabChange={(t) => {
            soundEngine.playUiClick();
            setDeckTab(t);
          }}
          selectedMap={selectedMap}
          useProcedural={useProcedural}
          proceduralSeed={proceduralSeed}
          aiDifficulty={aiDifficulty}
          muted={muted}
          lobby={lobby}
          mpError={mpError}
          mpBusy={mpBusy}
          joinCodeInput={joinCodeInput}
          transportPref={transportPref}
          arenaP1={arenaP1}
          arenaP2={arenaP2}
          batchReport={batchReport}
          onSelectPresetMap={(mapId) => {
            soundEngine.playUiClick();
            setUseProcedural(false);
            setPresetMapId(mapId);
            if (lobby && lobby.role === 'P1') {
              mpClientRef.current?.selectMap(mapId);
            }
          }}
          onToggleProcedural={() => {
            soundEngine.playUiClick();
            setUseProcedural(true);
            if (lobby && lobby.role === 'P1') {
              mpClientRef.current?.selectMap(`proc-${proceduralSeed.toLowerCase()}`);
            }
          }}
          onChangeProceduralSeed={(s) => {
            const clean = s.replace(/[^A-Z0-9]/g, '');
            setProceduralSeed(clean);
            if (lobby && lobby.role === 'P1' && clean.length >= 2) {
              mpClientRef.current?.selectMap(`proc-${clean.toLowerCase()}`);
            }
          }}
          onRerollSeed={() => {
            soundEngine.playUiClick();
            const next = generateSeedCode(6);
            setProceduralSeed(next);
            if (lobby && lobby.role === 'P1') {
              mpClientRef.current?.selectMap(`proc-${next.toLowerCase()}`);
            }
          }}
          onSelectDifficulty={(d) => {
            soundEngine.playUiClick();
            setAiDifficulty(d);
          }}
          onLaunchSolo={() => launchSoloMatch()}
          onToggleMute={handleToggleMute}
          onSetJoinCodeInput={setJoinCodeInput}
          onSetTransportPref={(p) => {
            soundEngine.playUiClick();
            setTransportPref(p);
          }}
          onCreateRoom={() => {
            soundEngine.playUiClick();
            setMpBusy(true);
            setMpError(null);
            void mpClientRef.current?.createRoom(selectedMap.id, transportPref);
          }}
          onJoinRoom={(overrideCode) => {
            soundEngine.playUiClick();
            setMpBusy(true);
            setMpError(null);
            void mpClientRef.current?.joinRoom(overrideCode ?? joinCodeInput, transportPref);
          }}
          onLeaveRoom={() => {
            soundEngine.playUiClick();
            mpClientRef.current?.disconnect();
            setLobby(null);
            setMpError(null);
          }}
          onStartMpMatch={() => {
            soundEngine.playUiClick();
            mpClientRef.current?.startMatch(selectedMap.id);
          }}
          onSetArenaP1={(d) => {
            soundEngine.playUiClick();
            setArenaP1(d);
          }}
          onSetArenaP2={(d) => {
            soundEngine.playUiClick();
            setArenaP2(d);
          }}
          onLaunchSpectate={() => launchSpectateArena()}
          onRunHeadlessBatch={handleRunHeadlessBatch}
        />
      )}

      {screen === 'PLAYING' && (
        <>
          <InGameHud
            mode={mode}
            snapshot={snapshot}
            localFaction={localFaction}
            aiDifficulty={aiDifficulty}
            spectateP1Ai={arenaP1}
            spectateP2Ai={arenaP2}
            simSpeed={simSpeed}
            dispatchRatio={dispatchRatio}
            selectedIds={selectedIds}
            muted={muted}
            paused={paused}
            showTelemetry={showTelemetry}
            fps={fps}
            p1Apm={p1Apm}
            p2Apm={p2Apm}
            latencyMs={latencyMs}
            transport={mpTransport}
            roomCode={lobby?.roomCode ?? null}
            onToggleRatio={handleToggleRatio}
            onSelectAll={handleSelectAll}
            onClearSelection={() => setSelectedIds(new Set())}
            onToggleMute={handleToggleMute}
            onTogglePause={() => {
              soundEngine.playUiClick();
              setPaused((p) => !p);
            }}
            onToggleTelemetry={() => {
              soundEngine.playUiClick();
              setShowTelemetry((v) => !v);
            }}
            onSetSimSpeed={(spd) => {
              soundEngine.playUiClick();
              setSimSpeed(spd);
            }}
            onOpenBatchRunner={handleRunHeadlessBatch}
            onExitToMenu={handleExitToMenu}
          />

          {paused && snapshot.status === 'RUNNING' && (
            <PauseModal
              mapName={snapshot.mapName}
              onResume={() => {
                soundEngine.playUiClick();
                setPaused(false);
              }}
              onRestart={handleRematch}
              onExit={handleExitToMenu}
            />
          )}

          {snapshot.status === 'FINISHED' && (
            <PostMatchDebriefModal
              snapshot={snapshot}
              localFaction={localFaction}
              p1Label={p1DebriefLabel}
              p2Label={p2DebriefLabel}
              isMultiplayer={mode === 'MULTIPLAYER'}
              onRematch={handleRematch}
              onNextMap={handleNextSector}
              onExit={handleExitToMenu}
            />
          )}
        </>
      )}
    </main>
  );
};
