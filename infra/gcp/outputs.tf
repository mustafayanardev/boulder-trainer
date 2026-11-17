output "cloud_run_api_url" {
  description = "Public URL of the Google Cloud Run FastAPI backend."
  value       = google_cloud_run_v2_service.backend.uri
}

output "uploads_bucket_name" {
  description = "Name of the private Google Cloud Storage bucket for route photos."
  value       = google_storage_bucket.uploads.name
}

output "artifact_registry_repo" {
  description = "Artifact Registry Docker repository path."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.backend_repo.repository_id}"
}

