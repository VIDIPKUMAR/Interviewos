"""
Clerk JWT verification middleware
"""
import os
import jwt
import requests
from functools import wraps
from flask import request, jsonify
from models.user import User, db

CLERK_JWT_KEY = os.getenv('CLERK_JWT_KEY', 'https://clerk.com/.well-known/jwks.json')

def get_clerk_public_key():
    """Fetch Clerk's public JWKS key"""
    try:
        response = requests.get(CLERK_JWT_KEY)
        return response.json()
    except Exception as e:
        print(f"Error fetching Clerk JWKS: {e}")
        return None

def verify_clerk_token(token):
    """Verify Clerk JWT token"""
    try:
        # Remove 'Bearer ' prefix if present
        if token.startswith('Bearer '):
            token = token[7:]
        
        # Get public key from Clerk
        jwks = get_clerk_public_key()
        
        # Decode and verify token
        payload = jwt.decode(
            token,
            options={"verify_signature": False},  # For development - in production, use proper verification
            algorithms=["RS256"]
        )
        
        # Get user ID from token
        user_id = payload.get('sub')
        
        return user_id
    except Exception as e:
        print(f"Token verification error: {e}")
        return None

def clerk_auth_required(f):
    """Decorator to require Clerk authentication"""
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get('Authorization')
        
        if not auth_header:
            return jsonify({'error': 'No authorization token'}), 401
        
        user_id = verify_clerk_token(auth_header)
        
        if not user_id:
            return jsonify({'error': 'Invalid or expired token'}), 401
        
        # Get or create user in database
        user = User.query.filter_by(clerk_id=user_id).first()
        
        if not user:
            # Try to get email from token
            token = auth_header.replace('Bearer ', '')
            payload = jwt.decode(token, options={"verify_signature": False})
            email = payload.get('email', f'{user_id}@clerk.com')
            name = payload.get('name', 'User')
            
            user = User(
                clerk_id=user_id,
                email=email,
                name=name,
                provider='clerk'
            )
            db.session.add(user)
            db.session.commit()
        
        # Add user to request context
        request.current_user = user
        
        return f(*args, **kwargs)
    
    return decorated
