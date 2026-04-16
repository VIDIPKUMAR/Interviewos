"""
InterviewOS — Auth Routes (Phase 3)

Endpoints
─────────
POST  /api/v1/auth/register           email/password signup
POST  /api/v1/auth/login              email/password login
POST  /api/v1/auth/refresh            refresh access token from refresh cookie
POST  /api/v1/auth/logout             clear cookies
GET   /api/v1/auth/me                 return current user
GET   /api/v1/auth/google             redirect to Google consent screen
GET   /api/v1/auth/google/callback    handle Google OAuth callback
GET   /api/v1/auth/github             redirect to GitHub consent screen
GET   /api/v1/auth/github/callback    handle GitHub OAuth callback

POST  /api/v1/auth/sessions           persist a completed/paused interview session
GET   /api/v1/auth/sessions           list user's sessions (paginated)
GET   /api/v1/auth/sessions/<id>      get one session with full data
PUT   /api/v1/auth/sessions/<id>      update (auto-save)
DELETE /api/v1/auth/sessions/<id>     delete
"""

import os
import secrets
from datetime import datetime, timezone
from functools import wraps

from flask import Blueprint, request, jsonify, redirect, make_response, current_app

from models.user import db, User, InterviewSession
from services.auth_service import (
    hash_password, verify_password, token_pair, decode_token,
    google_auth_url, google_exchange_code,
    github_auth_url, github_exchange_code,
    create_password_reset_token, verify_reset_token,
    FRONTEND_URL,
)
from utils.rate_limiter import rate_limit
from utils.security import validate_email, sanitize_name, validate_password_strength

auth_bp = Blueprint('auth', __name__)

ACCESS_COOKIE  = '__ios_access'
REFRESH_COOKIE = '__ios_refresh'
IS_PROD        = os.getenv('FLASK_ENV', 'development') == 'production'
_OAUTH_STATES: set = set()


# ─── Helpers ───────────────────────────────────────────────────────────────────

def _set_cookies(response, tokens: dict) -> None:
    response.set_cookie(ACCESS_COOKIE, tokens['access_token'],
        max_age=tokens['expires_in'], httponly=False, secure=IS_PROD, samesite='Lax', path='/')
    response.set_cookie(REFRESH_COOKIE, tokens['refresh_token'],
        max_age=tokens['refresh_expires_in'], httponly=True, secure=IS_PROD, samesite='Lax',
        path='/api/v1/auth/refresh')


def _clear_cookies(response) -> None:
    response.delete_cookie(ACCESS_COOKIE, path='/')
    response.delete_cookie(REFRESH_COOKIE, path='/api/v1/auth/refresh')


def _get_token_from_request():
    header = request.headers.get('Authorization', '')
    if header.startswith('Bearer '):
        return header[7:]
    return request.cookies.get(ACCESS_COOKIE)


def _upsert_oauth_user(email, name, avatar_url, provider, provider_id):
    user = User.query.filter_by(email=email).first()
    if user:
        user.name       = name or user.name
        user.avatar_url = avatar_url or user.avatar_url
        if user.provider == 'email' and provider != 'email':
            user.provider    = provider
            user.provider_id = provider_id
    else:
        user = User(email=email, name=name, avatar_url=avatar_url,
                    provider=provider, provider_id=provider_id)
        db.session.add(user)
    user.last_login_at = datetime.now(timezone.utc)
    db.session.commit()
    return user


def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = _get_token_from_request()
        if not token:
            return jsonify({'error': 'Authentication required', 'code': 'NO_TOKEN'}), 401
        payload = decode_token(token)
        if not payload or payload.get('type') != 'access':
            return jsonify({'error': 'Token expired or invalid', 'code': 'INVALID_TOKEN'}), 401
        user = User.query.get(payload['sub'])
        if not user:
            return jsonify({'error': 'User not found', 'code': 'USER_NOT_FOUND'}), 401
        kwargs['current_user'] = user
        return f(*args, **kwargs)
    return decorated


# ─── Register ─────────────────────────────────────────────────────────────────

@auth_bp.route('/register', methods=['POST'])
@rate_limit(max_requests=3, window_seconds=60)
def register():
    data     = request.get_json() or {}
    email    = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    name     = (data.get('name') or '').strip()

    if not email or not validate_email(email):
        return jsonify({'error': 'A valid email is required'}), 400
    pw_error = validate_password_strength(password)
    if pw_error:
        return jsonify({'error': pw_error}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'An account with this email already exists'}), 409

    user = User(email=email, name=sanitize_name(name) or None, provider='email',
                password_hash=hash_password(password))
    db.session.add(user)
    db.session.commit()

    # Send welcome email (non-blocking, fails silently)
    try:
        from services.email_service import send_welcome_email
        send_welcome_email(user.email, user.name)
    except Exception:
        pass

    tokens = token_pair(user.id, user.email)
    resp   = make_response(jsonify({'user': user.to_dict(), **tokens}), 201)
    _set_cookies(resp, tokens)
    return resp


# ─── Login ────────────────────────────────────────────────────────────────────

@auth_bp.route('/login', methods=['POST'])
@rate_limit(max_requests=5, window_seconds=60)
def login():
    data     = request.get_json() or {}
    email    = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    if not email or not password:
        return jsonify({'error': 'Email and password are required'}), 400

    user = User.query.filter_by(email=email, provider='email').first()
    if not user or not user.password_hash or not verify_password(password, user.password_hash):
        return jsonify({'error': 'Invalid email or password'}), 401

    user.last_login_at = datetime.now(timezone.utc)
    db.session.commit()

    tokens = token_pair(user.id, user.email)
    resp   = make_response(jsonify({'user': user.to_dict(), **tokens}))
    _set_cookies(resp, tokens)
    return resp


# ─── Refresh ──────────────────────────────────────────────────────────────────

@auth_bp.route('/refresh', methods=['POST'])
def refresh():
    refresh_token = request.cookies.get(REFRESH_COOKIE)
    if not refresh_token:
        return jsonify({'error': 'No refresh token', 'code': 'NO_REFRESH'}), 401
    payload = decode_token(refresh_token)
    if not payload or payload.get('type') != 'refresh':
        return jsonify({'error': 'Invalid or expired refresh token'}), 401
    user = User.query.get(payload['sub'])
    if not user:
        return jsonify({'error': 'User not found'}), 401
    tokens = token_pair(user.id, user.email)
    resp   = make_response(jsonify({'user': user.to_dict(), **tokens}))
    _set_cookies(resp, tokens)
    return resp


# ─── Logout ───────────────────────────────────────────────────────────────────

@auth_bp.route('/logout', methods=['POST'])
def logout():
    resp = make_response(jsonify({'success': True}))
    _clear_cookies(resp)
    return resp


# ─── Me ───────────────────────────────────────────────────────────────────────

@auth_bp.route('/me', methods=['GET'])
@require_auth
def me(current_user):
    return jsonify({'user': current_user.to_dict()})


@auth_bp.route('/me', methods=['PUT'])
@require_auth
def update_profile(current_user):
    """Update user profile (name, avatar_url)."""
    data = request.get_json() or {}
    if 'name' in data:
        current_user.name = sanitize_name(data['name']) or current_user.name
    if 'avatar_url' in data:
        current_user.avatar_url = data['avatar_url']
    db.session.commit()
    return jsonify({'user': current_user.to_dict()})


@auth_bp.route('/me', methods=['DELETE'])
@require_auth
def delete_account(current_user):
    """Permanently delete the user account and all associated data."""
    db.session.delete(current_user)
    db.session.commit()
    resp = make_response(jsonify({'success': True, 'message': 'Account deleted'}))
    _clear_cookies(resp)
    return resp


# ─── Password Management ─────────────────────────────────────────────────────

@auth_bp.route('/change-password', methods=['POST'])
@require_auth
def change_password(current_user):
    """Change password for email-based accounts."""
    if current_user.provider != 'email':
        return jsonify({'error': 'Password change is only available for email accounts'}), 400
    data = request.get_json() or {}
    old_password = data.get('old_password', '')
    new_password = data.get('new_password', '')
    if not verify_password(old_password, current_user.password_hash or ''):
        return jsonify({'error': 'Current password is incorrect'}), 401
    pw_error = validate_password_strength(new_password)
    if pw_error:
        return jsonify({'error': pw_error}), 400
    current_user.password_hash = hash_password(new_password)
    db.session.commit()
    return jsonify({'success': True, 'message': 'Password updated'})


@auth_bp.route('/forgot-password', methods=['POST'])
@rate_limit(max_requests=3, window_seconds=300)
def forgot_password():
    """Send a password reset email."""
    data  = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    # Always return success to prevent email enumeration
    if email:
        user = User.query.filter_by(email=email, provider='email').first()
        if user:
            token = create_password_reset_token(user.id, user.email)
            try:
                from services.email_service import send_password_reset_email
                send_password_reset_email(user.email, token)
            except Exception:
                pass
    return jsonify({'success': True, 'message': 'If an account with that email exists, a reset link has been sent.'})


@auth_bp.route('/reset-password', methods=['POST'])
@rate_limit(max_requests=5, window_seconds=300)
def reset_password():
    """Reset password using a token from the reset email."""
    data     = request.get_json() or {}
    token    = data.get('token', '')
    password = data.get('password', '')
    payload  = verify_reset_token(token)
    if not payload:
        return jsonify({'error': 'Invalid or expired reset token'}), 400
    pw_error = validate_password_strength(password)
    if pw_error:
        return jsonify({'error': pw_error}), 400
    user = User.query.get(payload['sub'])
    if not user:
        return jsonify({'error': 'User not found'}), 404
    user.password_hash = hash_password(password)
    db.session.commit()
    return jsonify({'success': True, 'message': 'Password has been reset. You can now sign in.'})


# ─── Google OAuth ─────────────────────────────────────────────────────────────

@auth_bp.route('/google', methods=['GET'])
def google_auth():
    if not os.getenv('GOOGLE_CLIENT_ID'):
        return jsonify({'error': 'Google OAuth not configured'}), 503
    state = secrets.token_urlsafe(32)
    _OAUTH_STATES.add(state)
    return redirect(google_auth_url(state))


@auth_bp.route('/google/callback', methods=['GET'])
def google_callback():
    code  = request.args.get('code')
    state = request.args.get('state')
    if request.args.get('error') or not code:
        return redirect(f'{FRONTEND_URL}/?auth_error=google_denied')
    if state not in _OAUTH_STATES:
        return redirect(f'{FRONTEND_URL}/?auth_error=state_mismatch')
    _OAUTH_STATES.discard(state)
    try:
        info = google_exchange_code(code)
    except Exception as e:
        current_app.logger.error(f'Google exchange failed: {e}')
        return redirect(f'{FRONTEND_URL}/?auth_error=google_failed')
    email = info.get('email')
    if not email:
        return redirect(f'{FRONTEND_URL}/?auth_error=no_email')
    user   = _upsert_oauth_user(email, info.get('name'), info.get('picture'), 'google', info.get('sub', ''))
    tokens = token_pair(user.id, user.email)
    resp   = make_response(redirect(f'{FRONTEND_URL}/dashboard'))
    _set_cookies(resp, tokens)
    return resp


# ─── GitHub OAuth ─────────────────────────────────────────────────────────────

@auth_bp.route('/github', methods=['GET'])
def github_auth():
    if not os.getenv('GITHUB_CLIENT_ID'):
        return jsonify({'error': 'GitHub OAuth not configured'}), 503
    state = secrets.token_urlsafe(32)
    _OAUTH_STATES.add(state)
    return redirect(github_auth_url(state))


@auth_bp.route('/github/callback', methods=['GET'])
def github_callback():
    code  = request.args.get('code')
    state = request.args.get('state')
    if request.args.get('error') or not code:
        return redirect(f'{FRONTEND_URL}/?auth_error=github_denied')
    if state not in _OAUTH_STATES:
        return redirect(f'{FRONTEND_URL}/?auth_error=state_mismatch')
    _OAUTH_STATES.discard(state)
    try:
        info = github_exchange_code(code)
    except Exception as e:
        current_app.logger.error(f'GitHub exchange failed: {e}')
        return redirect(f'{FRONTEND_URL}/?auth_error=github_failed')
    email = info.get('email')
    if not email:
        return redirect(f'{FRONTEND_URL}/?auth_error=no_email')
    user   = _upsert_oauth_user(email, info.get('name') or info.get('login'),
                                 info.get('avatar_url'), 'github', str(info.get('id', '')))
    tokens = token_pair(user.id, user.email)
    resp   = make_response(redirect(f'{FRONTEND_URL}/dashboard'))
    _set_cookies(resp, tokens)
    return resp


# ─── Interview Sessions CRUD ───────────────────────────────────────────────────

@auth_bp.route('/sessions', methods=['POST'])
@require_auth
def create_session(current_user):
    data    = request.get_json() or {}
    session = InterviewSession(
        user_id=current_user.id,
        backend_session_id=data.get('backend_session_id'),
        parsed_resume=data.get('parsed_resume'),
        config=data.get('config'),
        qa_pairs=data.get('qa_pairs', []),
        scorecard=data.get('scorecard'),
        status=data.get('status', 'active'),
        total_questions=data.get('total_questions'),
        answered_count=data.get('answered_count', 0),
    )
    db.session.add(session)
    db.session.commit()
    return jsonify({'session': session.to_dict()}), 201


@auth_bp.route('/sessions', methods=['GET'])
@require_auth
def list_sessions(current_user):
    page     = int(request.args.get('page', 1))
    per_page = min(int(request.args.get('per_page', 20)), 50)
    status   = request.args.get('status')
    q = InterviewSession.query.filter_by(user_id=current_user.id)
    if status:
        q = q.filter_by(status=status)
    paginated = q.order_by(InterviewSession.updated_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False)
    return jsonify({
        'sessions': [s.to_dict() for s in paginated.items],
        'total':    paginated.total,
        'page':     page,
        'pages':    paginated.pages,
    })


@auth_bp.route('/sessions/<session_id>', methods=['GET'])
@require_auth
def get_session(session_id, current_user):
    session = InterviewSession.query.filter_by(id=session_id, user_id=current_user.id).first()
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    return jsonify({'session': session.to_dict(include_full=True)})


@auth_bp.route('/sessions/<session_id>', methods=['PUT'])
@require_auth
def update_session(session_id, current_user):
    session = InterviewSession.query.filter_by(id=session_id, user_id=current_user.id).first()
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    data = request.get_json() or {}
    for field in ['qa_pairs', 'scorecard', 'status', 'answered_count', 'parsed_resume', 'config']:
        if field in data:
            setattr(session, field, data[field])
    if data.get('status') == 'completed' and not session.completed_at:
        session.completed_at = datetime.now(timezone.utc)
    db.session.commit()
    return jsonify({'session': session.to_dict()})


@auth_bp.route('/sessions/<session_id>', methods=['DELETE'])
@require_auth
def delete_session(session_id, current_user):
    session = InterviewSession.query.filter_by(id=session_id, user_id=current_user.id).first()
    if not session:
        return jsonify({'error': 'Session not found'}), 404
    db.session.delete(session)
    db.session.commit()
    return jsonify({'success': True})
