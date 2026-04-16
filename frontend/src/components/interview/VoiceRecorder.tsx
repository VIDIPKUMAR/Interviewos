/**
 * InterviewOS - VoiceRecorder Component
 * Full voice recording UI with waveform visualization and real-time metrics.
 */

import { useEffect, useRef, useState } from 'react';
import { useVoiceRecorder, formatDuration } from '../../hooks/useVoiceRecorder';

interface VoiceRecorderProps {
  onTranscript: (text: string, audioBlob?: Blob) => void;
  onSkip: () => void;
  disabled?: boolean;
}

export default function VoiceRecorder({ onTranscript, onSkip, disabled }: VoiceRecorderProps) {
  const recorder = useVoiceRecorder();
  const [transcript, setTranscript] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [textAnswer, setTextAnswer] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>();

  // Draw waveform bars on canvas
  useEffect(() => {
    if (!recorder.isRecording) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;

    const bars: number[] = Array.from({ length: 40 }, () => Math.random() * 20);

    const animate = () => {
      // Shift bars left and add new bar based on volume
      bars.shift();
      const noise = (Math.random() - 0.5) * 20;
      bars.push(Math.max(4, recorder.volume * 0.8 + noise));

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const barW = canvas.width / bars.length;
      const centerY = canvas.height / 2;

      bars.forEach((h, i) => {
        const x = i * barW;
        const alpha = 0.4 + (i / bars.length) * 0.6;
        ctx.fillStyle = `rgba(99, 102, 241, ${alpha})`;
        ctx.fillRect(x + 1, centerY - h / 2, barW - 2, h);
      });

      animFrameRef.current = requestAnimationFrame(animate);
    };
    animFrameRef.current = requestAnimationFrame(animate);
    return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, [recorder.isRecording, recorder.volume]);

  const handleStopAndProcess = async () => {
    recorder.stopRecording();
    setIsTranscribing(true);

    // Since we don't have Whisper directly in the browser, we simulate transcription.
    // In production: send audioBlob to /api/v1/transcribe endpoint using OpenAI Whisper
    // For now, show text fallback after recording
    setTimeout(() => {
      setIsTranscribing(false);
      setShowTextFallback(true);
    }, 800);
  };

  const handleSubmitText = () => {
    const text = textAnswer.trim() || transcript.trim();
    if (!text) return;
    onTranscript(text, recorder.audioBlob || undefined);
    setTranscript('');
    setTextAnswer('');
    setShowTextFallback(false);
    recorder.reset();
  };

  if (showTextFallback) {
    return (
      <div className="space-y-4 animate-fade-in">
        {/* Audio recorded indicator */}
        {recorder.audioBlob && (
          <div className="flex items-center gap-3 p-3 rounded-lg"
               style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
            <span className="text-green-400">🎙</span>
            <div className="flex-1">
              <span className="text-sm text-green-400 font-medium">Audio recorded ({formatDuration(recorder.duration)})</span>
              {recorder.audioUrl && (
                <audio src={recorder.audioUrl} controls className="mt-1 w-full h-8 opacity-60" />
              )}
            </div>
          </div>
        )}

        {/* Type/confirm your answer */}
        <div>
          <label className="block text-xs font-mono uppercase tracking-widest mb-2" style={{ color: '#64748b' }}>
            Type or confirm your answer (used for AI evaluation)
          </label>
          <textarea
            value={textAnswer}
            onChange={(e) => setTextAnswer(e.target.value)}
            placeholder="Type your answer here for AI analysis..."
            rows={6}
            autoFocus
            className="w-full p-3 rounded-xl text-sm font-mono resize-none outline-none"
            style={{ background: '#0d0d14', border: '1px solid #1e1e2e', color: '#e2e8f0' }}
          />
          <p className="text-xs mt-1" style={{ color: '#475569' }}>
            💡 Whisper transcription coming in Phase 2 — type your answer for full AI evaluation now.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleSubmitText}
            disabled={!textAnswer.trim()}
            className="flex-1 py-3 rounded-lg font-bold text-sm transition-all hover:scale-[1.01] disabled:opacity-40"
            style={{ background: 'linear-gradient(135deg, #6366f1, #818cf8)', color: '#fff' }}
          >
            Submit Answer →
          </button>
          <button
            onClick={() => { setShowTextFallback(false); recorder.reset(); }}
            className="px-4 py-3 rounded-lg text-sm"
            style={{ border: '1px solid #1e1e2e', color: '#64748b' }}
          >
            Re-record
          </button>
          <button
            onClick={onSkip}
            className="px-4 py-3 rounded-lg text-sm"
            style={{ border: '1px solid #1e1e2e', color: '#64748b' }}
          >
            Skip
          </button>
        </div>
      </div>
    );
  }

  // Text-only mode when no mic
  if (recorder.recordingState === 'error' || showTextFallback) {
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-lg text-sm" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171' }}>
          ⚠️ {recorder.error || 'Microphone unavailable'} — using text mode.
        </div>
        <textarea
          value={textAnswer}
          onChange={(e) => setTextAnswer(e.target.value)}
          placeholder="Type your answer here..."
          rows={6}
          className="w-full p-3 rounded-xl text-sm font-mono resize-none outline-none"
          style={{ background: '#0d0d14', border: '1px solid #1e1e2e', color: '#e2e8f0' }}
        />
        <div className="flex gap-3">
          <button
            onClick={() => onTranscript(textAnswer)}
            disabled={!textAnswer.trim()}
            className="flex-1 py-3 rounded-lg font-bold text-sm disabled:opacity-40"
            style={{ background: 'linear-gradient(135deg, #6366f1, #818cf8)', color: '#fff' }}
          >Submit Answer →</button>
          <button onClick={onSkip} className="px-4 py-3 rounded-lg text-sm"
                  style={{ border: '1px solid #1e1e2e', color: '#64748b' }}>Skip</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Permission request */}
      {recorder.recordingState === 'idle' && (
        <div className="text-center py-8 space-y-4">
          <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center text-2xl"
               style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)' }}>
            🎙
          </div>
          <div>
            <p className="font-semibold">Answer with your voice</p>
            <p className="text-sm mt-1" style={{ color: '#64748b' }}>AI will analyze your communication, clarity, and content.</p>
          </div>
          <div className="flex flex-col gap-3 items-center">
            <button
              onClick={async () => { const ok = await recorder.requestPermission(); if (!ok) setShowTextFallback(true); }}
              disabled={disabled}
              className="px-8 py-3 rounded-lg font-bold text-sm transition-all hover:scale-105 disabled:opacity-40"
              style={{ background: 'linear-gradient(135deg, #6366f1, #818cf8)', color: '#fff' }}
            >
              Enable Microphone
            </button>
            <button
              onClick={() => setShowTextFallback(true)}
              className="text-xs underline" style={{ color: '#64748b' }}
            >
              Type instead
            </button>
          </div>
        </div>
      )}

      {/* Ready to record */}
      {recorder.recordingState === 'ready' && (
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center text-2xl"
               style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)' }}>
            ✓
          </div>
          <p className="text-sm" style={{ color: '#10b981' }}>Microphone ready. Click to start recording.</p>
          <button
            onClick={recorder.startRecording}
            className="px-8 py-3 rounded-lg font-bold text-sm transition-all hover:scale-105"
            style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff' }}
          >
            ● Start Recording
          </button>
        </div>
      )}

      {/* Recording state */}
      {recorder.recordingState === 'recording' && (
        <div className="space-y-4">
          {/* Live indicator */}
          <div className="flex items-center justify-between p-3 rounded-lg"
               style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 recording-pulse" />
              <span className="text-sm font-mono text-red-400">REC</span>
            </div>
            <span className="text-sm font-mono" style={{ color: '#e2e8f0' }}>
              {formatDuration(recorder.duration)}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="w-1 rounded-full transition-all duration-75"
                     style={{
                       height: `${Math.max(8, (recorder.volume / 100) * 24 * (0.5 + Math.random() * 0.5))}px`,
                       background: '#6366f1',
                     }} />
              ))}
            </div>
          </div>

          {/* Waveform canvas */}
          <canvas
            ref={canvasRef}
            width={560}
            height={60}
            className="w-full rounded-lg"
            style={{ background: '#0d0d14', border: '1px solid #1e1e2e' }}
          />

          {/* Controls */}
          <div className="flex gap-3">
            <button
              onClick={handleStopAndProcess}
              className="flex-1 py-3 rounded-lg font-bold text-sm transition-all hover:scale-[1.01]"
              style={{ background: '#ef4444', color: '#fff' }}
            >
              ■ Stop & Submit
            </button>
            <button
              onClick={recorder.pauseRecording}
              className="px-4 py-3 rounded-lg text-sm"
              style={{ border: '1px solid #1e1e2e', color: '#94a3b8' }}
            >
              ⏸
            </button>
            <button
              onClick={onSkip}
              className="px-4 py-3 rounded-lg text-sm"
              style={{ border: '1px solid #1e1e2e', color: '#64748b' }}
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Paused */}
      {recorder.recordingState === 'paused' && (
        <div className="flex gap-3">
          <button
            onClick={recorder.resumeRecording}
            className="flex-1 py-3 rounded-lg font-bold text-sm"
            style={{ background: '#6366f1', color: '#fff' }}
          >▶ Resume</button>
          <button
            onClick={handleStopAndProcess}
            className="px-6 py-3 rounded-lg text-sm"
            style={{ background: '#ef4444', color: '#fff' }}
          >■ Stop</button>
        </div>
      )}

      {/* Processing */}
      {isTranscribing && (
        <div className="flex items-center gap-3 p-4 rounded-lg"
             style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)' }}>
          <div className="w-4 h-4 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
          <span className="text-sm" style={{ color: '#818cf8' }}>Processing audio...</span>
        </div>
      )}
    </div>
  );
}
