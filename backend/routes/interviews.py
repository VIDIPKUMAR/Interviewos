"""
InterviewOS - Interview Routes
Manages interview sessions, state, and flow.
"""

import uuid
import json
from datetime import datetime
from flask import Blueprint, request, jsonify
from services.question_generator import generate_questions, list_archetypes, get_archetype_info

interviews_bp = Blueprint('interviews', __name__)

# In-memory session storage (replace with DB in production)
SESSIONS = {}


@interviews_bp.route('/start', methods=['POST'])
def start_interview():
    """
    Start a new interview session.
    Requires parsed resume data and configuration options.
    """
    data = request.get_json()
    
    if not data:
        return jsonify({'error': 'Request body required'}), 400
    
    parsed_resume = data.get('parsed_resume', {})
    archetype = data.get('archetype', 'challenger')
    target_company = data.get('target_company')
    interview_type = data.get('interview_type', 'full')
    num_questions = data.get('num_questions', 8)
    
    # Debug print to see what interview_type is received
    print(f"🔍 INTERVIEW_TYPE RECEIVED: '{interview_type}'")
    print(f"🔍 INTERVIEW_TYPE LENGTH: {len(interview_type)}")
    print(f"🔍 RAW VALUE: {repr(interview_type)}")
    
    if not parsed_resume:
        return jsonify({'error': 'parsed_resume is required'}), 400
    
    # Generate personalized questions
    questions_data = generate_questions(
        parsed_resume=parsed_resume,
        archetype=archetype,
        num_questions=num_questions,
        target_company=target_company,
        interview_type=interview_type
    )
    
    # Create session
    session_id = str(uuid.uuid4())
    archetype_info = get_archetype_info(archetype)
    
    SESSIONS[session_id] = {
        'id': session_id,
        'created_at': datetime.now().isoformat(),
        'status': 'active',
        'current_question_index': 0,
        'archetype': archetype,
        'archetype_info': archetype_info,
        'target_company': target_company,
        'questions': questions_data.get('questions', []),
        'interview_context': questions_data.get('interview_context', ''),
        'interview_plan': questions_data.get('interview_plan', {}),
        'qa_pairs': [],
        'candidate_context': {
            'candidate_name': parsed_resume.get('candidate_name'),
            'seniority_level': parsed_resume.get('seniority_level', 'mid'),
            'target_company': target_company,
            'target_role': data.get('target_role', 'Software Engineer'),
            'strengths': parsed_resume.get('strengths', [])
        }
    }
    
    return jsonify({
        'success': True,
        'session_id': session_id,
        'total_questions': len(SESSIONS[session_id]['questions']),
        'archetype': archetype_info,
        'interview_context': questions_data.get('interview_context'),
        'first_question': SESSIONS[session_id]['questions'][0] if SESSIONS[session_id]['questions'] else None
    })


@interviews_bp.route('/<session_id>/next-question', methods=['GET'])
def get_next_question(session_id):
    """Get the next question in the interview session."""
    session = SESSIONS.get(session_id)
    
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    
    if session['status'] != 'active':
        return jsonify({'error': 'Session is not active', 'status': session['status']}), 400
    
    idx = session['current_question_index']
    questions = session['questions']
    
    if idx >= len(questions):
        return jsonify({
            'complete': True,
            'message': 'Interview complete',
            'total_answered': len(session['qa_pairs'])
        })
    
    current_q = questions[idx]
    
    return jsonify({
        'complete': False,
        'question_number': idx + 1,
        'total_questions': len(questions),
        'question': current_q,
        'progress_percentage': round((idx / len(questions)) * 100)
    })


@interviews_bp.route('/<session_id>/status', methods=['GET'])
def get_session_status(session_id):
    """Get current status and progress of an interview session."""
    session = SESSIONS.get(session_id)
    
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    
    return jsonify({
        'session_id': session_id,
        'status': session['status'],
        'progress': {
            'current': session['current_question_index'],
            'total': len(session['questions']),
            'answered': len(session['qa_pairs'])
        },
        'archetype': session['archetype'],
        'target_company': session['target_company']
    })


@interviews_bp.route('/<session_id>/complete', methods=['POST'])
def complete_interview(session_id):
    """Mark an interview session as complete."""
    session = SESSIONS.get(session_id)
    
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    
    session['status'] = 'completed'
    session['completed_at'] = datetime.now().isoformat()
    
    return jsonify({
        'success': True,
        'session_id': session_id,
        'total_questions_answered': len(session['qa_pairs'])
    })


@interviews_bp.route('/archetypes', methods=['GET'])
def get_archetypes():
    """Get all available interviewer archetypes."""
    return jsonify({
        'archetypes': list_archetypes()
    })