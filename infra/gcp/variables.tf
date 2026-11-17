variable "project_id" {
  description = "Google Cloud Project ID."
  type        = string
}

variable "region" {
  description = "Google Cloud region for serverless and storage resources."
  type        = string
  default     = "europe-west1"
}

variable "entra_client_id" {
  description = "Microsoft Entra ID Application (Client) ID."
  type        = string
  sensitive   = true
}

variable "entra_tenant_id" {
  description = "Microsoft Entra ID Directory (Tenant) ID."
  type        = string
  sensitive   = true
}

variable "frontend_url" {
  description = "Full HTTPS URL of the Azure Static Web App frontend."
  type        = string
  default     = "http://localhost:5173"
}

variable "container_image" {
  description = "Container image URI for the FastAPI Cloud Run service."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

