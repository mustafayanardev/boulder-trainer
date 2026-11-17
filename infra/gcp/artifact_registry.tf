resource "google_artifact_registry_repository" "backend_repo" {
  location      = var.region
  repository_id = "boulder-trainer"
  description   = "Docker repository for Boulder Trainer FastAPI backend"
  format        = "DOCKER"

  depends_on = [google_project_service.apis]
}

