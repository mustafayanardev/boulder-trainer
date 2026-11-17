import os
import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from google.cloud import firestore

COLLECTION_NAME = os.getenv("FIRESTORE_COLLECTION", "climbs")

_db_client: Optional[firestore.Client] = None


def get_db() -> firestore.Client:
    global _db_client
    if _db_client is None:
        project_id = os.getenv("GCP_PROJECT_ID") or os.getenv("GOOGLE_CLOUD_PROJECT")
        _db_client = firestore.Client(project=project_id)
    return _db_client


def create_climb(user: Dict[str, Any], climb_data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new boulder climb document in Firestore."""
    db = get_db()
    climb_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()

    doc_data = {
        "id": climb_id,
        "user_id": user["user_id"],
        "user_name": user.get("name", "Climber"),
        "grade": climb_data["grade"],
        "hold_color": climb_data["hold_color"],
        "sector": climb_data["sector"],
        "style": climb_data["style"],
        "notes": climb_data.get("notes", ""),
        "image_status": "none",
        "image_path": None,
        "thumbnail_path": None,
        "image_metadata": None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    db.collection(COLLECTION_NAME).document(climb_id).set(doc_data)
    return doc_data


def list_user_climbs(user_id: str) -> List[Dict[str, Any]]:
    """Fetch all climbs logged by a specific user, sorted newest first."""
    db = get_db()
    docs = (
        db.collection(COLLECTION_NAME)
        .where(filter=firestore.FieldFilter("user_id", "==", user_id))
        .stream()
    )
    items = [doc.to_dict() for doc in docs]
    items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return items


def get_climb(climb_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a single climb document by ID."""
    db = get_db()
    doc = db.collection(COLLECTION_NAME).document(climb_id).get()
    if not doc.exists:
        return None
    return doc.to_dict()


def mark_climb_uploading(climb_id: str, object_path: str) -> Dict[str, Any]:
    """Update climb document when a signed upload URL is requested."""
    db = get_db()
    doc_ref = db.collection(COLLECTION_NAME).document(climb_id)
    updates = {
        "image_status": "uploading",
        "image_path": object_path,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    doc_ref.update(updates)
    updated_doc = doc_ref.get()
    return updated_doc.to_dict() if updated_doc.exists else updates
