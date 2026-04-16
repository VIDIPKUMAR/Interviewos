/**
 * InterviewOS Phase 2 - Type Definitions
 * Extends Phase 1 types with whiteboard, stress, and voice analysis types.
 */

// ─── Whiteboard ───────────────────────────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

export interface StrokeEvent {
  points: Point[];
  tool: 'pen' | 'arrow' | 'text' | 'rect' | 'circle' | 'eraser';
  color: string;
  width: number;
  bbox?: { x: number; y: number; w: number; h: number };
  timestamp: number;
}

export interface WhiteboardHint {
  hint: string;
  trigger: 'long_pause' | 'repeated_erase' | 'manual_request';
  severity: 'info' | 'warning' | 'success';
  pause_seconds?: number;
  erase_count?: number;
}

export interface WhiteboardReplayEvent {
  type: 'stroke' | 'erase' | 'clear' | 'pause' | 'hint';
  data: any;
  timestamp: number;
  relative_time: number;
}

export interface WhiteboardStats {
  stroke_count: number;
  erase_count: number;
  pause_count: number;
  total_pause_seconds: number;
  hint_count: number;
}

export interface WhiteboardSessionAnalysis {
  confidence_score: number;
  struggle_score: number;
  longest_pause_seconds: number;
  average_pause_seconds: number;
  iterations: number;
  hints_received: number;
  verdict: string;
}

export interface SessionReplay {
  session_id: string;
  events: WhiteboardReplayEvent[];
  stats: WhiteboardStats;
  analysis: WhiteboardSessionAnalysis;
  total_duration_seconds: number;
}

// ─── Stress Monitoring ────────────────────────────────────────────────────────

export type StressLevel = 'low' | 'medium' | 'high' | 'unknown';

export interface StressIndicators {
  eye_contact: number;     // 0-1
  blink_rate: number;      // blinks per minute
  posture_score: number;   // 0-1
  movement_score: number;  // 0-1, face micro-movement
  face_detected: boolean;
}

export interface StressFrame {
  stress_score: number;
  stress_level: StressLevel;
  indicators: StressIndicators;
  nudge?: string;
  trigger_metric?: string;
}

export interface StressTimelinePoint {
  t: number;   // timestamp
  s: number;   // stress score
  l: StressLevel;
}

export interface StressSessionSummary {
  aggregate: {
    avg_stress_score: number;
    peak_stress_score: number;
    avg_eye_contact: number;      // As percentage
    avg_posture_score: number;
    avg_blink_rate: number;
    nudges_received: number;
  };
  time_distribution: {
    low_percent: number;
    medium_percent: number;
    high_percent: number;
  };
  timeline: StressTimelinePoint[];
  stress_rating: string;
  coaching_points: string[];
}

// ─── Voice Analysis ───────────────────────────────────────────────────────────

export interface VoiceChunkMetrics {
  confidence: number;      // 0-1
  is_speaking: boolean;
  energy_level: 'low' | 'normal' | 'high';
  wpm: number;
  filler_count: number;
  filler_rate: number;
  transcript?: string;
  pace_category: 'slow' | 'normal' | 'fast';
}

export interface VoiceSessionMetrics {
  avg_confidence: number;
  total_words: number;
  session_wpm: number;
  session_filler_rate: number;
  total_fillers: number;
  duration_seconds: number;
}

export interface VoiceNudge {
  type: 'confidence' | 'pace' | 'filler';
  message: string;
}

export interface LiveVoiceMetrics {
  chunk: VoiceChunkMetrics;
  session: VoiceSessionMetrics;
  nudges: VoiceNudge[];
}

export interface VoiceSessionSummary {
  summary: {
    avg_confidence_score: number;
    confidence_trend: 'improving' | 'declining' | 'stable' | 'insufficient_data';
    total_words: number;
    avg_wpm: number;
    total_filler_words: number;
    filler_rate_percent: number;
    duration_seconds: number;
  };
  voice_score: number;
  coaching_summary: string[];
  full_transcript: string;
}

// ─── Phase 2 Session State ────────────────────────────────────────────────────

export interface Phase2SessionState {
  sessionId: string;
  whiteboardActive: boolean;
  stressMonitorActive: boolean;
  voiceAnalysisActive: boolean;
  currentStressLevel: StressLevel;
  liveVoiceMetrics: LiveVoiceMetrics | null;
  whiteboardStats: WhiteboardStats | null;
  hints: WhiteboardHint[];
  stressNudges: Array<{ message: string; timestamp: number }>;
}

// ─── WebSocket Event Map ──────────────────────────────────────────────────────

export interface WSEvents {
  // Outgoing
  whiteboard_stroke: { session_id: string; stroke: StrokeEvent; timestamp: number };
  whiteboard_erase: { session_id: string; region: any; timestamp: number };
  whiteboard_pause: { session_id: string; duration_seconds: number; context: any };
  whiteboard_clear: { session_id: string };
  voice_chunk: { session_id: string; audio_b64: string; chunk_index: number; duration_ms: number };
  stress_frame: { session_id: string; indicators: StressIndicators; timestamp: number };

  // Incoming
  whiteboard_hint: WhiteboardHint;
  voice_metrics: { session_id: string; metrics: LiveVoiceMetrics; chunk_index: number };
  stress_nudge: { message: string; level: StressLevel; metric: string };
  stroke_broadcast: any;
}
