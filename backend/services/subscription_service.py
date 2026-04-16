"""
InterviewOS — Subscription Service
Stripe integration for checkout, portal, and subscription lifecycle management.
"""

import os
import logging
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)

# ── Stripe initialisation ───────────────────────────────────────────────────

STRIPE_SECRET_KEY      = os.getenv('STRIPE_SECRET_KEY', '')
STRIPE_WEBHOOK_SECRET  = os.getenv('STRIPE_WEBHOOK_SECRET', '')
STRIPE_PRO_PRICE_ID    = os.getenv('STRIPE_PRO_PRICE_ID', '')
STRIPE_ENTERPRISE_PRICE_ID = os.getenv('STRIPE_ENTERPRISE_PRICE_ID', '')
FRONTEND_URL           = os.getenv('FRONTEND_URL', 'http://localhost:3000')

_stripe = None


def _get_stripe():
    """Lazy-load stripe module and set API key."""
    global _stripe
    if _stripe is not None:
        return _stripe
    if not STRIPE_SECRET_KEY:
        return None
    try:
        import stripe
        stripe.api_key = STRIPE_SECRET_KEY
        _stripe = stripe
        return stripe
    except ImportError:
        logger.warning('[Stripe] stripe package not installed')
        return None


def is_configured() -> bool:
    return _get_stripe() is not None


# ── Plans metadata ──────────────────────────────────────────────────────────

PLANS = {
    'free': {
        'name':      'Free',
        'price':     0,
        'interval':  None,
        'features':  [
            '5 interviews per month',
            'Voice recording + AI evaluation',
            'Resume parsing',
            'Basic scorecard',
        ],
    },
    'pro': {
        'name':      'Pro',
        'price':     2900,  # $29.00
        'interval':  'month',
        'stripe_price_id': STRIPE_PRO_PRICE_ID,
        'features':  [
            'Unlimited interviews',
            'Phase 2: Whiteboard + Stress Monitor',
            'Voice confidence analysis',
            'Post-session deep analytics',
            'Priority support',
        ],
    },
    'enterprise': {
        'name':      'Enterprise',
        'price':     None,  # custom pricing
        'interval':  None,
        'stripe_price_id': STRIPE_ENTERPRISE_PRICE_ID,
        'features':  [
            'Everything in Pro',
            'Custom interviewer personas',
            'Team analytics dashboard',
            'SSO / SAML authentication',
            'Dedicated account manager',
        ],
    },
}


# ── Customer management ─────────────────────────────────────────────────────

def get_or_create_customer(user) -> Optional[str]:
    """Find or create a Stripe customer for the user. Returns customer ID."""
    stripe = _get_stripe()
    if not stripe:
        return None

    from models.subscription import Subscription
    from models.user import db

    # Check if user already has a customer ID
    sub = Subscription.query.filter_by(user_id=user.id).first()
    if sub and sub.stripe_customer_id:
        return sub.stripe_customer_id

    try:
        customer = stripe.Customer.create(
            email=user.email,
            name=user.name,
            metadata={'user_id': user.id},
        )
        return customer.id
    except Exception as e:
        logger.error(f'[Stripe] Failed to create customer: {e}')
        return None


# ── Checkout ────────────────────────────────────────────────────────────────

def create_checkout_session(user, price_id: str) -> Optional[str]:
    """Create a Stripe Checkout Session. Returns the checkout URL."""
    stripe = _get_stripe()
    if not stripe:
        return None

    customer_id = get_or_create_customer(user)
    if not customer_id:
        return None

    try:
        session = stripe.checkout.Session.create(
            customer=customer_id,
            payment_method_types=['card'],
            line_items=[{'price': price_id, 'quantity': 1}],
            mode='subscription',
            success_url=f'{FRONTEND_URL}/settings?subscription=success',
            cancel_url=f'{FRONTEND_URL}/pricing?subscription=canceled',
            client_reference_id=user.id,
            metadata={'user_id': user.id},
        )
        return session.url
    except Exception as e:
        logger.error(f'[Stripe] Checkout session failed: {e}')
        return None


# ── Customer Portal ─────────────────────────────────────────────────────────

def create_portal_session(user) -> Optional[str]:
    """Create a Stripe Customer Portal session. Returns the portal URL."""
    stripe = _get_stripe()
    if not stripe:
        return None

    customer_id = get_or_create_customer(user)
    if not customer_id:
        return None

    try:
        session = stripe.billing_portal.Session.create(
            customer=customer_id,
            return_url=f'{FRONTEND_URL}/settings',
        )
        return session.url
    except Exception as e:
        logger.error(f'[Stripe] Portal session failed: {e}')
        return None


# ── Cancel ──────────────────────────────────────────────────────────────────

def cancel_subscription(user) -> bool:
    """Cancel the user's active subscription. Returns True on success."""
    stripe = _get_stripe()
    if not stripe:
        return False

    from models.subscription import Subscription
    sub = Subscription.query.filter_by(user_id=user.id, status='active').first()
    if not sub or not sub.stripe_subscription_id:
        return False

    try:
        stripe.Subscription.modify(
            sub.stripe_subscription_id,
            cancel_at_period_end=True,
        )
        return True
    except Exception as e:
        logger.error(f'[Stripe] Cancel failed: {e}')
        return False


# ── Webhook processing ──────────────────────────────────────────────────────

def handle_webhook_event(payload: bytes, sig_header: str) -> dict:
    """
    Verify and process a Stripe webhook event.
    Returns {'status': 'ok'|'error', 'event_type': str}.
    """
    stripe = _get_stripe()
    if not stripe:
        return {'status': 'error', 'message': 'Stripe not configured'}

    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, STRIPE_WEBHOOK_SECRET,
        )
    except stripe.error.SignatureVerificationError:
        return {'status': 'error', 'message': 'Invalid signature'}
    except Exception as e:
        return {'status': 'error', 'message': str(e)}

    event_type = event['type']
    data = event['data']['object']

    from models.user import db, User
    from models.subscription import Subscription, Payment

    try:
        if event_type == 'checkout.session.completed':
            _handle_checkout_completed(db, User, Subscription, data)
        elif event_type == 'customer.subscription.updated':
            _handle_subscription_updated(db, Subscription, User, data)
        elif event_type == 'customer.subscription.deleted':
            _handle_subscription_deleted(db, Subscription, User, data)
        elif event_type == 'invoice.payment_succeeded':
            _handle_payment_succeeded(db, User, Payment, data)
        elif event_type == 'invoice.payment_failed':
            _handle_payment_failed(db, Subscription, data)
        else:
            logger.info(f'[Stripe] Unhandled event type: {event_type}')

    except Exception as e:
        logger.error(f'[Stripe] Error handling {event_type}: {e}')
        return {'status': 'error', 'message': str(e)}

    return {'status': 'ok', 'event_type': event_type}


# ── Webhook handlers (private) ─────────────────────────────────────────────

def _handle_checkout_completed(db, User, Subscription, session_data):
    """Activate a subscription after successful checkout."""
    customer_id = session_data.get('customer')
    user_id = session_data.get('client_reference_id') or session_data.get('metadata', {}).get('user_id')
    subscription_id = session_data.get('subscription')

    if not user_id:
        logger.warning('[Stripe] checkout.session.completed missing user_id')
        return

    user = User.query.get(user_id)
    if not user:
        return

    # Create or update subscription record
    sub = Subscription.query.filter_by(user_id=user_id).first()
    if not sub:
        sub = Subscription(user_id=user_id)
        db.session.add(sub)

    sub.stripe_customer_id = customer_id
    sub.stripe_subscription_id = subscription_id
    sub.status = 'active'
    sub.plan = 'pro'  # default to pro; could be determined from the price

    # Update user tier
    user.subscription_tier = 'pro'

    db.session.commit()
    logger.info(f'[Stripe] Subscription activated for user {user_id}')

    # Send confirmation email
    from services.email_service import send_subscription_confirmation
    send_subscription_confirmation(user.email, 'pro')


def _handle_subscription_updated(db, Subscription, User, sub_data):
    """Update subscription status/period when Stripe notifies us."""
    stripe_sub_id = sub_data.get('id')
    sub = Subscription.query.filter_by(stripe_subscription_id=stripe_sub_id).first()
    if not sub:
        return

    sub.status = sub_data.get('status', sub.status)
    if sub_data.get('current_period_start'):
        sub.current_period_start = datetime.fromtimestamp(
            sub_data['current_period_start'], tz=timezone.utc
        )
    if sub_data.get('current_period_end'):
        sub.current_period_end = datetime.fromtimestamp(
            sub_data['current_period_end'], tz=timezone.utc
        )

    # Sync user tier
    user = User.query.get(sub.user_id)
    if user:
        if sub.status == 'active':
            user.subscription_tier = sub.plan
            user.subscription_end_date = sub.current_period_end
        elif sub.status in ('canceled', 'unpaid'):
            user.subscription_tier = 'free'
            user.subscription_end_date = None

    db.session.commit()


def _handle_subscription_deleted(db, Subscription, User, sub_data):
    """Downgrade user when subscription is fully canceled."""
    stripe_sub_id = sub_data.get('id')
    sub = Subscription.query.filter_by(stripe_subscription_id=stripe_sub_id).first()
    if not sub:
        return

    sub.status = 'canceled'
    sub.canceled_at = datetime.now(timezone.utc)

    user = User.query.get(sub.user_id)
    if user:
        user.subscription_tier = 'free'
        user.subscription_end_date = None

    db.session.commit()
    logger.info(f'[Stripe] Subscription canceled for user {sub.user_id}')


def _handle_payment_succeeded(db, User, Payment, invoice_data):
    """Record a successful payment."""
    customer_id = invoice_data.get('customer')
    amount = invoice_data.get('amount_paid', 0)
    payment_intent = invoice_data.get('payment_intent')

    # Find user by customer ID
    from models.subscription import Subscription as Sub
    sub = Sub.query.filter_by(stripe_customer_id=customer_id).first()
    user_id = sub.user_id if sub else None

    payment = Payment(
        user_id=user_id,
        stripe_payment_id=payment_intent,
        amount=amount,
        currency=invoice_data.get('currency', 'usd'),
        status='succeeded',
    )
    db.session.add(payment)
    db.session.commit()


def _handle_payment_failed(db, Subscription, invoice_data):
    """Mark subscription as past_due on payment failure."""
    customer_id = invoice_data.get('customer')
    sub = Subscription.query.filter_by(stripe_customer_id=customer_id).first()
    if sub:
        sub.status = 'past_due'
        db.session.commit()
        logger.warning(f'[Stripe] Payment failed for subscription {sub.id}')
