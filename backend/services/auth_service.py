"""
InterviewOS — Auth Service
Handles JWT creation/validation, bcrypt hashing, and OAuth flows.
"""

import os
import uuid
import bcrypt
import jwt as pyjwt
from datetime import datetime, timezone, timedelta
from typing import Optional
import requests


# ─── Config ────────────────────────────────────────────────────────────────────

JWT_SECRET      = os.getenv('JWT_SECRET', 'interviewos-dev-jwt-secret-change-in-prod')
JWT_ALGORITHM   = 'HS256'
ACCESS_TOKEN_TTL  = timedelta(hours=1)
REFRESH_TOKEN_TTL = timedelta(days=30)

GOOGLE_CLIENT_ID     = os.getenv('GOOGLE_CLIENT_ID', '')
GOOGLE_CLIENT_SECRET = os.getenv('GOOGLE_CLIENT_SECRET', '')

GITHUB_CLIENT_ID     = os.getenv('GITHUB_CLIENT_ID', '')
GITHUB_CLIENT_SECRET = os.getenv('GITHUB_CLIENT_SECRET', '')

FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:3000')


# ─── Password helpers ─────────────────────────────────────────────────────────

def hash_password(plain: str) -> str:
    """Return bcrypt hash of plain-text password."""
    return bcrypt.hashpw(plain.encode(), bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    """Return True if plain matches the stored bcrypt hash."""
    try:
        return bcrypt.checkpw(plain.encode(), hashed.encode())
    except Exception:
        return False


# ─── JWT helpers ──────────────────────────────────────────────────────────────

def create_access_token(user_id: str, email: str) -> str:
    payload = {
        'sub':   user_id,
        'email': email,
        'type':  'access',
        'iat':   datetime.now(timezone.utc),
        'exp':   datetime.now(timezone.utc) + ACCESS_TOKEN_TTL,
        'jti':   str(uuid.uuid4()),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> str:
    payload = {
        'sub':  user_id,
        'type': 'refresh',
        'iat':  datetime.now(timezone.utc),
        'exp':  datetime.now(timezone.utc) + REFRESH_TOKEN_TTL,
        'jti':  str(uuid.uuid4()),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    """
    Decode and verify a JWT.  Returns the payload dict or None on any error
    (expired, invalid signature, malformed, etc.).
    """
    try:
        return pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except pyjwt.ExpiredSignatureError:
        return None
    except pyjwt.InvalidTokenError:
        return None


def token_pair(user_id: str, email: str) -> dict:
    """Convenience: return both tokens and their TTLs."""
    return {
        'access_token':      create_access_token(user_id, email),
        'refresh_token':     create_refresh_token(user_id),
        'token_type':        'Bearer',
        'expires_in':        int(ACCESS_TOKEN_TTL.total_seconds()),
        'refresh_expires_in': int(REFRESH_TOKEN_TTL.total_seconds()),
    }


def create_password_reset_token(user_id: str, email: str) -> str:
    """Create a short-lived token for password reset (1 hour)."""
    payload = {
        'sub':   user_id,
        'email': email,
        'type':  'password_reset',
        'iat':   datetime.now(timezone.utc),
        'exp':   datetime.now(timezone.utc) + timedelta(hours=1),
        'jti':   str(uuid.uuid4()),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def verify_reset_token(token: str) -> Optional[dict]:
    """Decode and validate a password reset token. Returns payload or None."""
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get('type') != 'password_reset':
            return None
        return payload
    except pyjwt.ExpiredSignatureError:
        return None
    except pyjwt.InvalidTokenError:
        return None


# ─── Google OAuth ─────────────────────────────────────────────────────────────

GOOGLE_AUTH_URL    = 'https://accounts.google.com/o/oauth2/v2/auth'
GOOGLE_TOKEN_URL   = 'https://oauth2.googleapis.com/token'
GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo'

GOOGLE_SCOPES = 'openid email profile'


def google_auth_url(state: str) -> str:
    """Build the redirect URL to Google's consent screen."""
    redirect_uri = f'{FRONTEND_URL}/api/auth/google/callback'
    params = (
        f'?response_type=code'
        f'&client_id={GOOGLE_CLIENT_ID}'
        f'&redirect_uri={redirect_uri}'
        f'&scope={GOOGLE_SCOPES.replace(" ", "+")}'
        f'&state={state}'
        f'&access_type=offline'
        f'&prompt=consent'
    )
    return GOOGLE_AUTH_URL + params


def google_exchange_code(code: str) -> dict:
    """Exchange authorization code for tokens, then fetch user info."""
    redirect_uri = f'{FRONTEND_URL}/api/auth/google/callback'

    # 1. Exchange code for tokens
    resp = requests.post(GOOGLE_TOKEN_URL, data={
        'code':          code,
        'client_id':     GOOGLE_CLIENT_ID,
        'client_secret': GOOGLE_CLIENT_SECRET,
        'redirect_uri':  redirect_uri,
        'grant_type':    'authorization_code',
    }, timeout=10)
    resp.raise_for_status()
    tokens = resp.json()

    # 2. Fetch user info with the access token
    info_resp = requests.get(GOOGLE_USERINFO_URL, headers={
        'Authorization': f'Bearer {tokens["access_token"]}'
    }, timeout=10)
    info_resp.raise_for_status()
    return info_resp.json()   # { sub, email, name, picture, ... }


# ─── GitHub OAuth ─────────────────────────────────────────────────────────────

GITHUB_AUTH_URL    = 'https://github.com/login/oauth/authorize'
GITHUB_TOKEN_URL   = 'https://github.com/login/oauth/access_token'
GITHUB_USER_URL    = 'https://api.github.com/user'
GITHUB_EMAIL_URL   = 'https://api.github.com/user/emails'


def github_auth_url(state: str) -> str:
    redirect_uri = f'{FRONTEND_URL}/api/auth/github/callback'
    return (
        f'{GITHUB_AUTH_URL}'
        f'?client_id={GITHUB_CLIENT_ID}'
        f'&redirect_uri={redirect_uri}'
        f'&scope=read:user+user:email'
        f'&state={state}'
    )


def github_exchange_code(code: str) -> dict:
    """Exchange GitHub code for an access token, then fetch user data."""
    redirect_uri = f'{FRONTEND_URL}/api/auth/github/callback'

    resp = requests.post(GITHUB_TOKEN_URL, headers={'Accept': 'application/json'}, data={
        'client_id':     GITHUB_CLIENT_ID,
        'client_secret': GITHUB_CLIENT_SECRET,
        'code':          code,
        'redirect_uri':  redirect_uri,
    }, timeout=10)
    resp.raise_for_status()
    access_token = resp.json().get('access_token')
    if not access_token:
        raise ValueError('GitHub did not return an access token')

    headers = {'Authorization': f'token {access_token}', 'Accept': 'application/json'}

    user_resp = requests.get(GITHUB_USER_URL, headers=headers, timeout=10)
    user_resp.raise_for_status()
    user = user_resp.json()

    # GitHub may not expose email directly; fetch it from /user/emails
    if not user.get('email'):
        email_resp = requests.get(GITHUB_EMAIL_URL, headers=headers, timeout=10)
        if email_resp.ok:
            emails = email_resp.json()
            primary = next((e['email'] for e in emails if e.get('primary') and e.get('verified')), None)
            user['email'] = primary

    return user  # { id, login, name, email, avatar_url, ... }
