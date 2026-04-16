from extensions import db
from datetime import datetime

class User(db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    clerk_id = db.Column(db.String(255), unique=True, index=True)  # Clerk user ID
    email = db.Column(db.String(255), unique=True, nullable=False)
    name = db.Column(db.String(255))
    avatar_url = db.Column(db.Text)
    provider = db.Column(db.String(50))  # clerk, google, github, email
    
    subscription_tier = db.Column(db.String(50), default='free')
    subscription_id = db.Column(db.String(255))
    subscription_end_date = db.Column(db.DateTime)
    
    email_verified = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_login_at = db.Column(db.DateTime)
    
    # Relationships
    sessions = db.relationship('InterviewSession', backref='user', lazy=True)
    
    def to_dict(self):
        return {
            'id': self.id,
            'clerk_id': self.clerk_id,
            'email': self.email,
            'name': self.name,
            'avatar_url': self.avatar_url,
            'provider': self.provider,
            'subscription_tier': self.subscription_tier,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }

class InterviewSession(db.Model):
    __tablename__ = 'interview_sessions'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    session_id = db.Column(db.String(255), unique=True, nullable=False)
    
    parsed_resume = db.Column(db.JSON)
    config = db.Column(db.JSON)
    qa_pairs = db.Column(db.JSON)
    scorecard = db.Column(db.JSON)
    whiteboard_data = db.Column(db.JSON)
    
    status = db.Column(db.String(50), default='active')
    total_questions = db.Column(db.Integer)
    answered_count = db.Column(db.Integer, default=0)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    completed_at = db.Column(db.DateTime)
    
    def to_dict(self):
        return {
            'id': self.id,
            'session_id': self.session_id,
            'status': self.status,
            'total_questions': self.total_questions,
            'answered_count': self.answered_count,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }
