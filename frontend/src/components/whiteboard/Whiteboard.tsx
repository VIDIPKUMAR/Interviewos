/**
 * InterviewOS Phase 2 - Whiteboard Component
 *
 * Full-featured interview whiteboard with:
 *   - Multi-tool canvas (pen, arrow, rectangle, circle, text, eraser)
 *   - Real-time stroke emission via WebSocket
 *   - Pause detection (no activity for N seconds → hint trigger)
 *   - Erase tracking → AI struggle detection
 *   - AI hint overlay with animated reveal
 *   - Session replay controls (post-interview review)
 *   - Dark, terminal-inspired aesthetic matching InterviewOS Phase 1
 */

import { useRef, useState, useEffect, useCallback } from 'react';
import { WhiteboardHint, WhiteboardStats, Point, StrokeEvent } from '../../types/phase2';

// ─── Tool definitions ─────────────────────────────────────────────────────────
type Tool = 'pen' | 'arrow' | 'rect' | 'circle' | 'text' | 'eraser';

interface ToolConfig {
  key: Tool;
  icon: string;
  label: string;
  cursor: string;
}

const TOOLS: ToolConfig[] = [
  { key: 'pen',    icon: '✏️', label: 'Pen',      cursor: 'crosshair' },
  { key: 'arrow',  icon: '→',  label: 'Arrow',    cursor: 'crosshair' },
  { key: 'rect',   icon: '▭',  label: 'Rectangle', cursor: 'crosshair' },
  { key: 'circle', icon: '○',  label: 'Circle',   cursor: 'crosshair' },
  { key: 'text',   icon: 'T',  label: 'Text',     cursor: 'text' },
  { key: 'eraser', icon: '⌫',  label: 'Eraser',   cursor: 'cell' },
];

const COLORS = ['#e2e8f0', '#6366f1', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#22d3ee'];
const WIDTHS = [2, 4, 6, 10];

const PAUSE_INTERVALS = [8, 15, 30]; // seconds — escalating hints

interface WhiteboardProps {
  sessionId: string;
  questionText?: string;
  onStroke?: (stroke: StrokeEvent) => void;    // Emit to WebSocket
  onErase?: (region: any) => void;
  onPause?: (duration: number, context: any) => void;
  onClear?: () => void;
  hints?: WhiteboardHint[];                    // From WebSocket
  stats?: WhiteboardStats | null;
  readOnly?: boolean;                          // Replay mode
}

interface DrawnStroke {
  id: string;
  tool: Tool;
  color: string;
  width: number;
  points: Point[];
  text?: string;
  timestamp: number;
}

// ─── Drawing utilities ────────────────────────────────────────────────────────

function drawStrokeOnCtx(ctx: CanvasRenderingContext2D, stroke: DrawnStroke) {
  const { tool, color, width, points, text } = stroke;
  if (points.length < 1) return;

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tool === 'pen') {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();

  } else if (tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.lineWidth = width * 4;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';

  } else if (tool === 'arrow' && points.length >= 2) {
    const start = points[0];
    const end = points[points.length - 1];
    const headLen = 16;
    const angle = Math.atan2(end.y - start.y, end.x - start.x);

    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x - headLen * Math.cos(angle - Math.PI / 6), end.y - headLen * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x - headLen * Math.cos(angle + Math.PI / 6), end.y - headLen * Math.sin(angle + Math.PI / 6));
    ctx.stroke();

  } else if (tool === 'rect' && points.length >= 2) {
    const [start, end] = [points[0], points[points.length - 1]];
    ctx.beginPath();
    ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);

  } else if (tool === 'circle' && points.length >= 2) {
    const [start, end] = [points[0], points[points.length - 1]];
    const rx = Math.abs(end.x - start.x) / 2;
    const ry = Math.abs(end.y - start.y) / 2;
    const cx = start.x + (end.x - start.x) / 2;
    const cy = start.y + (end.y - start.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

  } else if (tool === 'text' && text && points[0]) {
    ctx.font = `${width * 5 + 10}px 'Space Mono', monospace`;
    ctx.fillText(text, points[0].x, points[0].y);
  }
}

function redrawAll(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, strokes: DrawnStroke[]) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  strokes.forEach(s => drawStrokeOnCtx(ctx, s));
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Whiteboard({
  sessionId,
  questionText = '',
  onStroke,
  onErase,
  onPause,
  onClear,
  hints = [],
  stats,
  readOnly = false,
}: WhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null); // Preview layer
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef<Point[]>([]);
  const strokesRef = useRef<DrawnStroke[]>([]);
  const lastActivityRef = useRef<number>(Date.now());
  const pauseTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pauseElapsedRef = useRef(0);

  const [activeTool, setActiveTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#e2e8f0');
  const [width, setWidth] = useState(3);
  const [textInput, setTextInput] = useState('');
  const [textPos, setTextPos] = useState<Point | null>(null);
  const [activeHint, setActiveHint] = useState<WhiteboardHint | null>(null);
  const [hintHistory, setHintHistory] = useState<WhiteboardHint[]>([]);
  const [pauseSeconds, setPauseSeconds] = useState(0);
  const [showReplayPanel, setShowReplayPanel] = useState(false);
  const [undoStack, setUndoStack] = useState<DrawnStroke[][]>([]);

  // ── Canvas setup ────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      const overlay = overlayRef.current;
      if (overlay) { overlay.width = rect.width; overlay.height = rect.height; }
      // Redraw after resize
      const ctx = canvas.getContext('2d')!;
      redrawAll(ctx, canvas, strokesRef.current);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);
    return () => ro.disconnect();
  }, []);

  // ── Incoming hints ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (hints.length > 0) {
      const latest = hints[hints.length - 1];
      setActiveHint(latest);
      setHintHistory(prev => [latest, ...prev].slice(0, 10));
      const t = setTimeout(() => setActiveHint(null), 12000);
      return () => clearTimeout(t);
    }
  }, [hints]);

  // ── Pause detection loop ────────────────────────────────────────────────────
  useEffect(() => {
    if (readOnly) return;
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastActivityRef.current) / 1000);
      pauseElapsedRef.current = elapsed;
      setPauseSeconds(elapsed);

      // Trigger pause event at thresholds (8s, 15s, 30s)
      if (PAUSE_INTERVALS.includes(elapsed) && strokesRef.current.length >= 2) {
        onPause?.(elapsed, {
          question_text: questionText,
          last_elements: strokesRef.current.slice(-5).map(s => s.tool),
          stroke_count: strokesRef.current.length,
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [readOnly, questionText, onPause]);

  // ── Pointer coordinates (handles DPI scaling) ───────────────────────────────
  const getPoint = useCallback((e: React.PointerEvent): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }, []);

  // ── Drawing handlers ────────────────────────────────────────────────────────
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (readOnly) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    currentPointsRef.current = [getPoint(e)];

    // Text tool: show input at click position
    if (activeTool === 'text') {
      setTextPos(getPoint(e));
      isDrawingRef.current = false;
      return;
    }
  }, [activeTool, getPoint, readOnly]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDrawingRef.current || readOnly) return;
    const point = getPoint(e);
    currentPointsRef.current.push(point);

    // Live preview on overlay canvas
    const overlay = overlayRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d')!;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    const previewStroke: DrawnStroke = {
      id: 'preview',
      tool: activeTool,
      color,
      width,
      points: currentPointsRef.current,
      timestamp: Date.now(),
    };
    drawStrokeOnCtx(ctx, previewStroke);
  }, [activeTool, color, width, getPoint, readOnly]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (!isDrawingRef.current || readOnly) return;
    isDrawingRef.current = false;
    const points = [...currentPointsRef.current];
    currentPointsRef.current = [];

    // Clear overlay
    const overlay = overlayRef.current;
    if (overlay) {
      overlay.getContext('2d')!.clearRect(0, 0, overlay.width, overlay.height);
    }

    if (points.length === 0) return;

    const stroke: DrawnStroke = {
      id: `s_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      tool: activeTool,
      color,
      width,
      points,
      timestamp: Date.now(),
    };

    // Save undo state
    setUndoStack(prev => [...prev, [...strokesRef.current]].slice(-30));

    // Commit stroke
    strokesRef.current = [...strokesRef.current, stroke];
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    drawStrokeOnCtx(ctx, stroke);

    // Update activity time
    lastActivityRef.current = Date.now();
    setPauseSeconds(0);

    // Emit stroke event
    const bbox = points.reduce(
      (acc, p) => ({
        x: Math.min(acc.x, p.x), y: Math.min(acc.y, p.y),
        w: Math.max(acc.w, p.x), h: Math.max(acc.h, p.y),
      }),
      { x: Infinity, y: Infinity, w: -Infinity, h: -Infinity }
    );

    const strokeEvent: StrokeEvent = {
      points,
      tool: activeTool,
      color,
      width,
      bbox: { x: bbox.x, y: bbox.y, w: bbox.w - bbox.x, h: bbox.h - bbox.y },
      timestamp: Date.now() / 1000,
    };

    if (activeTool === 'eraser') {
      onErase?.(strokeEvent.bbox);
    } else {
      onStroke?.(strokeEvent);
    }
  }, [activeTool, color, width, onStroke, onErase, readOnly]);

  // ── Text commit ─────────────────────────────────────────────────────────────
  const commitText = useCallback(() => {
    if (!textPos || !textInput.trim()) { setTextPos(null); return; }

    const stroke: DrawnStroke = {
      id: `t_${Date.now()}`,
      tool: 'text',
      color,
      width,
      points: [textPos],
      text: textInput,
      timestamp: Date.now(),
    };

    strokesRef.current = [...strokesRef.current, stroke];
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    drawStrokeOnCtx(ctx, stroke);
    lastActivityRef.current = Date.now();

    onStroke?.({ points: [textPos], tool: 'text', color, width, timestamp: Date.now() / 1000 });
    setTextInput('');
    setTextPos(null);
  }, [textPos, textInput, color, width, onStroke]);

  // ── Undo ────────────────────────────────────────────────────────────────────
  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack(s => s.slice(0, -1));
    strokesRef.current = prev;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    redrawAll(ctx, canvas, prev);
  }, [undoStack]);

  // ── Clear ───────────────────────────────────────────────────────────────────
  const handleClear = useCallback(() => {
    setUndoStack(prev => [...prev, [...strokesRef.current]].slice(-30));
    strokesRef.current = [];
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    lastActivityRef.current = Date.now();
    onClear?.();
  }, [onClear]);

  // ─── Render ──────────────────────────────────────────────────────────────────
  const hintSeverityStyle = {
    info:    { border: '#6366f1', bg: 'rgba(99,102,241,0.12)', icon: '💡' },
    warning: { border: '#f59e0b', bg: 'rgba(245,158,11,0.12)', icon: '⚠️' },
    success: { border: '#10b981', bg: 'rgba(16,185,129,0.12)', icon: '✓' },
  };

  return (
    <div className="flex flex-col h-full" style={{ fontFamily: 'var(--font-body)' }}>

      {/* ── Toolbar ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-3 py-2 flex-wrap"
        style={{ background: '#111118', borderBottom: '1px solid #1e1e2e' }}>

        {/* Tools */}
        <div className="flex gap-1">
          {TOOLS.map(tool => (
            <button key={tool.key}
              title={tool.label}
              onClick={() => setActiveTool(tool.key)}
              className="w-8 h-8 rounded flex items-center justify-center text-sm transition-all"
              style={{
                background: activeTool === tool.key ? 'rgba(99,102,241,0.25)' : 'transparent',
                border: `1px solid ${activeTool === tool.key ? '#6366f1' : '#1e1e2e'}`,
                color: activeTool === tool.key ? '#818cf8' : '#64748b',
              }}>
              {tool.icon}
            </button>
          ))}
        </div>

        <div className="w-px h-6 mx-1" style={{ background: '#1e1e2e' }} />

        {/* Colors */}
        <div className="flex gap-1">
          {COLORS.map(c => (
            <button key={c}
              onClick={() => setColor(c)}
              className="w-5 h-5 rounded-full transition-all"
              style={{
                background: c,
                outline: color === c ? `2px solid #fff` : '2px solid transparent',
                outlineOffset: '1px',
              }} />
          ))}
        </div>

        <div className="w-px h-6 mx-1" style={{ background: '#1e1e2e' }} />

        {/* Widths */}
        <div className="flex items-center gap-1">
          {WIDTHS.map(w => (
            <button key={w}
              onClick={() => setWidth(w)}
              className="w-7 h-7 rounded flex items-center justify-center transition-all"
              style={{
                background: width === w ? 'rgba(99,102,241,0.15)' : 'transparent',
                border: `1px solid ${width === w ? '#6366f1' : 'transparent'}`,
              }}>
              <div className="rounded-full" style={{ width: w + 2, height: w + 2, background: '#94a3b8' }} />
            </button>
          ))}
        </div>

        <div className="flex-1" />

        {/* Stats pill */}
        {stats && (
          <div className="flex gap-3 text-xs px-3 py-1 rounded-lg"
            style={{ background: '#0d0d14', border: '1px solid #1e1e2e', fontFamily: 'var(--font-mono)' }}>
            <span style={{ color: '#64748b' }}>
              ✏ <span style={{ color: '#e2e8f0' }}>{stats.stroke_count}</span>
            </span>
            <span style={{ color: '#64748b' }}>
              ⌫ <span style={{ color: stats.erase_count >= 3 ? '#f59e0b' : '#e2e8f0' }}>{stats.erase_count}</span>
            </span>
            <span style={{ color: '#64748b' }}>
              💡 <span style={{ color: '#e2e8f0' }}>{stats.hint_count}</span>
            </span>
          </div>
        )}

        {/* Pause indicator */}
        {pauseSeconds >= 5 && !readOnly && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded text-xs"
            style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: '#f59e0b', fontFamily: 'var(--font-mono)' }}>
            ⏸ {pauseSeconds}s
          </div>
        )}

        {/* Actions */}
        <button onClick={handleUndo} disabled={undoStack.length === 0}
          className="px-2 py-1 rounded text-xs transition-all disabled:opacity-30"
          style={{ border: '1px solid #1e1e2e', color: '#64748b' }}>
          ↩ Undo
        </button>
        <button onClick={handleClear}
          className="px-2 py-1 rounded text-xs transition-all"
          style={{ border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}>
          Clear
        </button>
        <button onClick={() => setShowReplayPanel(p => !p)}
          className="px-2 py-1 rounded text-xs transition-all"
          style={{ border: '1px solid #1e1e2e', color: '#64748b' }}>
          {showReplayPanel ? '▲ Hide' : '▶ Replay'}
        </button>
      </div>

      {/* ── Canvas area ──────────────────────────────────────────────────────── */}
      <div className="flex flex-1 relative overflow-hidden">

        {/* Main canvas + overlay */}
        <div className="flex-1 relative" style={{ cursor: TOOLS.find(t => t.key === activeTool)?.cursor }}>
          {/* Background grid */}
          <div className="absolute inset-0" style={{
            backgroundImage: 'radial-gradient(circle, #1e1e2e 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }} />

          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{ touchAction: 'none' }}
          />

          {/* Overlay canvas for live preview */}
          <canvas
            ref={overlayRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Text input floating box */}
          {textPos && (
            <div className="absolute flex gap-2" style={{ left: textPos.x, top: textPos.y - 40 }}>
              <input
                autoFocus
                value={textInput}
                onChange={e => setTextInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') commitText(); if (e.key === 'Escape') { setTextPos(null); setTextInput(''); } }}
                placeholder="Type text..."
                className="px-2 py-1 rounded text-sm outline-none"
                style={{ background: '#111118', border: '1px solid #6366f1', color: '#e2e8f0', width: 180, fontFamily: 'var(--font-mono)' }}
              />
              <button onClick={commitText} className="px-2 py-1 rounded text-xs text-white" style={{ background: '#6366f1' }}>Add</button>
            </div>
          )}

          {/* AI Hint overlay */}
          {activeHint && (
            <div className="absolute bottom-4 left-4 right-4 animate-slide-up max-w-lg"
              style={{
                background: hintSeverityStyle[activeHint.severity].bg,
                border: `1px solid ${hintSeverityStyle[activeHint.severity].border}`,
                borderRadius: '12px',
                padding: '14px 16px',
              }}>
              <div className="flex items-start gap-3">
                <span className="text-xl flex-shrink-0">{hintSeverityStyle[activeHint.severity].icon}</span>
                <div className="flex-1">
                  <div className="text-xs font-mono mb-1" style={{ color: hintSeverityStyle[activeHint.severity].border }}>
                    AI HINT — {activeHint.trigger?.replace(/_/g, ' ').toUpperCase()}
                    {activeHint.pause_seconds && ` (${activeHint.pause_seconds}s pause)`}
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: '#e2e8f0' }}>{activeHint.hint}</p>
                </div>
                <button onClick={() => setActiveHint(null)} className="text-xs opacity-50 hover:opacity-100 flex-shrink-0" style={{ color: '#94a3b8' }}>✕</button>
              </div>
            </div>
          )}
        </div>

        {/* ── Hint History sidebar ─────────────────────────────────────────── */}
        {showReplayPanel && (
          <div className="w-64 flex flex-col border-l overflow-hidden"
            style={{ background: '#0d0d14', borderColor: '#1e1e2e' }}>
            <div className="px-4 py-3 border-b" style={{ borderColor: '#1e1e2e' }}>
              <div className="text-xs font-mono uppercase tracking-widest" style={{ color: '#64748b' }}>
                Session Log
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {hintHistory.length === 0 ? (
                <p className="text-xs text-center py-6" style={{ color: '#475569' }}>
                  No hints yet.<br />Keep drawing!
                </p>
              ) : (
                hintHistory.map((h, i) => (
                  <div key={i} className="p-2 rounded-lg text-xs"
                    style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
                    <div className="font-mono mb-1" style={{ color: '#475569' }}>
                      {hintSeverityStyle[h.severity].icon} {h.trigger?.replace(/_/g, ' ')}
                    </div>
                    <p style={{ color: '#94a3b8', lineHeight: 1.5 }}>{h.hint}</p>
                  </div>
                ))
              )}
            </div>

            {/* Stats summary */}
            {stats && (
              <div className="border-t p-3 space-y-2" style={{ borderColor: '#1e1e2e' }}>
                <div className="text-xs font-mono" style={{ color: '#64748b' }}>STATS</div>
                {[
                  { label: 'Strokes', val: stats.stroke_count, color: '#6366f1' },
                  { label: 'Erases', val: stats.erase_count, color: stats.erase_count >= 3 ? '#f59e0b' : '#64748b' },
                  { label: 'Pauses', val: stats.pause_count, color: '#64748b' },
                  { label: 'Hints', val: stats.hint_count, color: '#10b981' },
                ].map(s => (
                  <div key={s.label} className="flex justify-between text-xs">
                    <span style={{ color: '#475569' }}>{s.label}</span>
                    <span className="font-mono font-bold" style={{ color: s.color }}>{s.val}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
