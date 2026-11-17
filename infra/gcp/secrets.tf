resource "random_password" "api_internal_secret" {
  length  = 32
  special = false
}

resource "google_secret_manager_secret" "entra_client_id" {
  secret_id = "entra-client-id"
  replication {
    auto {}
  }
  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "entra_client_id_v1" {
  secret      = google_secret_manager_secret.entra_client_id.id
  secret_data = var.entra_client_id
}

resource "google_secret_manager_secret" "entra_tenant_id" {
  secret_id = "entra-tenant-id"
  replication {
    auto {}
  }
  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "entra_tenant_id_v1" {
  secret      = google_secret_manager_secret.entra_tenant_id.id
  secret_data = var.entra_tenant_id
}

resource "google_secret_manager_secret" "api_internal_secret" {
  secret_id = "api-internal-secret"
  replication {
    auto {}
  }
  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "api_internal_secret_v1" {
  secret      = google_secret_manager_secret.api_internal_secret.id
  secret_data = random_password.api_internal_secret.result
}

