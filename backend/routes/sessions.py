from flask import Blueprint, request, jsonify
from middleware.clerk_auth import clerk_auth_required
from models.user import InterviewSession, db
import json

sessions_bp = Blueprint('sessions', __name__)

@sessions_bp.route('/sessions', methods=['GET'])
@clerk_auth_required
def get_sessions():
    """Get all interview sessions for current user"""
    user = request.current_user
    
    sessions = InterviewSession.query.filter_by(user_id=user.id).order_by(
        InterviewSession.created_at.desc()
    ).all()
    
    return jsonify({
        'success': True,
        'sessions': [s.to_dict() for s in sessions]
    })

@sessions_bp.route('/sessions', methods=['POST'])
@clerk_auth_required
def create_session():
    """Create or update an interview session"""
    user = request.current_user
    data = request.get_json()
    
    session_id = data.get('session_id')
    
    # Check if session exists
    existing = InterviewSession.query.filter_by(session_id=session_id).first()
    
    if existing:
        # Update existing
        existing.config = data.get('config', {})
        existing.qa_pairs = data.get('qa_pairs', [])
        existing.whiteboard_data = data.get('whiteboard_data', {})
        existing.status = data.get('status', 'active')
        existing.total_questions = data.get('total_questions', 0)
        existing.answered_count = len(data.get('qa_pairs', []))
        db.session.commit()
        return jsonify({'success': True, 'session': existing.to_dict()})
    else:
        # Create new
        new_session = InterviewSession(
            user_id=user.id,
            session_id=session_id,
            parsed_resume=data.get('parsed_resume', {}),
            config=data.get('config', {}),
            qa_pairs=data.get('qa_pairs', []),
            whiteboard_data=data.get('whiteboard_data', {}),
            status=data.get('status', 'active'),
            total_questions=data.get('total_questions', 0),
            answered_count=len(data.get('qa_pairs', []))
        )
        db.session.add(new_session)
        db.session.commit()
        return jsonify({'success': True, 'session': new_session.to_dict()})

@sessions_bp.route('/sessions/<session_id>', methods=['GET'])
@clerk_auth_required
def get_session(session_id):
    """Get specific session"""
    user = request.current_user
    
    session = InterviewSession.query.filter_by(
        session_id=session_id,
        user_id=user.id
    ).first()
    
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    
    return jsonify({
        'success': True,
        'session': {
            'id': session.id,
            'session_id': session.session_id,
            'config': session.config,
            'qa_pairs': session.qa_pairs,
            'scorecard': session.scorecard,
            'whiteboard_data': session.whiteboard_data,
            'status': session.status,
            'total_questions': session.total_questions,
            'answered_count': session.answered_count,
            'created_at': session.created_at.isoformat() if session.created_at else None,
        }
    })

@sessions_bp.route('/sessions/<session_id>', methods=['DELETE'])
@clerk_auth_required
def delete_session(session_id):
    """Delete a session"""
    user = request.current_user
    
    session = InterviewSession.query.filter_by(
        session_id=session_id,
        user_id=user.id
    ).first()
    
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    
    db.session.delete(session)
    db.session.commit()
    
    return jsonify({'success': True})
