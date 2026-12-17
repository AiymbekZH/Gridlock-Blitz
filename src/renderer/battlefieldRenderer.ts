import {
  ARCHETYPE_SPECS,
  Faction,
  GAME_CONSTANTS,
  GameEngine,
  GameEvent,
  GameNode,
  Owner,
  RoutePreview,
} from '../core';

export interface FactionVisualTheme {
  primary: string;
  bright: string;
  darkFill: string;
  casing: string;
  rimMuted: string;
  territoryFill: string;
  territoryStroke: string;
  lane: string;
}

export const FACTION_THEMES: Record<Owner, FactionVisualTheme> = {
  P1: {
    primary: '#F26419',
    bright: '#FF9254',
    darkFill: '#21120A',
    casing: '#2E190E',
    rimMuted: 'rgba(242, 100, 25, 0.36)',
    territoryFill: 'rgba(242, 100, 25, 0.075)',
    territoryStroke: 'rgba(242, 100, 25, 0.24)',
    lane: 'rgba(242, 100, 25, 0.52)',
  },
  P2: {
    primary: '#4EA8DE',
    bright: '#8BCEF7',
    darkFill: '#0E1D2A',
    casing: '#14293B',
    rimMuted: 'rgba(78, 168, 222, 0.36)',
    territoryFill: 'rgba(78, 168, 222, 0.075)',
    territoryStroke: 'rgba(78, 168, 222, 0.24)',
    lane: 'rgba(78, 168, 222, 0.52)',
  },
  NEUTRAL: {
    primary: '#7D7A72',
    bright: '#B8B3A8',
    darkFill: '#15171C',
    casing: '#1E2128',
    rimMuted: 'rgba(184, 179, 168, 0.22)',
    territoryFill: 'rgba(184, 179, 168, 0.02)',
    territoryStroke: 'rgba(184, 179, 168, 0.08)',
    lane: 'rgba(184, 179, 168, 0.18)',
  },
};

export interface InteractionOverlayState {
  localFaction: Faction | null;
  selectedIds: ReadonlySet<number>;
  hoveredNodeId: number | null;
  isDragging: boolean;
  pointerScreen: { x: number; y: number } | null;
  dispatchRatio: 0.5 | 1.0;
  routes: RoutePreview[];
}

interface Shockwave {
  wx: number;
  wy: number;
  color: string;
  age: number;
  duration: number;
  maxRadiusWorld: number;
  lineWidth: number;
}

interface Spark {
  wx: number;
  wy: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  duration: number;
  size: number;
}

interface FloatingBanner {
  wx: number;
  wy: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

interface ArenaTransform {
  portrait: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  arenaLeft: number;
  arenaTop: number;
  arenaW: number;
  arenaH: number;
}

export class BattlefieldRenderer {
  private transform: ArenaTransform = {
    portrait: false,
    scale: 600,
    offsetX: 0,
    offsetY: 0,
    width: 1280,
    height: 720,
    arenaLeft: 0,
    arenaTop: 0,
    arenaW: 960,
    arenaH: 600,
  };

  private shockwaves: Shockwave[] = [];
  private sparks: Spark[] = [];
  private banners: FloatingBanner[] = [];
  private shakeAmp = 0;
  private lastRenderTimeMs = performance.now();
  private animClock = 0;

  clearEffects(): void {
    this.shockwaves = [];
    this.sparks = [];
    this.banners = [];
    this.shakeAmp = 0;
  }

  ingestEvents(events: GameEvent[], ambientMode = false): void {
    for (const ev of events) {
      if (ev.type === 'NODE_CAPTURED') {
        const theme = FACTION_THEMES[ev.newOwner];
        const heavy =
          ev.archetype === 'HQ' || ev.archetype === 'FORTRESS' || ev.archetype === 'FORGE';
        this.shockwaves.push({
          wx: ev.x,
          wy: ev.y,
          color: theme.primary,
          age: 0,
          duration: heavy ? 0.72 : 0.54,
          maxRadiusWorld: heavy ? 0.23 : 0.165,
          lineWidth: heavy ? 3 : 2,
        });
        if (heavy) {
          this.shockwaves.push({
            wx: ev.x,
            wy: ev.y,
            color: '#E6AF2E',
            age: -0.07,
            duration: 0.65,
            maxRadiusWorld: 0.15,
            lineWidth: 1.5,
          });
        }

        const sparkCount = ambientMode ? 10 : heavy ? 22 : 14;
        for (let i = 0; i < sparkCount; i++) {
          const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.25;
          const spd = 0.16 + Math.random() * 0.25;
          this.sparks.push({
            wx: ev.x,
            wy: ev.y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            color: i % 3 === 0 ? '#EFECE4' : theme.bright,
            age: 0,
            duration: 0.36 + Math.random() * 0.22,
            size: heavy ? 2.6 : 2.0,
          });
        }

        if (!ambientMode) {
          this.shakeAmp = Math.min(9, this.shakeAmp + (heavy ? 6.5 : 3.4));
          const spec = ARCHETYPE_SPECS[ev.archetype];
          this.banners.push({
            wx: ev.x,
            wy: ev.y,
            text: `${spec.shortTag} CAPTURED`,
            color: theme.bright,
            age: 0,
            duration: 1.05,
          });
        }
      } else if (ev.type === 'NODE_IMPACT') {
        const theme = FACTION_THEMES[ev.attacker];
        const count = ambientMode ? 3 : 6;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const spd = 0.09 + Math.random() * 0.14;
          this.sparks.push({
            wx: ev.x,
            wy: ev.y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            color: ev.armored ? '#EFECE4' : theme.bright,
            age: 0,
            duration: 0.22 + Math.random() * 0.12,
            size: 1.9,
          });
        }
      } else if (ev.type === 'LANE_CLASH') {
        const count = ambientMode ? 5 : 10;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const spd = 0.11 + Math.random() * 0.19;
          this.sparks.push({
            wx: ev.x,
            wy: ev.y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            color: i % 2 === 0 ? '#E6AF2E' : '#EFECE4',
            age: 0,
            duration: 0.26 + Math.random() * 0.12,
            size: 2.1,
          });
        }
      } else if (ev.type === 'OVERDRIVE_START' && !ambientMode) {
        this.shockwaves.push({
          wx: GAME_CONSTANTS.ARENA_WIDTH / 2,
          wy: GAME_CONSTANTS.ARENA_HEIGHT / 2,
          color: '#E6AF2E',
          age: 0,
          duration: 1.15,
          maxRadiusWorld: 0.95,
          lineWidth: 2.8,
        });
      }
    }
  }

  updateViewport(width: number, height: number, ambientMode = false): void {
    // Frame the ambient live battle cleanly in the open right stage beside the 420px Command Spine!
    const leftPad = ambientMode && width > 960 ? 436 : 24;
    const rightPad = 24;
    const topPad = ambientMode ? 36 : 86;
    const bottomPad = ambientMode ? 32 : 76;

    const availW = Math.max(200, width - leftPad - rightPad);
    const availH = Math.max(200, height - topPad - bottomPad);
    const portrait = availH > availW * 1.06;

    const logicalW = portrait ? GAME_CONSTANTS.ARENA_HEIGHT : GAME_CONSTANTS.ARENA_WIDTH;
    const logicalH = portrait ? GAME_CONSTANTS.ARENA_WIDTH : GAME_CONSTANTS.ARENA_HEIGHT;

    const scale = Math.min(availW / logicalW, availH / logicalH);
    const arenaW = logicalW * scale;
    const arenaH = logicalH * scale;
    const offsetX = leftPad + (availW - arenaW) * 0.5;
    const offsetY = topPad + (availH - arenaH) * 0.5;

    this.transform = {
      portrait,
      scale,
      offsetX,
      offsetY,
      width,
      height,
      arenaLeft: offsetX,
      arenaTop: offsetY,
      arenaW,
      arenaH,
    };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    const { portrait, scale, offsetX, offsetY } = this.transform;
    if (!portrait) {
      return {
        x: offsetX + wx * scale,
        y: offsetY + wy * scale,
      };
    }
    const rx = wy;
    const ry = GAME_CONSTANTS.ARENA_WIDTH - wx;
    return {
      x: offsetX + rx * scale,
      y: offsetY + ry * scale,
    };
  }

  screenToWorld(sx: number, sy: number): { wx: number; wy: number } {
    const { portrait, scale, offsetX, offsetY } = this.transform;
    const lx = (sx - offsetX) / scale;
    const ly = (sy - offsetY) / scale;
    if (!portrait) {
      return { wx: lx, wy: ly };
    }
    return {
      wx: GAME_CONSTANTS.ARENA_WIDTH - ly,
      wy: lx,
    };
  }

  getNodeRadiusPx(node: GameNode): number {
    const spec = ARCHETYPE_SPECS[node.archetype];
    const baseRadius = Math.max(21, Math.min(39, this.transform.scale * 0.049));
    return baseRadius * spec.radiusFactor;
  }

  hitTestNode(
    nodes: readonly GameNode[],
    sx: number,
    sy: number,
    magneticMult = 1.45,
  ): GameNode | null {
    let best: GameNode | null = null;
    let bestDist = Infinity;

    for (const node of nodes) {
      const pos = this.worldToScreen(node.x, node.y);
      const r = this.getNodeRadiusPx(node) * magneticMult;
      const d = Math.hypot(sx - pos.x, sy - pos.y);
      if (d <= r && d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    interaction: InteractionOverlayState,
    interpSec: number,
    ambientMode = false,
  ): void {
    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastRenderTimeMs) / 1000));
    this.lastRenderTimeMs = nowMs;
    this.animClock += dt;

    this.stepEffects(dt);

    const { width, height } = this.transform;
    ctx.save();

    // 1. Tactile Basalt Cartography Table & Topographic Contours
    this.drawCartographyTable(ctx, width, height, engine.nodes, engine.isOverdrive, ambientMode);

    if (this.shakeAmp > 0.15 && !ambientMode) {
      const jx = (Math.random() * 2 - 1) * this.shakeAmp;
      const jy = (Math.random() * 2 - 1) * this.shakeAmp;
      ctx.translate(jx, jy);
    }

    // 2. Claimed Territory Zones & Perimeter Rings
    this.drawTerritoryZones(ctx, engine.nodes);

    // 3. Physical Railway-Tie Transit Conduits & Frontline Markers
    this.drawLanes(ctx, engine, interaction);

    // 4. Live Combat Outcome Targeting Vectors
    if (!ambientMode) {
      this.drawTargetingVectors(ctx, engine, interaction);
    }

    // 5. Shockwaves
    this.drawShockwaves(ctx);

    // 6. Armored Squadron Convoys
    this.drawPackets(ctx, engine, interpSec, ambientMode);

    // 7. 3D-Shadowed Industrial Node Tokens with Segmented Capacity Rings
    this.drawNodes(ctx, engine, interaction, ambientMode);

    // 8. Foreground Sparks, Capture Stamps & Node Inspector
    this.drawSparksAndBanners(ctx);
    if (!ambientMode) {
      this.drawHoveredInspector(ctx, engine, interaction);
    }

    ctx.restore();
  }

  private stepEffects(dt: number): void {
    this.shakeAmp *= Math.pow(0.0015, dt);
    if (this.shakeAmp < 0.1) this.shakeAmp = 0;

    this.shockwaves = this.shockwaves.filter((sw) => {
      sw.age += dt;
      return sw.age < sw.duration;
    });

    this.sparks = this.sparks.filter((sp) => {
      sp.age += dt;
      sp.wx += sp.vx * dt;
      sp.wy += sp.vy * dt;
      sp.vx *= Math.pow(0.08, dt);
      sp.vy *= Math.pow(0.08, dt);
      return sp.age < sp.duration;
    });

    this.banners = this.banners.filter((b) => {
      b.age += dt;
      return b.age < b.duration;
    });
  }

  private drawCartographyTable(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    nodes: readonly GameNode[],
    isOverdrive: boolean,
    ambientMode: boolean,
  ): void {
    const { arenaLeft, arenaTop, arenaW, arenaH } = this.transform;
    const cx = arenaLeft + arenaW * 0.5;
    const cy = arenaTop + arenaH * 0.5;

    const bgGrad = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(arenaW, arenaH) * 0.08,
      cx,
      cy,
      Math.max(width, height) * 0.82,
    );
    bgGrad.addColorStop(0, '#161A22');
    bgGrad.addColorStop(0.58, '#0F1218');
    bgGrad.addColorStop(1, '#090B0F');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Topographic elevation isoline contours around nodes
    ctx.strokeStyle = 'rgba(239, 236, 228, 0.026)';
    ctx.lineWidth = 1;
    for (const node of nodes) {
      const pos = this.worldToScreen(node.x, node.y);
      const r = this.getNodeRadiusPx(node);
      for (const mult of [1.75, 2.45, 3.25]) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r * mult, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Precision survey grid inside tactical table
    const gridStep = Math.max(36, Math.round(this.transform.scale * 0.1));
    ctx.strokeStyle = 'rgba(239, 236, 228, 0.024)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = arenaLeft; x <= arenaLeft + arenaW + 1; x += gridStep) {
      ctx.moveTo(x, arenaTop);
      ctx.lineTo(x, arenaTop + arenaH);
    }
    for (let y = arenaTop; y <= arenaTop + arenaH + 1; y += gridStep) {
      ctx.moveTo(arenaLeft, y);
      ctx.lineTo(arenaLeft + arenaW, y);
    }
    ctx.stroke();

    // Architectural Tactical Map Border Frame & Degree Ticks
    const pad = 6;
    const fL = Math.max(10, arenaLeft - pad);
    const fT = Math.max(10, arenaTop - pad);
    const fW = Math.min(width - 20, arenaW + pad * 2);
    const fH = Math.min(height - 20, arenaH + pad * 2);

    ctx.strokeStyle = 'rgba(239, 236, 228, 0.09)';
    ctx.lineWidth = 1;
    ctx.strokeRect(fL, fT, fW, fH);

    // Corner registration L-marks on map table
    const cornerLen = 14;
    ctx.strokeStyle = 'rgba(239, 236, 228, 0.28)';
    ctx.lineWidth = 2;
    for (const [ox, oy, dx, dy] of [
      [fL, fT, 1, 1],
      [fL + fW, fT, -1, 1],
      [fL + fW, fT + fH, -1, -1],
      [fL, fT + fH, 1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(ox + dx * cornerLen, oy);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox, oy + dy * cornerLen);
      ctx.stroke();
    }

    // Center sector demarcation axis
    const midA = this.worldToScreen(0.8, 0.06);
    const midB = this.worldToScreen(0.8, 0.94);
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = 'rgba(239, 236, 228, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midA.x, midA.y);
    ctx.lineTo(midB.x, midB.y);
    ctx.stroke();
    ctx.restore();

    // Warm Brass/Vermilion edge alert during Overdrive (final 20s)
    if (isOverdrive && !ambientMode) {
      const pulse = 0.055 + 0.03 * Math.sin(this.animClock * 5.2);
      const odGrad = ctx.createRadialGradient(
        cx,
        cy,
        Math.min(arenaW, arenaH) * 0.35,
        cx,
        cy,
        Math.max(width, height) * 0.72,
      );
      odGrad.addColorStop(0, 'rgba(230, 175, 46, 0)');
      odGrad.addColorStop(1, `rgba(242, 100, 25, ${pulse.toFixed(3)})`);
      ctx.fillStyle = odGrad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawTerritoryZones(ctx: CanvasRenderingContext2D, nodes: readonly GameNode[]): void {
    for (const node of nodes) {
      if (node.owner === 'NEUTRAL') continue;
      const pos = this.worldToScreen(node.x, node.y);
      const baseR = this.getNodeRadiusPx(node);
      const zoneR = baseR * 2.75;
      const theme = FACTION_THEMES[node.owner];

      const grad = ctx.createRadialGradient(pos.x, pos.y, baseR * 0.4, pos.x, pos.y, zoneR);
      grad.addColorStop(0, theme.territoryFill);
      grad.addColorStop(0.75, theme.territoryFill);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, zoneR, 0, Math.PI * 2);
      ctx.fill();

      // Tactile dashed perimeter control ring
      ctx.save();
      ctx.setLineDash([4, 8]);
      ctx.strokeStyle = theme.territoryStroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, baseR * 1.95, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawLanes(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    interaction: InteractionOverlayState,
  ): void {
    for (const lane of engine.lanes) {
      const nA = engine.nodes[lane.a];
      const nB = engine.nodes[lane.b];
      const pA = this.worldToScreen(nA.x, nA.y);
      const pB = this.worldToScreen(nB.x, nB.y);

      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const lenPx = Math.hypot(dx, dy);
      if (lenPx < 1) continue;
      const ux = dx / lenPx;
      const uy = dy / lenPx;
      const px = -uy;
      const py = ux;

      const sameOwner = nA.owner !== 'NEUTRAL' && nA.owner === nB.owner;
      const contested =
        nA.owner !== 'NEUTRAL' && nB.owner !== 'NEUTRAL' && nA.owner !== nB.owner;
      const ownerTheme = sameOwner ? FACTION_THEMES[nA.owner] : FACTION_THEMES.NEUTRAL;
      const touchesHovered =
        interaction.hoveredNodeId !== null &&
        (lane.a === interaction.hoveredNodeId || lane.b === interaction.hoveredNodeId);

      // 1. Recessed roadbed trench
      ctx.strokeStyle = 'rgba(7, 9, 12, 0.88)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();

      // 2. Railway / conduit sleeper cross-ties
      const tieStep = 15;
      const tieHalf = 4.2;
      ctx.strokeStyle = sameOwner
        ? 'rgba(239, 236, 228, 0.12)'
        : 'rgba(239, 236, 228, 0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let d = 34; d < lenPx - 34; d += tieStep) {
        const tx = pA.x + ux * d;
        const ty = pA.y + uy * d;
        ctx.moveTo(tx - px * tieHalf, ty - py * tieHalf);
        ctx.lineTo(tx + px * tieHalf, ty + py * tieHalf);
      }
      ctx.stroke();

      // 3. Central signal conduit rail
      if (contested) {
        const grad = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
        grad.addColorStop(0, FACTION_THEMES[nA.owner].lane);
        grad.addColorStop(0.5, 'rgba(230, 175, 46, 0.45)');
        grad.addColorStop(1, FACTION_THEMES[nB.owner].lane);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.4;
      } else {
        ctx.strokeStyle = touchesHovered
          ? sameOwner
            ? ownerTheme.bright
            : 'rgba(239, 236, 228, 0.42)'
          : ownerTheme.lane;
        ctx.lineWidth = sameOwner ? 2.6 : 1.7;
      }
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();

      // Contested Frontline Standoff Bar at midpoint
      if (contested) {
        const mx = (pA.x + pB.x) * 0.5;
        const my = (pA.y + pB.y) * 0.5;
        ctx.strokeStyle = '#E6AF2E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx - px * 7, my - py * 7);
        ctx.lineTo(mx + px * 7, my + py * 7);
        ctx.stroke();
      }

      // Animated Forge supply energy bead or Relay speed chevron
      if (sameOwner) {
        const forgeSource = nA.archetype === 'FORGE' ? pA : nB.archetype === 'FORGE' ? pB : null;
        const forgeDest = nA.archetype === 'FORGE' ? pB : nB.archetype === 'FORGE' ? pA : null;

        if (forgeSource && forgeDest) {
          const t = (this.animClock * 0.62 + lane.a * 0.19) % 1;
          const bx = forgeSource.x + (forgeDest.x - forgeSource.x) * t;
          const by = forgeSource.y + (forgeDest.y - forgeSource.y) * t;
          ctx.fillStyle = '#E6AF2E';
          ctx.beginPath();
          ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (nA.archetype === 'RELAY' || nB.archetype === 'RELAY') {
          const mx = (pA.x + pB.x) * 0.5;
          const my = (pA.y + pB.y) * 0.5;
          ctx.fillStyle = ownerTheme.bright;
          ctx.beginPath();
          ctx.arc(mx, my, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  private drawTargetingVectors(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    interaction: InteractionOverlayState,
  ): void {
    if (interaction.selectedIds.size === 0 || !interaction.localFaction) return;
    const theme = FACTION_THEMES[interaction.localFaction];
    const isSurge = interaction.dispatchRatio >= 0.95;
    const vectorColor = isSurge ? '#E6AF2E' : theme.bright;

    if (interaction.routes.length > 0) {
      let totalDeploying = 0;

      for (const route of interaction.routes) {
        const src = engine.nodes[route.sourceId];
        if (!src) continue;
        const avail = Math.floor(src.units);
        if (avail >= 2) {
          totalDeploying += isSurge ? avail - 1 : Math.max(1, Math.floor(src.units * 0.5));
        }

        ctx.save();
        ctx.strokeStyle = vectorColor;
        ctx.lineWidth = isSurge ? 3.5 : 2.5;
        ctx.setLineDash(route.isDirect ? [10, 5] : [4, 5]);
        ctx.lineDashOffset = -this.animClock * 52;

        ctx.beginPath();
        for (let i = 0; i < route.path.length; i++) {
          const pt = this.worldToScreen(
            engine.nodes[route.path[i]].x,
            engine.nodes[route.path[i]].y,
          );
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();

        // Tactical arrowhead into next hop
        const pFrom = this.worldToScreen(src.x, src.y);
        const hopNode = engine.nodes[route.nextHopId];
        const pTo = this.worldToScreen(hopNode.x, hopNode.y);
        const hopR = this.getNodeRadiusPx(hopNode) + 9;
        const angle = Math.atan2(pTo.y - pFrom.y, pTo.x - pFrom.x);
        const tipX = pTo.x - Math.cos(angle) * hopR;
        const tipY = pTo.y - Math.sin(angle) * hopR;

        ctx.fillStyle = vectorColor;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - Math.cos(angle - 0.46) * 11, tipY - Math.sin(angle - 0.46) * 11);
        ctx.lineTo(tipX - Math.cos(angle + 0.46) * 11, tipY - Math.sin(angle + 0.46) * 11);
        ctx.closePath();
        ctx.fill();
      }

      // Into-The-Breach Style Live Combat Outcome Preview Tag!
      if (interaction.hoveredNodeId !== null && totalDeploying > 0) {
        const targetNode = engine.nodes[interaction.hoveredNodeId];
        if (targetNode && !interaction.selectedIds.has(targetNode.id)) {
          const tPos = this.worldToScreen(targetNode.x, targetNode.y);
          const tR = this.getNodeRadiusPx(targetNode) + 11;

          ctx.strokeStyle = vectorColor;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(tPos.x, tPos.y, tR, 0, Math.PI * 2);
          ctx.stroke();

          let outcomeLabel: string;
          let badgeBorder: string;

          if (targetNode.owner === interaction.localFaction) {
            outcomeLabel = `REINFORCE +${totalDeploying}`;
            badgeBorder = theme.primary;
          } else {
            const effCost = Math.ceil(targetNode.units * targetNode.defenseMult);
            if (totalDeploying > effCost) {
              outcomeLabel = `CAPTURE · ${totalDeploying} vs ${effCost}`;
              badgeBorder = '#E6AF2E';
            } else {
              const armorNote = targetNode.defenseMult > 1.15 ? ' ARMOR' : '';
              outcomeLabel = `SIEGE · ${totalDeploying} vs ${effCost}${armorNote}`;
              badgeBorder = theme.primary;
            }
          }

          this.drawStampTag(ctx, tPos.x, tPos.y - tR - 16, outcomeLabel, badgeBorder, '#0D0F14');
        }
      }
    } else if (interaction.isDragging && interaction.pointerScreen) {
      ctx.save();
      ctx.strokeStyle = theme.rimMuted;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 6]);
      for (const id of interaction.selectedIds) {
        const src = engine.nodes[id];
        if (!src) continue;
        const p = this.worldToScreen(src.x, src.y);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(interaction.pointerScreen.x, interaction.pointerScreen.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const sw of this.shockwaves) {
      if (sw.age < 0) continue;
      const t = Math.min(1, sw.age / sw.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const pos = this.worldToScreen(sw.wx, sw.wy);
      const rPx = sw.maxRadiusWorld * this.transform.scale * ease;

      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.82;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(2, rPx), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPackets(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    interpSec: number,
    ambientMode: boolean,
  ): void {
    for (const pkt of engine.packets) {
      if (pkt.units <= 0.1) continue;
      const nFrom = engine.nodes[pkt.fromId];
      const nTo = engine.nodes[pkt.toId];
      if (!nFrom || !nTo) continue;

      const prog = Math.min(0.99, Math.max(0.02, pkt.progress + pkt.progressPerSec * interpSec));
      const pFrom = this.worldToScreen(nFrom.x, nFrom.y);
      const pTo = this.worldToScreen(nTo.x, nTo.y);

      const x = pFrom.x + (pTo.x - pFrom.x) * prog;
      const y = pFrom.y + (pTo.y - pFrom.y) * prog;
      const angle = Math.atan2(pTo.y - pFrom.y, pTo.x - pFrom.x);
      const theme = FACTION_THEMES[pkt.owner];

      // Thrust plume wake
      const trailLen = pkt.boosted ? 28 : pkt.isSurge ? 24 : 16;
      const tailX = x - Math.cos(angle) * trailLen;
      const tailY = y - Math.sin(angle) * trailLen;
      const grad = ctx.createLinearGradient(tailX, tailY, x, y);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, pkt.isSurge ? '#E6AF2E' : theme.primary);

      ctx.strokeStyle = grad;
      ctx.lineWidth = pkt.isSurge ? 4.8 : 3.2;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(x, y);
      ctx.stroke();

      // Escort flanking drones
      const wingCount = Math.min(4, Math.floor(pkt.units / 9));
      ctx.fillStyle = theme.bright;
      for (let w = 1; w <= wingCount; w++) {
        const back = w * 5.8;
        const spread = w * 4.0;
        const perp = angle + Math.PI * 0.5;
        for (const side of [-1, 1]) {
          const dx = x - Math.cos(angle) * back + Math.cos(perp) * spread * side;
          const dy = y - Math.sin(angle) * back + Math.sin(perp) * spread * side;
          ctx.beginPath();
          ctx.arc(dx, dy, 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Cast shadow under spearhead
      ctx.save();
      ctx.translate(x, y + 4);
      ctx.rotate(angle);
      const headSize = pkt.isSurge ? 9.2 : 7.4;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.moveTo(headSize, 0);
      ctx.lineTo(-headSize * 0.75, -headSize * 0.7);
      ctx.lineTo(-headSize * 0.75, headSize * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Armored Vanguard Spearhead
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = pkt.isSurge ? '#EFECE4' : theme.bright;
      ctx.strokeStyle = '#0A0C10';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(headSize, 0);
      ctx.lineTo(-headSize * 0.75, -headSize * 0.7);
      ctx.lineTo(-headSize * 0.32, 0);
      ctx.lineTo(-headSize * 0.75, headSize * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Stamped Pennant Counter
      if (!ambientMode || pkt.units >= 7) {
        const countStr = `${Math.round(pkt.units)}`;
        ctx.font = '700 11.5px "IBM Plex Mono", monospace';
        const tw = ctx.measureText(countStr).width;
        const bx = x;
        const by = y - 15;
        const pw = tw + 10;
        const ph = 16;

        ctx.fillStyle = '#0C0E13';
        ctx.strokeStyle = pkt.isSurge ? '#E6AF2E' : theme.primary;
        ctx.lineWidth = 1.3;
        ctx.fillRect(bx - pw * 0.5, by - ph * 0.5, pw, ph);
        ctx.strokeRect(bx - pw * 0.5, by - ph * 0.5, pw, ph);

        ctx.fillStyle = '#EFECE4';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(countStr, bx, by + 0.5);
      }
    }
  }

  private drawNodes(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    interaction: InteractionOverlayState,
    ambientMode: boolean,
  ): void {
    for (const node of engine.nodes) {
      const pos = this.worldToScreen(node.x, node.y);
      const baseR = this.getNodeRadiusPx(node);

      const ticksSinceCap = engine.tick - node.lastCapturedTick;
      const ticksSinceHit = engine.tick - node.lastImpactTick;
      const capBounce =
        ticksSinceCap >= 0 && ticksSinceCap < 8 ? Math.sin((ticksSinceCap / 8) * Math.PI) * 0.16 : 0;
      const hitPulse = ticksSinceHit >= 0 && ticksSinceHit < 4 ? -0.04 : 0;
      const r = baseR * (1 + capBounce + hitPulse);

      const theme = FACTION_THEMES[node.owner];
      const isSelected = interaction.selectedIds.has(node.id);
      const isHovered = interaction.hoveredNodeId === node.id;

      // 1. Physical Drop Shadow onto Map Table
      ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y + 5.5, r * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // 2. Armed Selection Reticle
      if (isSelected && !ambientMode) {
        this.drawSelectionBrackets(ctx, pos.x, pos.y, r + 10, '#E6AF2E');
      } else if (isHovered && !ambientMode) {
        ctx.strokeStyle = 'rgba(239, 236, 228, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 3. Sculpted Hardware Archetype Casing
      this.drawArchetypeFrame(ctx, node, pos.x, pos.y, r, theme, ticksSinceHit < 5);

      // 4. Inner Recessed Token Face
      ctx.fillStyle = theme.darkFill;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 0.8, 0, Math.PI * 2);
      ctx.fill();

      // 5. 16-Segment Tactile Capacity Blocks
      this.drawSegmentedCapacityRing(
        ctx,
        pos.x,
        pos.y,
        r * 0.83,
        Math.min(1, node.units / node.maxUnits),
        isSelected ? '#E6AF2E' : theme.primary,
        node.archetype === 'HQ' ? 20 : 14,
      );

      // Overcharge Brass Rim (> 100% maxUnits)
      if (node.units > node.maxUnits + 1) {
        const overRatio = Math.min(
          1,
          (node.units - node.maxUnits) /
            (node.maxUnits * (GAME_CONSTANTS.OVERCHARGE_CAP_MULT - 1)),
        );
        ctx.strokeStyle = '#E6AF2E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 3.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * overRatio);
        ctx.stroke();
      }

      // 6. High-Contrast Condensed Garrison Numeral
      const unitCount = Math.floor(node.units);
      const fontSize = Math.round(Math.max(15, Math.min(24, r * 0.68)));
      ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = node.owner === 'NEUTRAL' ? '#C8C3B8' : '#EFECE4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${unitCount}`, pos.x, pos.y + 0.5);

      // 7. Diegetic Stamped Nameplate Below Special Nodes
      const spec = ARCHETYPE_SPECS[node.archetype];
      let tag = node.archetype === 'OUTPOST' ? '' : spec.shortTag;
      if (node.archetype === 'FORTRESS') tag = 'BASTION 1.45×';
      if (node.owner !== 'NEUTRAL') {
        if (node.forgeLinks > 0 && node.archetype !== 'FORGE') {
          tag = tag ? `${tag} +25%` : '+25% PROD';
        } else if (node.relayLinked && node.archetype !== 'RELAY') {
          tag = tag ? `${tag} ▲SPD` : '▲FAST';
        }
      }

      if (tag) {
        ctx.font = '600 9.5px "IBM Plex Mono", monospace';
        const tw = ctx.measureText(tag).width + 8;
        const ty = pos.y + r + 12;
        ctx.fillStyle = 'rgba(11, 13, 17, 0.84)';
        ctx.fillRect(pos.x - tw * 0.5, ty - 6.5, tw, 13);
        ctx.fillStyle =
          node.owner === 'NEUTRAL'
            ? '#9B968C'
            : node.archetype === 'FORGE' || node.forgeLinks > 0
              ? '#E6AF2E'
              : theme.bright;
        ctx.fillText(tag, pos.x, ty + 0.5);
      }
    }
  }

  private drawSegmentedCapacityRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    fillRatio: number,
    litColor: string,
    segments: number,
  ): void {
    const stepAngle = (Math.PI * 2) / segments;
    const gap = 0.08;
    const litSegments = Math.round(fillRatio * segments);

    for (let i = 0; i < segments; i++) {
      const a0 = -Math.PI * 0.5 + i * stepAngle + gap * 0.5;
      const a1 = a0 + stepAngle - gap;
      ctx.strokeStyle = i < litSegments ? litColor : 'rgba(239, 236, 228, 0.1)';
      ctx.lineWidth = i < litSegments ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, a0, a1);
      ctx.stroke();
    }
  }

  private drawArchetypeFrame(
    ctx: CanvasRenderingContext2D,
    node: GameNode,
    x: number,
    y: number,
    r: number,
    theme: FactionVisualTheme,
    recentHit: boolean,
  ): void {
    ctx.save();
    ctx.translate(x, y);

    switch (node.archetype) {
      case 'HQ': {
        // Fortified 8-sided Citadel + 4 Corner Bastions
        ctx.fillStyle = theme.casing;
        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 2.5;
        this.polygonPath(ctx, 8, r * 1.06, Math.PI / 8);
        ctx.fill();
        ctx.stroke();

        // 4 diagonal citadel buttress lugs
        ctx.fillStyle = theme.primary;
        for (let k = 0; k < 4; k++) {
          const a = Math.PI * 0.25 + k * Math.PI * 0.5;
          ctx.save();
          ctx.rotate(a);
          ctx.fillRect(r * 0.96, -3, 5, 6);
          ctx.restore();
        }

        const spin = this.animClock * 0.65;
        ctx.strokeStyle = '#E6AF2E';
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 2; k++) {
          const start = spin + k * Math.PI;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.15, start, start + 0.55);
          ctx.stroke();
        }
        break;
      }

      case 'FORTRESS': {
        // Heavy Armored Bunker with 4 Beveled Shield Plates
        ctx.fillStyle = theme.casing;
        ctx.strokeStyle = theme.rimMuted;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = recentHit ? '#EFECE4' : theme.primary;
        ctx.lineWidth = recentHit ? 5.5 : 4.5;
        for (let q = 0; q < 4; q++) {
          const a0 = q * (Math.PI * 0.5) + 0.18;
          const a1 = (q + 1) * (Math.PI * 0.5) - 0.18;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.06, a0, a1);
          ctx.stroke();
        }
        break;
      }

      case 'FORGE': {
        // Industrial Hexagonal Foundry + Brass Furnace Spokes
        ctx.fillStyle = theme.casing;
        ctx.strokeStyle = node.owner === 'NEUTRAL' ? theme.primary : '#E6AF2E';
        ctx.lineWidth = 2.4;
        this.polygonPath(ctx, 6, r * 1.07, 0);
        ctx.fill();
        ctx.stroke();

        const rot = node.owner === 'NEUTRAL' ? 0 : this.animClock * 1.05;
        ctx.strokeStyle = node.owner === 'NEUTRAL' ? theme.bright : '#E6AF2E';
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 3; i++) {
          const a = rot + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
          ctx.lineTo(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12);
          ctx.stroke();
        }
        break;
      }

      case 'RELAY': {
        // Aerodynamic Diamond Pylon + External Accelerator Rails
        ctx.fillStyle = theme.casing;
        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 2.2;
        this.polygonPath(ctx, 4, r * 1.15, 0);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = theme.bright;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 1.22, -r * 0.35);
        ctx.lineTo(-r * 1.22, r * 0.35);
        ctx.moveTo(r * 1.22, -r * 0.35);
        ctx.lineTo(r * 1.22, r * 0.35);
        ctx.stroke();
        break;
      }

      case 'OUTPOST':
      default: {
        ctx.fillStyle = theme.casing;
        ctx.strokeStyle = theme.rimMuted;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.primary;
        for (let c = 0; c < 4; c++) {
          const a = c * Math.PI * 0.5;
          ctx.save();
          ctx.rotate(a);
          ctx.fillRect(r * 0.93, -2, 4, 4);
          ctx.restore();
        }
        break;
      }
    }

    ctx.restore();
  }

  private drawSelectionBrackets(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;

    const s = radius * 0.9;
    const arm = Math.max(7, radius * 0.34);

    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(sx * (s - arm), sy * s);
      ctx.lineTo(sx * s, sy * s);
      ctx.lineTo(sx * s, sy * (s - arm));
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSparksAndBanners(ctx: CanvasRenderingContext2D): void {
    for (const sp of this.sparks) {
      const t = sp.age / sp.duration;
      const pos = this.worldToScreen(sp.wx, sp.wy);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, sp.size * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const b of this.banners) {
      const t = b.age / b.duration;
      const pos = this.worldToScreen(b.wx, b.wy);
      const lift = t * 24;
      ctx.save();
      ctx.globalAlpha = t < 0.72 ? 0.96 : (1 - t) / 0.28;
      this.drawStampTag(ctx, pos.x, pos.y - 36 - lift, b.text, b.color, '#0C0E13');
      ctx.restore();
    }
  }

  private drawHoveredInspector(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    interaction: InteractionOverlayState,
  ): void {
    if (interaction.hoveredNodeId === null || interaction.isDragging) return;
    if (interaction.selectedIds.size > 0 && !interaction.selectedIds.has(interaction.hoveredNodeId)) {
      // Combat Outcome Tag is already displayed above target!
      return;
    }

    const node = engine.nodes[interaction.hoveredNodeId];
    if (!node) return;

    const spec = ARCHETYPE_SPECS[node.archetype];
    const pos = this.worldToScreen(node.x, node.y);
    const r = this.getNodeRadiusPx(node);

    const genStr = node.owner === 'NEUTRAL' ? 'DORMANT' : `+${node.effectiveGenPerSec.toFixed(1)}/s`;
    const defStr = node.defenseMult !== 1 ? ` · ${node.defenseMult.toFixed(2)}× ARMOR` : '';
    const text = `${spec.name.toUpperCase()} · ${genStr}${defStr}`;

    const aboveY = pos.y - r - 22;
    const drawY = aboveY < 96 ? pos.y + r + 28 : aboveY;
    this.drawStampTag(ctx, pos.x, drawY, text, FACTION_THEMES[node.owner].primary, '#0D0F14');
  }

  private drawStampTag(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    text: string,
    accentColor: string,
    bgColor: string,
  ): void {
    ctx.font = '600 10.5px "IBM Plex Mono", monospace';
    const w = ctx.measureText(text).width + 16;
    const h = 20;
    const clampedX = Math.max(w * 0.5 + 8, Math.min(this.transform.width - w * 0.5 - 8, cx));
    const x0 = clampedX - w * 0.5;
    const y0 = cy - h * 0.5;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = 'rgba(239, 236, 228, 0.22)';
    ctx.lineWidth = 1;
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeRect(x0, y0, w, h);

    // Tactile left registration stripe
    ctx.fillStyle = accentColor;
    ctx.fillRect(x0, y0, 3.5, h);

    ctx.fillStyle = '#EFECE4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, clampedX + 1.5, cy + 0.5);
  }

  private polygonPath(
    ctx: CanvasRenderingContext2D,
    sides: number,
    radius: number,
    rotation = 0,
  ): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rotation + (i * Math.PI * 2) / sides;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}
