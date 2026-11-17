resource "google_storage_bucket" "uploads" {
  name                        = "${var.project_id}-boulder-uploads"
  location                    = var.region
  force_destroy               = true
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  cors {
    origin          = distinct([var.frontend_url, "http://localhost:5173", "http://127.0.0.1:5173"])
    method          = ["GET", "PUT", "HEAD", "OPTIONS"]
    response_header = ["Content-Type", "Authorization", "Content-Length", "x-goog-resumable"]
    max_age_seconds = 3600
  }

  lifecycle_rule {
    condition {
      age = 90
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.apis]
}

resource "google_storage_bucket" "function_source" {
  name                        = "${var.project_id}-boulder-fn-src"
  location                    = var.region
  force_destroy               = true
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  depends_on = [google_project_service.apis]
}

