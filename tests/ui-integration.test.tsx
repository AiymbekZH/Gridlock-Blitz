// @vitest-environment jsdom
import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { TacticalSoundEngine } from '../src/audio/soundEngine';
import { PostMatchDebriefModal } from '../src/components/CommandDeckScreens';
import { GameEngine, HANDCRAFTED_MAPS } from '../src/core';
import { BattlefieldRenderer } from '../src/renderer/battlefieldRenderer';
import { safeStorage } from '../src/utils/safeStorage';

// Enable React 19 act() environment flag
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function createMockCanvas2DContext(): CanvasRenderingContext2D {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    save: noop,
    restore: noop,
    scale: noop,
    rotate: noop,
    translate: noop,
    setTransform: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    quadraticCurveTo: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    fillText: noop,
    measureText: (txt: string) => ({ width: txt.length * 7 }),
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    canvas: document.createElement('canvas'),
  } as unknown as CanvasRenderingContext2D;
}

class MockAudioParam {
  value = 0;
  setValueAtTime(v: number) {
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
  }
  setTargetAtTime(v: number) {
    this.value = v;
  }
}

class MockAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  oscillatorsCreated = 0;

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  createGain() {
    return { gain: new MockAudioParam(), connect: () => {} };
  }
  createDynamicsCompressor() {
    return {
      threshold: new MockAudioParam(),
      knee: new MockAudioParam(),
      ratio: new MockAudioParam(),
      attack: new MockAudioParam(),
      release: new MockAudioParam(),
      connect: () => {},
    };
  }
  createBiquadFilter() {
    return {
      type: 'lowpass',
      frequency: new MockAudioParam(),
      connect: () => {},
    };
  }
  createOscillator() {
    this.oscillatorsCreated++;
    return {
      type: 'sine',
      frequency: new MockAudioParam(),
      connect: () => {},
      start: () => {},
      stop: () => {},
    };
  }
}

describe('BattlefieldRenderer & Procedural Web Audio Engine', () => {
  it('renders complete battlefield frames in both Desktop Landscape and Mobile Portrait orientations', () => {
    const engine = new GameEngine(HANDCRAFTED_MAPS[0]);
    const renderer = new BattlefieldRenderer();
    const ctx = createMockCanvas2DContext();

    // Launch a squadron and trigger combat events
    engine.issueCommand({ actor: 'P1', sourceIds: [0], targetId: 2, ratio: 1.0 });
    const events = [...engine.drainEvents(), ...engine.step()];
    renderer.ingestEvents(events, false);
    renderer.ingestEvents(
      [
        {
          type: 'NODE_CAPTURED',
          nodeId: 2,
          x: 0.38,
          y: 0.23,
          newOwner: 'P1',
          prevOwner: 'NEUTRAL',
          archetype: 'RELAY',
          remainingUnits: 12,
        },
        { type: 'OVERDRIVE_START' },
      ],
      false,
    );

    // 1. Desktop Landscape 1440x900
    renderer.updateViewport(1440, 900, false);
    const p1Desktop = renderer.worldToScreen(engine.nodes[0].x, engine.nodes[0].y);
    const p2Desktop = renderer.worldToScreen(engine.nodes[1].x, engine.nodes[1].y);
    expect(p1Desktop.x).toBeLessThan(p2Desktop.x);

    const route = engine.resolveDispatchRoute('P1', 0, 2)!;
    expect(() =>
      renderer.render(
        ctx,
        engine,
        {
          localFaction: 'P1',
          selectedIds: new Set([0]),
          hoveredNodeId: 2,
          isDragging: true,
          pointerScreen: { x: 400, y: 300 },
          dispatchRatio: 1.0,
          routes: [route],
        },
        0.02,
        false,
      ),
    ).not.toThrow();

    // 2. Mobile Portrait 390x844 (P1 rotates cleanly to bottom, P2 to top)
    renderer.updateViewport(390, 844, false);
    const p1Mobile = renderer.worldToScreen(engine.nodes[0].x, engine.nodes[0].y);
    const p2Mobile = renderer.worldToScreen(engine.nodes[1].x, engine.nodes[1].y);
    expect(p1Mobile.y).toBeGreaterThan(p2Mobile.y);

    // Round-trip hit-testing accuracy on mobile portrait
    const hitP1 = renderer.hitTestNode(engine.nodes, p1Mobile.x, p1Mobile.y);
    expect(hitP1?.id).toBe(0);
  });

  it('synthesizes all procedural Web Audio tactical sound effects cleanly without external assets', () => {
    const mockCtx = new MockAudioContext();
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return mockCtx;
        }
      },
    );

    const synth = new TacticalSoundEngine();
    synth.setMuted(false);
    synth.unlock();
    synth.playUiClick();
    synth.playSelect(3);
    synth.playDispatch(false, false);
    synth.playDispatch(true, true);
    synth.playImpact(true);
    synth.playClash();
    synth.playCapture(true, 'FORTRESS');
    synth.playCapture(false, 'OUTPOST');
    synth.playOverdrive();
    synth.playCountdownTick(4);
    synth.playMatchEnd(true);
    synth.playMatchEnd(false);

    expect(mockCtx.oscillatorsCreated).toBeGreaterThanOrEqual(16);

    const muted = synth.toggleMute();
    expect(muted).toBe(true);
  });
});

describe('Full UI Command Deck, Canvas Controls & Debrief Integration', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);

    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );

    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return new MockAudioContext();
        }
      },
    );

    HTMLCanvasElement.prototype.getContext = vi.fn(() =>
      createMockCanvas2DContext(),
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    HTMLCanvasElement.prototype.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1280,
        height: 720,
        right: 1280,
        bottom: 720,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    HTMLCanvasElement.prototype.setPointerCapture = () => {};
  });

  afterEach(() => {
    if (root) {
      act(() => root.unmount());
    }
    container.remove();
    vi.restoreAllMocks();
  });

  it('navigates Command Deck tabs, runs 20-match headless playtest, deploys Solo Blitz, and dispatches troops', () => {
    act(() => {
      root = ReactDOM.createRoot(container);
      root.render(<App />);
    });

    expect(container.textContent).toContain('GRIDLOCK BLITZ');
    expect(container.textContent).toContain('DEPLOY SOLO BLITZ');

    // Switch to Field Manual drawer and verify all 5 node archetypes are documented
    const manualTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('FIELD MANUAL'),
    )!;
    act(() => manualTab.click());
    expect(container.textContent).toContain('Command Core');
    expect(container.textContent).toContain('Bastion Choke');
    expect(container.textContent).toContain('Munitions Forge');
    expect(container.textContent).toContain('Vector Relay');

    // Switch to AI Playtest tab and run 20-match headless balance suite
    const arenaTab = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('AI PLAYTEST'),
    )!;
    act(() => arenaTab.click());

    const runBatchBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('RUN 20-MATCH HEADLESS BALANCE SUITE'),
    )!;
    act(() => runBatchBtn.click());
    expect(container.textContent).toContain('20 MATCHES SIMULATED IN');

    // Close drawer and immediately deploy into Solo Blitz from the always-ready Command Spine!
    const closeDrawerBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('CLOSE [ESC]'),
    )!;
    act(() => closeDrawerBtn.click());

    const deployBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('DEPLOY SOLO BLITZ'),
    )!;
    act(() => deployBtn.click());

    // Now inside active match HUD!
    expect(container.textContent).toContain('SIGNAL · YOU');
    expect(container.textContent).toContain('50% SPLIT');
    expect(container.textContent).toContain('100% SURGE');

    // Arm all friendly nodes via ALL NODES [A] button and toggle 100% SURGE
    const surgeBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('100% SURGE'),
    )!;
    const selectAllBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ALL NODES'),
    )!;
    act(() => {
      surgeBtn.click();
      selectAllBtn.click();
    });

    expect(container.textContent).toContain('1 ARMED');

    // Simulate pointer tap on adjacent Neutral Relay node (id 2 at world 0.38, 0.23) on canvas!
    const canvas = container.querySelector('canvas.battlefield-canvas') as HTMLCanvasElement;
    const probeRenderer = new BattlefieldRenderer();
    probeRenderer.updateViewport(1280, 720, false);
    const targetPos = probeRenderer.worldToScreen(0.38, 0.23);

    act(() => {
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          clientX: targetPos.x,
          clientY: targetPos.y,
          pointerId: 1,
          button: 0,
        }),
      );
      canvas.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          clientX: targetPos.x,
          clientY: targetPos.y,
          pointerId: 1,
          button: 0,
        }),
      );
    });

    // Selection clears cleanly after launching the 100% surge squadron!
    expect(container.textContent).not.toContain('1 ARMED');

    // Toggle live telemetry overlay
    const telemetryBtn = container.querySelector('button[aria-label="Toggle telemetry"]') as HTMLButtonElement;
    act(() => telemetryBtn.click());
    expect(container.textContent).toContain('SIMULATION TELEMETRY');
    expect(container.textContent).toContain('1 ACTIVE');
  });

  it('renders Post-Match Tactical Debrief screen with SVG trajectory chart and combat stats', () => {
    const engine = new GameEngine(HANDCRAFTED_MAPS[0]);
    for (let i = 0; i < 60; i++) engine.step();
    engine.forfeit('P2');
    const snap = engine.getSnapshot();

    const onRematch = vi.fn();
    act(() => {
      root = ReactDOM.createRoot(container);
      root.render(
        <PostMatchDebriefModal
          snapshot={snap}
          localFaction="P1"
          p1Label="SIGNAL (YOU)"
          p2Label="GLACIER (TACTICIAN)"
          isMultiplayer={false}
          onRematch={onRematch}
          onNextMap={() => {}}
          onExit={() => {}}
        />,
      );
    });

    expect(container.textContent).toContain('SECTOR SECURED');
    expect(container.textContent).toContain('TERRITORY & FORCE TRAJECTORY');
    expect(container.querySelectorAll('svg.dominance-svg path').length).toBeGreaterThanOrEqual(4);

    const rematchBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('INSTANT REMATCH'),
    )!;
    act(() => rematchBtn.click());
    expect(onRematch).toHaveBeenCalledTimes(1);
  });

  it('runs safely inside a sandboxed itch.io iframe when localStorage throws SecurityError', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException(
          "Failed to read the 'localStorage' property from 'Window': Access is denied.",
          'SecurityError',
        );
      },
    });

    try {
      safeStorage.clearMemory();
      const iframeSynth = new TacticalSoundEngine();
      expect(iframeSynth.isMuted()).toBe(false);
      expect(() => iframeSynth.toggleMute()).not.toThrow();
      expect(iframeSynth.isMuted()).toBe(true);

      act(() => {
        root = ReactDOM.createRoot(container);
        root.render(<App />);
      });

      const muteBtn = container.querySelector('button[aria-label="Toggle audio"]') as HTMLButtonElement;
      expect(() => act(() => muteBtn.click())).not.toThrow();

      const deployBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('DEPLOY SOLO BLITZ'),
      )!;
      expect(() => act(() => deployBtn.click())).not.toThrow();
      expect(container.textContent).toContain('SIGNAL · YOU');
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });
});
