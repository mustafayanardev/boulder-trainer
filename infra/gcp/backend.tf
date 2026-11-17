terraform {
  required_version = ">= 1.5.0"

  backend "gcs" {
    bucket = "boulder-trainer-tfstate-gcp"
    prefix = "gcp/state"
  }
}

