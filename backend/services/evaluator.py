"""
InterviewOS - Answer Evaluator Service
Multi-dimensional evaluation of interview responses.
Analyzes technical correctness, communication, completeness, and provides actionable feedback.
"""

import os
import json
import re
from typing import Optional
import google.generativeai as genai


# ─── Evaluation Dimensions ───────────────────────────────────────────────────

EVALUATION_DIMENSIONS = {
    "technical_correctness": {
        "weight": 0.35,
        "description": "Accuracy of technical content, correct use of concepts"
    },
    "completeness": {
        "weight": 0.20,
        "description": "Covered all aspects of the question, edge cases considered"
    },
    "communication_clarity": {
        "weight": 0.20,
        "description": "Clear explanation, logical structure, easy to follow"
    },
    "depth_of_knowledge": {
        "weight": 0.15,
        "description": "Goes beyond surface level, shows true understanding"
    },
    "practical_experience": {
        "weight": 0.10,
        "description": "References real experience, concrete examples"
    }
}


# ─── Text Quality Analysis ───────────────────────────────────────────────────

def analyze_text_quality(answer_text: str) -> dict:
    """
    Analyze text characteristics without AI.
    Counts words, sentences, detects filler words, estimates speaking pace.
    """
    if not answer_text or not answer_text.strip():
        return {
            "word_count": 0,
            "sentence_count": 0,
            "avg_sentence_length": 0,
            "filler_word_count": 0,
            "filler_words_found": [],
            "filler_rate": 0,
            "estimated_duration_seconds": 0,
            "speaking_pace_wpm": 0,
            "has_structure": False
        }
    
    # Basic metrics
    words = answer_text.split()
    word_count = len(words)
    sentences = re.split(r'[.!?]+', answer_text)
    sentences = [s.strip() for s in sentences if s.strip()]
    sentence_count = len(sentences)
    avg_sentence_length = word_count / max(sentence_count, 1)
    
    # Filler word detection
    filler_words = [
        'um', 'uh', 'like', 'you know', 'basically', 'literally',
        'actually', 'sort of', 'kind of', 'right', 'okay so',
        'i mean', 'so yeah', 'anyway', 'stuff', 'things'
    ]
    
    text_lower = answer_text.lower()
    found_fillers = []
    filler_count = 0
    
    for filler in filler_words:
        # Count occurrences
        count = len(re.findall(r'\b' + re.escape(filler) + r'\b', text_lower))
        if count > 0:
            found_fillers.append({"word": filler, "count": count})
            filler_count += count
    
    filler_rate = (filler_count / max(word_count, 1)) * 100
    
    # Estimate speaking duration (average ~130 WPM for technical answers)
    estimated_duration = (word_count / 130) * 60  # seconds
    
    # Check for structural elements
    structure_keywords = ['first', 'second', 'third', 'finally', 'in conclusion',
                         'for example', 'specifically', 'however', 'therefore']
    has_structure = any(kw in text_lower for kw in structure_keywords)
    
    return {
        "word_count": word_count,
        "sentence_count": sentence_count,
        "avg_sentence_length": round(avg_sentence_length, 1),
        "filler_word_count": filler_count,
        "filler_words_found": found_fillers,
        "filler_rate": round(filler_rate, 2),
        "estimated_duration_seconds": round(estimated_duration),
        "speaking_pace_wpm": 130,  # Assumed for text
        "has_structure": has_structure
    }


# ─── AI-Powered Evaluation ───────────────────────────────────────────────────

def evaluate_answer_with_ai(
    question: dict,
    answer_text: str,
    candidate_context: dict,
    archetype: str = "challenger"
) -> dict:
    """
    Use Gemini to deeply evaluate an interview answer.
    
    Args:
        question: The question that was asked (with type, difficulty, what_to_look_for)
        answer_text: The candidate's answer
        candidate_context: Resume/skill context about the candidate
        archetype: Interviewer archetype (affects tone of feedback)
    
    Returns:
        Comprehensive evaluation with scores and feedback
    """
    genai.configure(api_key=os.getenv("GOOGLE_API_KEY"))
    model = genai.GenerativeModel(os.getenv('MODEL_NAME', 'models/gemini-2.5-flash'))
    
    seniority = candidate_context.get('seniority_level', 'mid')
    target_company = candidate_context.get('target_company', 'a top tech company')
    
    prompt = f"""
You are an expert technical interviewer evaluating a candidate's interview response.

QUESTION ASKED:
Type: {question.get('type', 'technical')}
Difficulty: {question.get('difficulty', 'medium')}
Question: {question.get('question', '')}
What good answers include: {question.get('what_to_look_for', 'Technical accuracy and clarity')}
Red flags: {question.get('red_flags', 'Vague answers without specifics')}

CANDIDATE CONTEXT:
Seniority level: {seniority}
Target company: {target_company}
Key skills: {', '.join(candidate_context.get('strengths', [])[:5])}

CANDIDATE'S ANSWER:
"{answer_text}"

Evaluate this answer and return a JSON object:
{{
  "overall_score": <1-10 number>,
  "hiring_signal": "strong_hire|hire|lean_hire|no_hire|strong_no_hire",
  "one_line_summary": "Single sentence summary of answer quality",
  
  "dimension_scores": {{
    "technical_correctness": {{
      "score": <1-10>,
      "comment": "Specific feedback on technical accuracy"
    }},
    "completeness": {{
      "score": <1-10>,
      "comment": "What was covered vs missing"
    }},
    "communication_clarity": {{
      "score": <1-10>,
      "comment": "How clearly the answer was communicated"
    }},
    "depth_of_knowledge": {{
      "score": <1-10>,
      "comment": "Surface vs deep understanding"
    }},
    "practical_experience": {{
      "score": <1-10>,
      "comment": "Evidence of real-world application"
    }}
  }},
  
  "strengths": ["3-4 specific things done well"],
  "improvements": ["3-4 specific things to improve"],
  
  "ideal_answer_summary": "What a perfect answer would have included (2-3 sentences)",
  
  "follow_up_verdict": "Should the interviewer ask a follow-up? Why?",
  
  "specific_corrections": [
    {{
      "issue": "Specific incorrect or missing point",
      "correction": "The accurate information or better approach"
    }}
  ],
  
  "coaching_tip": "One actionable tip to improve this type of answer",
  
  "comparison_to_level": "How this answer compares to expectations for {seniority} level at {target_company}"
}}

Be specific, cite the candidate's exact words where relevant, and calibrate scoring against {seniority} expectations.
Return ONLY valid JSON.
"""

    response = model.generate_content(prompt)
    response_text = response.text.strip()
    
    if response_text.startswith('```'):
        response_text = re.sub(r'^```(?:json)?\n?', '', response_text)
        response_text = re.sub(r'\n?```$', '', response_text)
    
    return json.loads(response_text)


# ─── Full Session Scorecard ──────────────────────────────────────────────────

def generate_session_scorecard(
    session_data: dict,
    candidate_context: dict
) -> dict:
    """
    Generate a comprehensive interview scorecard after a full session.
    
    Args:
        session_data: All Q&A pairs with individual evaluations
        candidate_context: Resume and target company info
    
    Returns:
        Professional scorecard with hire/no-hire recommendation
    """
    genai.configure(api_key=os.getenv("GOOGLE_API_KEY"))
    model = genai.GenerativeModel(os.getenv('MODEL_NAME', 'models/gemini-2.5-flash'))
    
    # Prepare session summary
    qa_pairs = session_data.get('qa_pairs', [])
    target_company = candidate_context.get('target_company', 'Top Tech Company')
    role = candidate_context.get('target_role', 'Software Engineer')
    
    session_summary = json.dumps([{
        "question_type": pair.get('question', {}).get('type'),
        "question": pair.get('question', {}).get('question', '')[:200],
        "answer_length": len(pair.get('answer', '').split()),
        "score": pair.get('evaluation', {}).get('overall_score', 5),
        "hiring_signal": pair.get('evaluation', {}).get('hiring_signal', 'lean_hire')
    } for pair in qa_pairs], indent=2)
    
    prompt = f"""
Generate a professional interview scorecard for this candidate.

Company: {target_company}
Role: {role}
Candidate: {candidate_context.get('candidate_name', 'Candidate')}
Seniority Target: {candidate_context.get('seniority_level', 'mid')}

Session Q&A Summary:
{session_summary}

Text quality metrics:
- Average filler word rate: {session_data.get('avg_filler_rate', 0):.1f}%
- Average answer length: {session_data.get('avg_word_count', 0)} words
- Total session duration: {session_data.get('duration_minutes', 45)} minutes

Return a JSON scorecard:
{{
  "scorecard_title": "{target_company} {role} Interview Results",
  "candidate_name": "{candidate_context.get('candidate_name', 'Candidate')}",
  "date": "today",
  "overall_score": <1-10 weighted average>,
  "final_recommendation": "Strong Hire|Hire|Lean Hire|No Hire|Strong No Hire",
  "confidence": "high|medium|low",
  
  "round_scores": [
    {{
      "round": "Round name",
      "type": "coding|system_design|behavioral",
      "score": <1-10>,
      "signal": "Hire|Lean Hire|No Hire",
      "summary": "1 sentence summary"
    }}
  ],
  
  "dimension_averages": {{
    "technical_skills": <1-10>,
    "communication": <1-10>,
    "problem_solving": <1-10>,
    "culture_fit": <1-10>,
    "leadership_potential": <1-10>
  }},
  
  "key_strengths": ["Top 3 strengths demonstrated"],
  "areas_for_growth": ["Top 3 improvement areas"],
  
  "interviewer_notes": "Detailed paragraph on candidate performance",
  
  "next_steps": ["Recommended preparation areas before next interview"],
  
  "readiness_percentage": <0-100>,
  "estimated_ready_date": "X weeks of focused prep"
}}

Return ONLY valid JSON.
"""

    response = model.generate_content(prompt)
    response_text = response.text.strip()
    
    if response_text.startswith('```'):
        response_text = re.sub(r'^```(?:json)?\n?', '', response_text)
        response_text = re.sub(r'\n?```$', '', response_text)
    
    return json.loads(response_text)


# ─── Fallback Evaluator ───────────────────────────────────────────────────────

def evaluate_answer_fallback(question: dict, answer_text: str) -> dict:
    """Simple rule-based evaluation when AI is unavailable."""
    
    word_count = len(answer_text.split())
    text_quality = analyze_text_quality(answer_text)
    
    # Estimate score based on answer length and structure
    base_score = 5
    if word_count > 150:
        base_score += 1
    if word_count > 300:
        base_score += 1
    if text_quality['has_structure']:
        base_score += 1
    if text_quality['filler_rate'] < 2:
        base_score += 0.5
    if text_quality['filler_rate'] > 10:
        base_score -= 1
    
    base_score = min(max(base_score, 1), 9)
    
    hiring_signals = {
        range(1, 4): "strong_no_hire",
        range(4, 6): "no_hire",
        range(6, 7): "lean_hire",
        range(7, 9): "hire",
        range(9, 11): "strong_hire"
    }
    
    hiring_signal = "lean_hire"
    for score_range, signal in hiring_signals.items():
        if int(base_score) in score_range:
            hiring_signal = signal
            break
    
    return {
        "overall_score": base_score,
        "hiring_signal": hiring_signal,
        "one_line_summary": f"Answer contains {word_count} words with {text_quality['filler_rate']:.1f}% filler rate",
        "dimension_scores": {
            "technical_correctness": {"score": base_score, "comment": "Manual review recommended"},
            "completeness": {"score": min(base_score + 1, 10) if word_count > 200 else base_score - 1, "comment": "Based on answer length"},
            "communication_clarity": {"score": 8 - min(text_quality['filler_rate'] / 2, 4), "comment": f"{text_quality['filler_word_count']} filler words detected"},
            "depth_of_knowledge": {"score": base_score, "comment": "Manual review recommended"},
            "practical_experience": {"score": base_score, "comment": "Manual review recommended"}
        },
        "strengths": ["Completed the answer" if word_count > 50 else ""],
        "improvements": [
            f"Reduce filler words ({text_quality['filler_word_count']} detected)" if text_quality['filler_word_count'] > 3 else "",
            "Add more structure with numbered points" if not text_quality['has_structure'] else "",
            "Expand with specific examples" if word_count < 100 else ""
        ],
        "coaching_tip": "Practice structured responses using STAR format for behavioral questions",
        "text_quality": text_quality
    }


# ─── Main Entry Point ─────────────────────────────────────────────────────────

def evaluate_answer(
    question: dict,
    answer_text: str,
    candidate_context: Optional[dict] = None,
    archetype: str = "challenger"
) -> dict:
    """
    Main evaluation function with AI fallback.
    
    Args:
        question: Question dict with type, difficulty, what_to_look_for
        answer_text: Candidate's answer text
        candidate_context: Optional resume/context data
        archetype: Interviewer archetype for feedback tone
    
    Returns:
        Comprehensive evaluation dict
    """
    if not candidate_context:
        candidate_context = {}
    
    # Always analyze text quality
    text_quality = analyze_text_quality(answer_text)
    
    if os.getenv('GOOGLE_API_KEY') and len(answer_text.strip()) > 10:
        try:
            evaluation = evaluate_answer_with_ai(question, answer_text, candidate_context, archetype)
            evaluation['text_quality'] = text_quality
            return evaluation
        except Exception as e:
            print(f"AI evaluation failed, using fallback: {e}")
    
    result = evaluate_answer_fallback(question, answer_text)
    result['text_quality'] = text_quality
    return result