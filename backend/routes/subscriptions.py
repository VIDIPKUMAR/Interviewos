"""
InterviewOS — Subscription Routes

Endpoints
─────────
GET   /api/v1/subscription/plans            available plans
POST  /api/v1/subscription/create-checkout  create Stripe Checkout Session
POST  /api/v1/subscription/create-portal    create Stripe Customer Portal
POST  /api/v1/subscription/cancel           cancel subscription
GET   /api/v1/subscription/status           current subscription status
"""

from flask import Blueprint, request, jsonify
from routes.auth import require_auth
from services.subscription_service import (
    PLANS, is_configured,
    create_checkout_session, create_portal_session,
    cancel_subscription,
)

subscriptions_bp = Blueprint('subscriptions', __name__)


@subscriptions_bp.route('/plans', methods=['GET'])
def get_plans():
    """Return available subscription plans (public)."""
    safe_plans = {}
    for key, plan in PLANS.items():
        safe_plans[key] = {
            'name':     plan['name'],
            'price':    plan['price'],
            'interval': plan.get('interval'),
            'features': plan['features'],
        }
    return jsonify({'plans': safe_plans})


@subscriptions_bp.route('/create-checkout', methods=['POST'])
@require_auth
def create_checkout(current_user):
    """Create a Stripe Checkout Session and return the URL."""
    if not is_configured():
        return jsonify({'error': 'Payments are not configured', 'code': 'STRIPE_NOT_CONFIGURED'}), 503

    data = request.get_json() or {}
    plan = data.get('plan', 'pro')

    plan_info = PLANS.get(plan)
    if not plan_info or not plan_info.get('stripe_price_id'):
        return jsonify({'error': f'Invalid plan: {plan}'}), 400

    if current_user.subscription_tier == plan:
        return jsonify({'error': 'You are already on this plan'}), 400

    url = create_checkout_session(current_user, plan_info['stripe_price_id'])
    if not url:
        return jsonify({'error': 'Could not create checkout session'}), 500

    return jsonify({'checkout_url': url})


@subscriptions_bp.route('/create-portal', methods=['POST'])
@require_auth
def create_portal(current_user):
    """Create a Stripe Customer Portal session for subscription management."""
    if not is_configured():
        return jsonify({'error': 'Payments are not configured', 'code': 'STRIPE_NOT_CONFIGURED'}), 503

    url = create_portal_session(current_user)
    if not url:
        return jsonify({'error': 'Could not create portal session'}), 500

    return jsonify({'portal_url': url})


@subscriptions_bp.route('/cancel', methods=['POST'])
@require_auth
def cancel(current_user):
    """Cancel the current subscription (at period end)."""
    if not is_configured():
        return jsonify({'error': 'Payments are not configured'}), 503

    if current_user.subscription_tier == 'free':
        return jsonify({'error': 'No active subscription to cancel'}), 400

    success = cancel_subscription(current_user)
    if not success:
        return jsonify({'error': 'Could not cancel subscription'}), 500

    return jsonify({'success': True, 'message': 'Subscription will cancel at the end of the billing period'})


@subscriptions_bp.route('/status', methods=['GET'])
@require_auth
def status(current_user):
    """Return the current subscription status."""
    from models.subscription import Subscription

    sub = Subscription.query.filter_by(user_id=current_user.id)\
        .order_by(Subscription.created_at.desc()).first()

    result = {
        'tier':   current_user.subscription_tier,
        'plan':   PLANS.get(current_user.subscription_tier, {}),
    }

    if sub:
        result['subscription'] = sub.to_dict()

    return jsonify(result)
