"""
InterviewOS - Resume Routes
Handles resume upload, parsing, and retrieval.
"""

import os
import uuid
from flask import Blueprint, request, jsonify
from werkzeug.utils import secure_filename
from services.resume_parser import parse_resume, extract_resume_text

resumes_bp = Blueprint('resumes', __name__)

UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), '..', 'uploads')
ALLOWED_EXTENSIONS = {'pdf', 'docx', 'doc', 'txt'}

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def allowed_file(filename: str) -> bool:
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


@resumes_bp.route('/upload', methods=['POST'])
def upload_resume():
    """
    Upload and parse a resume file.
    Returns structured resume data for question generation.
    """
    if 'file' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    
    file = request.files['file']
    
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': f'File type not supported. Use: {", ".join(ALLOWED_EXTENSIONS)}'}), 400
    
    # Save file with unique name
    filename = secure_filename(file.filename)
    unique_id = str(uuid.uuid4())[:8]
    saved_filename = f"{unique_id}_{filename}"
    file_path = os.path.join(UPLOAD_FOLDER, saved_filename)
    
    file.save(file_path)
    
    # Parse the resume
    use_ai = os.getenv('GOOGLE_API_KEY') is not None
    parsed_data = parse_resume(file_path, use_ai=use_ai)
    
    # Clean up uploaded file after parsing
    os.remove(file_path)
    
    return jsonify({
        'success': True,
        'resume_id': unique_id,
        'parsed_data': parsed_data,
        'ai_enhanced': use_ai
    })


@resumes_bp.route('/parse-text', methods=['POST'])
def parse_resume_text():
    """
    Parse resume from raw text (paste resume content directly).
    Useful for testing without file upload.
    """
    data = request.get_json()
    
    if not data or 'text' not in data:
        return jsonify({'error': 'No text provided'}), 400
    
    resume_text = data['text']
    
    if len(resume_text.strip()) < 50:
        return jsonify({'error': 'Resume text too short (minimum 50 characters)'}), 400
    
    # Save to temp file and parse
    temp_path = os.path.join(UPLOAD_FOLDER, f'temp_{uuid.uuid4()}.txt')
    
    with open(temp_path, 'w') as f:
        f.write(resume_text)
    
    use_ai = os.getenv('GOOGLE_API_KEY') is not None
    parsed_data = parse_resume(file_path, use_ai=use_ai) 
    
    os.remove(temp_path)
    
    return jsonify({
        'success': True,
        'resume_id': str(uuid.uuid4())[:8],
        'parsed_data': parsed_data,
        'ai_enhanced': use_ai
    })
