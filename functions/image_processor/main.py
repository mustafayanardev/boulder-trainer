import io
import os
import logging
from datetime import datetime, timezone
import functions_framework
from cloudevents.http import CloudEvent
from google.cloud import firestore
from google.cloud import storage
from PIL import Image, ImageOps

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

COLLECTION_NAME = os.getenv("FIRESTORE_COLLECTION", "climbs")

_storage_client: storage.Client | None = None
_firestore_client: firestore.Client | None = None


def get_storage_client() -> storage.Client:
    global _storage_client
    if _storage_client is None:
        _storage_client = storage.Client()
    return _storage_client


def get_firestore_client() -> firestore.Client:
    global _firestore_client
    if _firestore_client is None:
        project_id = os.getenv("GCP_PROJECT_ID") or os.getenv("GOOGLE_CLOUD_PROJECT")
        _firestore_client = firestore.Client(project=project_id)
    return _firestore_client


@functions_framework.cloud_event
def process_route_image(cloud_event: CloudEvent) -> None:
    """
    Cloud Run Function (2nd Gen) triggered by `google.cloud.storage.object.v1.finalized`.
    Generates a 300x300 thumbnail for uploaded boulder route photos and updates Firestore.
    """
    data = cloud_event.data or {}
    bucket_name = data.get("bucket")
    object_name = data.get("name", "")

    if not bucket_name or not object_name:
        logger.warning("Missing bucket or object name in CloudEvent payload.")
        return

    # Guard against infinite loops: ignore thumbnails or non-upload paths
    if object_name.startswith("thumbnails/"):
        logger.info("Ignoring thumbnail object to prevent infinite loop: %s", object_name)
        return

    if not object_name.startswith("uploads/"):
        logger.info("Ignoring object outside uploads/ prefix: %s", object_name)
        return

    parts = object_name.split("/", 2)
    if len(parts) < 3:
        logger.warning("Unexpected object path structure: %s", object_name)
        return

    _, climb_id, filename = parts
    logger.info("Processing route photo for climb_id=%s, file=%s", climb_id, filename)

    storage_client = get_storage_client()
    bucket = storage_client.bucket(bucket_name)
    source_blob = bucket.blob(object_name)

    image_bytes = source_blob.download_as_bytes()

    with Image.open(io.BytesIO(image_bytes)) as img:
        orig_format = img.format or "JPEG"
        orig_width, orig_height = img.size

        # Apply EXIF orientation transpose if captured on mobile
        transposed = ImageOps.exif_transpose(img)
        if transposed.mode not in ("RGB", "RGBA"):
            transposed = transposed.convert("RGB")

        thumb_img = transposed.copy()
        thumb_img.thumbnail((300, 300), Image.Resampling.LANCZOS)
        thumb_width, thumb_height = thumb_img.size

        output_buffer = io.BytesIO()
        save_format = orig_format if orig_format in ("JPEG", "PNG", "WEBP") else "JPEG"
        if save_format == "JPEG" and thumb_img.mode == "RGBA":
            thumb_img = thumb_img.convert("RGB")

        thumb_img.save(output_buffer, format=save_format, quality=85)
        output_buffer.seek(0)

    thumbnail_path = f"thumbnails/{climb_id}/{filename}"
    content_type = f"image/{save_format.lower()}"
    thumb_blob = bucket.blob(thumbnail_path)
    thumb_blob.upload_from_file(output_buffer, content_type=content_type)

    logger.info("Uploaded thumbnail to gs://%s/%s", bucket_name, thumbnail_path)

    db = get_firestore_client()
    doc_ref = db.collection(COLLECTION_NAME).document(climb_id)
    doc_ref.set(
        {
            "image_status": "processed",
            "image_path": object_name,
            "thumbnail_path": thumbnail_path,
            "image_metadata": {
                "width": orig_width,
                "height": orig_height,
                "format": orig_format,
                "thumbnail_width": thumb_width,
                "thumbnail_height": thumb_height,
            },
            "updated_at": datetime.now(timezone.utc).isoformat(),
        },
        merge=True,
    )
    logger.info("Updated Firestore document climbs/%s with processed metadata.", climb_id)

