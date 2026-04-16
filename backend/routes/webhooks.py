"""
InterviewOS — Webhook Routes

Endpoints
─────────
POST  /api/v1/webhooks/stripe   handle Stripe webhook events

Note: This endpoint reads raw request body (not JSON) for Stripe signature verification.
"""

import logging
from flask import Blueprint, request, jsonify
from services.subscription_service import handle_webhook_event

logger = logging.getLogger(__name__)

webhooks_bp = Blueprint('webhooks', __name__)


@webhooks_bp.route('/stripe', methods=['POST'])
def stripe_webhook():
    """
    Stripe webhook endpoint.
    Verifies the signature, then dispatches the event to the subscription service.
    """
    payload = request.get_data()
    sig_header = request.headers.get('Stripe-Signature', '')

    if not sig_header:
        return jsonify({'error': 'Missing Stripe-Signature header'}), 400

    result = handle_webhook_event(payload, sig_header)

    if result.get('status') == 'error':
        logger.warning(f'[Webhook] Stripe error: {result.get("message")}')
        return jsonify(result), 400

    return jsonify(result), 200
