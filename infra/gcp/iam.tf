data "google_storage_project_service_account" "gcs_account" {
  depends_on = [google_project_service.apis]
}

# Dedicated Service Account for FastAPI Cloud Run Backend
resource "google_service_account" "backend_sa" {
  account_id   = "boulder-backend-sa"
  display_name = "Boulder Trainer Cloud Run Backend Service Account"
  depends_on   = [google_project_service.apis]
}

# Dedicated Service Account for Cloud Run Function (2nd Gen Image Processor)
resource "google_service_account" "function_sa" {
  account_id   = "boulder-function-sa"
  display_name = "Boulder Trainer Image Processor Function Service Account"
  depends_on   = [google_project_service.apis]
}

# Backend SA: Firestore User
resource "google_project_iam_member" "backend_firestore" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.backend_sa.email}"
}

# Backend SA: Storage Object Admin on the private uploads bucket
resource "google_storage_bucket_iam_member" "backend_storage" {
  bucket = google_storage_bucket.uploads.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.backend_sa.email}"
}

# Backend SA: Service Account Token Creator (required for V4 Signed URLs on Cloud Run)
resource "google_project_iam_member" "backend_token_creator" {
  project = var.project_id
  role    = "roles/iam.serviceAccountTokenCreator"
  member  = "serviceAccount:${google_service_account.backend_sa.email}"
}

# Backend SA: Secret Manager Secret Accessor
resource "google_project_iam_member" "backend_secret_accessor" {
  project = var.project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = "serviceAccount:${google_service_account.backend_sa.email}"
}

# Function SA: Firestore User (to update climb document with thumbnail metadata)
resource "google_project_iam_member" "function_firestore" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.function_sa.email}"
}

# Function SA: Storage Object Admin on the private uploads bucket
resource "google_storage_bucket_iam_member" "function_storage" {
  bucket = google_storage_bucket.uploads.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.function_sa.email}"
}

# Function SA: Eventarc Event Receiver & Cloud Run Invoker (2nd Gen Cloud Function requirement)
resource "google_project_iam_member" "function_eventarc_receiver" {
  project = var.project_id
  role    = "roles/eventarc.eventReceiver"
  member  = "serviceAccount:${google_service_account.function_sa.email}"
}

resource "google_project_iam_member" "function_run_invoker" {
  project = var.project_id
  role    = "roles/run.invoker"
  member  = "serviceAccount:${google_service_account.function_sa.email}"
}

# Grant Cloud Storage service agent permission to publish CloudEvents to Pub/Sub for Eventarc
resource "google_project_iam_member" "gcs_pubsub_publisher" {
  project = var.project_id
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:${data.google_storage_project_service_account.gcs_account.email_address}"
}

