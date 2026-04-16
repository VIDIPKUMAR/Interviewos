/**
 * InterviewOS — Settings (/settings)
 *
 * Protected by Clerk middleware.
 * Account info and preferences. Clerk's <UserProfile /> component handles
 * password changes, OAuth connections, and email management natively —
 * we just embed it in the InterviewOS design shell.
 */

import { useState } from 'react';
import { useRouter } from 'next/router';
import { useUser, useClerk, UserProfile } from '@clerk/nextjs';
import { Settings, CreditCard, Trash2, Zap, Check } from 'lucide-react';
import Link from 'next/link';

function Section({
  title, icon: Icon, children, id,
}: {
  title: string; icon: React.ElementType; children: React.ReactNode; id?: string;
}) {
  return (
    <div id={id} className="rounded-2xl overflow-hidden"
      style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
      <div className="flex items-center gap-2 px-5 py-4"
        style={{ borderBottom: '1px solid var(--os-border)' }}>
        <Icon size={15} style={{ color: '#64748b' }} />
        <h2 className="font-semibold text-sm"
          style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
          {title}
        </h2>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const [showClerkProfile, setShowClerkProfile] = useState(false);

  // Middleware handles redirect but belt-and-suspenders here
  if (isLoaded && !isSignedIn) {
    router.push('/');
    return null;
  }

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--os-bg)' }}>
        <div className="w-10 h-10 rounded-full border-2 animate-spin"
          style={{ borderColor: 'rgba(99,102,241,0.2)', borderTopColor: '#6366f1' }} />
      </div>
    );
  }

  const displayName = user?.firstName && user?.lastName
    ? `${user.firstName} ${user.lastName}`
    : user?.firstName
    || user?.emailAddresses[0]?.emailAddress?.split('@')[0]
    || 'Interviewer';

  const email = user?.primaryEmailAddress?.emailAddress ?? '';

  return (
    <div className="min-h-screen grid-bg" style={{ background: 'var(--os-bg)' }}>
      <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
        <h1 className="text-3xl font-bold"
          style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
          Settings
        </h1>

        {/* Account — managed by Clerk */}
        <Section title="Account" icon={Settings}>
          <div className="space-y-4">
            {/* Read-only summary */}
            <div className="flex items-center gap-4">
              {user?.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.imageUrl} alt={displayName}
                  className="w-14 h-14 rounded-full object-cover"
                  style={{ border: '2px solid rgba(99,102,241,0.3)' }} />
              ) : (
                <div className="w-14 h-14 rounded-full flex items-center justify-center text-white font-bold text-lg"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#818cf8)' }}>
                  {displayName[0]?.toUpperCase()}
                </div>
              )}
              <div>
                <div className="font-semibold" style={{ color: 'var(--os-text)', fontFamily: 'var(--font-display)' }}>
                  {displayName}
                </div>
                <div className="text-sm" style={{ color: '#64748b' }}>{email}</div>
                {user?.externalAccounts?.[0] && (
                  <div className="text-xs mt-0.5 capitalize" style={{ color: '#334155' }}>
                    via {user.externalAccounts[0].provider.replace('oauth_', '')}
                  </div>
                )}
              </div>
            </div>

            {/* Manage via Clerk's hosted UI */}
            {!showClerkProfile ? (
              <button
                onClick={() => setShowClerkProfile(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:opacity-90"
                style={{ background: 'var(--os-accent)', color: 'white' }}>
                <Settings size={13} />
                Manage Account (name, password, OAuth)
              </button>
            ) : (
              <div>
                <button
                  onClick={() => setShowClerkProfile(false)}
                  className="text-xs mb-4 underline" style={{ color: '#64748b' }}>
                  ← Close
                </button>
                {/* Clerk's built-in profile component — handles everything */}
                <UserProfile
                  appearance={{
                    variables: {
                      colorPrimary: '#6366f1',
                      colorBackground: '#111118',
                      colorInputBackground: '#0d0d14',
                      colorText: '#e2e8f0',
                      borderRadius: '12px',
                    },
                  }}
                />
              </div>
            )}
          </div>
        </Section>

        {/* Subscription */}
        <Section title="Subscription" icon={CreditCard} id="upgrade">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold" style={{ color: 'var(--os-text)' }}>Free Plan</div>
                <div className="text-xs mt-0.5" style={{ color: '#64748b' }}>
                  5 interviews/month · Basic scorecard
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-mono font-bold"
                style={{ background: 'rgba(100,116,139,0.15)', color: '#64748b' }}>
                FREE
              </span>
            </div>

            <div className="space-y-1.5">
              {[
                'Voice recording + AI evaluation',
                'Resume-to-question engine',
                '5 interviewer archetypes',
                'Basic scorecard',
              ].map(f => (
                <div key={f} className="flex items-center gap-2 text-sm" style={{ color: '#94a3b8' }}>
                  <Check size={12} style={{ color: '#10b981', flexShrink: 0 }} />
                  {f}
                </div>
              ))}
            </div>

            <div className="pt-3" style={{ borderTop: '1px solid var(--os-border)' }}>
              <p className="text-sm mb-3" style={{ color: '#64748b' }}>
                Upgrade for unlimited interviews, Phase 2 whiteboard + stress monitor, and deep analytics.
              </p>
              <button
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:scale-[1.02]"
                style={{ background: 'linear-gradient(135deg,#6366f1,#818cf8)', boxShadow: '0 0 16px rgba(99,102,241,0.3)' }}
                onClick={() => alert('Stripe integration coming soon!')}>
                <Zap size={13} />Upgrade to Pro — $29/month
              </button>
            </div>
          </div>
        </Section>

        {/* Danger zone */}
        <Section title="Danger Zone" icon={Trash2}>
          <p className="text-sm mb-4" style={{ color: '#64748b' }}>
            Signing out will end your current session. Your interview data in localStorage will remain
            on this device. To fully delete your account, use the Account settings above.
          </p>
          <button
            onClick={async () => {
              if (!window.confirm('Sign out of InterviewOS?')) return;
              await signOut();
              router.push('/');
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:bg-red-900/30"
            style={{ border: '1px solid rgba(239,68,68,0.4)', color: '#f87171' }}>
            <Trash2 size={13} />Sign Out
          </button>
        </Section>
      </div>
    </div>
  );
}
