terraform {
  backend "azurerm" {
    resource_group_name  = "rg-boulder-tfstate"
    storage_account_name = "stbouldertf1061"
    container_name       = "tfstate"
    key                  = "azure.terraform.tfstate"
    use_oidc             = true
    use_azuread_auth     = true
  }
}