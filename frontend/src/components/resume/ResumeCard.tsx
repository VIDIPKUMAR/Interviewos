/**
 * InterviewOS - ResumeCard Component
 * Displays parsed resume data in a structured summary card.
 */

import { ParsedResume } from '../../types';

interface ResumeCardProps {
  resume: ParsedResume;
  onContinue: () => void;
}

const SENIORITY_COLORS: Record<string, string> = {
  junior: '#f59e0b',
  mid: '#6366f1',
  senior: '#10b981',
  staff: '#ec4899',
  principal: '#8b5cf6',
};

export default function ResumeCard({ resume, onContinue }: ResumeCardProps) {
  const allSkills = [
    ...(resume.technical_skills?.languages || []),
    ...(resume.technical_skills?.frameworks || []),
    ...(resume.technical_skills?.databases || []),
    ...(resume.technical_skills?.cloud || []),
  ].slice(0, 16);

  const seniorityColor = SENIORITY_COLORS[resume.seniority_level] || '#6366f1';

  return (
    <div className="w-full max-w-2xl mx-auto animate-slide-up">
      {/* Header */}
      <div className="rounded-t-xl p-6" style={{ background: '#111118', borderBottom: '1px solid #1e1e2e' }}>
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-green-400" />
              <span className="text-xs font-mono" style={{ color: '#10b981' }}>RESUME PARSED</span>
            </div>
            <h2 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              {resume.candidate_name || 'Your Profile'}
            </h2>
            {resume.summary && (
              <p className="mt-1 text-sm leading-relaxed" style={{ color: '#64748b' }}>
                {resume.summary}
              </p>
            )}
          </div>
          <div className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide"
               style={{ background: `${seniorityColor}18`, color: seniorityColor, border: `1px solid ${seniorityColor}30` }}>
            {resume.seniority_level}
          </div>
        </div>

        {/* Key stats */}
        <div className="flex gap-6 mt-4">
          {resume.years_of_experience && (
            <div>
              <div className="text-xl font-bold" style={{ color: '#6366f1' }}>
                {resume.years_of_experience}y
              </div>
              <div className="text-xs" style={{ color: '#64748b' }}>Experience</div>
            </div>
          )}
          <div>
            <div className="text-xl font-bold" style={{ color: '#6366f1' }}>
              {allSkills.length}
            </div>
            <div className="text-xs" style={{ color: '#64748b' }}>Skills Found</div>
          </div>
          <div>
            <div className="text-xl font-bold" style={{ color: '#6366f1' }}>
              {resume.projects?.length || 0}
            </div>
            <div className="text-xs" style={{ color: '#64748b' }}>Projects</div>
          </div>
          <div>
            <div className="text-xl font-bold" style={{ color: '#6366f1' }}>
              {resume.work_experience?.length || 0}
            </div>
            <div className="text-xs" style={{ color: '#64748b' }}>Roles</div>
          </div>
        </div>
      </div>

      {/* Skills */}
      {allSkills.length > 0 && (
        <div className="p-5" style={{ background: '#0d0d14', borderBottom: '1px solid #1e1e2e' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#64748b' }}>
            Detected Skills
          </h3>
          <div className="flex flex-wrap gap-2">
            {allSkills.map((skill) => (
              <span key={skill}
                    className="px-2.5 py-1 rounded text-xs font-mono"
                    style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.2)', color: '#818cf8' }}>
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Projects */}
      {resume.projects && resume.projects.length > 0 && (
        <div className="p-5" style={{ background: '#111118', borderBottom: '1px solid #1e1e2e' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#64748b' }}>
            Projects Detected
          </h3>
          <div className="space-y-2">
            {resume.projects.slice(0, 3).map((project, i) => (
              <div key={i} className="p-3 rounded-lg" style={{ background: '#0d0d14', border: '1px solid #1e1e2e' }}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold">{project.name}</span>
                  {project.team_size && (
                    <span className="text-xs font-mono" style={{ color: '#64748b' }}>
                      team of {project.team_size}
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: '#64748b' }}>
                  {project.description}
                </p>
                {project.technologies && project.technologies.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {project.technologies.slice(0, 5).map((tech) => (
                      <span key={tech} className="text-xs px-1.5 py-0.5 rounded font-mono"
                            style={{ background: '#1e1e2e', color: '#94a3b8' }}>
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interview Focus Areas */}
      {resume.interview_focus_areas && resume.interview_focus_areas.length > 0 && (
        <div className="p-5" style={{ background: '#0d0d14', borderBottom: '1px solid #1e1e2e' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#64748b' }}>
            AI Interview Focus
          </h3>
          <div className="space-y-2">
            {resume.interview_focus_areas.slice(0, 3).map((focus, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-5 h-5 rounded flex items-center justify-center text-xs flex-shrink-0 mt-0.5"
                     style={{ background: 'rgba(99,102,241,0.15)', color: '#6366f1' }}>
                  {i + 1}
                </div>
                <div>
                  <span className="text-sm font-semibold">{focus.area}</span>
                  <p className="text-xs mt-0.5" style={{ color: '#64748b' }}>{focus.reason}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CTA */}
      <div className="p-5 rounded-b-xl" style={{ background: '#111118' }}>
        <div className="flex items-center gap-2 mb-4 p-3 rounded-lg"
             style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
          <span className="text-green-400">✓</span>
          <span className="text-sm" style={{ color: '#10b981' }}>
            Profile ready — questions will be tailored to your specific experience
          </span>
        </div>
        <button
          onClick={onContinue}
          className="w-full py-3.5 rounded-lg font-bold text-base transition-all duration-200 hover:scale-[1.01]"
          style={{
            background: 'linear-gradient(135deg, #6366f1, #818cf8)',
            color: '#fff',
            fontFamily: 'var(--font-display)',
            boxShadow: '0 0 30px rgba(99,102,241,0.3)',
          }}
        >
          Configure My Interview →
        </button>
      </div>
    </div>
  );
}
