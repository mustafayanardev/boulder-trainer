resource "google_cloud_run_v2_service" "backend" {
  name     = "boulder-trainer-api"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.backend_sa.email

    scaling {
      min_instance_count = 0
      max_instance_count = 2
    }

    containers {
      image = var.container_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle = true
      }

      env {
        name  = "GCP_PROJECT_ID"
        value = var.project_id
      }

      env {
        name  = "GCS_BUCKET_NAME"
        value = google_storage_bucket.uploads.name
      }

      env {
        name  = "FRONTEND_URL"
        value = var.frontend_url
      }

      env {
        name = "ENTRA_CLIENT_ID"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.entra_client_id.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "ENTRA_TENANT_ID"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.entra_tenant_id.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "API_INTERNAL_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.api_internal_secret.secret_id
            version = "latest"
          }
        }
      }
    }
  }

  depends_on = [
    google_project_service.apis,
    google_secret_manager_secret_version.entra_client_id_v1,
    google_secret_manager_secret_version.entra_tenant_id_v1,
    google_secret_manager_secret_version.api_internal_secret_v1,
    google_project_iam_member.backend_secret_accessor,
    google_firestore_database.default,
  ]
}

# Allow unauthenticated HTTP invocation at the Cloud Run layer because FastAPI validates Entra ID JWTs
resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  project  = var.project_id
  location = google_cloud_run_v2_service.backend.location
  name     = google_cloud_run_v2_service.backend.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

