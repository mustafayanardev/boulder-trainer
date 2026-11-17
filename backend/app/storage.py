import os
from datetime import timedelta
from typing import Optional
import google.auth
from google.auth.transport import requests as google_requests
from google.cloud import storage

_storage_client: Optional[storage.Client] = None


def get_storage_client() -> storage.Client:
    global _storage_client
    if _storage_client is None:
        _storage_client = storage.Client()
    return _storage_client


def _generate_v4_signed_url(
    blob_path: str,
    method: str,
    content_type: Optional[str] = None,
    expiration_minutes: int = 15,
) -> str:
    """
    Generate a V4 Signed URL for Google Cloud Storage.
    Works seamlessly both with local key files and on Cloud Run via IAM signBlob
    (requires roles/iam.serviceAccountTokenCreator on the Cloud Run service account).
    """
    bucket_name = os.getenv("GCS_BUCKET_NAME", "").strip()
    if not bucket_name:
        raise RuntimeError("GCS_BUCKET_NAME environment variable is not set.")

    client = get_storage_client()
    bucket = client.bucket(bucket_name)
    blob = bucket.blob(blob_path)

    credentials, _ = google.auth.default()
    signing_kwargs = {
        "version": "v4",
        "expiration": timedelta(minutes=expiration_minutes),
        "method": method,
    }

    if content_type and method.upper() == "PUT":
        signing_kwargs["content_type"] = content_type

    # On Cloud Run, default Compute Engine credentials do not have a local private_key;
    # refreshing them and passing service_account_email + access_token triggers the IAM signBlob API.
    if not hasattr(credentials, "private_key"):
        auth_request = google_requests.Request()
        credentials.refresh(auth_request)
        signing_kwargs["service_account_email"] = getattr(
            credentials, "service_account_email", None
        )
        signing_kwargs["access_token"] = credentials.token

    return blob.generate_signed_url(**signing_kwargs)


def generate_upload_signed_url(
    climb_id: str, filename: str, content_type: str = "image/jpeg"
) -> tuple[str, str]:
    """Return (signed_put_url, object_path) for direct browser upload to GCS."""
    safe_filename = os.path.basename(filename).replace(" ", "_")
    object_path = f"uploads/{climb_id}/{safe_filename}"
    signed_url = _generate_v4_signed_url(
        blob_path=object_path,
        method="PUT",
        content_type=content_type,
        expiration_minutes=15,
    )
    return signed_url, object_path


def generate_read_signed_url(object_path: str, expiration_minutes: int = 60) -> Optional[str]:
    """Return a temporary V4 Signed GET URL to view a private object in GCS."""
    if not object_path:
        return None
    try:
        return _generate_v4_signed_url(
            blob_path=object_path,
            method="GET",
            expiration_minutes=expiration_minutes,
        )
    except Exception:
        return None

