"""
InterviewOS - Evaluation Routes
"""
from flask import Blueprint, request, jsonify
from services.evaluator import evaluate_answer, generate_session_scorecard, analyze_text_quality
from routes.interviews import SESSIONS

evaluation_bp = Blueprint('evaluation', __name__)


@evaluation_bp.route('/answer', methods=['POST'])
def evaluate():
    """
    Evaluate a single interview answer.
    Can be used standalone or within a session.
    """
    data = request.get_json()
    
    if not data:
        return jsonify({'error': 'Request body required'}), 400
    
    question = data.get('question', {})
    answer_text = data.get('answer', '')
    candidate_context = data.get('candidate_context', {})
    archetype = data.get('archetype', 'challenger')
    session_id = data.get('session_id')
    
    if not answer_text:
        return jsonify({'error': 'Answer text is required'}), 400
    
    # Get evaluation
    evaluation = evaluate_answer(question, answer_text, candidate_context, archetype)
    
    # If part of a session, store the Q&A pair and advance question
    if session_id and session_id in SESSIONS:
        session = SESSIONS[session_id]
        session['qa_pairs'].append({
            'question': question,
            'answer': answer_text,
            'evaluation': evaluation,
            'timestamp': __import__('datetime').datetime.now().isoformat()
        })
        session['current_question_index'] += 1
    
    return jsonify({
        'success': True,
        'evaluation': evaluation
    })


@evaluation_bp.route('/text-quality', methods=['POST'])
def text_quality():
    """Analyze text quality metrics (filler words, pace, structure)."""
    data = request.get_json()
    
    if not data or 'text' not in data:
        return jsonify({'error': 'Text is required'}), 400
    
    analysis = analyze_text_quality(data['text'])
    return jsonify({'analysis': analysis})


@evaluation_bp.route('/scorecard/<session_id>', methods=['GET'])
def get_scorecard(session_id):
    """Generate a full interview scorecard for a completed session."""
    session = SESSIONS.get(session_id)
    
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    
    if not session.get('qa_pairs'):
        return jsonify({'error': 'No answers to evaluate yet'}), 400
    
    # Calculate aggregate metrics
    qa_pairs = session['qa_pairs']
    total_filler = sum(p.get('evaluation', {}).get('text_quality', {}).get('filler_word_count', 0) for p in qa_pairs)
    total_words = sum(p.get('evaluation', {}).get('text_quality', {}).get('word_count', 0) for p in qa_pairs)
    avg_filler_rate = (total_filler / max(total_words, 1)) * 100
    
    session_data = {
        'qa_pairs': qa_pairs,
        'avg_filler_rate': avg_filler_rate,
        'avg_word_count': total_words // max(len(qa_pairs), 1),
        'duration_minutes': 45
    }
    
    scorecard = generate_session_scorecard(session_data, session.get('candidate_context', {}))
    
    return jsonify({
        'success': True,
        'scorecard': scorecard,
        'session_summary': {
            'total_questions': len(qa_pairs),
            'session_id': session_id,
            'archetype': session.get('archetype'),
            'target_company': session.get('target_company')
        }
    })
