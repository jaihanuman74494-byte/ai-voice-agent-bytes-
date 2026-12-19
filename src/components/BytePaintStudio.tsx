import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Circle,
  Download,
  Eraser,
  FolderPlus,
  Minus,
  PaintBucket,
  Paintbrush,
  Redo2,
  Sparkles,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  clearCanvasSurface,
  floodFillCanvas,
  parsePaintCommand,
  renderPaintAction,
} from '../utils/paintEngine';
import type { ByteAgentPhase } from '../hooks/useByteVoice';

export type PaintTool = 'brush' | 'eraser' | 'line' | 'rect' | 'circle' | 'fill';

export interface PaintIncomingRequest {
  id: number;
  prompt: string;
}

export interface BytePaintStudioProps {
  incomingRequest: PaintIncomingRequest | null;
  onPhaseChange?: (phase: ByteAgentPhase) => void;
  onSpeak?: (text: string) => void;
  onLog?: (title: string, detail: string) => void;
  onSaveToDesktop?: (opts: {
    folderName: string;
    prompt: string;
    summary: string;
    taskType: string;
    files: Array<{ name: string; content: string }>;
    announce?: boolean;
  }) => Promise<void> | void;
  isSavingDesktop?: boolean;
}

const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 540;
const CANVAS_BG = '#07080f';
const MAX_HISTORY = 25;

const PALETTE_SWATCHES = [
  // Cyberpunk neon
  { hex: '#00f0ff', label: 'Cyan' },
  { hex: '#ff2a85', label: 'Magenta' },
  { hex: '#a855f7', label: 'Violet' },
  { hex: '#39ff14', label: 'Neon Lime' },
  { hex: '#facc15', label: 'Cyber Gold' },
  { hex: '#ff6b35', label: 'Plasma Orange' },
  // Classic
  { hex: '#ef4444', label: 'Red' },
  { hex: '#3b82f6', label: 'Blue' },
  { hex: '#10b981', label: 'Emerald' },
  { hex: '#ffffff', label: 'White' },
  { hex: '#64748b', label: 'Slate' },
  { hex: '#07080f', label: 'Obsidian' },
] as const;

const PAINT_STARTERS = [
  { label: 'Draw sunset', prompt: 'Byte, draw a sunset' },
  { label: 'Neon cityscape', prompt: 'Paint a neon cyberpunk cityscape' },
  { label: 'Red circle', prompt: 'Draw a red circle in the center' },
  { label: "Text 'HELLO'", prompt: "Add text 'HELLO' at the top" },
  { label: 'Galaxy scene', prompt: 'Paint a glowing galaxy with a planet' },
  { label: 'Clear canvas', prompt: 'Clear the canvas' },
] as const;

export function BytePaintStudio({
  incomingRequest,
  onPhaseChange,
  onSpeak,
  onLog,
  onSaveToDesktop,
  isSavingDesktop = false,
}: BytePaintStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotBeforeShapeRef = useRef<ImageData | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const isDrawingRef = useRef(false);
  const historyRef = useRef<ImageData[]>([]);
  const redoRef = useRef<ImageData[]>([]);
  const lastHandledReqIdRef = useRef<number | null>(null);
  const initializedRef = useRef(false);

  const [tool, setTool] = useState<PaintTool>('brush');
  const [color, setColor] = useState<string>('#00f0ff');
  const [brushSize, setBrushSize] = useState<number>(6);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isAiPainting, setIsAiPainting] = useState(false);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyRef.current.length > 0);
    setCanRedo(redoRef.current.length > 0);
  }, []);

  const pushHistory = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    try {
      const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      historyRef.current.push(snap);
      if (historyRef.current.length > MAX_HISTORY) {
        historyRef.current.shift();
      }
      redoRef.current = [];
      syncHistoryFlags();
    } catch {
      // ignore readback errors
    }
  }, [syncHistoryFlags]);

  const showNotice = useCallback((msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  // Initialize blank obsidian canvas once
  useEffect(() => {
    if (initializedRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    initializedRef.current = true;
    clearCanvasSurface(ctx, canvas.width, canvas.height, CANVAS_BG);
    // Subtle welcoming starter grid hint painted lightly on initial load
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    ctx.restore();
  }, []);

  const runPaintPrompt = useCallback(
    (rawPrompt: string, speakReply = true) => {
      const clean = rawPrompt.trim();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!clean || !canvas || !ctx) return;

      const plan = parsePaintCommand(clean);
      pushHistory();
      setIsAiPainting(true);
      onPhaseChange?.('coding');
      if (speakReply) {
        onSpeak?.(plan.spokenReply);
      }
      showNotice(plan.summary);
      onLog?.('Byte Paint', plan.summary);

      // Brief phased playback so the user watches Byte paint live on canvas
      window.setTimeout(() => {
        if (plan.isFullScene && plan.actions[0]?.kind !== 'clear') {
          clearCanvasSurface(ctx, canvas.width, canvas.height, CANVAS_BG);
        }
        plan.actions.forEach((action) => {
          renderPaintAction(ctx, canvas.width, canvas.height, action);
        });
        setIsAiPainting(false);
        window.setTimeout(() => onPhaseChange?.('idle'), 550);
      }, 160);
    },
    [onLog, onPhaseChange, onSpeak, pushHistory, showNotice]
  );

  // Handle voice / Command Deck paint requests
  useEffect(() => {
    if (!incomingRequest || incomingRequest.id === lastHandledReqIdRef.current) return;
    lastHandledReqIdRef.current = incomingRequest.id;
    // Parent already announced spokenReply via voice.speak(), so avoid double-speaking
    runPaintPrompt(incomingRequest.prompt, false);
  }, [incomingRequest, runPaintPrompt]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || isAiPainting) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);

    if (tool === 'fill') {
      pushHistory();
      floodFillCanvas(ctx, pt.x, pt.y, color, 28);
      return;
    }

    pushHistory();
    isDrawingRef.current = true;
    startPointRef.current = pt;
    lastPointRef.current = pt;

    if (tool === 'line' || tool === 'rect' || tool === 'circle') {
      snapshotBeforeShapeRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return;
    }

    // Immediate dot for brush/eraser tap
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tool === 'eraser' ? CANVAS_BG : color;
    ctx.fillStyle = tool === 'eraser' ? CANVAS_BG : color;
    ctx.lineWidth = brushSize;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1, brushSize / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pt = getCanvasPoint(e);

    if (tool === 'brush' || tool === 'eraser') {
      const prev = lastPointRef.current ?? pt;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = tool === 'eraser' ? CANVAS_BG : color;
      ctx.lineWidth = brushSize;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
      lastPointRef.current = pt;
      return;
    }

    const start = startPointRef.current;
    const baseSnap = snapshotBeforeShapeRef.current;
    if (!start || !baseSnap) return;

    ctx.putImageData(baseSnap, 0, 0);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, brushSize);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else if (tool === 'rect') {
      ctx.strokeRect(start.x, start.y, pt.x - start.x, pt.y - start.y);
    } else if (tool === 'circle') {
      const rx = Math.abs(pt.x - start.x) / 2;
      const ry = Math.abs(pt.y - start.y) / 2;
      const cx = (start.x + pt.x) / 2;
      const cy = (start.y + pt.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    startPointRef.current = null;
    lastPointRef.current = null;
    snapshotBeforeShapeRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || historyRef.current.length === 0) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const prev = historyRef.current.pop()!;
    redoRef.current.push(current);
    ctx.putImageData(prev, 0, 0);
    syncHistoryFlags();
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || redoRef.current.length === 0) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const next = redoRef.current.pop()!;
    historyRef.current.push(current);
    ctx.putImageData(next, 0, 0);
    syncHistoryFlags();
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushHistory();
    clearCanvasSurface(ctx, canvas.width, canvas.height, CANVAS_BG);
    showNotice('Canvas cleared.');
    onSpeak?.('Canvas cleared, sir.');
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `byte-paint-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showNotice('Exported artwork as PNG.');
    onLog?.('Paint exported (.PNG)', 'Downloaded canvas artwork locally.');
    onSpeak?.('Exported your artwork as PNG.');
  };

  const handleSaveToDesktop = () => {
    const canvas = canvasRef.current;
    if (!canvas || !onSaveToDesktop) return;

    // Fit cleanly inside the backend's 512 KB per-file cap
    let dataUrl = canvas.toDataURL('image/png');
    let format = 'PNG';
    if (dataUrl.length > 420_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      format = 'JPEG';
    }

    const viewerHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Byte Paint Artwork</title>
<style>
  body { margin: 0; min-height: 100vh; background: #07080f; display: grid; place-items: center; padding: 24px; font-family: system-ui, sans-serif; color: #eef6ff; }
  figure { margin: 0; max-width: 960px; width: 100%; border: 1px solid rgba(0,240,255,0.4); padding: 14px; background: #0b0e1c; }
  img { width: 100%; height: auto; display: block; }
  figcaption { margin-top: 10px; font-size: 12px; color: #94a3b8; font-family: ui-monospace, monospace; }
</style>
</head>
<body>
  <figure>
    <img src="${dataUrl}" alt="Byte Paint artwork" />
    <figcaption>Saved from Byte Paint Studio (${format}, ${CANVAS_WIDTH}×${CANVAS_HEIGHT})</figcaption>
  </figure>
</body>
</html>`;

    void onSaveToDesktop({
      folderName: 'byte-paint-artwork',
      prompt: 'Save Byte Paint artwork to Desktop',
      summary: `Saved ${CANVAS_WIDTH}×${CANVAS_HEIGHT} offline artwork viewer (artwork.html).`,
      taskType: 'paint-artwork',
      files: [
        { name: 'artwork.html', content: viewerHtml },
        {
          name: 'canvas-info.json',
          content: JSON.stringify(
            { width: CANVAS_WIDTH, height: CANVAS_HEIGHT, format, savedAt: new Date().toISOString() },
            null,
            2
          ),
        },
      ],
      announce: true,
    });
  };

  const toolButtons: ReadonlyArray<{
    id: PaintTool;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'brush', label: 'Brush', icon: Paintbrush },
    { id: 'eraser', label: 'Eraser', icon: Eraser },
    { id: 'line', label: 'Line', icon: Minus },
    { id: 'rect', label: 'Rectangle', icon: Square },
    { id: 'circle', label: 'Circle', icon: Circle },
    { id: 'fill', label: 'Fill', icon: PaintBucket },
  ];

  return (
    <section className="cyber-panel cyber-chamfer cyber-corners p-5 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-display font-bold text-[#eef6ff] tracking-tight">
              Byte Paint Studio
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] px-2 py-0.5 border border-[#ff2a85]/45 bg-[#ff2a85]/[0.1] text-[#ff9ac6]">
              Offline Canvas
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Paint manually or tell Byte what to draw—100% local HTML5 Canvas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPng}
            className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#00f0ff]/60 bg-[#00f0ff]/16 hover:bg-[#00f0ff]/26 text-xs font-semibold text-[#e6fcff] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00f0ff]" />
            <span>Export PNG</span>
          </button>
          {onSaveToDesktop && (
            <button
              type="button"
              onClick={handleSaveToDesktop}
              disabled={isSavingDesktop}
              className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#ff2a85]/50 bg-[#ff2a85]/12 hover:bg-[#ff2a85]/22 text-xs font-medium text-[#ffe4f0] transition-colors cursor-pointer disabled:opacity-50"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#ff64a8]" />
              <span>Save to Desktop</span>
            </button>
          )}
        </div>
      </div>

      {/* Voice / Text AI Draw Bar */}
      <div className="space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!promptInput.trim()) return;
            const next = promptInput.trim();
            setPromptInput('');
            runPaintPrompt(next, true);
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={`Tell Byte to draw (e.g., "paint a neon cyberpunk cityscape" or "add text 'HELLO' at the top")...`}
            className="cyber-chamfer-sm flex-1 min-w-0 min-h-[42px] bg-[#07080f] border border-white/16 focus:border-[#00f0ff]/75 focus:outline-none px-3.5 text-xs sm:text-sm text-[#eef6ff] placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={!promptInput.trim() || isAiPainting}
            className="cyber-chamfer-sm min-h-[42px] px-4 inline-flex items-center justify-center gap-1.5 border border-[#a855f7]/60 bg-[#a855f7]/20 hover:bg-[#a855f7]/32 text-xs font-semibold text-[#f3e8ff] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#c084fc]" />
            <span>{isAiPainting ? 'Painting...' : 'Byte Draw'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 mr-1">
            Quick Draw:
          </span>
          {PAINT_STARTERS.map((s) => (
            <button
              key={s.label}
              type="button"
              disabled={isAiPainting}
              onClick={() => runPaintPrompt(s.prompt, true)}
              className="px-2.5 py-1 text-[11px] border border-white/10 bg-white/[0.03] hover:border-[#00f0ff]/50 text-slate-300 hover:text-[#e6fcff] transition-colors cursor-pointer disabled:opacity-45"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tool Palette + Color Swatches + Brush Size + History */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-white/10 bg-[#070914] p-3">
        {/* Tools */}
        <div className="flex flex-wrap items-center gap-1.5">
          {toolButtons.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              title={label}
              aria-pressed={tool === id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 border text-xs font-medium transition-colors cursor-pointer ${
                tool === id
                  ? 'border-[#00f0ff]/75 bg-[#00f0ff]/18 text-[#e6fcff]'
                  : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-slate-100 hover:border-white/25'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* History & Clear */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            title="Undo"
            aria-label="Undo"
            className="p-2 border border-white/12 text-slate-300 hover:border-[#00f0ff]/50 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            title="Redo"
            aria-label="Redo"
            className="p-2 border border-white/12 text-slate-300 hover:border-[#00f0ff]/50 disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            title="Clear canvas"
            aria-label="Clear canvas"
            className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#ff2a85]/40 bg-[#ff2a85]/10 hover:bg-[#ff2a85]/20 text-xs text-[#ffd0e5] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>

        {/* Swatches + Color Picker + Size */}
        <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-1.5">
            <label
              title="Custom color"
              className="w-7 h-7 border border-white/25 overflow-hidden cursor-pointer shrink-0 flex items-center justify-center"
              style={{ backgroundColor: color }}
            >
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                aria-label="Pick custom color"
                className="opacity-0 w-full h-full cursor-pointer"
              />
            </label>
            {PALETTE_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                title={swatch.label}
                aria-label={`Select color ${swatch.label}`}
                onClick={() => setColor(swatch.hex)}
                className={`w-6 h-6 border transition-transform cursor-pointer ${
                  color.toLowerCase() === swatch.hex.toLowerCase()
                    ? 'border-white scale-110 ring-1 ring-[#00f0ff]'
                    : 'border-white/20 hover:scale-105'
                }`}
                style={{ backgroundColor: swatch.hex }}
              />
            ))}
            <span className="font-mono text-[10px] text-slate-400 uppercase ml-1">
              {color}
            </span>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-300">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Size
            </span>
            <input
              type="range"
              min={1}
              max={48}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              aria-label="Brush size"
              className="w-28 sm:w-36 accent-[#00f0ff] cursor-pointer"
            />
            <span className="font-mono text-[11px] text-[#7cf7ff] w-8 tabular-nums">
              {brushSize}px
            </span>
          </label>
        </div>
      </div>

      {statusNote && (
        <div
          role="status"
          className="border border-[#a855f7]/45 bg-[#a855f7]/[0.12] px-3.5 py-2 text-xs text-[#f3e8ff] font-mono"
        >
          {statusNote}
        </div>
      )}

      {/* Interactive HTML5 Canvas */}
      <div className="relative border border-[#00f0ff]/35 bg-[#07080f] shadow-[0_0_32px_rgba(0,240,255,0.09)] overflow-hidden">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-full h-auto aspect-[16/9] block touch-none select-none cursor-crosshair"
        />
      </div>
    </section>
  );
}
