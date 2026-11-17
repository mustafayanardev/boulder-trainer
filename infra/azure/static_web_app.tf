resource "azurerm_resource_group" "main" {
  name     = "rg-${var.project_name}"
  location = var.location

  tags = {
    project     = var.project_name
    environment = "production"
    managed_by  = "terraform"
  }
}

resource "azurerm_static_web_app" "frontend" {
  name                = "swa-${var.project_name}"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  sku_tier            = "Free"
  sku_size            = "Free"

  app_settings = {
    VITE_API_BASE_URL = var.gcp_api_url
  }

  tags = {
    project    = var.project_name
    managed_by = "terraform"
  }
}

