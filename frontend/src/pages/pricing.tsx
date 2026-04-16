/**
 * InterviewOS — Pricing Page
 * Displays subscription plans with feature comparison and Stripe checkout.
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { Check, Zap, Crown, Building2, ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSubscription } from '../hooks/useSubscription';

const tiers = [
  {
    key: 'free',
    name: 'Free',
    icon: Zap,
    price: '$0',
    interval: 'forever',
    description: 'Perfect for exploring InterviewOS',
    gradient: 'from-slate-500/10 to-slate-600/10',
    border: 'border-white/5',
    iconColor: 'text-slate-400',
    features: [
      '5 interviews per month',
      'Voice recording + AI evaluation',
      'Resume parsing',
      'Basic scorecard',
      'Email support',
    ],
    cta: 'Get Started',
    popular: false,
  },
  {
    key: 'pro',
    name: 'Pro',
    icon: Crown,
    price: '$29',
    interval: '/month',
    description: 'For serious interview preparation',
    gradient: 'from-indigo-500/20 to-purple-600/20',
    border: 'border-indigo-500/30',
    iconColor: 'text-indigo-400',
    features: [
      'Unlimited interviews',
      'Phase 2: Whiteboard + Stress Monitor',
      'Voice confidence analysis',
      'Post-session deep analytics',
      '5 interviewer archetypes',
      'Priority support',
    ],
    cta: 'Upgrade to Pro',
    popular: true,
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    icon: Building2,
    price: 'Custom',
    interval: '',
    description: 'For teams and organizations',
    gradient: 'from-amber-500/10 to-orange-600/10',
    border: 'border-amber-500/20',
    iconColor: 'text-amber-400',
    features: [
      'Everything in Pro',
      'Custom interviewer personas',
      'Team analytics dashboard',
      'SSO / SAML authentication',
      'API access',
      'Dedicated account manager',
    ],
    cta: 'Contact Sales',
    popular: false,
  },
];

export default function PricingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { subscribe, stripeConfigured, loading } = useSubscription();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Handle ?subscription=canceled redirect from Stripe
  useEffect(() => {
    if (router.query.subscription === 'canceled') {
      // Could show a toast here
    }
  }, [router.query]);

  const handleCTA = async (tierKey: string) => {
    if (tierKey === 'free') {
      if (user) router.push('/dashboard');
      else router.push('/');
      return;
    }
    if (tierKey === 'enterprise') {
      window.location.href = 'mailto:enterprise@interviewos.dev?subject=Enterprise%20Plan%20Inquiry';
      return;
    }
    if (!user) {
      router.push('/?signin=true');
      return;
    }
    if (user.subscription_tier === tierKey) return;

    setActionLoading(tierKey);
    try {
      await subscribe(tierKey);
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <>
      <Head>
        <title>Pricing — InterviewOS</title>
        <meta name="description" content="Choose the perfect InterviewOS plan for your interview preparation." />
      </Head>

      <div className="min-h-screen bg-[#0a0a0f] text-white">
        {/* Navigation */}
        <nav className="border-b border-white/5 px-6 py-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between">
            <button onClick={() => router.push('/')} className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-indigo-400" />
              </div>
              <span className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-white/70">
                InterviewOS
              </span>
            </button>
            {user ? (
              <button onClick={() => router.push('/dashboard')} className="text-sm text-white/60 hover:text-white transition">
                Dashboard →
              </button>
            ) : (
              <button onClick={() => router.push('/?signin=true')} className="text-sm text-white/60 hover:text-white transition">
                Sign In →
              </button>
            )}
          </div>
        </nav>

        {/* Header */}
        <div className="text-center pt-20 pb-12 px-6">
          <div className="inline-flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/20 rounded-full px-4 py-1.5 text-sm text-indigo-300 mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Simple, transparent pricing
          </div>
          <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-4">
            Choose your{' '}
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
              preparation plan
            </span>
          </h1>
          <p className="text-white/50 text-lg max-w-xl mx-auto">
            Start free and upgrade when you need more power. All plans include our core AI interview engine.
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="max-w-5xl mx-auto px-6 pb-24">
          <div className="grid md:grid-cols-3 gap-6">
            {tiers.map((tier) => {
              const isCurrentPlan = user?.subscription_tier === tier.key;
              const Icon = tier.icon;
              return (
                <div
                  key={tier.key}
                  className={`relative group rounded-2xl border ${tier.border} bg-gradient-to-b ${tier.gradient} backdrop-blur-xl p-6 flex flex-col transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl ${
                    tier.popular ? 'ring-2 ring-indigo-500/40 shadow-lg shadow-indigo-500/10' : ''
                  }`}
                >
                  {tier.popular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-indigo-500 to-purple-500 text-white text-xs font-bold px-4 py-1 rounded-full shadow-lg">
                      MOST POPULAR
                    </div>
                  )}

                  <div className="mb-6">
                    <div className={`w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-4 ${tier.iconColor}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <h2 className="text-xl font-bold mb-1">{tier.name}</h2>
                    <p className="text-sm text-white/40">{tier.description}</p>
                  </div>

                  <div className="mb-6">
                    <span className="text-4xl font-black">{tier.price}</span>
                    {tier.interval && (
                      <span className="text-white/40 text-sm ml-1">{tier.interval}</span>
                    )}
                  </div>

                  <ul className="space-y-3 mb-8 flex-1">
                    {tier.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-sm text-white/70">
                        <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <button
                    onClick={() => handleCTA(tier.key)}
                    disabled={isCurrentPlan || actionLoading === tier.key}
                    className={`w-full py-3 px-4 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 ${
                      isCurrentPlan
                        ? 'bg-white/5 text-white/30 cursor-default'
                        : tier.popular
                        ? 'bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white shadow-lg shadow-indigo-500/25'
                        : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'
                    }`}
                  >
                    {isCurrentPlan ? 'Current Plan' : actionLoading === tier.key ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        {tier.cta}
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
