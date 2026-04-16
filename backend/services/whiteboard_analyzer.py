"""
InterviewOS Phase 2 - Whiteboard Analyzer Service

The brain behind real-time whiteboard intelligence:
  - Tracks every stroke, pause, and erase event per session
  - Detects struggle signals: long pauses, repeated erasures, backtracking
  - Generates contextual AI hints at the right moment (not too early, not too late)
  - Builds a full replay-ready event log for post-session review

Architecture:
  Sessions are stored in-memory (dict keyed by session_id).
  In production, swap SESSIONS with Redis for multi-process support.
"""

import os
import time
import json
from typing import Optional
import anthropic


# ─── In-memory session store ──────────────────────────────────────────────────
# Each session: { events: [...], strokes: [...], pauses: [...], erases: [...],
#                stats: {stroke_count, erase_count, pause_count, total_pause_s},
#                last_stroke_time: float, hint_cooldown: float }

SESSIONS: dict = {}

# Config
PAUSE_THRESHOLD_SECONDS = 8      # Pause longer than this = possible struggle
ERASE_STRUGGLE_THRESHOLD = 3     # Erase 3+ times in same region = confused
HINT_COOLDOWN_SECONDS = 45       # Don't spam hints — wait between them
MAX_EVENTS_PER_SESSION = 2000    # Cap replay log size


def _get_session(session_id: str) -> dict:
    """Get or create a session store."""
    if session_id not in SESSIONS:
        SESSIONS[session_id] = {
            'events': [],         # Full replay log: {type, data, timestamp}
            'strokes': [],        # Stroke summaries for analysis
            'pauses': [],         # Pause events with duration
            'erases': [],         # Erase events with regions
            'stats': {
                'stroke_count': 0,
                'erase_count': 0,
                'pause_count': 0,
                'total_pause_seconds': 0,
                'hint_count': 0,
            },
            'last_stroke_time': time.time(),
            'last_hint_time': 0,
            'question_context': '',   # Set via /whiteboard/session endpoint
        }
    return SESSIONS[session_id]


def _can_send_hint(session: dict) -> bool:
    """Enforce hint cooldown to avoid overwhelming the candidate."""
    return (time.time() - session['last_hint_time']) > HINT_COOLDOWN_SECONDS


def _record_event(session: dict, event_type: str, data: dict, timestamp: float):
    """Append to the replay log (capped to avoid unbounded growth)."""
    session['events'].append({
        'type': event_type,
        'data': data,
        'timestamp': timestamp,
        'relative_time': timestamp - session.get('session_start', timestamp),
    })
    if len(session['events']) > MAX_EVENTS_PER_SESSION:
        # Drop oldest events but keep the log going
        session['events'] = session['events'][-MAX_EVENTS_PER_SESSION:]


# ─── Stroke Processing ────────────────────────────────────────────────────────

def process_stroke_event(session_id: str, stroke: dict, timestamp: float) -> dict:
    """
    Process a completed stroke from the canvas.
    
    A 'stroke' is: { points: [{x,y},...], tool: 'pen'|'arrow'|'text',
                     color, width, bbox: {x,y,w,h} }
    
    Returns: { hint: str|None, trigger: str|None, severity: str }
    """
    session = _get_session(session_id)
    
    # Track timing
    now = timestamp or time.time()
    session['last_stroke_time'] = now
    if 'session_start' not in session:
        session['session_start'] = now
    
    # Store stroke summary
    stroke_summary = {
        'tool': stroke.get('tool', 'pen'),
        'point_count': len(stroke.get('points', [])),
        'bbox': stroke.get('bbox', {}),
        'timestamp': now,
        'color': stroke.get('color', '#000'),
    }
    session['strokes'].append(stroke_summary)
    session['stats']['stroke_count'] += 1
    
    # Record for replay
    _record_event(session, 'stroke', stroke, now)
    
    return {'hint': None}  # Hints come from pause/erase events, not raw strokes


# ─── Erase Processing ─────────────────────────────────────────────────────────

def process_erase_event(session_id: str, region: Optional[dict], timestamp: float) -> dict:
    """
    Process an erase event. Repeated erasures in the same area = confusion signal.
    
    region: { x, y, width, height } — the erased area on the canvas
    """
    session = _get_session(session_id)
    now = timestamp or time.time()
    
    erase_event = {
        'region': region or {},
        'timestamp': now,
        'stroke_count_at_erase': session['stats']['stroke_count'],
    }
    session['erases'].append(erase_event)
    session['stats']['erase_count'] += 1
    
    _record_event(session, 'erase', erase_event, now)
    
    # Check for struggle: 3+ erases in last 60 seconds
    recent_erases = [
        e for e in session['erases']
        if (now - e['timestamp']) < 60
    ]
    
    if len(recent_erases) >= ERASE_STRUGGLE_THRESHOLD and _can_send_hint(session):
        hint = _generate_erase_hint(session, len(recent_erases))
        if hint:
            session['last_hint_time'] = now
            session['stats']['hint_count'] += 1
            _record_event(session, 'hint', {'trigger': 'repeated_erase', 'text': hint}, now)
            return {
                'hint': hint,
                'trigger': 'repeated_erase',
                'erase_count': len(recent_erases),
                'severity': 'warning',
            }
    
    return {'hint': None}


# ─── Pause Processing ─────────────────────────────────────────────────────────

def process_pause_event(session_id: str, duration_seconds: float, context: dict) -> dict:
    """
    Called when the frontend detects the user hasn't drawn for N seconds.
    
    context: { last_elements: ['database', 'arrow', 'cache'], question_text: str }
    Only generates hints for pauses longer than PAUSE_THRESHOLD_SECONDS.
    """
    session = _get_session(session_id)
    now = time.time()
    
    if duration_seconds < PAUSE_THRESHOLD_SECONDS:
        return {'hint': None}
    
    pause_event = {
        'duration_seconds': duration_seconds,
        'timestamp': now,
        'stroke_count': session['stats']['stroke_count'],
        'context': context,
    }
    session['pauses'].append(pause_event)
    session['stats']['pause_count'] += 1
    session['stats']['total_pause_seconds'] += duration_seconds
    
    _record_event(session, 'pause', pause_event, now)
    
    # Only hint if we can (cooldown + meaningful pause)
    if not _can_send_hint(session):
        return {'hint': None}
    
    # Need at least a few strokes before hinting (don't hint at blank board)
    if session['stats']['stroke_count'] < 3:
        return {'hint': None}
    
    hint = _generate_pause_hint(session, duration_seconds, context)
    
    if hint:
        session['last_hint_time'] = now
        session['stats']['hint_count'] += 1
        _record_event(session, 'hint', {'trigger': 'long_pause', 'text': hint}, now)
        return {
            'hint': hint,
            'trigger': 'long_pause',
            'pause_seconds': duration_seconds,
            'severity': 'info',
        }
    
    return {'hint': None}


# ─── AI Hint Generation ───────────────────────────────────────────────────────

def _generate_pause_hint(session: dict, pause_duration: float, context: dict) -> Optional[str]:
    """Generate a contextual hint after a long pause using Claude AI."""
    
    # Build context from what's been drawn
    stroke_count = session['stats']['stroke_count']
    erase_count = session['stats']['erase_count']
    question_context = session.get('question_context', context.get('question_text', ''))
    last_elements = context.get('last_elements', [])
    
    if not os.getenv('ANTHROPIC_API_KEY'):
        # Fallback hints without AI
        return _fallback_pause_hint(pause_duration, stroke_count, last_elements)
    
    try:
        client = anthropic.Anthropic(api_key=os.getenv('ANTHROPIC_API_KEY'))
        
        prompt = f"""You are an expert technical interviewer watching a candidate work on a whiteboard.

Question being answered: "{question_context or 'System design / algorithm problem'}"

Canvas activity so far:
- Strokes drawn: {stroke_count}
- Erases: {erase_count}
- Recently drawn elements: {', '.join(last_elements) if last_elements else 'unclear'}
- Current pause duration: {pause_duration:.0f} seconds

The candidate has paused for {pause_duration:.0f} seconds. Generate a SHORT, helpful hint (1-2 sentences max) that:
1. Acknowledges where they likely are in their thought process
2. Gives a gentle nudge in the right direction WITHOUT giving the full answer
3. Sounds like a senior engineer giving a peer hint, not a teacher

Be specific to what they've drawn. Don't say "you paused" — just offer a helpful thought.
Reply with ONLY the hint text, no quotes, no preamble."""

        message = client.messages.create(
            model="claude-opus-4-5",
            max_tokens=150,
            messages=[{"role": "user", "content": prompt}]
        )
        return message.content[0].text.strip()
        
    except Exception as e:
        print(f"[Whiteboard] AI hint failed: {e}")
        return _fallback_pause_hint(pause_duration, stroke_count, last_elements)


def _generate_erase_hint(session: dict, erase_count: int) -> Optional[str]:
    """Generate a hint when candidate has erased repeatedly."""
    
    question_context = session.get('question_context', '')
    stroke_count = session['stats']['stroke_count']
    
    if not os.getenv('ANTHROPIC_API_KEY'):
        return _fallback_erase_hint(erase_count)
    
    try:
        client = anthropic.Anthropic(api_key=os.getenv('ANTHROPIC_API_KEY'))
        
        prompt = f"""You are watching a technical interview candidate on a whiteboard.

They have erased {erase_count} times in the last 60 seconds while working on:
"{question_context or 'a system design / algorithm problem'}"

They've drawn {stroke_count} strokes total. The repeated erasing suggests they're iterating on the same concept and may be stuck.

Write a SHORT hint (1-2 sentences) that:
1. Acknowledges the iteration positively ("Good that you're thinking about X...")
2. Suggests a specific direction or approach they might not have considered
3. Doesn't give away the answer

Reply with ONLY the hint text."""

        message = client.messages.create(
            model="claude-opus-4-5",
            max_tokens=120,
            messages=[{"role": "user", "content": prompt}]
        )
        return message.content[0].text.strip()
        
    except Exception as e:
        print(f"[Whiteboard] AI erase hint failed: {e}")
        return _fallback_erase_hint(erase_count)


def _fallback_pause_hint(duration: float, stroke_count: int, elements: list) -> str:
    """Rule-based hints when AI is unavailable."""
    if stroke_count < 5:
        return "Think about the core components first — what are the main building blocks?"
    if 'database' in ' '.join(elements).lower():
        return "Consider how your components communicate — what does the data flow look like?"
    if duration > 20:
        return "Start with the happy path, then address edge cases. What happens in the simplest scenario?"
    return "Consider the trade-offs — what are the scalability implications of your current design?"


def _fallback_erase_hint(erase_count: int) -> str:
    """Rule-based erase hint."""
    if erase_count >= 5:
        return "Committing to an approach is good — consider adding a note about what trade-off you're making instead of erasing."
    return "Iterating is great! Consider whether the component you're revising needs a different abstraction."


# ─── Session Management ───────────────────────────────────────────────────────

def set_session_context(session_id: str, question_text: str, question_type: str = ''):
    """Set the question context for a whiteboard session."""
    session = _get_session(session_id)
    session['question_context'] = question_text
    session['question_type'] = question_type


def clear_session(session_id: str):
    """User cleared the whiteboard — reset stroke/erase tracking but keep session."""
    if session_id in SESSIONS:
        session = SESSIONS[session_id]
        _record_event(session, 'clear', {}, time.time())
        session['strokes'] = []
        session['erases'] = []
        # Keep stats accumulated across clears


def get_session_replay(session_id: str) -> dict:
    """
    Get the full replay log for a session.
    Used by the post-session review UI.
    """
    if session_id not in SESSIONS:
        return {'events': [], 'stats': {}, 'error': 'Session not found'}
    
    session = SESSIONS[session_id]
    
    # Generate post-session analysis
    analysis = _analyze_session(session)
    
    return {
        'session_id': session_id,
        'events': session['events'],
        'stats': session['stats'],
        'analysis': analysis,
        'total_duration_seconds': (
            session['events'][-1]['timestamp'] - session['events'][0]['timestamp']
            if len(session['events']) >= 2 else 0
        ),
    }


def _analyze_session(session: dict) -> dict:
    """Generate a post-session analysis of whiteboard behavior."""
    stats = session['stats']
    pauses = session['pauses']
    
    # Find the longest pause
    longest_pause = max((p['duration_seconds'] for p in pauses), default=0)
    
    # Struggle score: combination of pauses + erases
    pause_score = min(stats['total_pause_seconds'] / 120, 1.0)  # Normalize to 120s
    erase_score = min(stats['erase_count'] / 10, 1.0)           # Normalize to 10 erases
    struggle_score = (pause_score * 0.6 + erase_score * 0.4)
    
    confidence_score = max(0, 1.0 - struggle_score)
    
    return {
        'confidence_score': round(confidence_score * 10, 1),
        'struggle_score': round(struggle_score * 10, 1),
        'longest_pause_seconds': round(longest_pause, 1),
        'average_pause_seconds': round(
            stats['total_pause_seconds'] / max(stats['pause_count'], 1), 1
        ),
        'iterations': stats['erase_count'],
        'hints_received': stats['hint_count'],
        'verdict': (
            'Confident — minimal hesitation' if confidence_score > 0.7
            else 'Some uncertainty — see pause analysis'
            if confidence_score > 0.4
            else 'Struggled — review hint moments in replay'
        ),
    }
