/**
 * InterviewOS - InterviewConfig page component
 * Wraps InterviewConfigurator and passes parsed resume context.
 */
import InterviewConfigurator from './InterviewConfigurator';
import { ParsedResume, InterviewConfig as IConfig } from '../../types';

interface Props {
  parsedResume: ParsedResume;
  onConfigReady: (config: IConfig) => void;
  onBack: () => void;
}

export default function InterviewConfig({ parsedResume, onConfigReady, onBack }: Props) {
  return (
    <div className="min-h-screen flex items-start justify-center px-4 py-12">
      <div className="w-full max-w-3xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Configure Your Interview
          </h1>
          <p style={{ color: 'var(--os-muted)' }}>
            Choose your interviewer style and target company.
            {parsedResume.candidate_name && (
              <span style={{ color: 'var(--os-accent-glow)' }}> Ready for you, {parsedResume.candidate_name.split(' ')[0]}.</span>
            )}
          </p>
        </div>

        {/* Resume summary chip */}
        <div className="flex items-center gap-3 p-4 rounded-xl mb-6 text-sm"
          style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
          <span className="text-green-400">✓</span>
          <span style={{ color: 'var(--os-muted)' }}>Resume analyzed:</span>
          <span style={{ color: 'var(--os-text)' }} className="capitalize">{parsedResume.seniority_level} engineer</span>
          <span style={{ color: 'var(--os-border)' }}>•</span>
          <span style={{ color: 'var(--os-text)' }}>
            {[
              ...(parsedResume.technical_skills?.languages || []),
              ...(parsedResume.technical_skills?.frameworks || []),
            ].slice(0, 4).join(', ')}
          </span>
          <button onClick={onBack} className="ml-auto text-xs underline" style={{ color: 'var(--os-muted)' }}>
            Change resume
          </button>
        </div>

        <InterviewConfigurator
          onStart={onConfigReady}
          candidateName={parsedResume.candidate_name}
          seniority={parsedResume.seniority_level}
        />
      </div>
    </div>
  );
}
