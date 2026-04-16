"""InterviewOS Phase 2 - Voice Analysis Routes"""

from flask import Blueprint, request, jsonify
from services.voice_analyzer import get_voice_session_summary, analyze_audio_chunk
import base64

voice_analysis_bp = Blueprint('voice_analysis', __name__)


@voice_analysis_bp.route('/session/<session_id>/summary', methods=['GET'])
def get_summary(session_id: str):
    """Get complete voice analysis summary for a session."""
    summary = get_voice_session_summary(session_id)
    return jsonify({'success': True, **summary})


@voice_analysis_bp.route('/analyze-chunk', methods=['POST'])
def analyze_chunk():
    """
    REST fallback for audio chunk analysis (prefer WebSocket).
    Body: { session_id, audio_b64, duration_ms }
    """
    data = request.get_json()
    if not data or not data.get('session_id'):
        return jsonify({'error': 'session_id required'}), 400

    audio_b64 = data.get('audio_b64', '')
    duration_ms = data.get('duration_ms', 2000)

    if not audio_b64:
        return jsonify({'error': 'audio_b64 required'}), 400

    result = analyze_audio_chunk(data['session_id'], audio_b64, duration_ms)
    return jsonify({'success': True, 'metrics': result})


@voice_analysis_bp.route('/session/<session_id>/transcript', methods=['GET'])
def get_transcript(session_id: str):
    """Get the accumulated transcript for a session."""
    from services.voice_analyzer import VOICE_SESSIONS
    session = VOICE_SESSIONS.get(session_id)
    if not session:
        return jsonify({'error': 'Session not found'}), 404

    full_text = ' '.join(c['text'] for c in session.get('transcripts', []))
    return jsonify({'success': True, 'transcript': full_text, 'chunks': len(session['transcripts'])})
