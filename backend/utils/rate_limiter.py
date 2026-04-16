"""
InterviewOS — Rate Limiter
In-memory sliding-window rate limiter for auth endpoints.
Upgrade path: swap the in-memory store for Redis.
"""

import time
import threading
from functools import wraps
from collections import defaultdict
from flask import request, jsonify


class RateLimiter:
    """Thread-safe in-memory sliding-window rate limiter."""

    def __init__(self):
        self._store: dict[str, list[float]] = defaultdict(list)
        self._lock = threading.Lock()

    def _clean(self, key: str, window: float):
        """Remove timestamps outside the current window."""
        cutoff = time.time() - window
        self._store[key] = [t for t in self._store[key] if t > cutoff]

    def is_limited(self, key: str, max_requests: int, window: float) -> bool:
        """Return True if the key has exceeded max_requests in the window."""
        with self._lock:
            self._clean(key, window)
            if len(self._store[key]) >= max_requests:
                return True
            self._store[key].append(time.time())
            return False

    def remaining(self, key: str, max_requests: int, window: float) -> int:
        """Return remaining requests allowed."""
        with self._lock:
            self._clean(key, window)
            return max(0, max_requests - len(self._store[key]))


# ── Global instance ─────────────────────────────────────────────────────────
_limiter = RateLimiter()


def rate_limit(max_requests: int = 10, window_seconds: int = 60, key_func=None):
    """
    Decorator that rate-limits a Flask route.

    Usage:
        @app.route('/login', methods=['POST'])
        @rate_limit(max_requests=5, window_seconds=60)
        def login():
            ...
    """
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            if key_func:
                key = key_func()
            else:
                # Default: rate limit by IP + endpoint
                ip = request.headers.get('X-Forwarded-For', request.remote_addr) or 'unknown'
                key = f'{ip}:{request.endpoint}'

            if _limiter.is_limited(key, max_requests, window_seconds):
                remaining = _limiter.remaining(key, max_requests, window_seconds)
                resp = jsonify({
                    'error': 'Too many requests. Please try again later.',
                    'code': 'RATE_LIMITED',
                    'retry_after': window_seconds,
                })
                resp.status_code = 429
                resp.headers['Retry-After'] = str(window_seconds)
                resp.headers['X-RateLimit-Limit'] = str(max_requests)
                resp.headers['X-RateLimit-Remaining'] = str(remaining)
                return resp

            return f(*args, **kwargs)
        return wrapper
    return decorator
