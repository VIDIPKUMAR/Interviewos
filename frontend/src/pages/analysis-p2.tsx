/**
 * InterviewOS Phase 2 — Post-Session Analysis Page
 * Route: /analysis-p2
 *
 * Standalone page (not an embedded component). The global Navbar is
 * mounted by _app.tsx, so this page starts at top-[52px].
 *
 * Features:
 *   - Reads ?session=<id> from URL; falls back to rich demo data
 *   - Four tabs: Overview · Whiteboard · Stress · Voice
 *   - SVG score rings, stress sparkline, replay timeline, metric bars
 *   - "Start New Session" CTA links to /interview-p2
 *   - Matches dashboard.tsx / app.tsx dark OS aesthetic exactly
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Zap,
  Paintbrush,
  Mic,
  RotateCcw,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Minus,
  Eye,
  Volume2,
  Brain,
  Clock,
  Eraser,
  Lightbulb,
  Activity,
} from "lucide-react";
import {
  SessionReplay,
  StressSessionSummary,
  VoiceSessionSummary,
  WhiteboardReplayEvent,
  StressTimelinePoint,
} from "../types/phase2";

// ─── API base ──────────────────────────────────────────────────────────────────
const API_V2 = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api/v1"
).replace("/v1", "/v2");

// ─── Demo data (shown when no live session is available) ──────────────────────
const DEMO_REPLAY: SessionReplay = {
  session_id: "demo",
  total_duration_seconds: 312,
  stats: {
    stroke_count: 47,
    erase_count: 5,
    pause_count: 3,
    total_pause_seconds: 34,
    hint_count: 2,
  },
  analysis: {
    confidence_score: 7.4,
    struggle_score: 3.1,
    longest_pause_seconds: 14,
    average_pause_seconds: 11.3,
    iterations: 5,
    hints_received: 2,
    verdict:
      "Some uncertainty — paused at caching layer. Review optimal cache placement.",
  },
  events: [
    ...Array.from({ length: 47 }, (_, i) => ({
      type: "stroke" as const,
      data: {},
      timestamp: i * 6.5,
      relative_time: i * 6.5,
    })),
    {
      type: "pause",
      data: { duration_seconds: 9 },
      timestamp: 62,
      relative_time: 62,
    },
    { type: "erase", data: {}, timestamp: 85, relative_time: 85 },
    {
      type: "hint",
      data: { text: "Think about what sits between the LB and DB." },
      timestamp: 94,
      relative_time: 94,
    },
    {
      type: "pause",
      data: { duration_seconds: 14 },
      timestamp: 180,
      relative_time: 180,
    },
    {
      type: "hint",
      data: { text: "Consider a CDN for static assets." },
      timestamp: 195,
      relative_time: 195,
    },
    { type: "erase", data: {}, timestamp: 240, relative_time: 240 },
    { type: "clear", data: {}, timestamp: 290, relative_time: 290 },
  ],
};

const DEMO_STRESS: StressSessionSummary = {
  aggregate: {
    avg_stress_score: 0.31,
    peak_stress_score: 0.62,
    avg_eye_contact: 71,
    avg_posture_score: 74,
    avg_blink_rate: 19.4,
    nudges_received: 2,
  },
  time_distribution: { low_percent: 58, medium_percent: 34, high_percent: 8 },
  timeline: Array.from({ length: 40 }, (_, i) => ({
    t: i * 8,
    s: 0.2 + Math.sin(i * 0.4) * 0.15 + (i > 20 && i < 26 ? 0.35 : 0),
    l:
      0.2 + Math.sin(i * 0.4) * 0.15 + (i > 20 && i < 26 ? 0.35 : 0) > 0.55
        ? "high"
        : 0.2 + Math.sin(i * 0.4) * 0.15 > 0.35
        ? "medium"
        : "low",
  })) as StressTimelinePoint[],
  stress_rating:
    "Calm & Composed — minor stress spike around the 2-minute mark",
  coaching_points: [
    "Good eye contact maintained throughout — you looked engaged",
    "Calm blink rate (19/min) — you appeared relaxed under pressure",
    "Posture was strong — confident upright position",
    "One brief spike around system complexity discussion — normal",
  ],
};

const DEMO_VOICE: VoiceSessionSummary = {
  summary: {
    avg_confidence_score: 7.8,
    confidence_trend: "improving",
    total_words: 312,
    avg_wpm: 138,
    total_filler_words: 9,
    filler_rate_percent: 2.9,
    duration_seconds: 135,
  },
  voice_score: 7.6,
  coaching_summary: [
    "Strong vocal confidence — you sounded assured throughout",
    "Excellent filler word control (2.9%) — very clean delivery",
    "Good speaking pace (138 WPM) — easy to follow",
    "Confidence improved in the second half — great momentum",
  ],
  full_transcript:
    "So for the URL shortener I would start with a simple hash function, probably MD5 or MurmurHash to generate a 7-character key. The write path hits the API server, we generate the short code, store the mapping in PostgreSQL — or actually Redis for speed given the read-heavy workload. For reads, which are 100x more frequent, we add a CDN layer in front and cache hot URLs. The database schema is straightforward: short_code, original_url, created_at, expiry, click_count...",
};

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Animated SVG score ring */
function ScoreRing({
  score,
  max = 10,
  color,
  label,
  sublabel,
  size = 96,
}: {
  score: number;
  max?: number;
  color: string;
  label: string;
  sublabel?: string;
  size?: number;
}) {
  const strokeW = 6;
  const r = (size - strokeW * 2) / 2;
  const circ = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(score / max, 1)) * circ;
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#1e1e2e"
            strokeWidth={strokeW}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${circ - filled}`}
            style={{
              transition: "stroke-dasharray 1.2s cubic-bezier(0.4,0,0.2,1)",
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="font-bold leading-none"
            style={{
              fontFamily: "var(--font-display)",
              fontSize: size * 0.21,
              color,
            }}
          >
            {score.toFixed(1)}
          </span>
          <span
            className="text-[10px] leading-none mt-0.5"
            style={{ color: "#475569" }}
          >
            /{max}
          </span>
        </div>
      </div>
      <span
        className="text-xs font-semibold"
        style={{ color: "var(--os-text)", fontFamily: "var(--font-display)" }}
      >
        {label}
      </span>
      {sublabel && (
        <span
          className="text-[10px] text-center leading-tight"
          style={{ color: "#475569", maxWidth: size }}
        >
          {sublabel}
        </span>
      )}
    </div>
  );
}

/** Horizontal metric bar */
function MetricBar({
  label,
  value,
  max = 100,
  unit = "%",
  color,
  showValue = true,
}: {
  label: string;
  value: number;
  max?: number;
  unit?: string;
  color: string;
  showValue?: boolean;
}) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs" style={{ color: "#64748b" }}>
          {label}
        </span>
        {showValue && (
          <span className="text-xs font-mono font-bold" style={{ color }}>
            {value}
            {unit}
          </span>
        )}
      </div>
      <div
        className="h-2 rounded-full overflow-hidden"
        style={{ background: "#1e1e2e" }}
      >
        <div
          className="h-full rounded-full transition-all duration-1000"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${color}90, ${color})`,
          }}
        />
      </div>
    </div>
  );
}

/** Stress level sparkline (SVG) */
function StressSparkline({ timeline }: { timeline: StressTimelinePoint[] }) {
  if (!timeline?.length) {
    return (
      <div
        className="h-16 flex items-center justify-center text-xs rounded-xl"
        style={{ color: "#475569", background: "#0d0d14" }}
      >
        No stress data recorded
      </div>
    );
  }

  const W = 560;
  const H = 72;
  const pad = 6;
  const maxT = timeline[timeline.length - 1].t - timeline[0].t || 1;

  const pts = timeline.map((p) => ({
    x: pad + ((p.t - timeline[0].t) / maxT) * (W - pad * 2),
    y: pad + (1 - p.s) * (H - pad * 2),
    level: p.l,
  }));

  const pathD = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const areaD = `${pathD} L${pts[pts.length - 1].x},${H} L${pts[0].x},${H} Z`;

  const levelColor: Record<string, string> = {
    low: "#10b981",
    medium: "#f59e0b",
    high: "#ef4444",
    unknown: "#475569",
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      preserveAspectRatio="none"
      style={{ height: 72 }}
    >
      <defs>
        <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaD} fill="url(#sg)" />
      <path
        d={pathD}
        fill="none"
        stroke="#6366f1"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts
        .filter((_, i) => i % Math.ceil(pts.length / 20) === 0)
        .map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="3"
            fill={levelColor[p.level] || "#6366f1"}
            stroke="#0a0a0f"
            strokeWidth="1.5"
          />
        ))}
    </svg>
  );
}

/** Whiteboard replay event timeline */
function ReplayTimeline({
  events,
  durationSeconds,
}: {
  events: WhiteboardReplayEvent[];
  durationSeconds: number;
}) {
  const cfg: Record<
    string,
    { color: string; label: string; icon: React.ElementType }
  > = {
    stroke: { color: "#6366f1", label: "Stroke", icon: Paintbrush },
    erase: { color: "#f59e0b", label: "Erase", icon: Eraser },
    pause: { color: "#64748b", label: "Pause", icon: Clock },
    hint: { color: "#10b981", label: "AI Hint", icon: Lightbulb },
    clear: { color: "#ef4444", label: "Clear", icon: RotateCcw },
  };

  // Only show non-stroke events on the main track; strokes get density bars
  const significant = events.filter((e) => e.type !== "stroke");
  // Stroke density buckets (20 segments)
  const BUCKETS = 20;
  const bucketStrokeCounts = Array(BUCKETS).fill(0);
  events
    .filter((e) => e.type === "stroke")
    .forEach((e) => {
      const idx = Math.min(
        Math.floor((e.relative_time / Math.max(durationSeconds, 1)) * BUCKETS),
        BUCKETS - 1
      );
      bucketStrokeCounts[idx]++;
    });
  const maxBucket = Math.max(...bucketStrokeCounts, 1);

  return (
    <div className="space-y-3">
      {/* Stroke density bars */}
      <div>
        <div
          className="text-[10px] font-mono mb-1.5 uppercase tracking-widest"
          style={{ color: "#334155" }}
        >
          Drawing activity
        </div>
        <div className="flex items-end gap-0.5" style={{ height: 32 }}>
          {bucketStrokeCounts.map((count, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-sm transition-all duration-700"
              style={{
                height: `${Math.max(4, (count / maxBucket) * 32)}px`,
                background: count > 0 ? "rgba(99,102,241,0.45)" : "#1e1e2e",
              }}
            />
          ))}
        </div>
      </div>

      {/* Event track */}
      <div className="relative" style={{ height: 40 }}>
        {/* Track line */}
        <div
          className="absolute top-1/2 -translate-y-1/2 left-0 right-0 h-px"
          style={{ background: "#1e1e2e" }}
        />
        {/* Start / end markers */}
        <div
          className="absolute top-1/2 -translate-y-1/2 left-0 w-1.5 h-1.5 rounded-full"
          style={{ background: "#334155" }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 right-0 w-1.5 h-1.5 rounded-full"
          style={{ background: "#334155" }}
        />

        {significant.map((ev, i) => {
          const pct = Math.min(
            ((ev.relative_time ?? 0) / Math.max(durationSeconds, 1)) * 100,
            98
          );
          const c = cfg[ev.type] ?? cfg.stroke;
          const Icon = c.icon;
          return (
            <div
              key={i}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${pct}%` }}
              title={`${c.label} at ${(ev.relative_time ?? 0).toFixed(0)}s`}
            >
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center"
                style={{
                  background: `${c.color}18`,
                  border: `1.5px solid ${c.color}60`,
                }}
              >
                <Icon size={9} style={{ color: c.color }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Time labels */}
      <div
        className="flex justify-between text-[10px] font-mono"
        style={{ color: "#334155" }}
      >
        <span>0s</span>
        <span>{Math.round(durationSeconds / 2)}s</span>
        <span>{Math.round(durationSeconds)}s</span>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3">
        {Object.entries(cfg).map(([key, c]) => {
          const Icon = c.icon;
          return (
            <div key={key} className="flex items-center gap-1">
              <Icon size={10} style={{ color: c.color }} />
              <span className="text-[10px]" style={{ color: "#475569" }}>
                {c.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Confidence trend indicator */
function TrendBadge({
  trend,
}: {
  trend: VoiceSessionSummary["summary"]["confidence_trend"];
}) {
  const map = {
    improving: { icon: TrendingUp, color: "#10b981", label: "Improving" },
    declining: { icon: TrendingDown, color: "#ef4444", label: "Declining" },
    stable: { icon: Minus, color: "#64748b", label: "Stable" },
    insufficient_data: {
      icon: Minus,
      color: "#475569",
      label: "Insufficient data",
    },
  };
  const { icon: Icon, color, label } = map[trend] ?? map.stable;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono"
      style={{
        background: `${color}15`,
        color,
        border: `1px solid ${color}30`,
      }}
    >
      <Icon size={9} />
      {label}
    </span>
  );
}

/** Section card wrapper */
function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl ${className}`}
      style={{
        background: "var(--os-surface)",
        border: "1px solid var(--os-border)",
      }}
    >
      {children}
    </div>
  );
}

/** Section heading inside a card */
function CardHeading({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="text-[10px] font-bold uppercase tracking-widest mb-4"
      style={{ color: "#475569", fontFamily: "var(--font-mono)" }}
    >
      {children}
    </div>
  );
}

// ─── Tab definitions ──────────────────────────────────────────────────────────
type Tab = "overview" | "whiteboard" | "stress" | "voice";

const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
  { key: "overview", label: "Overview", icon: Activity },
  { key: "whiteboard", label: "Whiteboard", icon: Paintbrush },
  { key: "stress", label: "Stress", icon: Eye },
  { key: "voice", label: "Voice", icon: Mic },
];

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function AnalysisP2Page() {
  const router = useRouter();

  // Session ID comes from ?session=<id> query param; null = show demo
  const sessionId = router.query.session as string | undefined;

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [replay, setReplay] = useState<SessionReplay | null>(null);
  const [stress, setStress] = useState<StressSessionSummary | null>(null);
  const [voice, setVoice] = useState<VoiceSessionSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [transcriptExpanded, setTranscriptExpanded] = useState(false);

  // ── Fetch live data when session param is present ───────────────────────
  useEffect(() => {
    if (!sessionId) {
      // No session param — load demo data immediately
      setReplay(DEMO_REPLAY);
      setStress(DEMO_STRESS);
      setVoice(DEMO_VOICE);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setFetchError(false);

    const load = async () => {
      try {
        const [replayRes, stressRes, voiceRes] = await Promise.allSettled([
          fetch(`${API_V2}/whiteboard/session/${sessionId}/replay`).then((r) =>
            r.json()
          ),
          fetch(`${API_V2}/stress/session/${sessionId}/summary`).then((r) =>
            r.json()
          ),
          fetch(`${API_V2}/voice/session/${sessionId}/summary`).then((r) =>
            r.json()
          ),
        ]);

        if (cancelled) return;

        const gotReplay =
          replayRes.status === "fulfilled" && replayRes.value?.success;
        const gotStress =
          stressRes.status === "fulfilled" && stressRes.value?.success;
        const gotVoice =
          voiceRes.status === "fulfilled" && voiceRes.value?.success;

        // If backend returned nothing useful, fall back to demo rather than blank
        setReplay(gotReplay ? replayRes.value : DEMO_REPLAY);
        setStress(gotStress ? stressRes.value : DEMO_STRESS);
        setVoice(gotVoice ? voiceRes.value : DEMO_VOICE);

        if (!gotReplay && !gotStress && !gotVoice) setFetchError(true);
      } catch {
        if (!cancelled) {
          setReplay(DEMO_REPLAY);
          setStress(DEMO_STRESS);
          setVoice(DEMO_VOICE);
          setFetchError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // ── Composite score ──────────────────────────────────────────────────────
  const wbScore = replay?.analysis
    ? Math.max(0, 10 - replay.analysis.struggle_score)
    : 0;
  const calmScore = stress
    ? Math.max(0, 10 - stress.aggregate.avg_stress_score * 10)
    : 0;
  const voiceScore = voice?.voice_score ?? 0;
  const p2Score = wbScore * 0.4 + calmScore * 0.3 + voiceScore * 0.3;

  const isDemo = !sessionId;

  // ── Loading state ────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div
        className="min-h-screen grid-bg flex flex-col items-center justify-center gap-5"
        style={{ background: "var(--os-bg)" }}
      >
        <div
          className="w-12 h-12 rounded-full border-2 border-t-indigo-500 animate-spin"
          style={{
            borderColor: "rgba(99,102,241,0.2)",
            borderTopColor: "#6366f1",
          }}
        />
        <p
          className="text-sm"
          style={{ color: "#64748b", fontFamily: "var(--font-mono)" }}
        >
          Loading session {sessionId}…
        </p>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div
      className="min-h-screen grid-bg"
      style={{ background: "var(--os-bg)" }}
    >
      {/* ── Page content ─────────────────────────────────────────────────── */}
      <div className="max-w-3xl mx-auto px-4 py-10">
        {/* ── Page header ───────────────────────────────────────────────── */}
        <div className="flex items-start justify-between mb-8 gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div
                className="flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest"
                style={{
                  background: "rgba(99,102,241,0.12)",
                  border: "1px solid rgba(99,102,241,0.25)",
                  color: "#818cf8",
                  fontFamily: "var(--font-mono)",
                }}
              >
                <Zap size={9} />
                Phase 2 Analysis
              </div>
              {isDemo && (
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                  style={{
                    background: "rgba(245,158,11,0.1)",
                    color: "#f59e0b",
                    border: "1px solid rgba(245,158,11,0.25)",
                  }}
                >
                  demo data
                </span>
              )}
              {fetchError && !isDemo && (
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono"
                  style={{
                    background: "rgba(239,68,68,0.1)",
                    color: "#f87171",
                    border: "1px solid rgba(239,68,68,0.25)",
                  }}
                >
                  backend offline — showing demo
                </span>
              )}
            </div>
            <h1
              className="text-3xl font-bold mb-1"
              style={{
                fontFamily: "var(--font-display)",
                color: "var(--os-text)",
              }}
            >
              Session Analysis
            </h1>
            <p style={{ color: "var(--os-muted)", fontSize: "0.875rem" }}>
              Whiteboard · Stress monitoring · Voice analysis
              {sessionId && (
                <span
                  className="ml-2 font-mono"
                  style={{ color: "#334155", fontSize: "0.75rem" }}
                >
                  #{sessionId}
                </span>
              )}
            </p>
          </div>

          {/* P2 score + CTA */}
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div
                className="text-4xl font-extrabold leading-none"
                style={{ fontFamily: "var(--font-display)", color: "#818cf8" }}
              >
                {p2Score.toFixed(1)}
              </div>
              <div
                className="text-xs mt-0.5"
                style={{ color: "#475569", fontFamily: "var(--font-mono)" }}
              >
                phase 2 score
              </div>
            </div>
            <Link
              href="/interview-p2"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90 hover:scale-[1.02] whitespace-nowrap"
              style={{
                background: "linear-gradient(135deg, #6366f1, #818cf8)",
                fontFamily: "var(--font-display)",
                boxShadow: "0 0 20px rgba(99,102,241,0.3)",
              }}
            >
              <Paintbrush size={13} />
              Start New Session
            </Link>
          </div>
        </div>

        {/* ── Tab bar ───────────────────────────────────────────────────── */}
        <div
          className="flex rounded-xl p-1 mb-6"
          style={{
            background: "var(--os-surface)",
            border: "1px solid var(--os-border)",
          }}
        >
          {TABS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all"
                style={{
                  background: active ? "#6366f1" : "transparent",
                  color: active ? "white" : "#64748b",
                  fontFamily: "var(--font-body)",
                }}
              >
                <Icon size={12} />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {/* ════════════════════════════════════════════════════════════════
            OVERVIEW TAB
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === "overview" && (
          <div className="space-y-5 animate-fade-in">
            {/* Three score rings */}
            <Card>
              <div className="p-6">
                <CardHeading>Combined Phase 2 Scores</CardHeading>
                <div className="flex items-end justify-around">
                  <ScoreRing
                    score={wbScore}
                    color="#6366f1"
                    label="Whiteboard"
                    sublabel="Confidence on the board"
                    size={96}
                  />
                  <div className="flex flex-col items-center gap-1 pb-1">
                    <div
                      className="text-5xl font-extrabold"
                      style={{
                        fontFamily: "var(--font-display)",
                        color: "#818cf8",
                      }}
                    >
                      {p2Score.toFixed(1)}
                    </div>
                    <div
                      className="text-xs"
                      style={{
                        color: "#475569",
                        fontFamily: "var(--font-mono)",
                      }}
                    >
                      overall
                    </div>
                    <div
                      className="mt-1 text-[10px] font-mono px-2 py-0.5 rounded-full"
                      style={{
                        background: "rgba(99,102,241,0.12)",
                        color: "#818cf8",
                      }}
                    >
                      P2 composite
                    </div>
                  </div>
                  <ScoreRing
                    score={calmScore}
                    color="#10b981"
                    label="Composure"
                    sublabel="Stress under pressure"
                    size={96}
                  />
                </div>
                <div
                  className="mt-5 pt-5 border-t flex justify-center"
                  style={{ borderColor: "var(--os-border)" }}
                >
                  <ScoreRing
                    score={voiceScore}
                    color="#f59e0b"
                    label="Voice"
                    sublabel="Confidence & clarity"
                    size={80}
                  />
                </div>
              </div>
            </Card>

            {/* Quick stats row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  icon: Paintbrush,
                  label: "Strokes",
                  color: "#6366f1",
                  val: replay?.stats.stroke_count ?? "—",
                  sub: "drawn",
                },
                {
                  icon: Eye,
                  label: "Eye Contact",
                  color: "#10b981",
                  val: stress ? `${stress.aggregate.avg_eye_contact}%` : "—",
                  sub: "avg",
                },
                {
                  icon: Volume2,
                  label: "Pace",
                  color: "#f59e0b",
                  val: voice ? `${voice.summary.avg_wpm}` : "—",
                  sub: "wpm",
                },
                {
                  icon: Brain,
                  label: "Fillers",
                  color:
                    voice && voice.summary.filler_rate_percent < 5
                      ? "#10b981"
                      : "#f59e0b",
                  val: voice ? `${voice.summary.filler_rate_percent}%` : "—",
                  sub: "rate",
                },
              ].map(({ icon: Icon, label, color, val, sub }) => (
                <div
                  key={label}
                  className="p-4 rounded-2xl"
                  style={{
                    background: "var(--os-surface)",
                    border: "1px solid var(--os-border)",
                  }}
                >
                  <div className="flex items-center gap-1.5 mb-2">
                    <Icon size={12} style={{ color: "#475569" }} />
                    <span
                      className="text-[10px] uppercase tracking-widest font-mono"
                      style={{ color: "#475569" }}
                    >
                      {label}
                    </span>
                  </div>
                  <div
                    className="text-2xl font-bold leading-none"
                    style={{ fontFamily: "var(--font-display)", color }}
                  >
                    {val}
                  </div>
                  <div
                    className="text-[10px] mt-0.5"
                    style={{ color: "#334155" }}
                  >
                    {sub}
                  </div>
                </div>
              ))}
            </div>

            {/* Combined coaching */}
            <Card>
              <div className="p-5">
                <CardHeading>Combined Coaching Points</CardHeading>
                <div className="space-y-3">
                  {replay?.analysis && (
                    <div
                      className="flex items-start gap-3 p-3 rounded-xl"
                      style={{
                        background: "rgba(99,102,241,0.06)",
                        border: "1px solid rgba(99,102,241,0.15)",
                      }}
                    >
                      <Paintbrush
                        size={13}
                        className="mt-0.5 flex-shrink-0"
                        style={{ color: "#6366f1" }}
                      />
                      <span
                        className="text-sm leading-relaxed"
                        style={{ color: "#94a3b8" }}
                      >
                        {replay.analysis.verdict}
                      </span>
                    </div>
                  )}
                  {stress?.coaching_points?.map((point, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 rounded-xl"
                      style={{
                        background: "rgba(16,185,129,0.05)",
                        border: "1px solid rgba(16,185,129,0.12)",
                      }}
                    >
                      <Eye
                        size={13}
                        className="mt-0.5 flex-shrink-0"
                        style={{ color: "#10b981" }}
                      />
                      <span
                        className="text-sm leading-relaxed"
                        style={{ color: "#94a3b8" }}
                      >
                        {point}
                      </span>
                    </div>
                  ))}
                  {voice?.coaching_summary?.map((point, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 rounded-xl"
                      style={{
                        background: "rgba(245,158,11,0.05)",
                        border: "1px solid rgba(245,158,11,0.12)",
                      }}
                    >
                      <Mic
                        size={13}
                        className="mt-0.5 flex-shrink-0"
                        style={{ color: "#f59e0b" }}
                      />
                      <span
                        className="text-sm leading-relaxed"
                        style={{ color: "#94a3b8" }}
                      >
                        {point}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Start new session CTA */}
            <div
              className="p-6 rounded-2xl text-center"
              style={{
                background: "rgba(99,102,241,0.05)",
                border: "1px solid rgba(99,102,241,0.2)",
              }}
            >
              <p
                className="font-bold mb-1"
                style={{
                  fontFamily: "var(--font-display)",
                  color: "var(--os-text)",
                }}
              >
                Ready to go again?
              </p>
              <p className="text-sm mb-4" style={{ color: "var(--os-muted)" }}>
                Each session builds your muscle memory for the real thing.
              </p>
              <Link
                href="/interview-p2"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white font-semibold transition-all hover:scale-105"
                style={{
                  background: "linear-gradient(135deg, #6366f1, #818cf8)",
                  fontFamily: "var(--font-display)",
                  boxShadow: "0 0 24px rgba(99,102,241,0.35)",
                }}
              >
                <Paintbrush size={14} />
                Start New Phase 2 Session
                <ChevronRight size={14} />
              </Link>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            WHITEBOARD TAB
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === "whiteboard" && replay && (
          <div className="space-y-5 animate-fade-in">
            {/* Stats grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: "Strokes",
                  icon: Paintbrush,
                  val: replay.stats.stroke_count,
                  color: "#6366f1",
                },
                {
                  label: "Erases",
                  icon: Eraser,
                  val: replay.stats.erase_count,
                  color: replay.stats.erase_count >= 3 ? "#f59e0b" : "#64748b",
                },
                {
                  label: "AI Hints",
                  icon: Lightbulb,
                  val: replay.stats.hint_count,
                  color: "#10b981",
                },
                {
                  label: "Pauses",
                  icon: Clock,
                  val: replay.stats.pause_count,
                  color: "#64748b",
                },
              ].map(({ label, icon: Icon, val, color }) => (
                <div
                  key={label}
                  className="p-4 rounded-2xl text-center"
                  style={{
                    background: "var(--os-surface)",
                    border: "1px solid var(--os-border)",
                  }}
                >
                  <Icon
                    size={14}
                    className="mx-auto mb-2"
                    style={{ color: "#475569" }}
                  />
                  <div
                    className="text-2xl font-bold"
                    style={{ fontFamily: "var(--font-display)", color }}
                  >
                    {val}
                  </div>
                  <div
                    className="text-[10px] mt-0.5 uppercase tracking-widest font-mono"
                    style={{ color: "#475569" }}
                  >
                    {label}
                  </div>
                </div>
              ))}
            </div>

            {/* Event timeline */}
            <Card>
              <div className="p-5">
                <CardHeading>
                  Session Timeline — {Math.round(replay.total_duration_seconds)}
                  s total
                </CardHeading>
                <ReplayTimeline
                  events={replay.events}
                  durationSeconds={replay.total_duration_seconds}
                />
              </div>
            </Card>

            {/* Score ring + analysis details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card>
                <div className="p-5 flex flex-col items-center justify-center gap-3">
                  <ScoreRing
                    score={wbScore}
                    color="#6366f1"
                    label="Board Confidence"
                    size={100}
                  />
                  <p
                    className="text-xs text-center leading-relaxed"
                    style={{ color: "#64748b", maxWidth: 180 }}
                  >
                    {replay.analysis.verdict}
                  </p>
                </div>
              </Card>

              <Card>
                <div className="p-5">
                  <CardHeading>Board Metrics</CardHeading>
                  <div className="space-y-3">
                    {[
                      {
                        label: "Longest pause",
                        val: `${replay.analysis.longest_pause_seconds}s`,
                        hi: replay.analysis.longest_pause_seconds > 15,
                      },
                      {
                        label: "Avg pause",
                        val: `${replay.analysis.average_pause_seconds}s`,
                        hi: false,
                      },
                      {
                        label: "Iterations (erases)",
                        val: String(replay.analysis.iterations),
                        hi: replay.analysis.iterations >= 4,
                      },
                      {
                        label: "Hints received",
                        val: String(replay.analysis.hints_received),
                        hi: false,
                      },
                      {
                        label: "Confidence score",
                        val: `${replay.analysis.confidence_score}/10`,
                        hi: false,
                      },
                    ].map(({ label, val, hi }) => (
                      <div key={label} className="flex justify-between text-sm">
                        <span style={{ color: "#64748b" }}>{label}</span>
                        <span
                          className="font-mono font-semibold"
                          style={{ color: hi ? "#f59e0b" : "var(--os-text)" }}
                        >
                          {val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </div>

            {/* Pause time progress */}
            <Card>
              <div className="p-5">
                <CardHeading>Pause Distribution</CardHeading>
                <MetricBar
                  label="Total pause time"
                  value={Math.round(
                    (replay.stats.total_pause_seconds /
                      replay.total_duration_seconds) *
                      100
                  )}
                  color={
                    replay.stats.total_pause_seconds /
                      replay.total_duration_seconds >
                    0.2
                      ? "#f59e0b"
                      : "#6366f1"
                  }
                  unit="%"
                />
                <p className="text-xs mt-2" style={{ color: "#334155" }}>
                  {replay.stats.total_pause_seconds.toFixed(0)}s paused out of{" "}
                  {replay.total_duration_seconds.toFixed(0)}s total
                </p>
              </div>
            </Card>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            STRESS TAB
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === "stress" && stress && (
          <div className="space-y-5 animate-fade-in">
            {/* Score ring + rating */}
            <Card>
              <div className="p-6">
                <div className="flex items-center gap-6">
                  <ScoreRing
                    score={calmScore}
                    color="#10b981"
                    label="Composure"
                    size={100}
                  />
                  <div className="flex-1">
                    <CardHeading>Overall Rating</CardHeading>
                    <p
                      className="text-base font-semibold mb-2 leading-snug"
                      style={{
                        color: "var(--os-text)",
                        fontFamily: "var(--font-display)",
                      }}
                    >
                      {stress.stress_rating}
                    </p>
                    {/* Time distribution pills */}
                    <div className="flex gap-2 flex-wrap">
                      {[
                        {
                          label: "Calm",
                          pct: stress.time_distribution.low_percent,
                          color: "#10b981",
                        },
                        {
                          label: "Moderate",
                          pct: stress.time_distribution.medium_percent,
                          color: "#f59e0b",
                        },
                        {
                          label: "Stressed",
                          pct: stress.time_distribution.high_percent,
                          color: "#ef4444",
                        },
                      ].map(({ label, pct, color }) => (
                        <span
                          key={label}
                          className="px-2 py-0.5 rounded-full text-xs font-mono"
                          style={{
                            background: `${color}15`,
                            color,
                            border: `1px solid ${color}25`,
                          }}
                        >
                          {label} {pct}%
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Stress over time sparkline */}
            <Card>
              <div className="p-5">
                <CardHeading>Stress Over Time</CardHeading>
                <StressSparkline timeline={stress.timeline} />
                <div
                  className="flex justify-between mt-3 text-[10px]"
                  style={{ color: "#334155" }}
                >
                  {[
                    { label: "Calm", color: "#10b981" },
                    { label: "Moderate", color: "#f59e0b" },
                    { label: "Stressed", color: "#ef4444" },
                  ].map(({ label, color }) => (
                    <div key={label} className="flex items-center gap-1">
                      <div
                        className="w-2 h-2 rounded-full"
                        style={{ background: color }}
                      />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Metric bars */}
            <Card>
              <div className="p-5 space-y-4">
                <CardHeading>Indicator Averages</CardHeading>
                <MetricBar
                  label="Eye contact"
                  value={stress.aggregate.avg_eye_contact}
                  color={
                    stress.aggregate.avg_eye_contact > 60
                      ? "#10b981"
                      : "#f59e0b"
                  }
                />
                <MetricBar
                  label="Posture score"
                  value={stress.aggregate.avg_posture_score}
                  color={
                    stress.aggregate.avg_posture_score > 60
                      ? "#10b981"
                      : "#f59e0b"
                  }
                />
                <MetricBar
                  label="Blink rate (vs 40/min max)"
                  value={stress.aggregate.avg_blink_rate}
                  max={40}
                  unit="/min"
                  color={
                    stress.aggregate.avg_blink_rate < 25 ? "#10b981" : "#f59e0b"
                  }
                />
                <div
                  className="flex justify-between text-sm pt-2 border-t"
                  style={{ borderColor: "var(--os-border)" }}
                >
                  <span style={{ color: "#64748b" }}>Peak stress score</span>
                  <span
                    className="font-mono font-semibold"
                    style={{
                      color:
                        stress.aggregate.peak_stress_score > 0.6
                          ? "#ef4444"
                          : "var(--os-text)",
                    }}
                  >
                    {(stress.aggregate.peak_stress_score * 10).toFixed(1)}/10
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: "#64748b" }}>
                    Coaching nudges received
                  </span>
                  <span
                    className="font-mono font-semibold"
                    style={{ color: "var(--os-text)" }}
                  >
                    {stress.aggregate.nudges_received}
                  </span>
                </div>
              </div>
            </Card>

            {/* Coaching points */}
            <Card>
              <div className="p-5">
                <CardHeading>Coaching Points</CardHeading>
                <div className="space-y-2.5">
                  {stress.coaching_points.map((point, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-sm">
                      <Eye
                        size={13}
                        className="mt-0.5 flex-shrink-0"
                        style={{ color: "#10b981" }}
                      />
                      <span style={{ color: "#94a3b8", lineHeight: 1.6 }}>
                        {point}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            VOICE TAB
        ════════════════════════════════════════════════════════════════ */}
        {activeTab === "voice" && voice && (
          <div className="space-y-5 animate-fade-in">
            {/* Score ring + trend */}
            <Card>
              <div className="p-6">
                <div className="flex items-center gap-6">
                  <ScoreRing
                    score={voiceScore}
                    color="#f59e0b"
                    label="Voice Score"
                    size={100}
                  />
                  <div className="flex-1 space-y-2">
                    <CardHeading>Confidence Trend</CardHeading>
                    <TrendBadge trend={voice.summary.confidence_trend} />
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "#64748b" }}
                    >
                      Confidence score {voice.summary.avg_confidence_score}/10
                      averaged across{" "}
                      {Math.round(voice.summary.duration_seconds)}s of speech.
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            {/* Key metrics grid */}
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  label: "Confidence",
                  icon: Brain,
                  size: "lg",
                  val: `${voice.summary.avg_confidence_score}`,
                  sub: "/10",
                  color:
                    voice.summary.avg_confidence_score >= 7
                      ? "#10b981"
                      : voice.summary.avg_confidence_score >= 5
                      ? "#f59e0b"
                      : "#ef4444",
                },
                {
                  label: "Speaking pace",
                  icon: Activity,
                  size: "lg",
                  val: String(voice.summary.avg_wpm),
                  sub: "wpm",
                  color:
                    voice.summary.avg_wpm >= 110 && voice.summary.avg_wpm <= 165
                      ? "#10b981"
                      : "#f59e0b",
                },
                {
                  label: "Filler rate",
                  icon: Mic,
                  size: "lg",
                  val: `${voice.summary.filler_rate_percent}%`,
                  sub: `${voice.summary.total_filler_words} words`,
                  color:
                    voice.summary.filler_rate_percent < 5
                      ? "#10b981"
                      : voice.summary.filler_rate_percent < 10
                      ? "#f59e0b"
                      : "#ef4444",
                },
              ].map(({ label, icon: Icon, val, sub, color }) => (
                <div
                  key={label}
                  className="p-4 rounded-2xl text-center"
                  style={{
                    background: "var(--os-surface)",
                    border: "1px solid var(--os-border)",
                  }}
                >
                  <Icon
                    size={13}
                    className="mx-auto mb-1.5"
                    style={{ color: "#475569" }}
                  />
                  <div
                    className="text-2xl font-bold leading-none"
                    style={{ fontFamily: "var(--font-display)", color }}
                  >
                    {val}
                  </div>
                  <div
                    className="text-[10px] mt-0.5"
                    style={{ color: "#475569" }}
                  >
                    {sub}
                  </div>
                  <div
                    className="text-[9px] mt-1 uppercase tracking-widest font-mono"
                    style={{ color: "#334155" }}
                  >
                    {label}
                  </div>
                </div>
              ))}
            </div>

            {/* Metric bars */}
            <Card>
              <div className="p-5 space-y-4">
                <CardHeading>Detailed Metrics</CardHeading>
                <MetricBar
                  label="Confidence score"
                  value={voice.summary.avg_confidence_score}
                  max={10}
                  unit="/10"
                  color={
                    voice.summary.avg_confidence_score >= 6
                      ? "#10b981"
                      : "#f59e0b"
                  }
                />
                <MetricBar
                  label="Speaking pace (vs 180 WPM max)"
                  value={voice.summary.avg_wpm}
                  max={180}
                  unit=" WPM"
                  color={
                    voice.summary.avg_wpm >= 110 && voice.summary.avg_wpm <= 165
                      ? "#10b981"
                      : "#f59e0b"
                  }
                />
                <MetricBar
                  label="Filler word rate"
                  value={voice.summary.filler_rate_percent}
                  max={20}
                  unit="%"
                  color={
                    voice.summary.filler_rate_percent < 5
                      ? "#10b981"
                      : voice.summary.filler_rate_percent < 10
                      ? "#f59e0b"
                      : "#ef4444"
                  }
                />
                <div
                  className="flex justify-between text-sm pt-2 border-t"
                  style={{ borderColor: "var(--os-border)" }}
                >
                  <span style={{ color: "#64748b" }}>Total words spoken</span>
                  <span
                    className="font-mono font-semibold"
                    style={{ color: "var(--os-text)" }}
                  >
                    {voice.summary.total_words}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: "#64748b" }}>Recording duration</span>
                  <span
                    className="font-mono font-semibold"
                    style={{ color: "var(--os-text)" }}
                  >
                    {Math.round(voice.summary.duration_seconds)}s
                  </span>
                </div>
              </div>
            </Card>

            {/* Coaching */}
            <Card>
              <div className="p-5">
                <CardHeading>Voice Coaching</CardHeading>
                <div className="space-y-2.5">
                  {voice.coaching_summary.map((point, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-sm">
                      <Mic
                        size={13}
                        className="mt-0.5 flex-shrink-0"
                        style={{ color: "#f59e0b" }}
                      />
                      <span style={{ color: "#94a3b8", lineHeight: 1.6 }}>
                        {point}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Transcript */}
            {voice.full_transcript && (
              <Card>
                <div className="p-5">
                  <div className="flex items-center justify-between mb-4">
                    <CardHeading>Transcript</CardHeading>
                    <button
                      onClick={() => setTranscriptExpanded((p) => !p)}
                      className="text-[10px] font-mono transition-colors hover:text-white"
                      style={{ color: "#475569" }}
                    >
                      {transcriptExpanded ? "▲ collapse" : "▼ expand"}
                    </button>
                  </div>
                  <div
                    className="text-sm leading-relaxed font-mono overflow-hidden transition-all"
                    style={{
                      color: "#64748b",
                      maxHeight: transcriptExpanded ? "none" : "5rem",
                      WebkitMaskImage: transcriptExpanded
                        ? "none"
                        : "linear-gradient(180deg, black 40%, transparent 100%)",
                    }}
                  >
                    {voice.full_transcript}
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* ── Bottom navigation ─────────────────────────────────────────── */}
        <div className="flex gap-3 mt-8">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
            style={{
              border: "1px solid var(--os-border)",
              color: "var(--os-muted)",
              fontFamily: "var(--font-body)",
            }}
          >
            ← Dashboard
          </Link>
          <Link
            href="/interview-p2"
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90 hover:scale-[1.02] ml-auto"
            style={{
              background: "linear-gradient(135deg, #6366f1, #818cf8)",
              fontFamily: "var(--font-display)",
              boxShadow: "0 0 16px rgba(99,102,241,0.25)",
            }}
          >
            <Paintbrush size={13} />
            Start New Session
            <ChevronRight size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
}
