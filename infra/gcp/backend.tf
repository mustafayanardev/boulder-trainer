terraform {
  backend "gcs" {
    bucket = "ambient-sylph-291220-tfstate"
    prefix = "terraform/gcp-state"
  }
}