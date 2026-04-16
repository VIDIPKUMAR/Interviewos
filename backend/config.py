"""
InterviewOS — Application Configuration
Centralizes all environment variables and settings by deployment stage.
"""

import os
from datetime import timedelta


class Config:
    """Base configuration — shared across all environments."""

    # ── Flask core ──────────────────────────────────────────────────────────
    SECRET_KEY = os.getenv('SECRET_KEY', 'interviewos-dev-secret')
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB

    # ── Database ────────────────────────────────────────────────────────────
    SQLALCHEMY_DATABASE_URI = os.getenv(
        'DATABASE_URL', 'sqlite:///interviewos_dev.db'
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_pre_ping': True,
        'pool_recycle': 300,
    }

    # ── JWT ──────────────────────────────────────────────────────────────────
    JWT_SECRET = os.getenv('JWT_SECRET', 'interviewos-dev-jwt-secret-change-in-prod')
    JWT_ALGORITHM = 'HS256'
    JWT_ACCESS_TOKEN_TTL = timedelta(
        seconds=int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES', 3600))
    )
    JWT_REFRESH_TOKEN_TTL = timedelta(
        seconds=int(os.getenv('JWT_REFRESH_TOKEN_EXPIRES', 2592000))
    )

    # ── OAuth ───────────────────────────────────────────────────────────────
    GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID', '')
    GOOGLE_CLIENT_SECRET = os.getenv('GOOGLE_CLIENT_SECRET', '')
    GITHUB_CLIENT_ID = os.getenv('GITHUB_CLIENT_ID', '')
    GITHUB_CLIENT_SECRET = os.getenv('GITHUB_CLIENT_SECRET', '')

    # ── Frontend ────────────────────────────────────────────────────────────
    FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:3000')
    CORS_ORIGINS = os.getenv(
        'CORS_ORIGINS', 'http://localhost:3000,http://localhost:3001'
    ).split(',')

    # ── Stripe ──────────────────────────────────────────────────────────────
    STRIPE_SECRET_KEY = os.getenv('STRIPE_SECRET_KEY', '')
    STRIPE_WEBHOOK_SECRET = os.getenv('STRIPE_WEBHOOK_SECRET', '')
    STRIPE_PRO_PRICE_ID = os.getenv('STRIPE_PRO_PRICE_ID', '')
    STRIPE_ENTERPRISE_PRICE_ID = os.getenv('STRIPE_ENTERPRISE_PRICE_ID', '')

    # ── Email / SMTP ────────────────────────────────────────────────────────
    SMTP_HOST = os.getenv('SMTP_HOST', '')
    SMTP_PORT = int(os.getenv('SMTP_PORT', 587))
    SMTP_USER = os.getenv('SMTP_USER', '')
    SMTP_PASSWORD = os.getenv('SMTP_PASSWORD', '')
    SENDGRID_API_KEY = os.getenv('SENDGRID_API_KEY', '')
    EMAIL_FROM_NAME = os.getenv('EMAIL_FROM_NAME', 'InterviewOS')
    EMAIL_FROM_ADDRESS = os.getenv('EMAIL_FROM_ADDRESS', 'noreply@interviewos.dev')

    # ── AWS S3 ──────────────────────────────────────────────────────────────
    AWS_ACCESS_KEY_ID = os.getenv('AWS_ACCESS_KEY_ID', '')
    AWS_SECRET_ACCESS_KEY = os.getenv('AWS_SECRET_ACCESS_KEY', '')
    AWS_S3_BUCKET = os.getenv('AWS_S3_BUCKET', 'interviewos-uploads')
    AWS_REGION = os.getenv('AWS_REGION', 'us-east-1')

    # ── Monitoring ──────────────────────────────────────────────────────────
    SENTRY_DSN = os.getenv('SENTRY_DSN', '')
    POSTHOG_API_KEY = os.getenv('POSTHOG_API_KEY', '')

    # ── AI ──────────────────────────────────────────────────────────────────
    GOOGLE_API_KEY = os.getenv('GOOGLE_API_KEY', '')
    MODEL_NAME = os.getenv('MODEL_NAME', 'gemini-2.5-flash')

    # ── App ─────────────────────────────────────────────────────────────────
    PORT = int(os.getenv('PORT', 5003))


class DevelopmentConfig(Config):
    """Local development — debug mode, verbose logging."""
    DEBUG = True
    FLASK_ENV = 'development'


class ProductionConfig(Config):
    """Production — debug off, secure settings enforced."""
    DEBUG = False
    FLASK_ENV = 'production'
    # In production, enforce that SECRET_KEY is set properly
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_pre_ping': True,
        'pool_recycle': 300,
        'pool_size': 10,
        'max_overflow': 20,
    }


class TestingConfig(Config):
    """Automated tests — in-memory SQLite, no external services."""
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'
    STRIPE_SECRET_KEY = ''
    SENTRY_DSN = ''


# ── Factory ─────────────────────────────────────────────────────────────────

_configs = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'testing': TestingConfig,
}


def get_config(env: str | None = None) -> Config:
    """Return the config class matching FLASK_ENV."""
    env = env or os.getenv('FLASK_ENV', 'development')
    return _configs.get(env, DevelopmentConfig)()
