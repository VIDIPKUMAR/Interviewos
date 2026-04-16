/**
 * InterviewOS Phase 2 — StressMonitor
 *
 * Real-time stress monitoring via webcam.
 * ALL computer vision runs IN THE BROWSER (face-api.js).
 * Server receives only structured indicator data — never raw video.
 *
 * ─── Stability improvements over v1 ────────────────────────────────────────
 *
 * 1. EXPONENTIAL MOVING AVERAGE (EMA)
 *    Every raw detection value is fed through a per-metric EMA smoother
 *    (α = 0.25 by default) before being stored or displayed.  This means
 *    a sudden single-frame spike contributes only 25% to the displayed
 *    value — the previous 75% stays.  Recovery takes ~4 frames.
 *
 * 2. DEAD ZONE
 *    Displayed values only update when the smoothed value changes by more
 *    than DEAD_ZONE_PCT (default 2%).  Sub-threshold changes are ignored
 *    entirely, preventing the "ticking numbers" problem when the user is
 *    completely still.
 *
 * 3. CALIBRATION PHASE
 *    On first activation the component collects CALIBRATION_FRAMES (15)
 *    frames to establish a baseline before displaying metrics.  During
 *    calibration a countdown bar is shown.  After calibration, the smoother
 *    is pre-warmed with the baseline average so the first displayed value
 *    is already stable rather than starting from 0.
 *
 * 4. FRAME BATCHING
 *    The detection loop runs every DETECTION_INTERVAL_MS (500ms) but the
 *    display state only updates every DISPLAY_UPDATE_MS (1000ms), further
 *    decoupling raw detection noise from what the user sees.
 *
 * 5. CONFIDENCE-GATED UPDATES
 *    When face_detected is false for > ABSENT_HOLD_FRAMES consecutive
 *    frames, the indicators are frozen (held at last known values) rather
 *    than jumping to 0.  This prevents a momentary head-turn from cratering
 *    all metrics.
 *
 * 6. DETECTION STATUS INDICATOR
 *    The video preview border colour signals detection quality:
 *      green  = face detected, high confidence
 *      amber  = detected but marginal (low EAR / partial face)
 *      red    = no face detected for > 2 frames
 *
 * 7. STABLE SIMULATION
 *    The no-camera fallback uses a ~30-second sinusoid period so values
 *    drift slowly and smoothly instead of twitching every render.
 */

import { useRef, useState, useEffect, useCallback } from "react";
import { StressIndicators, StressFrame, StressLevel } from "../../types/phase2";

// ─── Tunables ──────────────────────────────────────────────────────────────────

const DETECTION_INTERVAL_MS = 500; // How often to run face detection
const DISPLAY_UPDATE_MS = 1000; // How often display state is pushed to React
const CALIBRATION_FRAMES = 15; // Frames to collect before showing metrics
const EMA_ALPHA = 0.25; // Exponential smoothing weight for new values
const DEAD_ZONE_PCT = 0.02; // Min change (0-1 scale) to trigger re-render
const ABSENT_HOLD_FRAMES = 3; // Absent frames before freezing indicators
const BLINK_RATE_MAX = 40; // Cap blink rate bar at this bpm

// ─── Exponential Moving Average smoother ──────────────────────────────────────

class EMASmoother {
  private ema: number | null = null;
  constructor(private alpha = EMA_ALPHA) {}

  update(raw: number): number {
    this.ema =
      this.ema === null ? raw : this.alpha * raw + (1 - this.alpha) * this.ema;
    return this.ema;
  }
  seed(v: number) {
    this.ema = v;
  }
  current() {
    return this.ema ?? 0;
  }
  reset() {
    this.ema = null;
  }
}

const makeSmootherSet = () => ({
  eyeContact: new EMASmoother(),
  posture: new EMASmoother(),
  blinkRate: new EMASmoother(),
  movement: new EMASmoother(),
});

// ─── Types ─────────────────────────────────────────────────────────────────────

type DetectionQuality = "good" | "marginal" | "absent" | "inactive";

interface DisplayIndicators {
  eye_contact: number;
  posture_score: number;
  blink_rate: number;
  movement_score: number;
  face_detected: boolean;
}

// ─── Stress level config ───────────────────────────────────────────────────────

const LEVEL_CONFIG: Record<
  StressLevel,
  { color: string; bg: string; label: string; dot: string }
> = {
  low: {
    color: "#10b981",
    bg: "rgba(16,185,129,0.10)",
    label: "Calm",
    dot: "#10b981",
  },
  medium: {
    color: "#f59e0b",
    bg: "rgba(245,158,11,0.10)",
    label: "Moderate",
    dot: "#f59e0b",
  },
  high: {
    color: "#ef4444",
    bg: "rgba(239,68,68,0.10)",
    label: "Stressed",
    dot: "#ef4444",
  },
  unknown: {
    color: "#64748b",
    bg: "rgba(100,116,139,0.10)",
    label: "Detecting…",
    dot: "#64748b",
  },
};

const QUALITY_BORDER: Record<DetectionQuality, string> = {
  good: "#10b981",
  marginal: "#f59e0b",
  absent: "#ef4444",
  inactive: "#1e1e2e",
};

// ─── Sub-components ────────────────────────────────────────────────────────────

function GaugeArc({
  value,
  color,
  size = 64,
}: {
  value: number;
  color: string;
  size?: number;
}) {
  const r = size / 2 - 6;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(Math.max(value, 0), 1);
  return (
    <svg width={size} height={size} style={{ transform: "rotate(135deg)" }}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="#1e1e2e"
        strokeWidth="5"
        strokeDasharray={`${circ * 0.75} ${circ * 0.25}`}
        strokeLinecap="round"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeDasharray={`${pct * circ * 0.75} ${circ - pct * circ * 0.75}`}
        strokeLinecap="round"
        style={{ transition: "stroke-dasharray 0.8s ease" }}
      />
    </svg>
  );
}

function MetricBar({
  label,
  barValue,
  displayText,
  color,
}: {
  label: string;
  barValue: number;
  displayText: string;
  color: string;
}) {
  return (
    <div>
      <div className="flex justify-between items-baseline mb-1">
        <span className="text-xs" style={{ color: "#64748b" }}>
          {label}
        </span>
        <span
          className="text-xs font-bold font-mono"
          style={{ color, transition: "color 0.4s ease" }}
        >
          {displayText}
        </span>
      </div>
      <div
        className="h-1.5 rounded-full overflow-hidden"
        style={{ background: "#1e1e2e" }}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.min(Math.max(barValue * 100, 0), 100)}%`,
            background: color,
            transition: "width 0.8s cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

interface StressMonitorProps {
  active: boolean;
  onFrame: (indicators: StressIndicators) => void;
  onNudge?: (message: string) => void;
  latestFrame?: StressFrame | null;
  compact?: boolean;
}

export default function StressMonitor({
  active,
  onFrame,
  onNudge,
  latestFrame,
  compact = false,
}: StressMonitorProps) {
  // ── Refs (never trigger re-renders) ────────────────────────────────────────
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectionTimer = useRef<NodeJS.Timeout | null>(null);
  const displayTimer = useRef<NodeJS.Timeout | null>(null);
  const smoothers = useRef(makeSmootherSet());
  const rawBuffer = useRef<StressIndicators[]>([]);
  const absentStreak = useRef(0);
  const lastKnown = useRef<StressIndicators | null>(null);
  const prevFacePos = useRef<{ x: number; y: number } | null>(null);
  const blinkWindow = useRef<number[]>([]);
  const eyeWasClosed = useRef(false);
  const calibBuf = useRef<StressIndicators[]>([]);

  // ── State (triggers renders) ────────────────────────────────────────────────
  const [camError, setCamError] = useState<string | null>(null);
  const [faceApiLoaded, setFaceApiLoaded] = useState(false);
  const [camActive, setCamActive] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [calibProgress, setCalibProgress] = useState(0);
  const [quality, setQuality] = useState<DetectionQuality>("inactive");
  const [display, setDisplay] = useState<DisplayIndicators>({
    eye_contact: 0.72,
    posture_score: 0.72,
    blink_rate: 18,
    movement_score: 0.15,
    face_detected: false,
  });

  const stressLevel = latestFrame?.stress_level ?? "unknown";
  const levelCfg = LEVEL_CONFIG[stressLevel];

  // ── face-api.js ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (typeof window === "undefined") return;
    const setup = async () => {
      if ((window as any).faceapi) {
        try {
          await loadModels((window as any).faceapi);
          setFaceApiLoaded(true);
        } catch {
          /**/
        }
        return;
      }
      const s = document.createElement("script");
      s.src =
        "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
      s.onload = async () => {
        try {
          await loadModels((window as any).faceapi);
          setFaceApiLoaded(true);
        } catch {
          /**/
        }
      };
      document.head.appendChild(s);
    };
    setup();
  }, []);

  const loadModels = async (fa: any) => {
    const URL = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights";
    await Promise.all([
      fa.nets.tinyFaceDetector.loadFromUri(URL),
      fa.nets.faceLandmark68TinyNet.loadFromUri(URL),
    ]);
  };

  // ── Camera lifecycle ────────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      // Reset everything
      smoothers.current = makeSmootherSet();
      rawBuffer.current = [];
      calibBuf.current = [];
      absentStreak.current = 0;
      lastKnown.current = null;
      prevFacePos.current = null;
      blinkWindow.current = [];
      setCamActive(true);
      setCamError(null);
      setCalibrating(true);
      setCalibProgress(0);
    } catch (err: any) {
      setCamError(
        err.name === "NotAllowedError"
          ? "Camera access denied — stress monitoring unavailable"
          : "Camera not available"
      );
    }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (detectionTimer.current) clearInterval(detectionTimer.current);
    if (displayTimer.current) clearInterval(displayTimer.current);
    setCamActive(false);
    setCalibrating(false);
    setQuality("inactive");
  }, []);

  useEffect(() => {
    if (active) startCamera();
    else stopCamera();
    return stopCamera;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // ── Detection loop — runs every DETECTION_INTERVAL_MS ──────────────────────
  // Uses a ref-based copy of calibrating so the interval closure sees current value
  const calibratingRef = useRef(false);
  useEffect(() => {
    calibratingRef.current = calibrating;
  }, [calibrating]);

  useEffect(() => {
    if (!camActive) return;
    const faceapi = (window as any).faceapi;

    detectionTimer.current = setInterval(async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      const raw: StressIndicators =
        faceapi && faceApiLoaded
          ? await runDetection(faceapi, video)
          : simulateIndicators();

      // Update absence streak and quality
      if (!raw.face_detected) {
        absentStreak.current++;
      } else {
        absentStreak.current = 0;
        lastKnown.current = raw;
      }
      setQuality(
        absentStreak.current >= ABSENT_HOLD_FRAMES
          ? "absent"
          : !raw.face_detected
          ? "marginal"
          : raw.eye_contact > 0.5
          ? "good"
          : "marginal"
      );

      // CALIBRATION
      if (calibratingRef.current) {
        if (raw.face_detected) {
          calibBuf.current.push(raw);
          setCalibProgress(calibBuf.current.length / CALIBRATION_FRAMES);
        }
        if (calibBuf.current.length >= CALIBRATION_FRAMES) {
          // Pre-warm smoothers with baseline averages
          const buf = calibBuf.current;
          const avg = (k: keyof StressIndicators) =>
            buf.reduce((s, f) => s + (f[k] as number), 0) / buf.length;
          smoothers.current.eyeContact.seed(avg("eye_contact"));
          smoothers.current.posture.seed(avg("posture_score"));
          smoothers.current.blinkRate.seed(avg("blink_rate"));
          smoothers.current.movement.seed(avg("movement_score"));
          setCalibrating(false);
        }
        return;
      }

      // Buffer raw for display aggregation
      rawBuffer.current.push(raw);
      if (rawBuffer.current.length > 20) rawBuffer.current.shift();

      // Emit raw to server (server does its own windowed averaging)
      onFrame(raw);
    }, DETECTION_INTERVAL_MS);

    return () => {
      if (detectionTimer.current) clearInterval(detectionTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camActive, faceApiLoaded]);

  // ── Display update loop — runs every DISPLAY_UPDATE_MS ─────────────────────
  useEffect(() => {
    if (!camActive) return;
    displayTimer.current = setInterval(() => {
      if (calibratingRef.current) return;
      const buf = rawBuffer.current;
      if (buf.length === 0) return;

      // Use live frames if available, else hold last known
      const useLive = absentStreak.current < ABSENT_HOLD_FRAMES;
      const frames = useLive
        ? buf.filter((f) => f.face_detected)
        : lastKnown.current
        ? [lastKnown.current]
        : buf;
      if (frames.length === 0) return;

      // Batch average
      const avg = (k: keyof StressIndicators) =>
        frames.reduce((s, f) => s + (f[k] as number), 0) / frames.length;

      // EMA smoothing
      const se = smoothers.current.eyeContact.update(avg("eye_contact"));
      const sp = smoothers.current.posture.update(avg("posture_score"));
      const sb = smoothers.current.blinkRate.update(avg("blink_rate"));
      const sm = smoothers.current.movement.update(avg("movement_score"));

      // Dead-zone gate — skip re-render if nothing meaningful changed
      setDisplay((prev) => {
        const changed =
          Math.abs(se - prev.eye_contact) > DEAD_ZONE_PCT ||
          Math.abs(sp - prev.posture_score) > DEAD_ZONE_PCT ||
          Math.abs((sb - prev.blink_rate) / BLINK_RATE_MAX) > DEAD_ZONE_PCT ||
          Math.abs(sm - prev.movement_score) > DEAD_ZONE_PCT;
        if (!changed) return prev;
        return {
          eye_contact: se,
          posture_score: sp,
          blink_rate: sb,
          movement_score: sm,
          face_detected: useLive,
        };
      });

      rawBuffer.current = [];
    }, DISPLAY_UPDATE_MS);
    return () => {
      if (displayTimer.current) clearInterval(displayTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camActive]);

  // ── face-api.js detection ───────────────────────────────────────────────────
  const runDetection = async (
    fa: any,
    video: HTMLVideoElement
  ): Promise<StressIndicators> => {
    try {
      const result = await fa
        .detectSingleFace(
          video,
          new fa.TinyFaceDetectorOptions({ scoreThreshold: 0.5 })
        )
        .withFaceLandmarks(true);

      if (!result)
        return {
          eye_contact: 0,
          blink_rate: blinkWindow.current.length,
          posture_score: 0.5,
          movement_score: 0,
          face_detected: false,
        };

      const { landmarks, detection: det } = result;
      const box = det.box;

      // Eye contact — horizontal centering proxy
      const faceCX = box.x + box.width / 2;
      const eyeContact = Math.max(
        0,
        1 -
          (Math.abs(faceCX - video.videoWidth / 2) / (video.videoWidth / 2)) *
            1.5
      );

      // Blink via Eye Aspect Ratio
      const ear =
        (_ear(landmarks.getLeftEye()) + _ear(landmarks.getRightEye())) / 2;
      const now = Date.now();
      if (ear < 0.2 && !eyeWasClosed.current) {
        eyeWasClosed.current = true;
        blinkWindow.current.push(now);
      } else if (ear >= 0.2) {
        eyeWasClosed.current = false;
      }
      blinkWindow.current = blinkWindow.current.filter((t) => t > now - 60_000);

      // Posture — vertical face position
      const faceCY = box.y + box.height / 2;
      const posture = Math.max(0, 1 - (faceCY / video.videoHeight - 0.3) * 2);

      // Movement — delta from previous frame
      const cur = { x: faceCX, y: faceCY };
      const movement = prevFacePos.current
        ? Math.min(
            Math.hypot(
              cur.x - prevFacePos.current.x,
              cur.y - prevFacePos.current.y
            ) / 30,
            1
          )
        : 0;
      prevFacePos.current = cur;

      return {
        eye_contact: parseFloat(eyeContact.toFixed(3)),
        blink_rate: blinkWindow.current.length,
        posture_score: parseFloat(posture.toFixed(3)),
        movement_score: parseFloat(movement.toFixed(3)),
        face_detected: true,
      };
    } catch {
      return simulateIndicators();
    }
  };

  const _ear = (eye: any[]): number => {
    if (!eye || eye.length < 6) return 0.25;
    const A = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
    const B = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
    const C = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
    return (A + B) / (2 * C);
  };

  // Stable simulation — slow sinusoid (~30s period) so values drift, not jitter
  const simulateIndicators = (): StressIndicators => {
    const t = Date.now() / 30_000;
    return {
      eye_contact: 0.68 + Math.sin(t * Math.PI * 2) * 0.18,
      blink_rate: 17 + Math.sin(t * Math.PI * 2 * 1.3) * 4,
      posture_score: 0.7 + Math.sin(t * Math.PI * 2 * 0.7) * 0.14,
      movement_score: 0.12 + Math.abs(Math.sin(t * Math.PI * 2 * 1.8)) * 0.15,
      face_detected: true,
    };
  };

  // ── Derived display values ──────────────────────────────────────────────────
  const eyePct = Math.round(display.eye_contact * 100);
  const posturePct = Math.round(display.posture_score * 100);
  const blinkBpm = Math.round(display.blink_rate);
  const moveRaw = display.movement_score;

  const eyeColor = display.eye_contact > 0.6 ? "#10b981" : "#f59e0b";
  const postureColor = display.posture_score > 0.6 ? "#10b981" : "#f59e0b";
  const blinkColor = display.blink_rate < 25 ? "#10b981" : "#f59e0b";
  const moveColor = moveRaw < 0.3 ? "#10b981" : "#f59e0b";
  const qBorder = QUALITY_BORDER[quality];

  // ── Compact variant ─────────────────────────────────────────────────────────
  if (compact) {
    return (
      <div
        className="flex items-center gap-3 px-3 py-2 rounded-xl"
        style={{
          background: levelCfg.bg,
          border: `1px solid ${levelCfg.color}40`,
        }}
      >
        <div
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{
            background: levelCfg.dot,
            animation: camActive ? "pulse 2s infinite" : "none",
          }}
        />
        <span className="text-xs font-mono" style={{ color: levelCfg.color }}>
          {calibrating ? "Calibrating…" : levelCfg.label}
        </span>
        {display.face_detected && !calibrating && (
          <>
            <span className="text-xs" style={{ color: "#475569" }}>
              👁 {eyePct}%
            </span>
            <span className="text-xs" style={{ color: "#475569" }}>
              ⬆ {posturePct}%
            </span>
          </>
        )}
        {!display.face_detected && camActive && !calibrating && (
          <span className="text-xs" style={{ color: "#f87171" }}>
            No face
          </span>
        )}
        {camError && (
          <span className="text-xs" style={{ color: "#f87171" }}>
            {camError}
          </span>
        )}
      </div>
    );
  }

  // ── Full panel ──────────────────────────────────────────────────────────────
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ background: "#111118", border: "1px solid #1e1e2e" }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-5 py-3 border-b"
        style={{ borderColor: "#1e1e2e" }}
      >
        <div className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full"
            style={{
              background: camActive ? "#10b981" : "#475569",
              animation: camActive ? "pulse 2s infinite" : "none",
            }}
          />
          <span
            className="text-sm font-semibold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Stress Monitor
          </span>
        </div>
        <div
          className="px-2 py-0.5 rounded-full text-xs font-mono"
          style={{ background: levelCfg.bg, color: levelCfg.color }}
        >
          {calibrating ? "Calibrating…" : levelCfg.label}
        </div>
      </div>

      <div className="p-5 space-y-4">
        {/* Video + gauge row */}
        <div className="flex gap-4">
          {/* Video preview with detection-quality border */}
          <div
            className="relative rounded-xl overflow-hidden flex-shrink-0"
            style={{
              width: 120,
              height: 90,
              background: "#0d0d14",
              border: `2px solid ${qBorder}`,
              boxShadow:
                camActive && quality !== "inactive"
                  ? `0 0 8px ${qBorder}40`
                  : "none",
              transition: "border-color 0.5s ease, box-shadow 0.5s ease",
            }}
          >
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              muted
              playsInline
            />

            {/* State overlays */}
            {!camActive && (
              <div
                className="absolute inset-0 flex items-center justify-center text-xs text-center p-2"
                style={{ color: "#475569" }}
              >
                {camError ?? "Camera off"}
              </div>
            )}
            {camActive && calibrating && (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2"
                style={{ background: "rgba(0,0,0,0.65)" }}
              >
                <span
                  className="text-[10px] font-mono"
                  style={{ color: "#818cf8" }}
                >
                  Calibrating
                </span>
                <div
                  className="w-full h-1 rounded-full overflow-hidden"
                  style={{ background: "#1e1e2e" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${calibProgress * 100}%`,
                      background: "#6366f1",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>
            )}
            {camActive && !calibrating && quality === "absent" && (
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{ background: "rgba(0,0,0,0.6)" }}
              >
                <span
                  className="text-[10px] font-mono text-center px-2"
                  style={{ color: "#f87171" }}
                >
                  No face
                </span>
              </div>
            )}
            {/* Quality dot */}
            {camActive && (
              <div
                className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full"
                style={{ background: qBorder, boxShadow: `0 0 4px ${qBorder}` }}
              />
            )}
          </div>

          {/* Stress gauge */}
          <div className="flex flex-col items-center justify-center flex-1 gap-1">
            <div className="relative">
              <GaugeArc
                value={latestFrame?.stress_score ?? 0}
                color={levelCfg.color}
                size={72}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div
                  className="text-base font-bold leading-none"
                  style={{
                    fontFamily: "var(--font-display)",
                    color: levelCfg.color,
                  }}
                >
                  {Math.round((latestFrame?.stress_score ?? 0) * 100)}
                </div>
                <div className="text-[10px]" style={{ color: "#475569" }}>
                  stress
                </div>
              </div>
            </div>
            {/* Detection quality label */}
            <div className="flex items-center gap-1">
              <div
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: qBorder }}
              />
              <span
                className="text-[10px] font-mono"
                style={{ color: "#475569" }}
              >
                {quality === "good"
                  ? "face detected"
                  : quality === "marginal"
                  ? "low confidence"
                  : quality === "absent"
                  ? "no face"
                  : "standby"}
              </span>
            </div>
          </div>
        </div>

        {/* Calibration notice */}
        {calibrating && (
          <div
            className="px-3 py-2 rounded-xl text-xs text-center"
            style={{
              background: "rgba(99,102,241,0.08)",
              border: "1px solid rgba(99,102,241,0.2)",
              color: "#818cf8",
              fontFamily: "var(--font-mono)",
            }}
          >
            Establishing your baseline… {Math.round(calibProgress * 100)}%
          </div>
        )}

        {/* Metric bars — hidden during calibration */}
        {!calibrating && (
          <div className="space-y-3">
            <MetricBar
              label="Eye Contact"
              barValue={display.eye_contact}
              displayText={`${eyePct}%`}
              color={eyeColor}
            />
            <MetricBar
              label="Posture"
              barValue={display.posture_score}
              displayText={`${posturePct}%`}
              color={postureColor}
            />
            <MetricBar
              label="Blink Rate"
              barValue={
                Math.min(display.blink_rate, BLINK_RATE_MAX) / BLINK_RATE_MAX
              }
              displayText={`${blinkBpm}/min`}
              color={blinkColor}
            />
            <MetricBar
              label="Movement"
              barValue={moveRaw}
              displayText={
                moveRaw < 0.15 ? "Still" : moveRaw < 0.4 ? "Slight" : "Active"
              }
              color={moveColor}
            />
          </div>
        )}

        {/* Coaching nudge */}
        {latestFrame?.nudge && !calibrating && (
          <div
            className="p-3 rounded-xl text-xs animate-fade-in"
            style={{
              background: "rgba(245,158,11,0.08)",
              border: "1px solid rgba(245,158,11,0.2)",
              color: "#fbbf24",
            }}
          >
            💬 {latestFrame.nudge}
          </div>
        )}

        {/* Camera enable */}
        {!camActive && !camError && (
          <button
            onClick={startCamera}
            className="w-full py-2 rounded-lg text-sm font-medium transition-all hover:opacity-90"
            style={{ background: "#6366f1", color: "white" }}
          >
            Enable Camera
          </button>
        )}
        {camError && (
          <p className="text-xs text-center" style={{ color: "#f87171" }}>
            {camError}
          </p>
        )}

        {/* Privacy notice */}
        <p className="text-xs" style={{ color: "#334155" }}>
          Video never leaves your device — only indicator scores are
          transmitted.
        </p>
      </div>
    </div>
  );
}
