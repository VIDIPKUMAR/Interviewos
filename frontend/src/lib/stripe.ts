/**
 * InterviewOS — Stripe Integration
 * Handles Stripe.js initialization and checkout flow.
 */

import { loadStripe, Stripe } from '@stripe/stripe-js';
import api from './api';

let stripePromise: Promise<Stripe | null> | null = null;

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

/**
 * Lazy-load the Stripe.js instance. Returns null if key is not configured.
 */
export function getStripe(): Promise<Stripe | null> {
  if (!PUBLISHABLE_KEY) {
    return Promise.resolve(null);
  }
  if (!stripePromise) {
    stripePromise = loadStripe(PUBLISHABLE_KEY);
  }
  return stripePromise;
}

/**
 * Check if Stripe is configured client-side.
 */
export function isStripeConfigured(): boolean {
  return Boolean(PUBLISHABLE_KEY);
}

/**
 * Redirect to Stripe Checkout for a given plan.
 */
export async function redirectToCheckout(plan: string = 'pro'): Promise<void> {
  const { data } = await api.post('/subscription/create-checkout', { plan });
  if (data.checkout_url) {
    window.location.href = data.checkout_url;
  } else {
    throw new Error(data.error || 'Failed to create checkout session');
  }
}

/**
 * Redirect to Stripe Customer Portal for subscription management.
 */
export async function redirectToPortal(): Promise<void> {
  const { data } = await api.post('/subscription/create-portal');
  if (data.portal_url) {
    window.location.href = data.portal_url;
  } else {
    throw new Error(data.error || 'Failed to create portal session');
  }
}
