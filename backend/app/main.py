import os
import logging
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.db import create_climb, list_user_climbs, get_climb, mark_climb_uploading
from app.storage import generate_upload_signed_url, generate_read_signed_url

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Boulder Trainer API",
    description="Multi-Cloud Bouldering Send Tracker Backend on Google Cloud Run",
    version="1.0.0",
)

frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173").strip()
allowed_origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
if frontend_url and frontend_url not in allowed_origins:
    allowed_origins.append(frontend_url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ClimbCreateRequest(BaseModel):
    grade: str = Field(..., min_length=1, max_length=16, examples=["V4", "6B+"])
    hold_color: str = Field(..., min_length=1, max_length=32, examples=["Purple"])
    sector: str = Field(..., min_length=1, max_length=64, examples=["Cave", "Overhang", "Slab"])
    style: str = Field(..., pattern="^(Flash|Redpoint|Attempt)$", examples=["Flash"])
    notes: Optional[str] = Field(default="", max_length=1000)


class UploadUrlRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255, examples=["route.jpg"])
    content_type: str = Field(default="image/jpeg", examples=["image/jpeg", "image/png"])


class UploadUrlResponse(BaseModel):
    climb_id: str
    upload_url: str
    object_path: str
    image_status: str


@app.get("/health")
def health_check() -> Dict[str, Any]:
    """Unauthenticated health check endpoint for Cloud Run probes."""
    return {
        "status": "healthy",
        "service": "boulder-trainer-api",
        "internal_secret_configured": bool(os.getenv("API_INTERNAL_SECRET")),
    }


@app.get("/climbs")
def get_climbs(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """
    Return the authenticated user's logged boulder climbs from Firestore.
    Enriches items with temporary V4 Signed GET URLs for original and thumbnail images.
    """
    climbs = list_user_climbs(user["user_id"])
    for item in climbs:
        item["image_url"] = (
            generate_read_signed_url(item.get("image_path"))
            if item.get("image_path")
            else None
        )
        item["thumbnail_url"] = (
            generate_read_signed_url(item.get("thumbnail_path"))
            if item.get("thumbnail_path")
            else None
        )
    return {"climbs": climbs, "count": len(climbs)}


@app.post("/climbs", status_code=status.HTTP_201_CREATED)
def post_climb(
    payload: ClimbCreateRequest,
    user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Create a new boulder climb record in Firestore."""
    created = create_climb(user=user, climb_data=payload.model_dump())
    return created


@app.post("/climbs/{climb_id}/upload-url", response_model=UploadUrlResponse)
def create_climb_upload_url(
    climb_id: str,
    payload: UploadUrlRequest,
    user: Dict[str, Any] = Depends(get_current_user),
) -> UploadUrlResponse:
    """
    Verify ownership of the climb, generate a GCS V4 Signed PUT URL for `uploads/{climb_id}/{filename}`,
    and update the Firestore document status to `pending` (uploading).
    """
    climb = get_climb(climb_id)
    if not climb:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Climb not found.",
        )

    if climb.get("user_id") != user["user_id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to upload a photo for this climb.",
        )

    signed_url, object_path = generate_upload_signed_url(
        climb_id=climb_id,
        filename=payload.filename,
        content_type=payload.content_type,
    )
    updated = mark_climb_uploading(climb_id=climb_id, object_path=object_path)

    return UploadUrlResponse(
        climb_id=climb_id,
        upload_url=signed_url,
        object_path=object_path,
        image_status=updated.get("image_status", "uploading"),
    )
