"""
InterviewOS — Subscription & Payment Models
Stripe-backed subscription lifecycle tracking.
"""

from extensions import db
from datetime import datetime, timezone
import uuid

def _uuid():
    return str(uuid.uuid4())

def _now():
    return datetime.now(timezone.utc)


class Subscription(db.Model):
    __tablename__ = 'subscriptions'

    id                      = db.Column(db.String(36), primary_key=True, default=_uuid)
    user_id                 = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='CASCADE'),
                                        nullable=False, index=True)
    stripe_customer_id      = db.Column(db.String(255), nullable=True)
    stripe_subscription_id  = db.Column(db.String(255), unique=True, nullable=True)
    plan                    = db.Column(db.String(50), nullable=False, default='pro')       # pro | enterprise
    status                  = db.Column(db.String(20), nullable=False, default='incomplete') # active | canceled | past_due | incomplete
    current_period_start    = db.Column(db.DateTime(timezone=True), nullable=True)
    current_period_end      = db.Column(db.DateTime(timezone=True), nullable=True)
    canceled_at             = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at              = db.Column(db.DateTime(timezone=True), nullable=False, default=_now)

    # Relationships
    user = db.relationship('User', backref=db.backref('subscriptions', lazy='dynamic',
                                                       cascade='all, delete-orphan'))

    def to_dict(self):
        return {
            'id':                     self.id,
            'plan':                   self.plan,
            'status':                 self.status,
            'current_period_start':   self.current_period_start.isoformat() if self.current_period_start else None,
            'current_period_end':     self.current_period_end.isoformat() if self.current_period_end else None,
            'canceled_at':            self.canceled_at.isoformat() if self.canceled_at else None,
            'created_at':             self.created_at.isoformat(),
        }

    def __repr__(self):
        return f'<Subscription {self.id} user={self.user_id} plan={self.plan} status={self.status}>'


class Payment(db.Model):
    __tablename__ = 'payments'

    id                 = db.Column(db.String(36), primary_key=True, default=_uuid)
    user_id            = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='SET NULL'),
                                   nullable=True, index=True)
    stripe_payment_id  = db.Column(db.String(255), unique=True, nullable=True)
    amount             = db.Column(db.Integer, nullable=False)        # in cents
    currency           = db.Column(db.String(3), nullable=False, default='usd')
    status             = db.Column(db.String(20), nullable=False)     # succeeded | failed | pending
    created_at         = db.Column(db.DateTime(timezone=True), nullable=False, default=_now)

    # Relationships
    user = db.relationship('User', backref=db.backref('payments', lazy='dynamic'))

    def to_dict(self):
        return {
            'id':       self.id,
            'amount':   self.amount,
            'currency': self.currency,
            'status':   self.status,
            'created_at': self.created_at.isoformat(),
        }

    def __repr__(self):
        return f'<Payment {self.id} ${self.amount / 100:.2f} {self.status}>'
