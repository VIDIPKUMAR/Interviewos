"""InterviewOS Phase 2 - Stress Monitoring Routes"""

from flask import Blueprint, request, jsonify
from services.stress_analyzer import get_stress_session_summary, process_stress_frame

stress_bp = Blueprint('stress', __name__)


@stress_bp.route('/session/<session_id>/summary', methods=['GET'])
def get_summary(session_id: str):
    """Get full stress analysis summary for a completed session."""
    summary = get_stress_session_summary(session_id)
    return jsonify({'success': True, **summary})


@stress_bp.route('/frame', methods=['POST'])
def submit_frame():
    """
    REST fallback for stress frame submission (use WebSocket in prod).
    Body: { session_id, indicators: {...} }
    """
    data = request.get_json()
    if not data or not data.get('session_id'):
        return jsonify({'error': 'session_id required'}), 400

    result = process_stress_frame(data['session_id'], data.get('indicators', {}))
    return jsonify({'success': True, **result})


@stress_bp.route('/nudges/<session_id>', methods=['GET'])
def get_nudge_history(session_id: str):
    """Get history of all coaching nudges sent during a session."""
    from services.stress_analyzer import STRESS_SESSIONS
    session = STRESS_SESSIONS.get(session_id)
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    return jsonify({'success': True, 'nudges': session['nudge_history']})
