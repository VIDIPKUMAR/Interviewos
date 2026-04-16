"""
InterviewOS — S3 Storage Service
Upload/download files to AWS S3 with local-disk fallback for development.
"""

import os
import uuid
import logging
from typing import Optional

logger = logging.getLogger(__name__)

# ── Config ──────────────────────────────────────────────────────────────────

AWS_ACCESS_KEY_ID     = os.getenv('AWS_ACCESS_KEY_ID', '')
AWS_SECRET_ACCESS_KEY = os.getenv('AWS_SECRET_ACCESS_KEY', '')
AWS_S3_BUCKET         = os.getenv('AWS_S3_BUCKET', 'interviewos-uploads')
AWS_REGION            = os.getenv('AWS_REGION', 'us-east-1')

LOCAL_UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'uploads')

_s3_client = None


def _get_s3_client():
    """Lazy-initialise the S3 client."""
    global _s3_client
    if _s3_client is not None:
        return _s3_client
    if not AWS_ACCESS_KEY_ID or not AWS_SECRET_ACCESS_KEY:
        return None
    try:
        import boto3
        _s3_client = boto3.client(
            's3',
            aws_access_key_id=AWS_ACCESS_KEY_ID,
            aws_secret_access_key=AWS_SECRET_ACCESS_KEY,
            region_name=AWS_REGION,
        )
        return _s3_client
    except ImportError:
        logger.warning('[Storage] boto3 not installed — using local disk')
        return None
    except Exception as e:
        logger.error(f'[Storage] Failed to initialise S3: {e}')
        return None


def _is_s3_configured() -> bool:
    return _get_s3_client() is not None


# ── Public API ──────────────────────────────────────────────────────────────

def upload_file(
    file_data: bytes,
    original_filename: str,
    folder: str = 'resumes',
    content_type: str = 'application/octet-stream',
) -> dict:
    """
    Upload a file. Returns dict with 'key' and 'url'.
    Falls back to local disk if S3 is not configured.
    """
    ext = os.path.splitext(original_filename)[1].lower()
    key = f'{folder}/{uuid.uuid4().hex}{ext}'

    s3 = _get_s3_client()
    if s3:
        try:
            s3.put_object(
                Bucket=AWS_S3_BUCKET,
                Key=key,
                Body=file_data,
                ContentType=content_type,
            )
            url = f'https://{AWS_S3_BUCKET}.s3.{AWS_REGION}.amazonaws.com/{key}'
            logger.info(f'[Storage] Uploaded to S3: {key}')
            return {'key': key, 'url': url, 'storage': 's3'}
        except Exception as e:
            logger.error(f'[Storage] S3 upload failed, falling back to local: {e}')

    # Local fallback
    local_dir = os.path.join(LOCAL_UPLOAD_DIR, folder)
    os.makedirs(local_dir, exist_ok=True)
    local_path = os.path.join(local_dir, os.path.basename(key))
    with open(local_path, 'wb') as f:
        f.write(file_data)
    logger.info(f'[Storage] Saved to local disk: {local_path}')
    return {'key': key, 'url': f'/uploads/{folder}/{os.path.basename(key)}', 'storage': 'local'}


def delete_file(key: str) -> bool:
    """Delete a file by its key. Returns True on success."""
    s3 = _get_s3_client()
    if s3:
        try:
            s3.delete_object(Bucket=AWS_S3_BUCKET, Key=key)
            logger.info(f'[Storage] Deleted from S3: {key}')
            return True
        except Exception as e:
            logger.error(f'[Storage] S3 delete failed: {e}')
            return False

    # Local fallback
    local_path = os.path.join(LOCAL_UPLOAD_DIR, key)
    if os.path.exists(local_path):
        os.remove(local_path)
        logger.info(f'[Storage] Deleted from local: {local_path}')
        return True
    return False


def get_presigned_url(key: str, expires_in: int = 3600) -> Optional[str]:
    """Get a presigned URL for a file (S3 only). Returns None for local files."""
    s3 = _get_s3_client()
    if not s3:
        return None
    try:
        url = s3.generate_presigned_url(
            'get_object',
            Params={'Bucket': AWS_S3_BUCKET, 'Key': key},
            ExpiresIn=expires_in,
        )
        return url
    except Exception as e:
        logger.error(f'[Storage] Presigned URL failed: {e}')
        return None
