terraform {
  required_version = ">= 1.5.0"

  backend "azurerm" {
    resource_group_name  = "rg-boulder-trainer-tfstate"
    storage_account_name = "stbouldertrainertfstate"
    container_name       = "tfstate"
    key                  = "azure/terraform.tfstate"
  }
}

