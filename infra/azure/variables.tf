variable "project_name" {
  description = "Base name for Boulder Trainer Azure resources."
  type        = string
  default     = "boulder-trainer"
}

variable "location" {
  description = "Azure region for Resource Group, Static Web App, and Key Vault."
  type        = string
  default     = "westeurope"
}

variable "gcp_api_url" {
  description = "Base URL of the Google Cloud Run FastAPI backend."
  type        = string
  default     = "https://boulder-trainer-api-placeholder.a.run.app"
}

