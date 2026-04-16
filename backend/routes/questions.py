"""
InterviewOS - Questions Routes
"""
from flask import Blueprint, request, jsonify
from services.question_generator import generate_questions, generate_follow_up_question

questions_bp = Blueprint('questions', __name__)


@questions_bp.route('/generate', methods=['POST'])
def generate():
    """Generate interview questions from parsed resume data."""
    data = request.get_json()
    
    if not data or 'parsed_resume' not in data:
        return jsonify({'error': 'parsed_resume is required'}), 400
    
    questions_data = generate_questions(
        parsed_resume=data['parsed_resume'],
        archetype=data.get('archetype', 'challenger'),
        num_questions=data.get('num_questions', 8),
        target_company=data.get('target_company'),
        interview_type=data.get('interview_type', 'full')
    )
    
    return jsonify({'success': True, **questions_data})


@questions_bp.route('/follow-up', methods=['POST'])
def follow_up():
    """Generate a contextual follow-up question based on conversation history."""
    data = request.get_json()
    
    if not data:
        return jsonify({'error': 'Request body required'}), 400
    
    conversation_history = data.get('conversation_history', [])
    archetype = data.get('archetype', 'challenger')
    parsed_resume = data.get('parsed_resume', {})
    
    question = generate_follow_up_question(conversation_history, archetype, parsed_resume)
    
    return jsonify({'question': question})
