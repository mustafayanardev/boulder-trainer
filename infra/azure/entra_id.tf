data "azuread_client_config" "current" {}

resource "azuread_application" "spa" {
  display_name     = "Boulder Trainer SPA (${var.project_name})"
  sign_in_audience = "AzureADMyOrg"
  owners           = [data.azuread_client_config.current.object_id]

  single_page_application {
    redirect_uris = [
      "http://localhost:5173",
      "http://localhost:5173/",
      "https://${azurerm_static_web_app.frontend.default_host_name}",
      "https://${azurerm_static_web_app.frontend.default_host_name}/",
    ]
  }

  web {
    implicit_grant {
      access_token_issuance_enabled = false
      id_token_issuance_enabled     = true
    }
  }
}

resource "azuread_service_principal" "spa" {
  client_id                    = azuread_application.spa.client_id
  app_role_assignment_required = false
  owners                       = [data.azuread_client_config.current.object_id]
}

