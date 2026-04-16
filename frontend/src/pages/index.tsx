/**
 * InterviewOS - Landing Page
 */
import { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';

export default function LandingPage() {
  const router = useRouter();
  const [hoveredFeature, setHoveredFeature] = useState<number | null>(null);

  const features = [
    { icon: '🎤', title: 'Voice-Based Simulation', desc: 'Respond verbally. AI analyzes filler words, pace, confidence, and clarity in real time.', stat: '94% more realistic than text-only' },
    { icon: '📄', title: 'Resume-to-Question Engine', desc: 'Upload your resume. Get questions about YOUR exact projects, stack, and decisions.', stat: '100% personalized questions' },
    { icon: '🤖', title: '5 Interviewer Archetypes', desc: 'Practice with The Challenger (Google), Bar Raiser (Amazon), Collaborator (Microsoft), and more.', stat: 'Matches real interview styles' },
    { icon: '📊', title: 'Professional Scorecards', desc: 'Get a detailed hire/no-hire signal with dimension scores after every session.', stat: 'Industry-calibrated ratings' },
  ];

  const archetypes = [
    { key: 'challenger', name: 'The Challenger', co: 'Google · Meta · LinkedIn', color: '#6366f1', emoji: '⚡' },
    { key: 'bar_raiser', name: 'The Bar Raiser', co: 'Amazon · Uber', color: '#f59e0b', emoji: '🎯' },
    { key: 'collaborator', name: 'The Collaborator', co: 'Microsoft · Adobe', color: '#10b981', emoji: '🤝' },
    { key: 'hustler', name: 'The Hustler', co: 'Stripe · Startups', color: '#ec4899', emoji: '🚀' },
    { key: 'analyst', name: 'The Analyst', co: 'Goldman · Citadel', color: '#f97316', emoji: '📐' },
  ];

  return (
    <div className="min-h-screen grid-bg" style={{ background: 'var(--os-bg)' }}>
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-4 glass border-b" style={{ borderColor: 'var(--os-border)' }}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center text-white font-bold text-sm">IO</div>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.1rem', color: 'var(--os-text)' }}>InterviewOS</span>
        </div>
        <div className="flex items-center gap-6">
          <button onClick={() => router.push('/dashboard')} style={{ color: 'var(--os-muted)', fontSize: '0.875rem', background: 'none', border: 'none', cursor: 'pointer' }} className="hover:text-white transition-colors">Dashboard</button>
          <span style={{ color: 'var(--os-muted)', fontSize: '0.875rem' }}>Pricing</span>
          <button onClick={() => router.push('/app')} className="px-4 py-2 rounded-lg text-white text-sm font-medium" style={{ background: 'var(--os-accent)' }}>Start Free</button>
        </div>
      </nav>

      <section className="pt-36 pb-20 px-8 max-w-6xl mx-auto text-center">
        <div className="mb-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs border" style={{ borderColor: 'rgba(99,102,241,0.4)', color: 'var(--os-accent-glow)', background: 'rgba(99,102,241,0.1)' }}>
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            Phase 1 Live — Resume-to-Question Engine + Voice Evaluation
          </span>
        </div>
        <h1 className="mb-6 leading-tight" style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2.5rem, 6vw, 5rem)', fontWeight: 800, color: 'var(--os-text)' }}>
          Stop Practicing.<br /><span style={{ color: 'var(--os-accent)' }}>Start Simulating.</span>
        </h1>
        <p className="max-w-2xl mx-auto mb-10 text-lg" style={{ color: 'var(--os-muted)', lineHeight: 1.7 }}>
          InterviewOS turns your resume into a personalized interview with an AI interviewer who asks about <em style={{ color: 'var(--os-text)' }}>your actual projects</em>, evaluates your voice responses, and gives the honest signal: <strong style={{ color: 'var(--os-accent)' }}>hire or no hire</strong>.
        </p>
        <div className="flex items-center justify-center gap-4 flex-wrap">
          <button onClick={() => router.push('/app')} className="px-8 py-4 rounded-xl text-white font-semibold text-lg transition-all hover:scale-105 glow-accent" style={{ background: 'var(--os-accent)', fontFamily: 'var(--font-display)' }}>Upload Resume & Start →</button>
          <button onClick={() => router.push('/app?demo=true')} className="px-8 py-4 rounded-xl font-semibold text-lg border transition-all hover:bg-white/5" style={{ borderColor: 'var(--os-border)', color: 'var(--os-muted)', fontFamily: 'var(--font-display)' }}>Try Demo</button>
        </div>
      </section>

      <section className="py-6 border-y" style={{ borderColor: 'var(--os-border)' }}>
        <div className="flex gap-4 px-8 overflow-x-auto pb-1 justify-center flex-wrap">
          {archetypes.map(a => (
            <div key={a.key} className="flex-shrink-0 flex items-center gap-3 px-5 py-3 rounded-xl border" style={{ borderColor: 'var(--os-border)', background: 'var(--os-surface)' }}>
              <span className="text-xl">{a.emoji}</span>
              <div>
                <div className="text-sm font-semibold" style={{ color: a.color, fontFamily: 'var(--font-display)' }}>{a.name}</div>
                <div className="text-xs" style={{ color: 'var(--os-muted)' }}>{a.co}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="py-20 px-8 max-w-6xl mx-auto">
        <h2 className="text-center mb-12 text-3xl font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>Everything Real Interviews Test</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((f, i) => (
            <div key={i} onMouseEnter={() => setHoveredFeature(i)} onMouseLeave={() => setHoveredFeature(null)} className="p-6 rounded-2xl border transition-all" style={{ borderColor: hoveredFeature === i ? 'rgba(99,102,241,0.5)' : 'var(--os-border)', background: hoveredFeature === i ? 'rgba(99,102,241,0.05)' : 'var(--os-surface)' }}>
              <div className="text-3xl mb-4">{f.icon}</div>
              <h3 className="text-lg font-bold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>{f.title}</h3>
              <p className="text-sm mb-4" style={{ color: 'var(--os-muted)', lineHeight: 1.6 }}>{f.desc}</p>
              <div className="text-xs font-mono px-3 py-1 rounded-full inline-block" style={{ background: 'rgba(99,102,241,0.1)', color: 'var(--os-accent-glow)' }}>{f.stat}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="py-20 px-8 text-center">
        <div className="max-w-2xl mx-auto p-12 rounded-3xl border" style={{ borderColor: 'rgba(99,102,241,0.3)', background: 'rgba(99,102,241,0.05)' }}>
          <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>Your Next Offer Starts Here</h2>
          <p className="mb-8" style={{ color: 'var(--os-muted)' }}>Upload your resume and be in a simulated interview in under 60 seconds.</p>
          <button onClick={() => router.push('/app')} className="px-10 py-4 rounded-xl text-white font-bold text-lg transition-all hover:scale-105" style={{ background: 'var(--os-accent)', fontFamily: 'var(--font-display)' }}>Start Interview Prep — Free →</button>
        </div>
      </section>

      <footer className="border-t py-8 px-8 text-center" style={{ borderColor: 'var(--os-border)', color: 'var(--os-muted)', fontSize: '0.8rem' }}>
        <span style={{ fontFamily: 'var(--font-mono)' }}>InterviewOS v1.0.0</span> — Built with Claude AI
      </footer>
    </div>
  );
}
