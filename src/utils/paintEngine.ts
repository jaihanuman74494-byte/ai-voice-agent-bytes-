/**
 * Offline procedural HTML5 Canvas drawing engine for Byte Paint Studio.
 * Parses natural-language drawing commands into safe deterministic draw actions
 * with zero internet or external API dependency.
 */

export type PaintSceneKind =
  | 'clear'
  | 'sunset'
  | 'cityscape'
  | 'galaxy'
  | 'house'
  | 'heart'
  | 'circle'
  | 'rect'
  | 'line'
  | 'text'
  | 'abstract';

export type PaintPosition =
  | 'center'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export interface PaintAction {
  kind: PaintSceneKind;
  color: string;
  secondaryColor?: string;
  position: PaintPosition;
  sizeRatio: number;
  text?: string;
  filled?: boolean;
  label: string;
}

export interface PaintPlan {
  actions: PaintAction[];
  spokenReply: string;
  summary: string;
  isFullScene: boolean;
}

const COLOR_MAP: Record<string, string> = {
  red: '#ef4444',
  crimson: '#dc2626',
  pink: '#ff2a85',
  magenta: '#ff2a85',
  rose: '#fb7185',
  orange: '#ff6b35',
  amber: '#f59e0b',
  gold: '#facc15',
  yellow: '#fde047',
  lime: '#39ff14',
  green: '#10b981',
  emerald: '#10b981',
  teal: '#14b8a6',
  cyan: '#00f0ff',
  aqua: '#00f0ff',
  blue: '#3b82f6',
  navy: '#1e3a8a',
  indigo: '#6366f1',
  purple: '#a855f7',
  violet: '#a855f7',
  white: '#ffffff',
  silver: '#cbd5e1',
  gray: '#94a3b8',
  grey: '#94a3b8',
  black: '#07080f',
};

function detectColor(input: string, fallback: string): string {
  const hexMatch = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(input);
  if (hexMatch) return hexMatch[0];
  const lower = input.toLowerCase();
  for (const [name, hex] of Object.entries(COLOR_MAP)) {
    if (new RegExp(`\\b${name}\\b`).test(lower)) {
      return hex;
    }
  }
  return fallback;
}

function detectPosition(input: string): PaintPosition {
  const lower = input.toLowerCase();
  if (/\btop[- ]?left\b/.test(lower)) return 'top-left';
  if (/\btop[- ]?right\b/.test(lower)) return 'top-right';
  if (/\bbottom[- ]?left\b/.test(lower)) return 'bottom-left';
  if (/\bbottom[- ]?right\b/.test(lower)) return 'bottom-right';
  if (/\b(top|upper|above|header)\b/.test(lower)) return 'top';
  if (/\b(bottom|lower|footer|below)\b/.test(lower)) return 'bottom';
  if (/\bleft\b/.test(lower)) return 'left';
  if (/\bright\b/.test(lower)) return 'right';
  return 'center';
}

function resolveCoords(
  pos: PaintPosition,
  w: number,
  h: number
): { x: number; y: number } {
  switch (pos) {
    case 'top':
      return { x: w * 0.5, y: h * 0.16 };
    case 'bottom':
      return { x: w * 0.5, y: h * 0.84 };
    case 'left':
      return { x: w * 0.22, y: h * 0.5 };
    case 'right':
      return { x: w * 0.78, y: h * 0.5 };
    case 'top-left':
      return { x: w * 0.22, y: h * 0.2 };
    case 'top-right':
      return { x: w * 0.78, y: h * 0.2 };
    case 'bottom-left':
      return { x: w * 0.22, y: h * 0.8 };
    case 'bottom-right':
      return { x: w * 0.78, y: h * 0.8 };
    default:
      return { x: w * 0.5, y: h * 0.5 };
  }
}

function extractQuotedText(input: string): string | null {
  const quoteMatch = /["'“”‘’]([^"'“”‘’]{1,64})["'“”‘’]/.exec(input);
  if (quoteMatch?.[1]?.trim()) return quoteMatch[1].trim();
  const afterText = /\b(?:add|write|draw|put)\s+text\s+(.+?)(?:\s+(?:at|in|on)\s+the\s+(?:top|bottom|center|left|right))?$/i.exec(
    input
  );
  if (afterText?.[1]?.trim()) return afterText[1].trim().slice(0, 48);
  return null;
}

function detectSizeRatio(input: string, defaultRatio: number): number {
  const lower = input.toLowerCase();
  if (/\b(huge|giant|big|large|massive)\b/.test(lower)) return Math.min(0.42, defaultRatio * 1.45);
  if (/\b(tiny|small|little|mini)\b/.test(lower)) return Math.max(0.08, defaultRatio * 0.6);
  return defaultRatio;
}

export function parsePaintCommand(rawPrompt: string): PaintPlan {
  const prompt = rawPrompt.replace(/^\s*(?:hey|hello|hi)\s+bytes?[,.:!?\s-]*/i, '').trim();
  const lower = prompt.toLowerCase();
  const pos = detectPosition(prompt);
  const filled = !/\b(outline|hollow|stroke|border)\b/.test(lower);

  if (/\b(clear|wipe|reset|blank|erase\s+all|new)\s+(?:the\s+)?canvas\b|\bclear\s+everything\b/.test(lower)) {
    return {
      actions: [
        {
          kind: 'clear',
          color: '#07080f',
          position: 'center',
          sizeRatio: 1,
          label: 'Reset canvas to obsidian void',
        },
      ],
      spokenReply: 'Clearing the canvas for a fresh start, sir.',
      summary: 'Cleared canvas to obsidian void background.',
      isFullScene: true,
    };
  }

  if (/\b(sunset|sunrise|dusk|horizon|beach)\b/.test(lower)) {
    return {
      actions: [
        {
          kind: 'sunset',
          color: '#ff2a85',
          secondaryColor: '#facc15',
          position: 'center',
          sizeRatio: 1,
          label: 'Render synthwave sunset sky, sun & water reflections',
        },
      ],
      spokenReply: 'Painting a glowing synthwave sunset with water reflections on the canvas, sir.',
      summary: 'Painted synthwave sunset scene.',
      isFullScene: true,
    };
  }

  if (/\b(city|cityscape|skyline|cyberpunk|buildings?|street|neon\s+city)\b/.test(lower)) {
    return {
      actions: [
        {
          kind: 'cityscape',
          color: '#00f0ff',
          secondaryColor: '#ff2a85',
          position: 'center',
          sizeRatio: 1,
          label: 'Paint neon cyberpunk skyline & wet street grid',
        },
      ],
      spokenReply: 'Painting a neon cyberpunk cityscape with glowing towers and reflections, sir.',
      summary: 'Painted neon cyberpunk cityscape.',
      isFullScene: true,
    };
  }

  if (/\b(galaxy|space|stars?|night\s+sky|nebula|cosmos|planet|moon)\b/.test(lower)) {
    return {
      actions: [
        {
          kind: 'galaxy',
          color: '#a855f7',
          secondaryColor: '#00f0ff',
          position: 'center',
          sizeRatio: 1,
          label: 'Paint deep-space nebula, stars & glowing ringed planet',
        },
      ],
      spokenReply: 'Painting a deep-space galaxy with twinkling stars and a glowing planet, sir.',
      summary: 'Painted cosmic galaxy scene.',
      isFullScene: true,
    };
  }

  if (/\b(house|home|cabin|cottage)\b/.test(lower)) {
    return {
      actions: [
        {
          kind: 'house',
          color: detectColor(prompt, '#00f0ff'),
          secondaryColor: '#ff2a85',
          position: pos,
          sizeRatio: detectSizeRatio(prompt, 0.34),
          label: 'Draw stylized glowing house',
        },
      ],
      spokenReply: 'Drawing a stylized house on your canvas, sir.',
      summary: 'Drew stylized house.',
      isFullScene: false,
    };
  }

  if (/\b(heart|love)\b/.test(lower)) {
    const color = detectColor(prompt, '#ff2a85');
    return {
      actions: [
        {
          kind: 'heart',
          color,
          position: pos,
          sizeRatio: detectSizeRatio(prompt, 0.24),
          filled,
          label: `Draw glowing heart at ${pos}`,
        },
      ],
      spokenReply: `Drawing a glowing heart in the ${pos}, sir.`,
      summary: `Drew heart (${color}) at ${pos}.`,
      isFullScene: false,
    };
  }

  const textValue = extractQuotedText(prompt);
  if (textValue && /\b(text|write|label|title|word|caption|add|put)\b/.test(lower)) {
    const color = detectColor(prompt, '#00f0ff');
    return {
      actions: [
        {
          kind: 'text',
          color,
          position: pos === 'center' && /\btop\b/.test(lower) ? 'top' : pos,
          sizeRatio: detectSizeRatio(prompt, 0.12),
          text: textValue,
          label: `Add glowing text "${textValue}" at ${pos}`,
        },
      ],
      spokenReply: `Adding the text "${textValue}" at the ${pos}, sir.`,
      summary: `Added text "${textValue}" at ${pos}.`,
      isFullScene: false,
    };
  }

  if (/\b(circle|dot|orb|ring|ball|sun)\b/.test(lower)) {
    const color = detectColor(prompt, '#ef4444');
    return {
      actions: [
        {
          kind: 'circle',
          color,
          position: pos,
          sizeRatio: detectSizeRatio(prompt, 0.18),
          filled,
          label: `Draw ${filled ? 'filled' : 'outlined'} circle at ${pos}`,
        },
      ],
      spokenReply: `Drawing a ${color === '#ef4444' ? 'red' : ''} circle in the ${pos}, sir.`.replace(/\s+/g, ' '),
      summary: `Drew circle (${color}) at ${pos}.`,
      isFullScene: false,
    };
  }

  if (/\b(rect(?:angle)?|square|box|frame|card)\b/.test(lower)) {
    const color = detectColor(prompt, '#00f0ff');
    return {
      actions: [
        {
          kind: 'rect',
          color,
          position: pos,
          sizeRatio: detectSizeRatio(prompt, 0.24),
          filled,
          label: `Draw ${filled ? 'filled' : 'outlined'} rectangle at ${pos}`,
        },
      ],
      spokenReply: `Drawing a rectangle at the ${pos}, sir.`,
      summary: `Drew rectangle (${color}) at ${pos}.`,
      isFullScene: false,
    };
  }

  if (/\b(line|stripe|divider|beam|laser)\b/.test(lower)) {
    const color = detectColor(prompt, '#00f0ff');
    return {
      actions: [
        {
          kind: 'line',
          color,
          position: pos,
          sizeRatio: detectSizeRatio(prompt, 0.55),
          label: `Draw glowing line across ${pos}`,
        },
      ],
      spokenReply: 'Drawing a glowing line on the canvas, sir.',
      summary: `Drew line (${color}) at ${pos}.`,
      isFullScene: false,
    };
  }

  // Creative fallback: vibrant cyberpunk abstract geometry
  const primary = detectColor(prompt, '#00f0ff');
  return {
    actions: [
      {
        kind: 'abstract',
        color: primary,
        secondaryColor: '#ff2a85',
        position: pos,
        sizeRatio: 0.35,
        label: 'Paint neon geometric composition',
      },
    ],
    spokenReply: 'Painting a custom neon geometric composition on your canvas, sir.',
    summary: `Painted abstract artwork for "${prompt}".`,
    isFullScene: false,
  };
}

export function clearCanvasSurface(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bgHex = '#07080f'
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function renderPaintAction(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  action: PaintAction
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';

  switch (action.kind) {
    case 'clear': {
      clearCanvasSurface(ctx, w, h, action.color || '#07080f');
      break;
    }

    case 'sunset': {
      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
      sky.addColorStop(0, '#0a0624');
      sky.addColorStop(0.38, '#3b0764');
      sky.addColorStop(0.72, '#db2777');
      sky.addColorStop(1, '#fb923c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.62);

      // Subtle stars near zenith
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 197.3) % 1) * w;
        const sy = ((i * 83.7) % 1) * h * 0.28;
        const r = (i % 3 === 0 ? 1.8 : 1.0);
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Retro synthwave sun with horizontal slice lines
      const sunR = Math.min(w, h) * 0.21;
      const sunX = w * 0.5;
      const sunY = h * 0.44;
      const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
      sunGrad.addColorStop(0, '#fef08a');
      sunGrad.addColorStop(0.45, '#fb923c');
      sunGrad.addColorStop(1, '#ff2a85');
      ctx.save();
      ctx.shadowColor = '#ff2a85';
      ctx.shadowBlur = 42;
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Sun cutout slices
      ctx.fillStyle = '#a21caf';
      for (let i = 0; i < 5; i++) {
        const sy = sunY + sunR * (0.1 + i * 0.17);
        const sliceH = 3 + i * 2.1;
        ctx.fillRect(sunX - sunR - 2, sy, sunR * 2 + 4, sliceH);
      }

      // Distant mountain silhouettes
      ctx.fillStyle = '#120529';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62);
      const peaks = [0, 0.08, 0.18, 0.27, 0.36, 0.48, 0.6, 0.72, 0.84, 0.93, 1];
      const heights = [0.62, 0.48, 0.56, 0.42, 0.58, 0.52, 0.44, 0.55, 0.45, 0.54, 0.62];
      peaks.forEach((px, idx) => ctx.lineTo(px * w, heights[idx] * h));
      ctx.closePath();
      ctx.fill();

      // Water / horizon plane
      const water = ctx.createLinearGradient(0, h * 0.62, 0, h);
      water.addColorStop(0, '#2e1065');
      water.addColorStop(0.5, '#09091f');
      water.addColorStop(1, '#04040c');
      ctx.fillStyle = water;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);

      // Glowing horizon line
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62);
      ctx.lineTo(w, h * 0.62);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Shimmering sun reflection bars
      for (let i = 0; i < 14; i++) {
        const y = h * 0.64 + i * (h * 0.024);
        const span = sunR * (1.15 - i * 0.055) + Math.sin(i * 1.9) * 18;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 110, 180, 0.55)' : 'rgba(254, 240, 138, 0.42)';
        ctx.fillRect(sunX - span / 2, y, span, 3.2);
      }
      break;
    }

    case 'cityscape': {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#040511');
      bg.addColorStop(0.55, '#12082a');
      bg.addColorStop(0.8, '#1e1042');
      bg.addColorStop(1, '#060914');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Moon glow
      ctx.save();
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 50;
      ctx.fillStyle = '#d9fcff';
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.2, Math.min(w, h) * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Atmospheric haze glow behind skyline
      const haze = ctx.createRadialGradient(w * 0.5, h * 0.72, 20, w * 0.5, h * 0.72, w * 0.55);
      haze.addColorStop(0, 'rgba(255,42,133,0.34)');
      haze.addColorStop(0.5, 'rgba(0,240,255,0.16)');
      haze.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);

      // Distant skyline layer
      const backCols = 14;
      for (let i = 0; i < backCols; i++) {
        const bw = w / backCols + 6;
        const bx = i * (w / backCols) - 2;
        const bh = h * (0.28 + ((i * 37) % 10) * 0.032);
        const by = h * 0.76 - bh;
        ctx.fillStyle = '#0e0c24';
        ctx.fillRect(bx, by, bw, bh + 10);
      }

      // Foreground neon skyscrapers
      const frontBuildings = [
        { x: 0.02, w: 0.11, h: 0.44, accent: '#00f0ff' },
        { x: 0.12, w: 0.09, h: 0.56, accent: '#ff2a85' },
        { x: 0.22, w: 0.12, h: 0.38, accent: '#a855f7' },
        { x: 0.35, w: 0.1, h: 0.62, accent: '#00f0ff' },
        { x: 0.47, w: 0.13, h: 0.52, accent: '#ff2a85' },
        { x: 0.61, w: 0.09, h: 0.46, accent: '#39ff14' },
        { x: 0.71, w: 0.12, h: 0.58, accent: '#a855f7' },
        { x: 0.84, w: 0.14, h: 0.41, accent: '#00f0ff' },
      ];

      frontBuildings.forEach((b, bIdx) => {
        const bx = b.x * w;
        const bw = b.w * w;
        const bh = b.h * h;
        const by = h * 0.78 - bh;

        ctx.fillStyle = '#070a18';
        ctx.fillRect(bx, by, bw, bh);

        ctx.strokeStyle = b.accent;
        ctx.lineWidth = 2;
        ctx.shadowColor = b.accent;
        ctx.shadowBlur = 10;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.shadowBlur = 0;

        // Antenna spire
        if (bIdx % 2 === 1) {
          ctx.strokeStyle = b.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx + bw / 2, by);
          ctx.lineTo(bx + bw / 2, by - 28);
          ctx.stroke();
        }

        // Windows
        const cols = 3;
        const rows = Math.floor(bh / 22);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if ((r * 7 + c * 3 + bIdx) % 3 === 0) continue;
            const wx = bx + 10 + c * ((bw - 20) / cols);
            const wy = by + 14 + r * 18;
            ctx.fillStyle = (r + c) % 4 === 0 ? '#fef08a' : b.accent;
            ctx.globalAlpha = 0.7;
            ctx.fillRect(wx, wy, Math.max(6, bw / 6.5), 7);
          }
        }
        ctx.globalAlpha = 1;
      });

      // Perspective cyber wet street
      ctx.fillStyle = '#050712';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i <= 12; i++) {
        const tx = (i / 12) * w;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + (tx - w * 0.5) * 0.18, h * 0.78);
        ctx.lineTo(tx, h);
        ctx.stroke();
      }
      for (let j = 0; j < 6; j++) {
        const ly = h * 0.78 + Math.pow(j / 5, 1.55) * (h * 0.22);
        ctx.strokeStyle = j % 2 === 0 ? 'rgba(255, 42, 133, 0.5)' : 'rgba(0, 240, 255, 0.45)';
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(w, ly);
        ctx.stroke();
      }
      break;
    }

    case 'galaxy': {
      ctx.fillStyle = '#04050e';
      ctx.fillRect(0, 0, w, h);

      // Nebula clouds
      const clouds = [
        { x: 0.3, y: 0.38, r: 0.42, c: 'rgba(168,85,247,0.34)' },
        { x: 0.68, y: 0.56, r: 0.38, c: 'rgba(0,240,255,0.28)' },
        { x: 0.5, y: 0.45, r: 0.3, c: 'rgba(255,42,133,0.22)' },
      ];
      clouds.forEach((cl) => {
        const g = ctx.createRadialGradient(
          cl.x * w,
          cl.y * h,
          10,
          cl.x * w,
          cl.y * h,
          Math.max(w, h) * cl.r
        );
        g.addColorStop(0, cl.c);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });

      // Stars
      for (let i = 0; i < 120; i++) {
        const sx = ((i * 233.7) % 1) * w;
        const sy = ((i * 119.3) % 1) * h;
        const r = i % 11 === 0 ? 2.6 : i % 4 === 0 ? 1.6 : 0.9;
        ctx.fillStyle = i % 9 === 0 ? '#00f0ff' : i % 13 === 0 ? '#ff9ac6' : '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ringed neon planet
      const px = w * 0.5;
      const py = h * 0.5;
      const pr = Math.min(w, h) * 0.17;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.24);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 8;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.9, pr * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      const pg = ctx.createLinearGradient(-pr, -pr, pr, pr);
      pg.addColorStop(0, '#00f0ff');
      pg.addColorStop(0.5, '#6366f1');
      pg.addColorStop(1, '#ff2a85');
      ctx.fillStyle = pg;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ff64a8';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.9, pr * 0.42, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'house': {
      const { x, y } = resolveCoords(action.position, w, h);
      const size = Math.min(w, h) * action.sizeRatio;
      const bw = size * 1.1;
      const bh = size * 0.72;

      ctx.shadowColor = action.color;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = action.color;
      ctx.fillStyle = '#0e1326';
      ctx.lineWidth = 3.5;

      // Body
      ctx.fillRect(x - bw / 2, y - bh / 4, bw, bh);
      ctx.strokeRect(x - bw / 2, y - bh / 4, bw, bh);

      // Roof
      ctx.strokeStyle = action.secondaryColor || '#ff2a85';
      ctx.shadowColor = action.secondaryColor || '#ff2a85';
      ctx.fillStyle = '#1b0f2c';
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.62, y - bh / 4);
      ctx.lineTo(x, y - bh * 0.95);
      ctx.lineTo(x + bw * 0.62, y - bh / 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Door & windows
      ctx.shadowBlur = 6;
      ctx.fillStyle = action.color;
      ctx.fillRect(x - bw * 0.1, y + bh * 0.25, bw * 0.2, bh * 0.5);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x - bw * 0.36, y + bh * 0.02, bw * 0.18, bw * 0.18);
      ctx.fillRect(x + bw * 0.18, y + bh * 0.02, bw * 0.18, bw * 0.18);
      break;
    }

    case 'heart': {
      const { x, y } = resolveCoords(action.position, w, h);
      const s = Math.min(w, h) * action.sizeRatio;
      ctx.shadowColor = action.color;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.55);
      ctx.bezierCurveTo(x - s * 1.1, y - s * 0.05, x - s * 0.7, y - s * 0.95, x, y - s * 0.3);
      ctx.bezierCurveTo(x + s * 0.7, y - s * 0.95, x + s * 1.1, y - s * 0.05, x, y + s * 0.55);
      ctx.closePath();
      if (action.filled !== false) {
        ctx.fillStyle = action.color;
        ctx.fill();
      } else {
        ctx.strokeStyle = action.color;
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      break;
    }

    case 'circle': {
      const { x, y } = resolveCoords(action.position, w, h);
      const r = Math.min(w, h) * action.sizeRatio;
      ctx.shadowColor = action.color;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      if (action.filled !== false) {
        ctx.fillStyle = action.color;
        ctx.fill();
      } else {
        ctx.strokeStyle = action.color;
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      break;
    }

    case 'rect': {
      const { x, y } = resolveCoords(action.position, w, h);
      const rw = Math.min(w, h) * action.sizeRatio * 1.45;
      const rh = Math.min(w, h) * action.sizeRatio * 0.95;
      ctx.shadowColor = action.color;
      ctx.shadowBlur = 18;
      if (action.filled !== false) {
        ctx.fillStyle = action.color;
        ctx.fillRect(x - rw / 2, y - rh / 2, rw, rh);
      } else {
        ctx.strokeStyle = action.color;
        ctx.lineWidth = 6;
        ctx.strokeRect(x - rw / 2, y - rh / 2, rw, rh);
      }
      break;
    }

    case 'line': {
      const { x, y } = resolveCoords(action.position, w, h);
      const half = w * action.sizeRatio * 0.5;
      ctx.shadowColor = action.color;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = action.color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.max(24, x - half), y);
      ctx.lineTo(Math.min(w - 24, x + half), y);
      ctx.stroke();
      break;
    }

    case 'text': {
      const { x, y } = resolveCoords(action.position, w, h);
      const label = action.text || 'HELLO';
      const fontSize = Math.round(Math.min(w, h) * action.sizeRatio);
      ctx.font = `700 ${Math.max(26, fontSize)}px "Outfit", "JetBrains Mono", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = action.color;
      ctx.shadowBlur = 22;
      ctx.fillStyle = action.color;
      ctx.fillText(label, x, y);
      break;
    }

    case 'abstract': {
      const colors = [action.color, action.secondaryColor || '#ff2a85', '#a855f7', '#00f0ff'];
      for (let i = 0; i < 6; i++) {
        const cx = w * (0.18 + (i * 0.13));
        const cy = h * (0.3 + ((i * 37) % 10) * 0.04);
        const r = Math.min(w, h) * (0.06 + (i % 3) * 0.045);
        ctx.strokeStyle = colors[i % colors.length];
        ctx.shadowColor = colors[i % colors.length];
        ctx.shadowBlur = 18;
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (i % 2 === 0) {
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        } else {
          ctx.rect(cx - r, cy - r, r * 2, r * 2);
        }
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

/**
 * Iterative scanline flood-fill for the manual Paint Bucket tool.
 */
export function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance = 28
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const sx = Math.max(0, Math.min(w - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(h - 1, Math.floor(startY)));

  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const targetIdx = (sy * w + sx) * 4;
  const tr = data[targetIdx];
  const tg = data[targetIdx + 1];
  const tb = data[targetIdx + 2];
  const ta = data[targetIdx + 3];

  const [fr, fg, fb, fa] = hexToRgba(fillHex);
  if (tr === fr && tg === fg && tb === fb && ta === fa) return;

  const matches = (idx: number) =>
    Math.abs(data[idx] - tr) <= tolerance &&
    Math.abs(data[idx + 1] - tg) <= tolerance &&
    Math.abs(data[idx + 2] - tb) <= tolerance &&
    Math.abs(data[idx + 3] - ta) <= tolerance;

  const stack: Array<[number, number]> = [[sx, sy]];
  const visited = new Uint8Array(w * h);

  while (stack.length > 0) {
    const [x, y] = stack.pop()!;
    const pIdx = y * w + x;
    if (visited[pIdx]) continue;
    const idx = pIdx * 4;
    if (!matches(idx)) continue;

    visited[pIdx] = 1;
    data[idx] = fr;
    data[idx + 1] = fg;
    data[idx + 2] = fb;
    data[idx + 3] = fa;

    if (x > 0) stack.push([x - 1, y]);
    if (x < w - 1) stack.push([x + 1, y]);
    if (y > 0) stack.push([x, y - 1]);
    if (y < h - 1) stack.push([x, y + 1]);
  }

  ctx.putImageData(image, 0, 0);
}
