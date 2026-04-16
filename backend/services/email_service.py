"""
InterviewOS — Email Service
Sends transactional emails via SMTP (Gmail / SendGrid relay).
Gracefully no-ops if SMTP is not configured.
"""

import os
import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Optional

logger = logging.getLogger(__name__)

# ── Config ──────────────────────────────────────────────────────────────────

SMTP_HOST     = os.getenv('SMTP_HOST', '')
SMTP_PORT     = int(os.getenv('SMTP_PORT', 587))
SMTP_USER     = os.getenv('SMTP_USER', '')
SMTP_PASSWORD = os.getenv('SMTP_PASSWORD', '')
FROM_NAME     = os.getenv('EMAIL_FROM_NAME', 'InterviewOS')
FROM_ADDRESS  = os.getenv('EMAIL_FROM_ADDRESS', SMTP_USER or 'noreply@interviewos.dev')
FRONTEND_URL  = os.getenv('FRONTEND_URL', 'http://localhost:3000')


def _is_configured() -> bool:
    return bool(SMTP_HOST and SMTP_USER and SMTP_PASSWORD)


# ── Core send ───────────────────────────────────────────────────────────────

def _send_email(to: str, subject: str, html_body: str, text_body: str = '') -> bool:
    """Send an email via SMTP. Returns True on success."""
    if not _is_configured():
        logger.info(f'[Email] SMTP not configured — would send "{subject}" to {to}')
        logger.debug(f'[Email] Body: {text_body[:200]}...')
        return False

    msg = MIMEMultipart('alternative')
    msg['From']    = f'{FROM_NAME} <{FROM_ADDRESS}>'
    msg['To']      = to
    msg['Subject'] = subject

    if text_body:
        msg.attach(MIMEText(text_body, 'plain'))
    msg.attach(MIMEText(html_body, 'html'))

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.send_message(msg)
        logger.info(f'[Email] Sent "{subject}" to {to}')
        return True
    except Exception as e:
        logger.error(f'[Email] Failed to send "{subject}" to {to}: {e}')
        return False


# ── Template helpers ────────────────────────────────────────────────────────

def _base_html(title: str, content: str) -> str:
    return f"""
    <!DOCTYPE html>
    <html>
    <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
    <body style="margin:0;padding:0;background:#0a0a0f;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
      <div style="max-width:560px;margin:0 auto;padding:40px 24px;">
        <div style="text-align:center;margin-bottom:32px;">
          <div style="display:inline-block;width:40px;height:40px;border-radius:10px;background:#6366f1;color:#fff;font-weight:700;font-size:16px;line-height:40px;text-align:center;">IO</div>
          <div style="color:#e2e8f0;font-size:18px;font-weight:700;margin-top:8px;">{title}</div>
        </div>
        <div style="background:#111118;border:1px solid #1e1e2e;border-radius:16px;padding:32px 24px;color:#cbd5e1;font-size:14px;line-height:1.7;">
          {content}
        </div>
        <div style="text-align:center;margin-top:24px;color:#475569;font-size:11px;">
          InterviewOS · AI-Powered Interview Simulation
        </div>
      </div>
    </body>
    </html>
    """


# ── Public API ──────────────────────────────────────────────────────────────

def send_welcome_email(user_email: str, user_name: Optional[str] = None) -> bool:
    """Send a welcome email to a new user."""
    name = user_name or 'there'
    content = f"""
        <h2 style="color:#e2e8f0;margin-top:0;">Welcome aboard, {name}! 🎉</h2>
        <p>Your InterviewOS account is ready. You can now:</p>
        <ul style="padding-left:20px;">
          <li>Upload your resume for personalized questions</li>
          <li>Practice with 5 different interviewer archetypes</li>
          <li>Get real-time voice analysis and scorecards</li>
        </ul>
        <div style="text-align:center;margin-top:24px;">
          <a href="{FRONTEND_URL}/app" style="display:inline-block;padding:12px 28px;background:#6366f1;color:#fff;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;">
            Start Your First Interview →
          </a>
        </div>
    """
    return _send_email(
        to=user_email,
        subject='Welcome to InterviewOS 🚀',
        html_body=_base_html('Welcome to InterviewOS', content),
        text_body=f'Welcome to InterviewOS, {name}! Start your first interview at {FRONTEND_URL}/app',
    )


def send_password_reset_email(user_email: str, reset_token: str) -> bool:
    """Send a password reset link."""
    reset_url = f'{FRONTEND_URL}/reset-password?token={reset_token}'
    content = f"""
        <h2 style="color:#e2e8f0;margin-top:0;">Reset your password</h2>
        <p>We received a request to reset your password. Click the button below to choose a new one:</p>
        <div style="text-align:center;margin:24px 0;">
          <a href="{reset_url}" style="display:inline-block;padding:12px 28px;background:#6366f1;color:#fff;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;">
            Reset Password
          </a>
        </div>
        <p style="font-size:12px;color:#64748b;">This link expires in 1 hour. If you didn't request this, you can safely ignore this email.</p>
    """
    return _send_email(
        to=user_email,
        subject='Reset your InterviewOS password',
        html_body=_base_html('Password Reset', content),
        text_body=f'Reset your password: {reset_url} (expires in 1 hour)',
    )


def send_interview_summary_email(
    user_email: str,
    user_name: Optional[str],
    score: float,
    recommendation: str,
    session_id: str,
) -> bool:
    """Send a post-interview summary email."""
    name = user_name or 'there'
    color = '#10b981' if 'Hire' in recommendation and 'No' not in recommendation else '#f59e0b' if 'Lean' in recommendation else '#ef4444'
    content = f"""
        <h2 style="color:#e2e8f0;margin-top:0;">Interview Complete! 📊</h2>
        <p>Great work, {name}! Here's your session summary:</p>
        <div style="text-align:center;margin:24px 0;padding:20px;background:#0a0a0f;border-radius:12px;border:1px solid #1e1e2e;">
          <div style="font-size:36px;font-weight:800;color:#6366f1;">{score:.1f}<span style="font-size:16px;color:#64748b;">/10</span></div>
          <div style="margin-top:8px;font-size:13px;font-weight:600;color:{color};">{recommendation}</div>
        </div>
        <div style="text-align:center;">
          <a href="{FRONTEND_URL}/dashboard" style="display:inline-block;padding:12px 28px;background:#6366f1;color:#fff;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;">
            View Full Scorecard →
          </a>
        </div>
    """
    return _send_email(
        to=user_email,
        subject=f'Your Interview Score: {score:.1f}/10 — {recommendation}',
        html_body=_base_html('Interview Summary', content),
        text_body=f'Your interview score: {score:.1f}/10 — {recommendation}. View details: {FRONTEND_URL}/dashboard',
    )


def send_subscription_confirmation(user_email: str, plan: str) -> bool:
    """Send subscription confirmation email."""
    content = f"""
        <h2 style="color:#e2e8f0;margin-top:0;">You're now on {plan.title()}! ⚡</h2>
        <p>Your subscription is active. You now have access to:</p>
        <ul style="padding-left:20px;">
          <li>Unlimited interview sessions</li>
          <li>Phase 2: Whiteboard + Stress Monitor</li>
          <li>Voice confidence analysis</li>
          <li>Deep post-session analytics</li>
          <li>Priority support</li>
        </ul>
        <div style="text-align:center;margin-top:24px;">
          <a href="{FRONTEND_URL}/dashboard" style="display:inline-block;padding:12px 28px;background:#6366f1;color:#fff;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;">
            Go to Dashboard →
          </a>
        </div>
    """
    return _send_email(
        to=user_email,
        subject=f'Welcome to InterviewOS {plan.title()}! 🎉',
        html_body=_base_html(f'{plan.title()} Plan Activated', content),
        text_body=f'Your InterviewOS {plan.title()} subscription is now active!',
    )
