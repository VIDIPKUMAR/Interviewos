"""
InterviewOS — Security Utilities
Input validation, sanitization, and CSRF helpers.
"""

import re
import html
import secrets
import hashlib
import hmac
from typing import Optional


# ── Input sanitization ──────────────────────────────────────────────────────

def sanitize_input(text: str, max_length: int = 10_000) -> str:
    """
    Sanitize user-provided text:
      - Strip leading/trailing whitespace
      - Escape HTML entities (XSS prevention)
      - Truncate to max_length
    """
    if not isinstance(text, str):
        return ''
    text = text.strip()
    text = html.escape(text, quote=True)
    return text[:max_length]


def sanitize_name(name: str) -> str:
    """Sanitize a display name — alphanumeric, spaces, hyphens, periods only."""
    if not isinstance(name, str):
        return ''
    name = name.strip()
    # Allow Unicode letters, digits, spaces, hyphens, periods, apostrophes
    name = re.sub(r"[^\w\s\-\.']", '', name, flags=re.UNICODE)
    return name[:255]


# ── Email validation ────────────────────────────────────────────────────────

_EMAIL_RE = re.compile(
    r'^[a-zA-Z0-9.!#$%&\'*+/=?^_`{|}~-]+@[a-zA-Z0-9]'
    r'(?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?'
    r'(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$'
)


def validate_email(email: str) -> bool:
    """Return True if email looks valid (RFC 5322 simplified)."""
    if not email or len(email) > 254:
        return False
    return bool(_EMAIL_RE.match(email))


# ── Password strength ──────────────────────────────────────────────────────

def validate_password_strength(password: str) -> Optional[str]:
    """
    Return an error message if the password is weak, else None.
    Requirements: >= 8 chars.
    """
    if len(password) < 8:
        return 'Password must be at least 8 characters.'
    return None


# ── CSRF tokens ─────────────────────────────────────────────────────────────

def generate_csrf_token() -> str:
    """Generate a 32-byte URL-safe random CSRF token."""
    return secrets.token_urlsafe(32)


def validate_csrf_token(token: str, expected: str) -> bool:
    """Constant-time comparison of CSRF tokens to prevent timing attacks."""
    if not token or not expected:
        return False
    return hmac.compare_digest(token, expected)
