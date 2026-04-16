"""
InterviewOS - Question Generator Service
Generates highly personalized interview questions based on parsed resume data.
Creates 4 question types: Technical Deep Dive, Architecture, Behavioral, Bug Scenarios.
Also supports 5 interviewer archetypes with different questioning styles.
"""

import os
import json
import re
import random
from typing import Optional
import google.generativeai as genai


# ─── Interviewer Archetypes ──────────────────────────────────────────────────

ARCHETYPES = {
    "challenger": {
        "name": "The Challenger",
        "description": "Friendly but probing — always pushes deeper",
        "style": "Ask follow-up questions that scale up complexity. After any answer, probe with 'What if the load was 100x?' or 'What breaks first?'. Be curious, not aggressive.",
        "companies": ["Google", "Meta", "LinkedIn", "Airbnb"],
        "example_follow_ups": [
            "Good. Now what if the data is 10x larger?",
            "Interesting. What's the bottleneck in your approach?",
            "Walk me through the edge cases you're NOT handling.",
            "What would you change if you had to rebuild this today?"
        ]
    },
    "bar_raiser": {
        "name": "The Bar Raiser",
        "description": "Direct, principles-focused, Amazon Leadership Principles style",
        "style": "Ask behavioral questions tied to specific leadership principles. Probe for ownership, bias for action, dive deep. Be direct and ask for specific examples.",
        "companies": ["Amazon", "Uber", "Salesforce", "Palantir"],
        "example_follow_ups": [
            "Tell me specifically what YOU did, not the team.",
            "What data did you use to make that decision?",
            "When did you disagree with your manager? What happened?",
            "What would you have done differently?"
        ]
    },
    "collaborator": {
        "name": "The Collaborator",
        "description": "Supportive mentor style — works through problems together",
        "style": "Be encouraging. Give hints when candidate is stuck. Ask 'What have you considered so far?' before jumping to answers. Make it feel like a pair programming session.",
        "companies": ["Microsoft", "IBM", "Adobe", "Atlassian"],
        "example_follow_ups": [
            "What's your thinking so far? Let's build on that.",
            "Here's a hint: think about data structures that allow O(1) lookup.",
            "That's a solid start. What would make it more robust?",
            "Let's whiteboard this together — what's the first component?"
        ]
    },
    "hustler": {
        "name": "The Hustler",
        "description": "Fast-paced, product-oriented, startup energy",
        "style": "Focus on speed and pragmatism. Ask about tradeoffs. Prefer working solutions over perfect ones. Questions often involve product thinking and business impact.",
        "companies": ["Startups", "Stripe", "Robinhood", "Figma", "Notion"],
        "example_follow_ups": [
            "What's the MVP version of this? Ship it in a week.",
            "What would you cut to launch faster?",
            "How does this impact the business metric?",
            "What's your rollout strategy? How do you avoid downtime?"
        ]
    },
    "analyst": {
        "name": "The Analyst",
        "description": "Precision and rigor — time pressure, prove your complexity",
        "style": "Focus on algorithmic complexity, mathematical proof, time constraints. Questions are timed. Ask for Big-O analysis. Expect exact answers.",
        "companies": ["Goldman Sachs", "Citadel", "Two Sigma", "Jane Street", "DE Shaw"],
        "example_follow_ups": [
            "Prove the time complexity of your solution.",
            "You have 90 seconds. Optimize this.",
            "What's the space-time tradeoff here?",
            "Give me a mathematical proof, not an intuition."
        ]
    }
}

COMPANY_TO_ARCHETYPE = {
    "google": "challenger", "meta": "challenger", "facebook": "challenger",
    "linkedin": "challenger", "airbnb": "challenger", "netflix": "challenger",
    "amazon": "bar_raiser", "aws": "bar_raiser", "uber": "bar_raiser",
    "salesforce": "bar_raiser", "palantir": "bar_raiser",
    "microsoft": "collaborator", "ibm": "collaborator", "adobe": "collaborator",
    "atlassian": "collaborator", "oracle": "collaborator",
    "stripe": "hustler", "robinhood": "hustler", "figma": "hustler",
    "notion": "hustler", "shopify": "hustler", "coinbase": "hustler",
    "goldman": "analyst", "goldman sachs": "analyst", "citadel": "analyst",
    "two sigma": "analyst", "jane street": "analyst", "bridgewater": "analyst"
}


# ─── Question Templates (Fallback) ──────────────────────────────────────────

GENERIC_QUESTIONS = {
    "technical": [
        "Explain the difference between processes and threads. When would you use each?",
        "How does a hash map work internally? What happens during a collision?",
        "Describe the CAP theorem and how it applies to distributed system design.",
        "What is the difference between SQL and NoSQL databases? When to use each?",
        "Explain how garbage collection works in your primary programming language.",
    ],
    "behavioral": [
        "Tell me about a time you dealt with a significant technical challenge. How did you approach it?",
        "Describe a situation where you had to push back on a product requirement. What happened?",
        "Give me an example of when you mentored a junior engineer. What was your approach?",
        "Tell me about a production incident you caused. How did you handle it?",
        "Describe a time you had to make a technical decision with incomplete information.",
    ],
    "system_design": [
        "Design a URL shortener like bit.ly.",
        "Design a notification system for a social media platform.",
        "How would you design a rate limiter?",
        "Design a cache system with LRU eviction.",
        "How would you design a distributed job queue?",
    ]
}


# ─── AI Question Generation ──────────────────────────────────────────────────

def generate_questions_with_ai(
    parsed_resume: dict,
    archetype: str = "challenger",
    num_questions: int = 10,
    target_company: Optional[str] = None,
    interview_type: str = "full"
) -> dict:
    """
    Generate highly personalized interview questions using Gemini AI.
    
    Args:
        parsed_resume: Structured resume data from resume_parser
        archetype: Interviewer personality style
        num_questions: Total questions to generate
        target_company: Specific company to tailor questions for
        interview_type: 'coding', 'system_design', 'behavioral', or 'full'
    
    Returns:
        Dict with categorized questions and metadata
    """
    genai.configure(api_key=os.getenv("GOOGLE_API_KEY"))
    model = genai.GenerativeModel(os.getenv('MODEL_NAME', 'models/gemini-2.5-flash'))
    
    archetype_data = ARCHETYPES.get(archetype, ARCHETYPES["challenger"])
    
    # Build context from resume
    skills = parsed_resume.get('technical_skills', {})
    projects = parsed_resume.get('projects', [])
    experience = parsed_resume.get('work_experience', [])
    seniority = parsed_resume.get('seniority_level', 'mid')
    
    # Serialize resume context
    resume_context = json.dumps({
        "skills": skills,
        "projects": projects[:3],  # Top 3 projects
        "recent_experience": experience[:2],  # Last 2 jobs
        "seniority": seniority,
        "strengths": parsed_resume.get('strengths', []),
        "potential_weaknesses": parsed_resume.get('potential_weaknesses', [])
    }, indent=2)
    
    company_context = f"The candidate is targeting {target_company}." if target_company else ""
    
    # Determine question distribution based on interview type
    if interview_type in ["coding", "coding_only"]:
        # FORCE PURE CODING QUESTIONS - NO SYSTEM DESIGN, NO ARCHITECTURE
        question_distribution = """
- coding_algorithm: pure algorithmic coding problems (arrays, strings, trees, graphs, dynamic programming)
- coding_implementation: implement specific functions, classes, or data structures from scratch
- complexity_analysis: analyze and optimize time/space complexity of code
- edge_cases: identify and handle edge cases in algorithmic solutions
"""
        # Override instructions for coding interviews
        coding_override = """
IMPORTANT - THIS IS A PURE CODING INTERVIEW:
You MUST generate ONLY algorithmic coding problems. 
DO NOT generate any questions about:
- System design or architecture
- Database design or scaling
- Cloud services or deployment
- Real-time systems or distributed systems
- Project architecture or technology choices
- Scaling to millions of users
- Trade-offs between technologies

Instead, generate questions like:
- "Implement a function to reverse a linked list"
- "Find the kth largest element in an array"
- "Design an LRU cache with O(1) operations"
- "Check if a string has all unique characters"
- "Find the longest palindromic substring"
- "Implement a queue using two stacks"
- "Detect if a linked list has a cycle"
- "Find the median of two sorted arrays"
- "Solve the Two Sum problem and optimize it"

All questions must be solvable with standard algorithms and data structures.
Each question should include clear problem statement and expected input/output.

The follow-up questions should be about optimizing the solution, handling edge cases,
or considering time/space complexity trade-offs - NOT about scaling to millions of users.
"""
    elif interview_type == "system_design":
        question_distribution = """
- architecture: system design questions tied to their project scale or general systems
- scalability: how to scale systems to handle more load (100x, 1000x)
- tradeoffs: discuss architectural tradeoffs and decisions (consistency vs availability, etc.)
- component_design: design specific components like databases, caches, message queues
- real_world: design systems like URL shortener, chat app, social media feed
"""
        coding_override = ""
    elif interview_type == "behavioral":
        question_distribution = """
- behavioral: STAR-format questions referencing their actual work experience
- leadership: questions about leading projects, mentoring, or taking initiative
- conflict: how they handle disagreements, challenges, or difficult situations
- failure: discuss a time they failed and what they learned
- motivation: why they're interested in this role/company
"""
        coding_override = ""
    else:  # full interview
        question_distribution = """
- technical_deep_dive: questions about their specific tech stack and decisions from projects
- architecture: system design questions tied to their project scale
- behavioral: STAR-format questions referencing their actual work
- bug_scenario: present a realistic bug in their domain (describe it textually)
- coding_algorithm: pure algorithmic coding problems
- scalability: how to scale their existing solutions
"""
        coding_override = ""
    
    # Build the prompt with appropriate instructions
    prompt = f"""
You are conducting a technical interview as "{archetype_data['name']}".

Your interviewing style: {archetype_data['style']}

{company_context}
Candidate seniority: {seniority}

Here is the candidate's background:
{resume_context}

{coding_override}

Generate {num_questions} highly personalized interview questions. 
Make them SPECIFIC to this candidate's actual experience — reference their real projects, technologies, and companies.

Return a JSON object with this structure:
{{
  "interview_context": "Brief 2-sentence description of your approach for this candidate",
  "questions": [
    {{
      "id": 1,
      "type": "{'coding_algorithm|coding_implementation|complexity_analysis' if interview_type in ['coding', 'coding_only'] else 'technical_deep_dive|architecture|behavioral|bug_scenario|system_design|coding_algorithm|coding_implementation|complexity_analysis'}",
      "category": "{'coding' if interview_type in ['coding', 'coding_only'] else 'coding|system_design|behavioral|culture_fit'}",
      "difficulty": "easy|medium|hard",
      "question": "The actual question text - make it specific to THEIR resume",
      "follow_ups": ["2-3 follow-up questions in your archetype's style"],
      "what_to_look_for": "What a good answer includes",
      "red_flags": "Warning signs in a bad answer",
      "time_allocation": "minutes recommended",
      "context": "Why this question is relevant to this specific candidate"
    }}
  ],
  "interview_plan": {{
    "opening": "How to start the interview",
    "focus_areas": ["Main areas to probe based on this resume"],
    "time_breakdown": {{
      "technical": "X minutes",
      {'"behavioral": "Y minutes",' if interview_type not in ['coding', 'coding_only'] else ''}
      "questions_for_candidate": "5 minutes"
    }}
  }}
}}

Question distribution for this "{interview_type}" interview:
{question_distribution}

Return ONLY valid JSON.
"""

    response = model.generate_content(prompt)
    response_text = response.text.strip()
    
    # Clean markdown if present
    if response_text.startswith('```'):
        response_text = re.sub(r'^```(?:json)?\n?', '', response_text)
        response_text = re.sub(r'\n?```$', '', response_text)
    
    return json.loads(response_text)


# ─── Single Question Generation (for live follow-ups) ────────────────────────

def generate_follow_up_question(
    conversation_history: list,
    archetype: str,
    parsed_resume: dict
) -> str:
    """
    Generate a contextual follow-up question based on conversation so far.
    Used during live interview sessions.
    """
    genai.configure(api_key=os.getenv('GOOGLE_API_KEY'))
    model = genai.GenerativeModel(os.getenv('MODEL_NAME', 'models/gemini-2.5-flash'))
    
    archetype_data = ARCHETYPES.get(archetype, ARCHETYPES["challenger"])
    
    history_text = "\n".join([
        f"{msg['role'].upper()}: {msg['content']}"
        for msg in conversation_history[-6:]  # Last 3 exchanges
    ])
    
    prompt = f"""
You are "{archetype_data['name']}" conducting a live interview.
Style: {archetype_data['style']}

Candidate background: {parsed_resume.get('summary', 'Software engineer')}
Key skills: {', '.join(parsed_resume.get('strengths', [])[:5])}

Recent conversation:
{history_text}

Generate ONE follow-up question that:
1. Directly responds to what the candidate just said
2. Follows your archetype's style
3. Probes deeper into an interesting or unclear point
4. Is concise (1-2 sentences max)

Return ONLY the question text, nothing else.
"""

    response = model.generate_content(prompt)
    return response.text.strip()


# ─── Fallback: Template-Based Generation ─────────────────────────────────────

def generate_questions_fallback(parsed_resume: dict, num_questions: int = 8) -> dict:
    """
    Generate questions without AI using templates and detected skills.
    Used when API key is not available.
    """
    skills = parsed_resume.get('technical_skills', {})
    all_skills = []
    for skill_list in skills.values():
        all_skills.extend(skill_list)
    
    questions = []
    q_id = 1
    
    # Technical questions based on detected skills
    skill_questions = {
        'python': "Explain the difference between generators and iterators in Python. When would you use a generator?",
        'javascript': "Explain the JavaScript event loop. How do async/await and Promises fit into it?",
        'react': "How does React's reconciliation algorithm work? What's the role of keys in lists?",
        'postgresql': "Explain EXPLAIN ANALYZE in PostgreSQL. How do you optimize a slow query?",
        'redis': "When would you use Redis over a traditional database? Describe eviction policies.",
        'docker': "What's the difference between a Docker image and container? How do layers work?",
        'aws': "Describe the difference between ECS, EKS, and Lambda. When to use each?",
        'mongodb': "Explain MongoDB's aggregation pipeline. How does it differ from SQL GROUP BY?",
    }
    
    for skill in all_skills[:3]:
        if skill.lower() in skill_questions:
            questions.append({
                "id": q_id,
                "type": "technical_deep_dive",
                "category": "technical",
                "difficulty": "medium",
                "question": skill_questions[skill.lower()],
                "follow_ups": ["What are the performance implications?", "Have you used this in production?"],
                "what_to_look_for": "Specific technical knowledge with practical examples",
                "time_allocation": "5",
                "context": f"Candidate listed {skill} as a skill"
            })
            q_id += 1
    
    # Add generic questions
    for q in random.sample(GENERIC_QUESTIONS['system_design'], min(2, len(GENERIC_QUESTIONS['system_design']))):
        questions.append({
            "id": q_id,
            "type": "architecture",
            "category": "system_design",
            "difficulty": "medium",
            "question": q,
            "follow_ups": ["How would you scale this?", "What are the failure points?"],
            "what_to_look_for": "Systematic thinking about trade-offs",
            "time_allocation": "15",
            "context": "General system design assessment"
        })
        q_id += 1
    
    for q in random.sample(GENERIC_QUESTIONS['behavioral'], min(3, len(GENERIC_QUESTIONS['behavioral']))):
        questions.append({
            "id": q_id,
            "type": "behavioral",
            "category": "behavioral",
            "difficulty": "medium",
            "question": q,
            "follow_ups": ["What was the outcome?", "What would you do differently?"],
            "what_to_look_for": "Specific examples, clear communication, ownership",
            "time_allocation": "5",
            "context": "Behavioral assessment"
        })
        q_id += 1
    
    return {
        "interview_context": f"Interview for {parsed_resume.get('seniority_level', 'mid')}-level candidate",
        "questions": questions[:num_questions],
        "interview_plan": {
            "opening": "Introduce yourself and ask candidate to walk through their background",
            "focus_areas": all_skills[:5] or ["General software engineering"],
            "time_breakdown": {
                "technical": "30 minutes",
                "behavioral": "20 minutes",
                "questions_for_candidate": "10 minutes"
            }
        }
    }


# ─── Main Entry Point ─────────────────────────────────────────────────────────

def generate_questions(
    parsed_resume: dict,
    archetype: str = "challenger",
    num_questions: int = 10,
    target_company: Optional[str] = None,
    interview_type: str = "full"
) -> dict:
    """
    Main function: generate personalized interview questions.
    Falls back to template-based generation if AI is unavailable.
    """
    # Auto-detect archetype from company name
    if target_company and not archetype:
        archetype = COMPANY_TO_ARCHETYPE.get(target_company.lower(), "challenger")
    
    if os.getenv('GOOGLE_API_KEY'):
        try:
            return generate_questions_with_ai(
                parsed_resume, archetype, num_questions, target_company, interview_type
            )
        except Exception as e:
            print(f"AI question generation failed, using fallback: {e}")
    
    return generate_questions_fallback(parsed_resume, num_questions)


def get_archetype_info(archetype_key: str) -> dict:
    """Get information about a specific interviewer archetype."""
    return ARCHETYPES.get(archetype_key, ARCHETYPES["challenger"])


def list_archetypes() -> dict:
    """Return all available archetypes with their metadata."""
    return {k: {
        "name": v["name"],
        "description": v["description"],
        "companies": v["companies"]
    } for k, v in ARCHETYPES.items()}