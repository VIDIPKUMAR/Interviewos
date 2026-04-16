/**
 * InterviewOS - TypeScript Type Definitions
 */

// ─── Resume Types ──────────────────────────────────────────────────────────────

export interface TechnicalSkills {
  languages?: string[];
  frameworks?: string[];
  databases?: string[];
  cloud?: string[];
  tools?: string[];
  concepts?: string[];
}

export interface Project {
  name: string;
  description: string;
  technologies: string[];
  scale?: string;
  challenges?: string;
  your_role?: string;
  team_size?: number;
  interesting_aspects?: string[];
}

export interface WorkExperience {
  company: string;
  role: string;
  duration: string;
  technologies: string[];
  achievements: string[];
  responsibilities: string[];
  leadership: boolean;
}

export interface ParsedResume {
  candidate_name?: string;
  summary?: string;
  years_of_experience?: number;
  seniority_level: 'junior' | 'mid' | 'senior' | 'staff' | 'principal';
  target_roles?: string[];
  technical_skills: TechnicalSkills;
  projects: Project[];
  work_experience: WorkExperience[];
  strengths: string[];
  potential_weaknesses: string[];
  unique_selling_points: string[];
  interview_focus_areas: Array<{
    area: string;
    reason: string;
    suggested_depth: string;
  }>;
  raw_text?: string;
  word_count?: number;
}

// ─── Interview Types ───────────────────────────────────────────────────────────

export interface Question {
  id: number;
  type: 'technical_deep_dive' | 'architecture' | 'behavioral' | 'bug_scenario' | 'system_design' | 'coding';
  category: 'coding' | 'system_design' | 'behavioral' | 'culture_fit';
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  follow_ups: string[];
  what_to_look_for: string;
  red_flags?: string;
  time_allocation: string;
  context?: string;
}

export type ArchetypeKey = 'challenger' | 'bar_raiser' | 'collaborator' | 'hustler' | 'analyst';

export interface Archetype {
  name: string;
  description: string;
  companies: string[];
}

export interface InterviewSession {
  session_id: string;
  total_questions: number;
  archetype: Archetype;
  interview_context: string;
  first_question: Question;
}

// ─── Evaluation Types ─────────────────────────────────────────────────────────

export type HiringSignal = 'strong_hire' | 'hire' | 'lean_hire' | 'no_hire' | 'strong_no_hire';

export interface DimensionScore {
  score: number;
  comment: string;
}

export interface TextQuality {
  word_count: number;
  sentence_count: number;
  filler_word_count: number;
  filler_words_found: Array<{ word: string; count: number }>;
  filler_rate: number;
  estimated_duration_seconds: number;
  has_structure: boolean;
}

export interface Evaluation {
  overall_score: number;
  hiring_signal: HiringSignal;
  one_line_summary: string;
  dimension_scores: {
    technical_correctness: DimensionScore;
    completeness: DimensionScore;
    communication_clarity: DimensionScore;
    depth_of_knowledge: DimensionScore;
    practical_experience: DimensionScore;
  };
  strengths: string[];
  improvements: string[];
  ideal_answer_summary?: string;
  coaching_tip: string;
  comparison_to_level?: string;
  specific_corrections?: Array<{ issue: string; correction: string }>;
  text_quality: TextQuality;
}

// ─── App State Types ───────────────────────────────────────────────────────────

export type AppStep = 'landing' | 'upload' | 'configure' | 'interview' | 'results';

export interface InterviewConfig {
  archetype: ArchetypeKey;
  targetCompany?: string;
  targetRole?: string;
  interviewType: 'full' | 'coding' | 'system_design' | 'behavioral';
  numQuestions: number;
}

// ─── Scorecard Types ──────────────────────────────────────────────────────────

export interface Scorecard {
  scorecard_title: string;
  candidate_name: string;
  overall_score: number;
  final_recommendation: string;
  confidence: 'high' | 'medium' | 'low';
  round_scores: Array<{
    round: string;
    type: string;
    score: number;
    signal: string;
    summary: string;
  }>;
  dimension_averages: {
    technical_skills: number;
    communication: number;
    problem_solving: number;
    culture_fit: number;
    leadership_potential: number;
  };
  key_strengths: string[];
  areas_for_growth: string[];
  interviewer_notes: string;
  next_steps: string[];
  readiness_percentage: number;
  estimated_ready_date: string;
}
