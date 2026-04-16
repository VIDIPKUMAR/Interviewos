/**
 * InterviewOS - InterviewConfigurator Component
 * Let the user choose their archetype, target company, role, and interview type.
 */

import { useState } from 'react';
import { InterviewConfig, ArchetypeKey } from '../../types';

interface InterviewConfiguratorProps {
  onStart: (config: InterviewConfig) => void;
  candidateName?: string;
  seniority?: string;
}

const ARCHETYPES: Array<{
  key: ArchetypeKey;
  name: string;
  subtitle: string;
  icon: string;
  companies: string[];
  color: string;
  traits: string[];
}> = [
  {
    key: 'challenger',
    name: 'The Challenger',
    subtitle: 'Friendly but relentless',
    icon: '⬡',
    companies: ['Google', 'Meta', 'LinkedIn'],
    color: '#6366f1',
    traits: ['Scales complexity', '"What else?"', 'Edge cases'],
  },
  {
    key: 'bar_raiser',
    name: 'The Bar Raiser',
    subtitle: 'Principles-focused, direct',
    icon: '◈',
    companies: ['Amazon', 'Uber', 'Palantir'],
    color: '#f59e0b',
    traits: ['Leadership Principles', 'Ownership focus', 'Specific examples'],
  },
  {
    key: 'collaborator',
    name: 'The Collaborator',
    subtitle: 'Mentoring, hints available',
    icon: '◆',
    companies: ['Microsoft', 'IBM', 'Adobe'],
    color: '#10b981',
    traits: ['Gives hints', 'Pair-programming', 'Supportive'],
  },
  {
    key: 'hustler',
    name: 'The Hustler',
    subtitle: 'Fast-paced, product-minded',
    icon: '◉',
    companies: ['Stripe', 'Figma', 'Startups'],
    color: '#ec4899',
    traits: ['Speed matters', 'Business impact', 'Ship it'],
  },
  {
    key: 'analyst',
    name: 'The Analyst',
    subtitle: 'Precision and rigor',
    icon: '◇',
    companies: ['Goldman', 'Citadel', 'Jane Street'],
    color: '#22d3ee',
    traits: ['Prove complexity', 'Time pressure', 'Exact answers'],
  },
];

const INTERVIEW_TYPES = [
  { value: 'full', label: 'Full Interview', desc: 'Coding + System Design + Behavioral' },
  { value: 'coding', label: 'Coding Only', desc: 'Algorithms & data structures' },
  { value: 'system_design', label: 'System Design', desc: 'Architecture & scalability' },
  { value: 'behavioral', label: 'Behavioral', desc: 'STAR format, leadership, teamwork' },
];

const QUESTION_COUNTS = [4, 6, 8, 10];

export default function InterviewConfigurator({ onStart, candidateName, seniority }: InterviewConfiguratorProps) {
  const [selectedArchetype, setSelectedArchetype] = useState<ArchetypeKey>('challenger');
  const [targetCompany, setTargetCompany] = useState('');
  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [interviewType, setInterviewType] = useState<InterviewConfig['interviewType']>('full');
  const [numQuestions, setNumQuestions] = useState(8);

  const selected = ARCHETYPES.find(a => a.key === selectedArchetype)!;

  const handleStart = () => {
    onStart({
      archetype: selectedArchetype,
      targetCompany: targetCompany.trim() || undefined,
      targetRole: targetRole.trim() || 'Software Engineer',
      interviewType,
      numQuestions,
    });
  };

  return (
    <div className="w-full max-w-2xl mx-auto animate-slide-up space-y-6">
      {/* Greeting */}
      <div>
        <h2 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
          Configure Your Interview
          {candidateName && <span style={{ color: '#6366f1' }}>, {candidateName.split(' ')[0]}</span>}
        </h2>
        <p className="text-sm mt-1" style={{ color: '#64748b' }}>
          Choose your interviewer archetype and target. Questions will adapt to your {seniority || 'mid'}-level profile.
        </p>
      </div>

      {/* Archetype selection */}
      <div>
        <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#64748b' }}>
          Choose Interviewer Style
        </h3>
        <div className="grid grid-cols-1 gap-2">
          {ARCHETYPES.map((arch) => {
            const isSelected = arch.key === selectedArchetype;
            return (
              <button
                key={arch.key}
                onClick={() => setSelectedArchetype(arch.key)}
                className="flex items-center gap-4 p-4 rounded-xl text-left transition-all duration-150"
                style={{
                  background: isSelected ? `${arch.color}10` : '#111118',
                  border: `1px solid ${isSelected ? arch.color : '#1e1e2e'}`,
                  transform: isSelected ? 'scale(1.005)' : 'scale(1)',
                }}
              >
                <span className="text-2xl flex-shrink-0" style={{ color: arch.color }}>{arch.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm" style={{ fontFamily: 'var(--font-display)' }}>
                      {arch.name}
                    </span>
                    <span className="text-xs" style={{ color: '#64748b' }}>— {arch.subtitle}</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {arch.traits.map(t => (
                      <span key={t} className="text-xs px-2 py-0.5 rounded-full font-mono"
                            style={{ background: `${arch.color}15`, color: arch.color }}>
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-xs" style={{ color: '#475569' }}>
                    {arch.companies.slice(0, 2).join(', ')}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Target company + role */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-mono uppercase tracking-widest mb-2" style={{ color: '#64748b' }}>
            Target Company (optional)
          </label>
          <input
            type="text"
            value={targetCompany}
            onChange={(e) => setTargetCompany(e.target.value)}
            placeholder="e.g. Google, Stripe..."
            className="w-full px-3 py-2.5 rounded-lg text-sm outline-none transition-colors"
            style={{
              background: '#0d0d14',
              border: '1px solid #1e1e2e',
              color: '#e2e8f0',
            }}
          />
        </div>
        <div>
          <label className="block text-xs font-mono uppercase tracking-widest mb-2" style={{ color: '#64748b' }}>
            Target Role
          </label>
          <input
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Software Engineer"
            className="w-full px-3 py-2.5 rounded-lg text-sm outline-none transition-colors"
            style={{
              background: '#0d0d14',
              border: '1px solid #1e1e2e',
              color: '#e2e8f0',
            }}
          />
        </div>
      </div>

      {/* Interview type */}
      <div>
        <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#64748b' }}>
          Interview Type
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {INTERVIEW_TYPES.map((type) => {
            const isSelected = interviewType === type.value;
            return (
              <button
                key={type.value}
                onClick={() => setInterviewType(type.value as any)}
                className="p-3 rounded-lg text-left transition-all duration-150"
                style={{
                  background: isSelected ? 'rgba(99,102,241,0.1)' : '#111118',
                  border: `1px solid ${isSelected ? '#6366f1' : '#1e1e2e'}`,
                }}
              >
                <div className="font-semibold text-sm" style={{ color: isSelected ? '#818cf8' : '#e2e8f0' }}>
                  {type.label}
                </div>
                <div className="text-xs mt-0.5" style={{ color: '#64748b' }}>{type.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Question count */}
      <div>
        <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#64748b' }}>
          Number of Questions
        </h3>
        <div className="flex gap-2">
          {QUESTION_COUNTS.map((count) => (
            <button
              key={count}
              onClick={() => setNumQuestions(count)}
              className="w-14 py-2 rounded-lg text-sm font-mono font-bold transition-all"
              style={{
                background: numQuestions === count ? '#6366f1' : '#111118',
                border: `1px solid ${numQuestions === count ? '#6366f1' : '#1e1e2e'}`,
                color: numQuestions === count ? '#fff' : '#94a3b8',
              }}
            >
              {count}
            </button>
          ))}
        </div>
      </div>

      {/* Start button */}
      <div className="rounded-xl p-4" style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-sm font-semibold">{selected.name}</div>
            <div className="text-xs" style={{ color: '#64748b' }}>
              {numQuestions} questions · {interviewType.replace('_', ' ')} 
              {targetCompany ? ` · ${targetCompany}` : ''}
            </div>
          </div>
          <span className="text-2xl" style={{ color: selected.color }}>{selected.icon}</span>
        </div>
        <button
          onClick={handleStart}
          className="w-full py-4 rounded-lg font-bold text-base transition-all duration-200 hover:scale-[1.01]"
          style={{
            background: `linear-gradient(135deg, ${selected.color}, ${selected.color}cc)`,
            color: '#fff',
            fontFamily: 'var(--font-display)',
            boxShadow: `0 0 30px ${selected.color}40`,
          }}
        >
          Start Interview with {selected.name} →
        </button>
      </div>
    </div>
  );
}
