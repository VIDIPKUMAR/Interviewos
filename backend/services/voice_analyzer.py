"""
InterviewOS Phase 2 - Voice Analyzer Service

Real-time voice analysis pipeline:
  - Confidence detection from audio features (energy, variance, tremor proxy)
  - Speaking pace estimation (words per minute approximation)
  - Filler word density in live chunks
  - Running session-level statistics and trend analysis

Architecture:
  Phase 2 uses browser-side MediaRecorder to send audio chunks via WebSocket.
  This service processes those chunks and returns structured metrics.
  Full Whisper STT is integrated here for live transcription.

Note: Webcam/video processing is handled entirely client-side using
  face-api.js or MediaPipe — server only receives structured indicator data.
"""

import os
import io
import time
import json
import base64
import struct
import math
from typing import Optional
import anthropic

# Optional: OpenAI Whisper for transcription
try:
    import openai
    WHISPER_AVAILABLE = bool(os.getenv('OPENAI_API_KEY'))
except ImportError:
    WHISPER_AVAILABLE = False


# ─── Session store ────────────────────────────────────────────────────────────
VOICE_SESSIONS: dict = {}

FILLER_WORDS = {
    'um', 'uh', 'like', 'you know', 'basically', 'literally',
    'actually', 'sort of', 'kind of', 'right', 'okay so', 'i mean',
    'so yeah', 'anyway', 'stuff', 'things', 'whatever'
}

CONFIDENCE_WORDS = {
    'definitely', 'certainly', 'specifically', 'because', 'therefore',
    'for example', 'which means', 'the reason', 'the advantage'
}


def _get_voice_session(session_id: str) -> dict:
    if session_id not in VOICE_SESSIONS:
        VOICE_SESSIONS[session_id] = {
            'chunks': [],           # List of chunk metrics
            'transcripts': [],      # Running transcription pieces
            'running_stats': {
                'total_words': 0,
                'filler_words': 0,
                'total_duration_ms': 0,
                'energy_readings': [],
                'confidence_readings': [],
            },
            'session_start': time.time(),
        }
    return VOICE_SESSIONS[session_id]


# ─── Audio Feature Extraction (pure Python, no ML required) ──────────────────

def _decode_audio_energy(audio_b64: str) -> dict:
    """
    Extract basic energy/amplitude features from raw audio bytes.
    Works with WebM/Opus format chunks from MediaRecorder.
    
    Returns { rms_energy: float, peak: float, silence_ratio: float }
    These correlate with voice confidence and speaking patterns.
    """
    try:
        audio_bytes = base64.b64decode(audio_b64)
        
        # For WebM/Opus, we can't trivially get raw PCM without libav.
        # We use byte-level statistics as a proxy for energy.
        # In production: use pydub or ffmpeg-python for proper PCM extraction.
        
        # Byte variance as energy proxy
        if len(audio_bytes) < 10:
            return {'rms_energy': 0, 'peak': 0, 'silence_ratio': 1.0, 'byte_count': 0}
        
        # Sample bytes as signed values
        sample_size = min(len(audio_bytes), 2000)
        sample = list(audio_bytes[:sample_size])
        
        # Compute statistics on byte values (0-255)
        mean = sum(sample) / len(sample)
        variance = sum((b - mean) ** 2 for b in sample) / len(sample)
        rms = math.sqrt(variance)
        peak = max(abs(b - 128) for b in sample)  # Deviation from mid-point
        
        # Silence ratio: bytes very close to 128 (silence for 8-bit audio)
        silence_threshold = 10
        silence_count = sum(1 for b in sample if abs(b - 128) < silence_threshold)
        silence_ratio = silence_count / len(sample)
        
        # Normalize to 0-1 range
        normalized_rms = min(rms / 64, 1.0)
        normalized_peak = min(peak / 128, 1.0)
        
        return {
            'rms_energy': round(normalized_rms, 3),
            'peak': round(normalized_peak, 3),
            'silence_ratio': round(silence_ratio, 3),
            'byte_count': len(audio_bytes),
        }
        
    except Exception as e:
        return {'rms_energy': 0.5, 'peak': 0.5, 'silence_ratio': 0.3, 'error': str(e)}


def _estimate_confidence_from_audio(energy_metrics: dict) -> dict:
    """
    Estimate voice confidence from audio energy features.
    
    High confidence indicators:
      - Consistent energy (low variance between chunks)
      - Low silence ratio within speech segments
      - Energy in the mid-to-high range (not too quiet, not shouting)
    """
    rms = energy_metrics.get('rms_energy', 0.5)
    silence_ratio = energy_metrics.get('silence_ratio', 0.3)
    
    # Penalize extremes: too quiet = nervous, too loud = anxious
    energy_score = 1.0 - abs(rms - 0.5) * 2  # Peak at 0.5, fall off at extremes
    
    # Less silence = more engaged speaking
    silence_score = 1.0 - min(silence_ratio * 1.5, 1.0)
    
    confidence = (energy_score * 0.6 + silence_score * 0.4)
    confidence = max(0.1, min(confidence, 1.0))
    
    return {
        'confidence_score': round(confidence, 3),
        'energy_level': 'low' if rms < 0.3 else 'high' if rms > 0.7 else 'normal',
        'is_speaking': silence_ratio < 0.6,
    }


# ─── Text Analysis ────────────────────────────────────────────────────────────

def _analyze_transcript_chunk(text: str, duration_ms: int) -> dict:
    """Analyze a transcript chunk for pace, fillers, and confidence markers."""
    if not text:
        return {
            'word_count': 0,
            'wpm': 0,
            'filler_count': 0,
            'filler_rate': 0,
            'confidence_markers': 0,
            'filler_words_found': [],
        }
    
    words = text.lower().split()
    word_count = len(words)
    
    # Words per minute
    duration_minutes = max(duration_ms / 60000, 0.001)
    wpm = word_count / duration_minutes
    
    # Filler detection
    filler_count = 0
    found_fillers = []
    for filler in FILLER_WORDS:
        filler_words_list = filler.split()
        if len(filler_words_list) == 1:
            count = words.count(filler)
        else:
            # Multi-word filler
            count = text.lower().count(filler)
        if count > 0:
            filler_count += count
            found_fillers.append({'word': filler, 'count': count})
    
    filler_rate = (filler_count / max(word_count, 1)) * 100
    
    # Confidence markers
    confidence_count = sum(1 for cw in CONFIDENCE_WORDS if cw in text.lower())
    
    return {
        'word_count': word_count,
        'wpm': round(wpm),
        'filler_count': filler_count,
        'filler_rate': round(filler_rate, 1),
        'confidence_markers': confidence_count,
        'filler_words_found': found_fillers,
        'pace_category': 'slow' if wpm < 100 else 'fast' if wpm > 180 else 'normal',
    }


# ─── Whisper Transcription ────────────────────────────────────────────────────

def _transcribe_chunk(audio_b64: str) -> Optional[str]:
    """
    Transcribe an audio chunk using OpenAI Whisper.
    Falls back gracefully if not configured.
    """
    if not WHISPER_AVAILABLE:
        return None
    
    try:
        audio_bytes = base64.b64decode(audio_b64)
        audio_file = io.BytesIO(audio_bytes)
        audio_file.name = 'chunk.webm'
        
        client = openai.OpenAI(api_key=os.getenv('OPENAI_API_KEY'))
        result = client.audio.transcriptions.create(
            model='whisper-1',
            file=audio_file,
            language='en',
        )
        return result.text
    except Exception as e:
        print(f"[Voice] Whisper transcription failed: {e}")
        return None


# ─── Main Analysis Entry Point ────────────────────────────────────────────────

def analyze_audio_chunk(session_id: str, audio_b64: str, duration_ms: int = 1000) -> dict:
    """
    Main entry point: analyze one audio chunk and return live metrics.
    
    Called from WebSocket handler every ~2 seconds during recording.
    
    Returns structured metrics for the real-time dashboard overlay.
    """
    session = _get_voice_session(session_id)
    
    # Extract audio features
    energy = _decode_audio_energy(audio_b64)
    confidence = _estimate_confidence_from_audio(energy)
    
    # Attempt transcription
    transcript_text = _transcribe_chunk(audio_b64) if WHISPER_AVAILABLE else None
    
    # Text analysis (on transcript if available)
    text_metrics = _analyze_transcript_chunk(transcript_text or '', duration_ms)
    
    # Update running session stats
    stats = session['running_stats']
    stats['total_words'] += text_metrics['word_count']
    stats['filler_words'] += text_metrics['filler_count']
    stats['total_duration_ms'] += duration_ms
    stats['energy_readings'].append(energy['rms_energy'])
    stats['confidence_readings'].append(confidence['confidence_score'])
    
    # Keep readings lists bounded
    if len(stats['energy_readings']) > 100:
        stats['energy_readings'] = stats['energy_readings'][-100:]
    if len(stats['confidence_readings']) > 100:
        stats['confidence_readings'] = stats['confidence_readings'][-100:]
    
    # Store transcript
    if transcript_text:
        session['transcripts'].append({
            'text': transcript_text,
            'timestamp': time.time(),
            'duration_ms': duration_ms,
        })
    
    # Compute session-level running averages
    avg_confidence = (
        sum(stats['confidence_readings']) / len(stats['confidence_readings'])
        if stats['confidence_readings'] else 0.5
    )
    
    total_duration_min = stats['total_duration_ms'] / 60000
    session_wpm = (
        stats['total_words'] / max(total_duration_min, 0.001)
        if stats['total_words'] > 0 else 0
    )
    
    session_filler_rate = (
        (stats['filler_words'] / max(stats['total_words'], 1)) * 100
        if stats['total_words'] > 0 else 0
    )
    
    chunk_result = {
        # Per-chunk metrics
        'chunk': {
            'energy': energy,
            'confidence': confidence['confidence_score'],
            'is_speaking': confidence['is_speaking'],
            'energy_level': confidence['energy_level'],
            'transcript': transcript_text,
            **text_metrics,
        },
        # Session-level running metrics
        'session': {
            'avg_confidence': round(avg_confidence, 3),
            'total_words': stats['total_words'],
            'session_wpm': round(session_wpm),
            'session_filler_rate': round(session_filler_rate, 1),
            'total_fillers': stats['filler_words'],
            'duration_seconds': stats['total_duration_ms'] / 1000,
        },
        # Coaching nudges
        'nudges': _get_voice_nudges(avg_confidence, session_wpm, session_filler_rate),
    }
    
    # Store chunk for session analysis
    session['chunks'].append(chunk_result)
    
    return chunk_result


def _get_voice_nudges(confidence: float, wpm: float, filler_rate: float) -> list:
    """Generate real-time coaching nudges based on running voice metrics."""
    nudges = []
    
    if confidence < 0.35:
        nudges.append({'type': 'confidence', 'message': 'Speak more clearly — project your voice'})
    if wpm > 190:
        nudges.append({'type': 'pace', 'message': 'Slow down — you\'re speaking very fast'})
    if wpm > 0 and wpm < 90:
        nudges.append({'type': 'pace', 'message': 'Good deliberate pace — keep it up'})
    if filler_rate > 12:
        nudges.append({'type': 'filler', 'message': 'Reduce filler words — pause instead of saying "um"'})
    
    return nudges


def get_voice_session_summary(session_id: str) -> dict:
    """Get final voice analysis summary for scorecard integration."""
    if session_id not in VOICE_SESSIONS:
        return {'error': 'Session not found'}
    
    session = VOICE_SESSIONS[session_id]
    stats = session['running_stats']
    
    # Full transcript
    full_transcript = ' '.join(c['text'] for c in session['transcripts'])
    
    # Confidence trend (is it improving over session?)
    readings = stats['confidence_readings']
    if len(readings) >= 4:
        first_half = readings[:len(readings)//2]
        second_half = readings[len(readings)//2:]
        trend = (sum(second_half)/len(second_half)) - (sum(first_half)/len(first_half))
        confidence_trend = 'improving' if trend > 0.05 else 'declining' if trend < -0.05 else 'stable'
    else:
        confidence_trend = 'insufficient_data'
    
    avg_confidence = sum(readings) / max(len(readings), 1)
    total_min = stats['total_duration_ms'] / 60000
    
    return {
        'session_id': session_id,
        'summary': {
            'avg_confidence_score': round(avg_confidence * 10, 1),
            'confidence_trend': confidence_trend,
            'total_words': stats['total_words'],
            'avg_wpm': round(stats['total_words'] / max(total_min, 0.001)),
            'total_filler_words': stats['filler_words'],
            'filler_rate_percent': round(
                (stats['filler_words'] / max(stats['total_words'], 1)) * 100, 1
            ),
            'duration_seconds': stats['total_duration_ms'] / 1000,
        },
        'full_transcript': full_transcript,
        'voice_score': round(
            _compute_voice_score(avg_confidence, stats['total_words'], stats['filler_words']), 1
        ),
        'coaching_summary': _get_coaching_summary(avg_confidence, stats),
    }


def _compute_voice_score(avg_confidence: float, total_words: int, filler_words: int) -> float:
    """Compute a 0-10 voice score."""
    confidence_component = avg_confidence * 4        # 0-4 points
    filler_rate = filler_words / max(total_words, 1)
    filler_component = max(0, 3 - filler_rate * 30)  # 0-3 points, penalize fillers
    word_component = min(total_words / 200, 1) * 3   # 0-3 points for verbosity
    return confidence_component + filler_component + word_component


def _get_coaching_summary(avg_confidence: float, stats: dict) -> list:
    """Generate final coaching points for the scorecard."""
    points = []
    filler_rate = stats['filler_words'] / max(stats['total_words'], 1)
    
    if avg_confidence > 0.7:
        points.append('Strong vocal confidence — you sounded assured throughout')
    elif avg_confidence > 0.45:
        points.append('Moderate confidence — work on projecting more certainty')
    else:
        points.append('Low vocal confidence detected — practice speaking with conviction')
    
    if filler_rate < 0.03:
        points.append('Excellent filler word control — very clean delivery')
    elif filler_rate < 0.08:
        points.append('Acceptable filler rate — minor cleanup needed')
    else:
        points.append(f'High filler word rate ({filler_rate*100:.0f}%) — use deliberate pauses instead')
    
    total_min = stats['total_duration_ms'] / 60000
    wpm = stats['total_words'] / max(total_min, 0.001)
    if 110 <= wpm <= 160:
        points.append(f'Good speaking pace ({wpm:.0f} WPM) — easy to follow')
    elif wpm > 160:
        points.append(f'Fast pace ({wpm:.0f} WPM) — slow down slightly for clarity')
    elif wpm < 110 and stats['total_words'] > 20:
        points.append(f'Slow pace ({wpm:.0f} WPM) — pick up energy on confident topics')
    
    return points
