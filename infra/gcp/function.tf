data "archive_file" "image_processor_zip" {
  type        = "zip"
  source_dir  = "${path.module}/../../functions/image_processor"
  output_path = "${path.module}/image_processor.zip"
}

resource "google_storage_bucket_object" "image_processor_archive" {
  name   = "image_processor-${data.archive_file.image_processor_zip.output_md5}.zip"
  bucket = google_storage_bucket.function_source.name
  source = data.archive_file.image_processor_zip.output_path
}

resource "google_cloudfunctions2_function" "image_processor" {
  name        = "boulder-image-processor"
  location    = var.region
  description = "2nd Gen Cloud Function that generates 300x300 thumbnails and updates Firestore on GCS upload"

  build_config {
    runtime     = "python311"
    entry_point = "process_route_image"
    source {
      storage_source {
        bucket = google_storage_bucket.function_source.name
        object = google_storage_bucket_object.image_processor_archive.name
      }
    }
  }

  service_config {
    max_instance_count    = 2
    min_instance_count    = 0
    available_memory      = "512M"
    timeout_seconds       = 60
    service_account_email = google_service_account.function_sa.email

    environment_variables = {
      GCP_PROJECT_ID       = var.project_id
      FIRESTORE_COLLECTION = "climbs"
    }
  }

  event_trigger {
    trigger_region        = var.region
    event_type            = "google.cloud.storage.object.v1.finalized"
    retry_policy          = "RETRY_POLICY_DO_NOT_RETRY"
    service_account_email = google_service_account.function_sa.email

    event_filters {
      attribute = "bucket"
      value     = google_storage_bucket.uploads.name
    }
  }

  depends_on = [
    google_project_service.apis,
    google_project_iam_member.function_eventarc_receiver,
    google_project_iam_member.function_run_invoker,
    google_project_iam_member.gcs_pubsub_publisher,
    google_firestore_database.default,
  ]
}

