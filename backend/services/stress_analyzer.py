"""
InterviewOS Phase 2 - Stress Analyzer Service

Processes stress indicator data sent from the browser.
The browser runs face detection (face-api.js / MediaPipe) and sends
structured indicator data here — we never process raw webcam frames server-side.

Indicators tracked:
  - Eye contact score (0-1): is candidate looking at camera?
  - Blink rate (blinks/min): elevated = stress
  - Posture score (0-1): estimated from face position in frame
  - Face detected (bool): is candidate present?
  - Movement score (0-1): face micro-movements = fidgeting proxy

Output:
  - Real-time stress level (low / medium / high)
  - Coaching nudges (e.g. "Maintain eye contact")
  - Session stress timeline for post-session review
"""

import time
from typing import Optional
from collections import deque


# ─── Session store ────────────────────────────────────────────────────────────
STRESS_SESSIONS: dict = {}

# Thresholds
STRESS_THRESHOLDS = {
    'eye_contact': {
        'nudge_below': 0.4,          # Nudge if < 40% eye contact sustained
        'nudge_cooldown': 30,        # Seconds between nudges
        'message': 'Maintain eye contact with the camera — it shows confidence',
    },
    'blink_rate': {
        'nudge_above_pm': 30,        # Elevated blink rate (normal ~15-20/min)
        'nudge_cooldown': 45,
        'message': 'Take a breath — try to relax your eyes',
    },
    'posture': {
        'nudge_below': 0.45,
        'nudge_cooldown': 40,
        'message': 'Sit up straight — good posture projects confidence',
    },
    'face_absent': {
        'frames_threshold': 3,       # Missing for N frames = warn
        'message': 'Stay centered in the frame',
    },
}


def _get_stress_session(session_id: str) -> dict:
    if session_id not in STRESS_SESSIONS:
        STRESS_SESSIONS[session_id] = {
            'frames': [],                    # Full frame history
            'timeline': [],                  # Stress level timeline (for chart)
            'running': {
                'eye_contact_readings': deque(maxlen=30),   # Last 30 frames
                'blink_readings': deque(maxlen=30),
                'posture_readings': deque(maxlen=30),
                'movement_readings': deque(maxlen=30),
                'face_absent_streak': 0,
            },
            'nudge_cooldowns': {
                'eye_contact': 0,
                'blink_rate': 0,
                'posture': 0,
                'face_absent': 0,
            },
            'nudge_history': [],
            'session_start': time.time(),
        }
    return STRESS_SESSIONS[session_id]


def _compute_stress_level(
    eye_contact: float,
    blink_rate: float,
    posture: float,
    movement: float,
    face_detected: bool,
) -> tuple[float, str]:
    """
    Compute a composite stress score (0-1) and categorical level.
    
    Weights:
      eye_contact  35% — strongest behavioral signal in interviews
      posture      25% — posture correlates with confidence
      blink_rate   20% — elevated blinking = anxiety
      movement     20% — micro-fidgeting
    """
    if not face_detected:
        return 0.5, 'unknown'
    
    # Invert: higher eye contact = LOWER stress
    eye_stress = max(0, 1 - eye_contact)
    
    # Invert: better posture = LOWER stress
    posture_stress = max(0, 1 - posture)
    
    # Blink rate: normalize. 15-20 bpm = baseline, higher = stress
    # Normalize: 0 at 15 bpm, 1 at 40+ bpm
    blink_stress = min(max((blink_rate - 15) / 25, 0), 1) if blink_rate > 0 else 0
    
    # Movement: higher = more stress
    movement_stress = min(movement, 1.0)
    
    composite = (
        eye_stress     * 0.35 +
        posture_stress * 0.25 +
        blink_stress   * 0.20 +
        movement_stress * 0.20
    )
    
    composite = max(0, min(composite, 1))
    
    if composite < 0.3:
        level = 'low'
    elif composite < 0.55:
        level = 'medium'
    else:
        level = 'high'
    
    return round(composite, 3), level


def process_stress_frame(session_id: str, indicators: dict) -> dict:
    """
    Process one frame of stress indicators from the browser.
    
    indicators: {
        eye_contact: float (0-1),   from gaze estimation
        blink_rate: float (bpm),    from blink detection
        posture_score: float (0-1), from face position/tilt
        movement_score: float (0-1), from frame-to-frame face movement
        face_detected: bool,
    }
    
    Returns: {
        stress_score: float,
        stress_level: str,
        nudge: str|None,
        trigger_metric: str|None,
    }
    """
    session = _get_stress_session(session_id)
    now = time.time()
    
    # Extract indicators (with safe defaults)
    eye_contact   = float(indicators.get('eye_contact', 0.7))
    blink_rate    = float(indicators.get('blink_rate', 18))
    posture       = float(indicators.get('posture_score', 0.7))
    movement      = float(indicators.get('movement_score', 0.2))
    face_detected = bool(indicators.get('face_detected', True))
    
    # Update running windows
    run = session['running']
    run['eye_contact_readings'].append(eye_contact)
    run['blink_readings'].append(blink_rate)
    run['posture_readings'].append(posture)
    run['movement_readings'].append(movement)
    
    if not face_detected:
        run['face_absent_streak'] += 1
    else:
        run['face_absent_streak'] = 0
    
    # Use windowed averages for stability (avoid single-frame noise)
    avg_eye = sum(run['eye_contact_readings']) / len(run['eye_contact_readings'])
    avg_blink = sum(run['blink_readings']) / len(run['blink_readings'])
    avg_posture = sum(run['posture_readings']) / len(run['posture_readings'])
    avg_movement = sum(run['movement_readings']) / len(run['movement_readings'])
    
    # Compute stress
    stress_score, stress_level = _compute_stress_level(
        avg_eye, avg_blink, avg_posture, avg_movement, face_detected
    )
    
    # Store frame
    frame_data = {
        'timestamp': now,
        'relative_time': now - session['session_start'],
        'stress_score': stress_score,
        'stress_level': stress_level,
        'indicators': {
            'eye_contact': round(avg_eye, 3),
            'blink_rate': round(avg_blink, 1),
            'posture': round(avg_posture, 3),
            'movement': round(avg_movement, 3),
        },
    }
    session['frames'].append(frame_data)
    
    # Timeline (downsample — 1 point per 3 seconds)
    if not session['timeline'] or (now - session['timeline'][-1]['t']) >= 3:
        session['timeline'].append({
            't': now,
            's': stress_score,
            'l': stress_level,
        })
    
    # Generate nudge if warranted
    nudge, trigger_metric = _check_nudge(session, avg_eye, avg_blink, avg_posture, run['face_absent_streak'], now)
    
    return {
        'stress_score': stress_score,
        'stress_level': stress_level,
        'indicators': frame_data['indicators'],
        'nudge': nudge,
        'trigger_metric': trigger_metric,
    }


def _check_nudge(
    session: dict,
    eye_contact: float,
    blink_rate: float,
    posture: float,
    face_absent_streak: int,
    now: float,
) -> tuple[Optional[str], Optional[str]]:
    """Check if a coaching nudge should be sent, respecting cooldowns."""
    cooldowns = session['nudge_cooldowns']
    
    # Eye contact
    cfg = STRESS_THRESHOLDS['eye_contact']
    if (eye_contact < cfg['nudge_below'] and
            now - cooldowns['eye_contact'] > cfg['nudge_cooldown']):
        cooldowns['eye_contact'] = now
        session['nudge_history'].append({'time': now, 'type': 'eye_contact', 'msg': cfg['message']})
        return cfg['message'], 'eye_contact'
    
    # Blink rate
    cfg = STRESS_THRESHOLDS['blink_rate']
    if (blink_rate > cfg['nudge_above_pm'] and
            now - cooldowns['blink_rate'] > cfg['nudge_cooldown']):
        cooldowns['blink_rate'] = now
        session['nudge_history'].append({'time': now, 'type': 'blink_rate', 'msg': cfg['message']})
        return cfg['message'], 'blink_rate'
    
    # Posture
    cfg = STRESS_THRESHOLDS['posture']
    if (posture < cfg['nudge_below'] and
            now - cooldowns['posture'] > cfg['nudge_cooldown']):
        cooldowns['posture'] = now
        session['nudge_history'].append({'time': now, 'type': 'posture', 'msg': cfg['message']})
        return cfg['message'], 'posture'
    
    # Face absent
    cfg = STRESS_THRESHOLDS['face_absent']
    if (face_absent_streak >= cfg['frames_threshold'] and
            now - cooldowns['face_absent'] > 20):
        cooldowns['face_absent'] = now
        return cfg['message'], 'face_position'
    
    return None, None


def get_stress_session_summary(session_id: str) -> dict:
    """
    Get final stress analysis for scorecard integration.
    Returns timeline data and aggregate metrics.
    """
    if session_id not in STRESS_SESSIONS:
        return {'error': 'Session not found'}
    
    session = STRESS_SESSIONS[session_id]
    frames = session['frames']
    
    if not frames:
        return {'error': 'No stress data recorded'}
    
    # Aggregate
    scores = [f['stress_score'] for f in frames]
    avg_stress = sum(scores) / len(scores)
    peak_stress = max(scores)
    
    # By-metric averages
    all_eye = [f['indicators']['eye_contact'] for f in frames]
    all_posture = [f['indicators']['posture'] for f in frames]
    all_blink = [f['indicators']['blink_rate'] for f in frames]
    
    avg_eye = sum(all_eye) / len(all_eye)
    avg_posture = sum(all_posture) / len(all_posture)
    avg_blink = sum(all_blink) / len(all_blink)
    
    # Time in each level
    level_counts = {'low': 0, 'medium': 0, 'high': 0, 'unknown': 0}
    for f in frames:
        level_counts[f.get('stress_level', 'unknown')] += 1
    total_frames = len(frames)
    
    # Overall stress rating
    stress_rating = (
        'Calm & Composed' if avg_stress < 0.3
        else 'Moderate Stress' if avg_stress < 0.55
        else 'High Stress — Practice more under pressure'
    )
    
    return {
        'session_id': session_id,
        'aggregate': {
            'avg_stress_score': round(avg_stress, 3),
            'peak_stress_score': round(peak_stress, 3),
            'avg_eye_contact': round(avg_eye * 100, 1),      # As percentage
            'avg_posture_score': round(avg_posture * 100, 1),
            'avg_blink_rate': round(avg_blink, 1),
            'nudges_received': len(session['nudge_history']),
        },
        'time_distribution': {
            'low_percent': round(level_counts['low'] / total_frames * 100),
            'medium_percent': round(level_counts['medium'] / total_frames * 100),
            'high_percent': round(level_counts['high'] / total_frames * 100),
        },
        'timeline': session['timeline'],  # For sparkline chart in UI
        'stress_rating': stress_rating,
        'coaching_points': _stress_coaching_points(avg_eye, avg_posture, avg_blink, avg_stress),
        'total_duration_seconds': frames[-1]['timestamp'] - frames[0]['timestamp'] if frames else 0,
    }


def _stress_coaching_points(eye: float, posture: float, blink: float, stress: float) -> list:
    points = []
    
    if eye > 0.7:
        points.append('Excellent eye contact — you looked engaged and confident')
    elif eye > 0.5:
        points.append('Good eye contact — maintain camera focus during technical answers')
    else:
        points.append('Work on eye contact — look at the camera, not your notes')
    
    if posture > 0.7:
        points.append('Great posture — you looked professional throughout')
    elif posture < 0.5:
        points.append('Improve posture — sit upright, it projects confidence')
    
    if blink < 22:
        points.append(f'Calm blink rate ({blink:.0f}/min) — you appeared relaxed')
    else:
        points.append(f'Elevated blink rate ({blink:.0f}/min) — practice breathing techniques before interviews')
    
    if stress < 0.3:
        points.append('Overall: calm and composed performance')
    elif stress > 0.55:
        points.append('Overall: noticeable stress — more mock interviews will help desensitize pressure')
    
    return points
