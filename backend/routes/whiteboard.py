"""
InterviewOS Phase 2 - Whiteboard API Routes
REST endpoints for whiteboard session management.
Real-time stroke/erase/pause events flow via WebSocket (see app.py).
"""

from flask import Blueprint, request, jsonify
from services.whiteboard_analyzer import (
    set_session_context,
    get_session_replay,
    _get_session,
)

whiteboard_bp = Blueprint('whiteboard', __name__)


@whiteboard_bp.route('/session/start', methods=['POST'])
def start_whiteboard_session():
    """
    Initialize a whiteboard session with question context.
    Must be called before WebSocket events to set AI hint context.
    
    Body: { session_id, question_text, question_type }
    """
    data = request.get_json()
    if not data or not data.get('session_id'):
        return jsonify({'error': 'session_id required'}), 400

    session_id = data['session_id']
    question_text = data.get('question_text', '')
    question_type = data.get('question_type', 'system_design')

    set_session_context(session_id, question_text, question_type)

    return jsonify({
        'success': True,
        'session_id': session_id,
        'question_context': question_text[:100],
        'hint_config': {
            'pause_threshold_seconds': 8,
            'erase_struggle_threshold': 3,
            'hint_cooldown_seconds': 45,
        }
    })


@whiteboard_bp.route('/session/<session_id>/replay', methods=['GET'])
def get_replay(session_id: str):
    """
    Get the full replay event log for a whiteboard session.
    Used by the post-session review player.
    """
    replay = get_session_replay(session_id)
    return jsonify({'success': True, **replay})


@whiteboard_bp.route('/session/<session_id>/stats', methods=['GET'])
def get_stats(session_id: str):
    """Get live session stats (stroke count, erases, hints, pauses)."""
    from services.whiteboard_analyzer import SESSIONS
    session = SESSIONS.get(session_id)
    if not session:
        return jsonify({'error': 'Session not found'}), 404

    return jsonify({
        'success': True,
        'stats': session['stats'],
        'last_stroke_time': session.get('last_stroke_time', 0),
    })


@whiteboard_bp.route('/hint', methods=['POST'])
def request_hint():
    """
    Manual hint request — candidate can explicitly ask for a hint.
    Bypasses cooldown since it's user-initiated.
    
    Body: { session_id, context: { question_text, last_elements } }
    """
    data = request.get_json()
    if not data or not data.get('session_id'):
        return jsonify({'error': 'session_id required'}), 400

    from services.whiteboard_analyzer import (
        _get_session, _generate_pause_hint, _fallback_pause_hint
    )
    session_id = data['session_id']
    context = data.get('context', {})
    session = _get_session(session_id)

    # Force hint generation (override cooldown for manual requests)
    hint = _generate_pause_hint(session, 999, context)

    import time
    session['last_hint_time'] = time.time()
    session['stats']['hint_count'] += 1

    return jsonify({
        'success': True,
        'hint': hint,
        'trigger': 'manual_request',
    })
