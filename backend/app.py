"""
InterviewOS — Main Flask Application (v3.0.0)
Production-ready entry point with Sentry, config classes, and all Phase 3 blueprints.
"""

import os
import logging
from flask import Flask, jsonify
from flask_cors import CORS
from flask_socketio import SocketIO
from flask_migrate import Migrate
from dotenv import load_dotenv

load_dotenv()

# ─── Sentry (must init before Flask) ───────────────────────────────────────
SENTRY_DSN = os.getenv('SENTRY_DSN', '')
if SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.flask import FlaskIntegration
        sentry_sdk.init(
            dsn=SENTRY_DSN,
            integrations=[FlaskIntegration()],
            traces_sample_rate=0.2,
            profiles_sample_rate=0.1,
            environment=os.getenv('FLASK_ENV', 'development'),
        )
    except ImportError:
        pass

# ─── App factory ───────────────────────────────────────────────────────────
from config import get_config

app = Flask(__name__)
cfg = get_config()
app.config.from_object(cfg)

# ─── Logging ───────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO if not app.debug else logging.DEBUG,
    format='%(asctime)s %(levelname)s [%(name)s] %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S',
)
logger = logging.getLogger('interviewos')

# ─── Extensions ────────────────────────────────────────────────────────────
from extensions import db
db.init_app(app)

migrate = Migrate(app, db)

CORS(app, resources={
    r'/api/*': {
        'origins':      app.config.get('CORS_ORIGINS', ['http://localhost:3000']),
        'methods':      ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        'allow_headers': ['Content-Type', 'Authorization'],
        'supports_credentials': True,
    }
})

socketio = SocketIO(app, cors_allowed_origins='*', async_mode='threading')

# ─── Blueprints ─────────────────────────────────────────────────────────────
from routes.auth         import auth_bp
from routes.resumes      import resumes_bp
from routes.interviews   import interviews_bp
from routes.questions    import questions_bp
from routes.evaluation   import evaluation_bp
from routes.subscriptions import subscriptions_bp
from routes.webhooks     import webhooks_bp
from routes.sessions     import sessions_bp

app.register_blueprint(auth_bp,          url_prefix='/api/v1/auth')
app.register_blueprint(resumes_bp,       url_prefix='/api/v1/resumes')
app.register_blueprint(interviews_bp,    url_prefix='/api/v1/interviews')
app.register_blueprint(questions_bp,     url_prefix='/api/v1/questions')
app.register_blueprint(evaluation_bp,    url_prefix='/api/v1/evaluation')
app.register_blueprint(subscriptions_bp, url_prefix='/api/v1/subscription')
app.register_blueprint(webhooks_bp,      url_prefix='/api/v1/webhooks')
app.register_blueprint(sessions_bp,      url_prefix='/api/v1')

# ─── Ensure all models are imported for migrations ─────────────────────────
import models.user
import models.subscription  # noqa: F401

# ─── Create tables on first run (dev convenience) ─────────────────────────
with app.app_context():
    db.create_all()

# ─── Request logging middleware ────────────────────────────────────────────
@app.before_request
def log_request():
    from flask import request
    if not request.path.startswith('/api/health'):
        logger.debug(f'{request.method} {request.path}')


@app.after_request
def add_security_headers(response):
    """Add security headers to every response."""
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['X-XSS-Protection'] = '1; mode=block'
    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
    return response

# ─── Health ─────────────────────────────────────────────────────────────────
@app.route('/api/health')
def health_check():
    return {'status': 'ok', 'service': 'InterviewOS API', 'version': '3.0.0'}

# ─── Error handlers ───────────────────────────────────────────────────────
@app.errorhandler(404)
def not_found(e):
    return jsonify({'error': 'Not found'}), 404

@app.errorhandler(500)
def server_error(e):
    logger.error(f'Internal server error: {e}')
    return jsonify({'error': 'Internal server error'}), 500

@app.errorhandler(429)
def rate_limited(e):
    return jsonify({'error': 'Too many requests', 'code': 'RATE_LIMITED'}), 429

# ─── WebSocket events ──────────────────────────────────────────────────────
@socketio.on('connect')
def handle_connect():
    logger.debug('[WS] Client connected')

@socketio.on('disconnect')
def handle_disconnect():
    logger.debug('[WS] Client disconnected')

@socketio.on('interview_start')
def handle_interview_start(data):
    socketio.emit('session_started', {'status': 'active', 'data': data})

if __name__ == '__main__':
    port  = int(os.getenv('PORT', 5003))
    debug = os.getenv('FLASK_ENV', 'development') == 'development'
    socketio.run(app, host='0.0.0.0', port=port, debug=debug)