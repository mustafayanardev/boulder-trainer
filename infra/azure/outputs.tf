output "entra_client_id" {
  description = "Microsoft Entra ID Application (Client) ID for the Boulder Trainer SPA."
  value       = azuread_application.spa.client_id
}

output "entra_tenant_id" {
  description = "Microsoft Entra ID Directory (Tenant) ID."
  value       = data.azurerm_client_config.current.tenant_id
}

output "static_web_app_default_hostname" {
  description = "Default hostname of the Azure Static Web App."
  value       = azurerm_static_web_app.frontend.default_host_name
}

output "static_web_app_api_key" {
  description = "Deployment token for the Azure Static Web App."
  value       = azurerm_static_web_app.frontend.api_key
  sensitive   = true
}

output "key_vault_name" {
  description = "Name of the Azure Key Vault instance."
  value       = azurerm_key_vault.main.name
}

