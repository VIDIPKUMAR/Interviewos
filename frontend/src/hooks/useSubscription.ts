/**
 * InterviewOS — useSubscription Hook
 * Manages subscription state: fetch status, subscribe, cancel, manage billing.
 */

import { useState, useEffect, useCallback } from 'react';
import api from '../lib/api';
import { redirectToCheckout, redirectToPortal, isStripeConfigured } from '../lib/stripe';

interface SubscriptionPlan {
  name: string;
  price: number | null;
  interval: string | null;
  features: string[];
}

interface SubscriptionStatus {
  tier: string;
  plan: SubscriptionPlan;
  subscription?: {
    id: string;
    plan: string;
    status: string;
    current_period_end: string | null;
    canceled_at: string | null;
  };
}

interface UseSubscriptionReturn {
  status: SubscriptionStatus | null;
  plans: Record<string, SubscriptionPlan>;
  loading: boolean;
  error: string | null;
  stripeConfigured: boolean;
  subscribe: (plan?: string) => Promise<void>;
  cancel: () => Promise<void>;
  manageBilling: () => Promise<void>;
  refresh: () => Promise<void>;
}

export function useSubscription(): UseSubscriptionReturn {
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [plans, setPlans] = useState<Record<string, SubscriptionPlan>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/subscription/status');
      setStatus(data);
      setError(null);
    } catch (err: any) {
      if (err?.response?.status !== 401) {
        setError('Failed to load subscription status');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPlans = useCallback(async () => {
    try {
      const { data } = await api.get('/subscription/plans');
      setPlans(data.plans || {});
    } catch {
      // Plans are non-critical, fail silently
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchPlans();
  }, [fetchStatus, fetchPlans]);

  const subscribe = useCallback(async (plan: string = 'pro') => {
    try {
      setLoading(true);
      await redirectToCheckout(plan);
    } catch (err: any) {
      setError(err.message || 'Failed to start checkout');
      setLoading(false);
    }
  }, []);

  const cancel = useCallback(async () => {
    try {
      setLoading(true);
      await api.post('/subscription/cancel');
      await fetchStatus();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to cancel subscription');
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  const manageBilling = useCallback(async () => {
    try {
      setLoading(true);
      await redirectToPortal();
    } catch (err: any) {
      setError(err.message || 'Failed to open billing portal');
      setLoading(false);
    }
  }, []);

  return {
    status,
    plans,
    loading,
    error,
    stripeConfigured: isStripeConfigured(),
    subscribe,
    cancel,
    manageBilling,
    refresh: fetchStatus,
  };
}
