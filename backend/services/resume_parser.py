"""
InterviewOS - Resume Parser Service
Extracts structured information from resumes using NLP and AI.
Identifies skills, projects, experience, and generates targeted question seeds.
PRODUCTION VERSION - With robust PDF handling
"""

import re
import os
import json
from typing import Optional
import google.generativeai as genai

# Multiple PDF parser libraries for robustness
try:
    import PyPDF2
    PDF2_SUPPORT = True
except ImportError:
    PDF2_SUPPORT = False

try:
    import pdfplumber
    PDFPLUMBER_SUPPORT = True
except ImportError:
    PDFPLUMBER_SUPPORT = False

try:
    from docx import Document
    DOCX_SUPPORT = True
except ImportError:
    DOCX_SUPPORT = False


# ─── Robust PDF Extraction with Multiple Fallbacks ──────────────────────────

def extract_text_from_pdf_pypdf2(file_path: str) -> Optional[str]:
    """Extract text using PyPDF2 (most stable)."""
    if not PDF2_SUPPORT:
        return None
    
    try:
        text = ""
        with open(file_path, 'rb') as file:
            reader = PyPDF2.PdfReader(file)
            for page_num, page in enumerate(reader.pages):
                page_text = page.extract_text()
                if page_text and page_text.strip():
                    text += page_text + "\n"
                else:
                    # Some PDFs have text in a different format
                    try:
                        page_text = page.extract_text(0)  # Try with layout preservation
                        if page_text and page_text.strip():
                            text += page_text + "\n"
                    except:
                        pass
        return text.strip() if text.strip() else None
    except Exception as e:
        print(f"PyPDF2 extraction failed: {e}")
        return None


def extract_text_from_pdf_pdfplumber(file_path: str) -> Optional[str]:
    """Extract text using pdfplumber (better formatting but less stable)."""
    if not PDFPLUMBER_SUPPORT:
        return None
    
    try:
        text = ""
        with pdfplumber.open(file_path) as pdf:
            for page in pdf.pages:
                try:
                    page_text = page.extract_text()
                    if page_text and page_text.strip():
                        text += page_text + "\n"
                    else:
                        # Try extracting with different settings
                        page_text = page.extract_text(x_tolerance=1, y_tolerance=1)
                        if page_text and page_text.strip():
                            text += page_text + "\n"
                except Exception as page_error:
                    print(f"Error on page {page.page_number}: {page_error}")
                    continue
        return text.strip() if text.strip() else None
    except Exception as e:
        print(f"pdfplumber extraction failed: {e}")
        return None


def extract_text_from_pdf_fallback(file_path: str) -> str:
    """
    Ultimate fallback - try multiple methods and return best result.
    This ensures NO PDF is left unparsed.
    """
    # Method 1: PyPDF2 (most stable)
    text = extract_text_from_pdf_pypdf2(file_path)
    if text and len(text) > 100:  # Got meaningful text
        return text
    
    # Method 2: pdfplumber (better formatting)
    text = extract_text_from_pdf_pdfplumber(file_path)
    if text and len(text) > 100:
        return text
    
    # Method 3: If all else fails, use system command (last resort)
    try:
        import subprocess
        result = subprocess.run(['pdftotext', '-layout', file_path, '-'], 
                               capture_output=True, text=True, timeout=10)
        if result.stdout and len(result.stdout) > 100:
            return result.stdout
    except:
        pass
    
    # If everything fails, raise a helpful error
    raise ValueError(
        "Could not extract text from this PDF. "
        "The file may be scanned/image-based or corrupted. "
        "Please try: 1) Saving as a new PDF, 2) Converting to TXT, "
        "or 3) Using a different PDF."
    )


def extract_text_from_pdf(file_path: str) -> str:
    """Main PDF extraction function with automatic fallback."""
    return extract_text_from_pdf_fallback(file_path)


def extract_text_from_docx(file_path: str) -> str:
    """Extract raw text from a DOCX resume."""
    if not DOCX_SUPPORT:
        raise ImportError("python-docx not installed. Run: pip install python-docx")
    
    try:
        doc = Document(file_path)
        paragraphs = [para.text for para in doc.paragraphs if para.text.strip()]
        return "\n".join(paragraphs)
    except Exception as e:
        raise ValueError(f"Could not parse DOCX file: {e}")


def extract_text_from_txt(file_path: str) -> str:
    """Extract text from a plain text resume."""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            return f.read()
    except UnicodeDecodeError:
        # Try different encoding
        with open(file_path, 'r', encoding='latin-1') as f:
            return f.read()


def extract_resume_text(file_path: str) -> str:
    """
    Auto-detect file type and extract text accordingly.
    Supports PDF, DOCX, and TXT formats with robust error handling.
    """
    ext = os.path.splitext(file_path)[1].lower()
    
    extractors = {
        '.pdf': extract_text_from_pdf,
        '.docx': extract_text_from_docx,
        '.doc': extract_text_from_docx,
        '.txt': extract_text_from_txt,
    }
    
    extractor = extractors.get(ext)
    if not extractor:
        raise ValueError(f"Unsupported file format: {ext}. Use PDF, DOCX, or TXT.")
    
    try:
        return extractor(file_path)
    except Exception as e:
        # Wrap error with user-friendly message
        raise ValueError(f"Failed to parse {ext} file: {str(e)}")


# ─── AI-Powered Resume Analysis (using Gemini) ─────────────────────────────

def parse_resume_with_ai(resume_text: str) -> dict:
    """
    Use Gemini AI to deeply analyze a resume and extract structured data.
    Returns a rich dictionary of candidate information for question generation.
    """
    genai.configure(api_key=os.getenv("GOOGLE_API_KEY"))
    model = genai.GenerativeModel(os.getenv('MODEL_NAME', 'models/gemini-2.5-flash'))
    
    prompt = f"""
You are an expert technical recruiter and interview coach analyzing a candidate's resume.

Extract ALL relevant information and return a JSON object with this exact structure:

{{
  "candidate_name": "Full name if present",
  "contact": {{
    "email": "email if present",
    "linkedin": "linkedin URL if present",
    "github": "github URL if present"
  }},
  "summary": "2-3 sentence professional summary of the candidate",
  "years_of_experience": <number or null>,
  "seniority_level": "junior|mid|senior|staff|principal",
  "target_roles": ["list", "of", "suitable", "roles"],
  
  "technical_skills": {{
    "languages": ["Python", "JavaScript", etc],
    "frameworks": ["React", "Django", etc],
    "databases": ["PostgreSQL", "MongoDB", etc],
    "cloud": ["AWS", "GCP", "Azure", etc],
    "tools": ["Docker", "Git", "Kubernetes", etc],
    "concepts": ["REST APIs", "Microservices", "ML", etc]
  }},
  
  "projects": [
    {{
      "name": "Project name",
      "description": "What it does",
      "technologies": ["tech1", "tech2"],
      "scale": "description of scale/impact (users, data, etc)",
      "challenges": "technical challenges mentioned",
      "your_role": "what the candidate specifically did",
      "team_size": <number or null>,
      "interesting_aspects": ["interesting technical decisions or aspects"]
    }}
  ],
  
  "work_experience": [
    {{
      "company": "Company name",
      "role": "Job title",
      "duration": "X years Y months",
      "technologies": ["tech used"],
      "achievements": ["specific measurable achievements"],
      "responsibilities": ["key responsibilities"],
      "leadership": true/false
    }}
  ],
  
  "education": [
    {{
      "degree": "Degree name",
      "institution": "University name",
      "year": "graduation year",
      "relevant_coursework": ["CS concepts studied"]
    }}
  ],
  
  "strengths": ["list of clear technical strengths"],
  "potential_weaknesses": ["areas that might need probing in interview"],
  "unique_selling_points": ["what makes this candidate stand out"],
  
  "interview_focus_areas": [
    {{
      "area": "e.g., System Design",
      "reason": "Why to focus here",
      "suggested_depth": "surface|medium|deep"
    }}
  ]
}}

Resume text:
---
{resume_text}
---

Return ONLY valid JSON, no markdown, no explanations.
"""
    
    response = model.generate_content(prompt)
    response_text = response.text.strip()
    
    # Clean up any markdown code blocks if present
    if response_text.startswith('```'):
        response_text = re.sub(r'^```(?:json)?\n?', '', response_text)
        response_text = re.sub(r'\n?```$', '', response_text)
    
    try:
        parsed_data = json.loads(response_text)
        return parsed_data
    except json.JSONDecodeError as e:
        print(f"JSON parsing failed: {e}")
        print(f"Raw response: {response_text[:500]}")
        raise ValueError("AI returned invalid JSON")


# ─── Lightweight Fallback Parser (Enhanced) ────────────────────────────────

def extract_projects_with_regex(text: str) -> list:
    """Better project extraction using regex patterns."""
    projects = []
    
    # Look for project sections - common patterns
    project_section_patterns = [
        r'(?:^|\n)(?:PROJECTS?|Projects?)[:\s]+(.*?)(?=\n\n|\Z)',
        r'(?:^|\n)(?:PROJECTS?|Projects?)[:\s]+(.*?)(?=\n(?:EDUCATION|EXPERIENCE|SKILLS|WORK|\Z))',
        r'(?:^|\n)([A-Z][a-zA-Z\s]+?)(?:project|app|system)[:\s]+(.*?)(?=\n\n|\Z)',
    ]
    
    # First try to find project section
    project_text = ""
    for pattern in project_section_patterns:
        match = re.search(pattern, text, re.IGNORECASE | re.DOTALL)
        if match:
            project_text = match.group(1)
            break
    
    # If no project section found, look for bullet points with project names
    if not project_text:
        lines = text.split('\n')
        current_project = None
        
        for i, line in enumerate(lines):
            line = line.strip()
            if not line:
                continue
                
            # Check for project indicators
            if re.search(r'(?:project|app|system|platform)[:\s]', line.lower()) and len(line) < 100:
                if current_project:
                    projects.append(current_project)
                current_project = {
                    "name": line.strip(),
                    "description": "",
                    "technologies": []
                }
            elif current_project and line and not line.startswith(('-', '•', '*')) and len(line) > 20:
                current_project["description"] += " " + line
        
        if current_project:
            projects.append(current_project)
    
    # If we found a project section, parse it
    if project_text:
        lines = project_text.split('\n')
        current_project = None
        
        for line in lines:
            line = line.strip()
            if not line:
                continue
                
            # Check if line starts with bullet or dash (project title)
            if line.startswith(('-', '•', '*')) or re.match(r'^\d+\.', line):
                if current_project:
                    projects.append(current_project)
                # Extract project name
                project_name = re.sub(r'^[-•*\d.\s]+', '', line).split(':')[0].strip()
                current_project = {
                    "name": project_name,
                    "description": "",
                    "technologies": []
                }
            elif current_project and line:
                # Add to description
                current_project["description"] += " " + line
                
                # Extract technologies (look for capitalized words, common tech)
                tech_matches = re.findall(r'\b(?:Python|Java|JavaScript|TypeScript|React|Node|FastAPI|PyTorch|TensorFlow|OpenCV|PostgreSQL|MySQL|Redis|MongoDB|Firebase|AWS|GCP|Azure|Docker|Kubernetes|Git|REST|API)\b', line, re.IGNORECASE)
                for tech in tech_matches:
                    if tech.lower() not in [t.lower() for t in current_project["technologies"]]:
                        current_project["technologies"].append(tech)
        
        if current_project:
            projects.append(current_project)
    
    return projects


def parse_resume_lightweight(resume_text: str) -> dict:
    """
    Enhanced regex-based fallback parser.
    Extracts skills, projects, and experience with better patterns.
    """
    text_lower = resume_text.lower()
    
    # Expanded tech keywords
    tech_keywords = {
        'languages': ['python', 'javascript', 'typescript', 'java', 'c++', 'c#', 'go', 'rust', 
                      'ruby', 'swift', 'kotlin', 'scala', 'r', 'matlab', 'php', 'html', 'css'],
        'frameworks': ['react', 'angular', 'vue', 'node.js', 'express', 'django', 'flask', 
                       'fastapi', 'spring', 'rails', 'laravel', 'next.js', 'nuxt', 'tensorflow',
                       'pytorch', 'keras', 'opencv'],
        'databases': ['postgresql', 'mysql', 'mongodb', 'redis', 'elasticsearch', 'sqlite',
                      'dynamodb', 'cassandra', 'neo4j', 'firebase', 'supabase'],
        'cloud': ['aws', 'gcp', 'azure', 'heroku', 'vercel', 'netlify', 'digitalocean',
                  's3', 'ec2', 'lambda', 'kubernetes', 'docker'],
        'tools': ['docker', 'kubernetes', 'git', 'jenkins', 'terraform', 'ansible', 
                  'prometheus', 'grafana', 'kafka', 'rabbitmq', 'jira', 'postman']
    }
    
    detected_skills = {}
    for category, keywords in tech_keywords.items():
        detected = []
        for kw in keywords:
            if re.search(r'\b' + re.escape(kw) + r'\b', text_lower):
                detected.append(kw)
        if detected:
            detected_skills[category] = detected
    
    # Extract years of experience
    exp_patterns = [
        r'(\d+)\+?\s*years?\s*(?:of\s*)?(?:experience|exp)',
        r'(\d+)\+?\s*yrs?\s*(?:of\s*)?(?:experience|exp)',
        r'experience[:\s]+(\d+)\+?\s*years?',
    ]
    years_exp = None
    for pattern in exp_patterns:
        match = re.search(pattern, text_lower)
        if match:
            years_exp = int(match.group(1))
            break
    
    # Detect seniority
    seniority = 'mid'
    if any(k in text_lower for k in ['senior', 'staff', 'lead', 'principal', 'manager']):
        seniority = 'senior'
    elif any(k in text_lower for k in ['junior', 'entry', 'intern', 'graduate', 'fresher']):
        seniority = 'junior'
    
    # Extract projects
    projects = extract_projects_with_regex(resume_text)
    
    return {
        "candidate_name": None,
        "summary": "Resume parsed with enhanced extractor",
        "years_of_experience": years_exp,
        "seniority_level": seniority,
        "technical_skills": detected_skills,
        "projects": projects,
        "work_experience": [],
        "strengths": list(detected_skills.get('languages', [])) + list(detected_skills.get('frameworks', []))[:5],
        "potential_weaknesses": [],
        "unique_selling_points": [],
        "interview_focus_areas": [
            {"area": "Technical Skills", "reason": "Assess depth of listed technologies", "suggested_depth": "medium"}
        ]
    }


# ─── Main Parse Function ─────────────────────────────────────────────────────

def parse_resume(file_path: str, use_ai: bool = True) -> dict:
    """
    Main entry point: extract text from resume file and parse it.
    
    Args:
        file_path: Path to the resume file (PDF/DOCX/TXT)
        use_ai: Whether to use Gemini AI for deep analysis (requires API key)
    
    Returns:
        Structured dictionary of resume data
    """
    # 🔍 DEBUG: Check if API key is available
    print(f"🔑 ENV CHECK - GOOGLE_API_KEY exists: {bool(os.getenv('GOOGLE_API_KEY'))}")
    if os.getenv('GOOGLE_API_KEY'):
        print(f"🔑 Key starts with: {os.getenv('GOOGLE_API_KEY')[:10]}...")
    
    # Step 1: Extract raw text with robust error handling
    try:
        resume_text = extract_resume_text(file_path)
        print(f"🔍 Extracted {len(resume_text)} characters from resume")
        print(f"🔍 First 200 chars: {resume_text[:200].replace(chr(10), ' ')}")
    except Exception as e:
        print(f"❌ Extraction error: {e}")
        raise ValueError(f"Could not read resume file: {str(e)}")
    
    if not resume_text or not resume_text.strip():
        raise ValueError("Resume file appears to be empty or contains no extractable text.")
    
    # Step 2: Try AI parsing first (if enabled and key available)
    print(f"🔍 use_ai flag: {use_ai}")
    print(f"🔍 GOOGLE_API_KEY present: {bool(os.getenv('GOOGLE_API_KEY'))}")
    
    if use_ai and os.getenv('GOOGLE_API_KEY'):
        try:
            print("🚀 Attempting AI-powered resume parsing with Gemini...")
            parsed = parse_resume_with_ai(resume_text)
            print("✅ AI parsing successful!")
            print(f"✅ Found candidate: {parsed.get('candidate_name', 'Unknown')}")
            print(f"✅ Found {len(parsed.get('projects', []))} projects")
            print(f"✅ Found skills: {list(parsed.get('technical_skills', {}).keys())}")
        except Exception as e:
            print(f"❌ AI parsing failed: {e}")
            import traceback
            traceback.print_exc()
            print("⚠️ Using enhanced fallback parser...")
            parsed = parse_resume_lightweight(resume_text)
    else:
        print("⚠️ AI parsing disabled or no API key, using enhanced fallback parser")
        parsed = parse_resume_lightweight(resume_text)
    
    # Step 3: Always include raw text for downstream use
    parsed['raw_text'] = resume_text
    parsed['word_count'] = len(resume_text.split())
    parsed['parsing_method'] = 'ai' if use_ai and os.getenv('GOOGLE_API_KEY') and 'candidate_name' in parsed else 'fallback'
    
    return parsed


# ─── Demo / Testing ─────────────────────────────────────────────────────────

if __name__ == "__main__":
    # Test with a file
    import sys
    if len(sys.argv) > 1:
        result = parse_resume(sys.argv[1])
        print(json.dumps(result, indent=2))
    else:
        print("Usage: python resume_parser.py <resume_file>")