/**
 * InterviewOS - ResumeUploader Component
 * Drag-and-drop resume uploader with real-time parsing status.
 */

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { resumeApi } from '../../lib/api';
import { ParsedResume } from '../../types';

interface ResumeUploaderProps {
  onParsed: (data: ParsedResume, resumeId: string) => void;
}

type UploadStatus = 'idle' | 'uploading' | 'parsing' | 'success' | 'error';

const STATUS_MESSAGES: Record<UploadStatus, string> = {
  idle: 'Drop your resume here',
  uploading: 'Uploading resume...',
  parsing: 'AI is analyzing your resume...',
  success: 'Resume parsed successfully!',
  error: 'Failed to parse resume',
};

const PARSING_STEPS = [
  'Reading document structure...',
  'Extracting technical skills...',
  'Analyzing project complexity...',
  'Identifying work experience...',
  'Generating interview focus areas...',
  'Building your question profile...',
];

export default function ResumeUploader({ onParsed }: ResumeUploaderProps) {
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [parsingStep, setParsingStep] = useState(0);
  const [showTextInput, setShowTextInput] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);

  const simulateParsingSteps = () => {
    let step = 0;
    const interval = setInterval(() => {
      step++;
      setParsingStep(step);
      if (step >= PARSING_STEPS.length - 1) clearInterval(interval);
    }, 600);
    return interval;
  };

  const handleFile = useCallback(async (file: File) => {
    setError(null);
    setFileName(file.name);
    setStatus('uploading');

    const stepInterval = simulateParsingSteps();
    setStatus('parsing');

    try {
      const result = await resumeApi.upload(file);
      clearInterval(stepInterval);
      setStatus('success');
      onParsed(result.parsed_data, result.resume_id);
    } catch (err: any) {
      clearInterval(stepInterval);
      setStatus('error');
      setError(err.response?.data?.error || 'Upload failed. Is the backend running?');
    }
  }, [onParsed]);

  const handlePasteSubmit = async () => {
    if (pastedText.trim().length < 50) {
      setError('Please paste more content (at least 50 characters).');
      return;
    }
    setError(null);
    setFileName('pasted-resume.txt');
    const stepInterval = simulateParsingSteps();
    setStatus('parsing');
    try {
      const result = await resumeApi.parseText(pastedText);
      clearInterval(stepInterval);
      setStatus('success');
      onParsed(result.parsed_data, result.resume_id);
    } catch (err: any) {
      clearInterval(stepInterval);
      setStatus('error');
      setError(err.response?.data?.error || 'Parse failed. Is the backend running?');
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/msword': ['.doc'],
      'text/plain': ['.txt'],
    },
    maxFiles: 1,
    maxSize: 16 * 1024 * 1024,
    onDrop: (accepted) => {
      if (accepted.length > 0) handleFile(accepted[0]);
    },
    onDropRejected: (rejections) => {
      setError(rejections[0]?.errors[0]?.message || 'Invalid file type. Use PDF, DOCX, or TXT.');
      setStatus('error');
    },
    disabled: status === 'parsing' || status === 'uploading',
  });

  if (status === 'parsing' || status === 'uploading') {
    return (
      <div className="w-full max-w-xl mx-auto">
        <div className="rounded-xl p-8" style={{ border: '1px solid #1e1e2e', background: '#111118' }}>
          {/* File name */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded flex items-center justify-center text-lg"
                 style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)' }}>
              📄
            </div>
            <div>
              <p className="font-semibold text-sm">{fileName}</p>
              <p className="text-xs font-mono" style={{ color: '#6366f1' }}>Processing...</p>
            </div>
          </div>

          {/* Parsing steps */}
          <div className="space-y-3">
            {PARSING_STEPS.map((step, i) => (
              <div key={i} className="flex items-center gap-3 transition-all duration-300"
                   style={{ opacity: i <= parsingStep ? 1 : 0.3 }}>
                <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-xs"
                     style={{
                       background: i < parsingStep ? '#10b981' : i === parsingStep ? 'rgba(99,102,241,0.3)' : 'transparent',
                       border: i < parsingStep ? '1px solid #10b981' : '1px solid #1e1e2e',
                     }}>
                  {i < parsingStep ? '✓' : i === parsingStep ?
                    <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" /> : null}
                </div>
                <span className="text-sm font-mono"
                      style={{ color: i < parsingStep ? '#10b981' : i === parsingStep ? '#e2e8f0' : '#475569' }}>
                  {step}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-6 h-1 rounded-full overflow-hidden" style={{ background: '#1e1e2e' }}>
            <div className="h-full rounded-full transition-all duration-700"
                 style={{
                   width: `${((parsingStep + 1) / PARSING_STEPS.length) * 100}%`,
                   background: 'linear-gradient(90deg, #6366f1, #818cf8)',
                 }} />
          </div>
        </div>
      </div>
    );
  }

  if (showTextInput) {
    return (
      <div className="w-full max-w-xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm">Paste Resume Text</h3>
          <button onClick={() => setShowTextInput(false)} className="text-xs" style={{ color: '#6366f1' }}>
            ← Back to upload
          </button>
        </div>
        <textarea
          value={pastedText}
          onChange={(e) => setPastedText(e.target.value)}
          placeholder="Paste your resume content here..."
          rows={14}
          className="w-full p-4 rounded-xl text-sm font-mono resize-none outline-none focus:ring-2"
          style={{
            background: '#111118',
            border: '1px solid #1e1e2e',
            color: '#e2e8f0',
            '--tw-ring-color': '#6366f1',
          } as any}
        />
        {error && <p className="text-xs" style={{ color: '#ef4444' }}>{error}</p>}
        <button
          onClick={handlePasteSubmit}
          disabled={pastedText.trim().length < 50}
          className="w-full py-3 rounded-lg font-semibold text-sm transition-all hover:scale-[1.01] disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: 'linear-gradient(135deg, #6366f1, #818cf8)', color: '#fff' }}
        >
          Parse Resume →
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl mx-auto space-y-4">
      {/* Dropzone */}
      <div
        {...getRootProps()}
        className="rounded-xl p-10 text-center cursor-pointer transition-all duration-200"
        style={{
          border: `2px dashed ${isDragActive ? '#6366f1' : '#1e1e2e'}`,
          background: isDragActive ? 'rgba(99,102,241,0.05)' : '#111118',
          transform: isDragActive ? 'scale(1.01)' : 'scale(1)',
        }}
      >
        <input {...getInputProps()} />
        <div className="text-4xl mb-4">
          {status === 'error' ? '⚠️' : isDragActive ? '📥' : '📄'}
        </div>
        <p className="font-semibold mb-1" style={{ fontFamily: 'var(--font-display)' }}>
          {isDragActive ? 'Drop it here!' : STATUS_MESSAGES[status]}
        </p>
        <p className="text-xs" style={{ color: '#64748b' }}>
          PDF, DOCX, or TXT · Max 16MB
        </p>
        {error && (
          <p className="mt-3 text-xs px-3 py-2 rounded" style={{ color: '#ef4444', background: 'rgba(239,68,68,0.1)' }}>
            {error}
          </p>
        )}
      </div>

      {/* Or paste text */}
      <div className="text-center">
        <span className="text-xs" style={{ color: '#475569' }}>or{' '}</span>
        <button
          onClick={() => setShowTextInput(true)}
          className="text-xs underline transition-colors"
          style={{ color: '#6366f1' }}
        >
          paste resume text
        </button>
      </div>
    </div>
  );
}
