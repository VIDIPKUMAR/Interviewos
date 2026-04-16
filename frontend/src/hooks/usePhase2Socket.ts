/**
 * InterviewOS Phase 2 - usePhase2Socket Hook
 *
 * Manages the WebSocket connection for all Phase 2 real-time features:
 *   - Whiteboard stroke/erase/pause emission
 *   - Receiving AI hints from the server
 *   - Voice chunk streaming
 *   - Stress frame submission and nudge reception
 *
 * Uses socket.io-client. One socket per page, shared across all Phase 2 components.
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import {
  WhiteboardHint, StressIndicators, LiveVoiceMetrics,
  StressLevel, StressFrame
} from '../types/phase2';

// Dynamically import socket.io-client to avoid SSR issues
let socketInstance: any = null;

async function getSocket(url: string) {
  if (socketInstance?.connected) return socketInstance;
  const { io } = await import('socket.io-client');
  socketInstance = io(url, {
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 5,
  });
  return socketInstance;
}

interface UsePhase2SocketOptions {
  sessionId: string;
  serverUrl?: string;
  onHint?: (hint: WhiteboardHint) => void;
  onStressNudge?: (nudge: { message: string; level: StressLevel; metric: string }) => void;
  onVoiceMetrics?: (metrics: LiveVoiceMetrics) => void;
}

export function usePhase2Socket({
  sessionId,
  serverUrl = 'http://localhost:5000',
  onHint,
  onStressNudge,
  onVoiceMetrics,
}: UsePhase2SocketOptions) {
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<any>(null);
  const chunkIndexRef = useRef(0);

  // Connect and join room
  useEffect(() => {
    if (!sessionId) return;

    let mounted = true;

    getSocket(serverUrl).then((socket) => {
      if (!mounted) return;
      socketRef.current = socket;

      socket.emit('join_session', { session_id: sessionId });

      socket.on('connect', () => { if (mounted) setConnected(true); });
      socket.on('disconnect', () => { if (mounted) setConnected(false); });

      // Whiteboard AI hint
      socket.on('whiteboard_hint', (data: WhiteboardHint) => {
        if (mounted && onHint) onHint(data);
      });

      // Stress nudge
      socket.on('stress_nudge', (data: any) => {
        if (mounted && onStressNudge) onStressNudge(data);
      });

      // Voice metrics (from server-side analysis)
      socket.on('voice_metrics', (data: any) => {
        if (mounted && onVoiceMetrics && data.metrics) onVoiceMetrics(data.metrics);
      });

      if (socket.connected) setConnected(true);
    });

    return () => {
      mounted = false;
      if (socketRef.current) {
        socketRef.current.emit('leave_session', { session_id: sessionId });
        socketRef.current.off('whiteboard_hint');
        socketRef.current.off('stress_nudge');
        socketRef.current.off('voice_metrics');
      }
    };
  }, [sessionId, serverUrl]);

  // ─── Whiteboard Emitters ──────────────────────────────────────────────────

  const emitStroke = useCallback((stroke: any) => {
    socketRef.current?.emit('whiteboard_stroke', {
      session_id: sessionId,
      stroke,
      timestamp: Date.now() / 1000,
    });
  }, [sessionId]);

  const emitErase = useCallback((region: any) => {
    socketRef.current?.emit('whiteboard_erase', {
      session_id: sessionId,
      region,
      timestamp: Date.now() / 1000,
    });
  }, [sessionId]);

  const emitPause = useCallback((durationSeconds: number, context: any = {}) => {
    socketRef.current?.emit('whiteboard_pause', {
      session_id: sessionId,
      duration_seconds: durationSeconds,
      context,
      timestamp: Date.now() / 1000,
    });
  }, [sessionId]);

  const emitClear = useCallback(() => {
    socketRef.current?.emit('whiteboard_clear', { session_id: sessionId });
  }, [sessionId]);

  // ─── Voice Emitters ───────────────────────────────────────────────────────

  const emitVoiceChunk = useCallback((audioB64: string, durationMs: number) => {
    const idx = chunkIndexRef.current++;
    socketRef.current?.emit('voice_chunk', {
      session_id: sessionId,
      audio_b64: audioB64,
      chunk_index: idx,
      duration_ms: durationMs,
    });
  }, [sessionId]);

  // ─── Stress Emitters ──────────────────────────────────────────────────────

  const emitStressFrame = useCallback((indicators: StressIndicators) => {
    socketRef.current?.emit('stress_frame', {
      session_id: sessionId,
      indicators,
      timestamp: Date.now() / 1000,
    });
  }, [sessionId]);

  return {
    connected,
    emitStroke,
    emitErase,
    emitPause,
    emitClear,
    emitVoiceChunk,
    emitStressFrame,
  };
}
