# Boulder Trainer — Multi-Cloud Bouldering Training & Route/Send Tracker

> **Demo Video of the Project - Unlisted Youtube Video**: [Demo Video - Youtube](https://youtu.be/bkjGs-vSOa8)



> **Live Production Frontend (Azure Static Web Apps)**: [https://red-plant-0fd6d530f.3.azurestaticapps.net](https://red-plant-0fd6d530f.3.azurestaticapps.net)

**Boulder Trainer** is a production-ready, serverless, multi-cloud web application built across **Microsoft Azure** and **Google Cloud Platform (GCP)**, provisioned 100% via **Terraform** (Infrastructure-as-Code) and deployed via **GitHub Actions with keyless OIDC federation**.

Climbers authenticate with **Microsoft Entra ID** on a React SPA hosted on **Azure Static Web Apps**, log their boulder sends (`Grade`, `Hold Color`, `Sector`, `Style`, `Notes`) to a **FastAPI** backend running on **Google Cloud Run**, upload route beta photos directly to a private **Google Cloud Storage** bucket using **V4 Signed URLs**, and observe asynchronous image processing and thumbnail generation powered by **Google Cloud Run Functions (2nd Gen)** and **Cloud Firestore**. User engagement (`log_boulder_send`) is tracked in real time with **Google Analytics 4 (GA4)**.

---

## 1. Demo Video & Cost Verification Placeholders

> **10-Minute Project Demo Video**: `[INSERT_YOUTUBE_OR_DRIVE_DEMO_VIDEO_LINK_HERE]`

### Cloud Billing Screenshots (End-of-Project Proof)
- **Azure Cost Management Screenshot**: `![Azure Cost Screenshot](docs/screenshots/azure-cost.png)` *(Placeholder — attach screenshot before submission)*
- **Google Cloud Billing Screenshot**: `![GCP Billing Screenshot](docs/screenshots/gcp-cost.png)` *(Placeholder — attach screenshot before submission)*

---

## 2. Multi-Cloud Architecture Diagram (Mermaid.js)

```mermaid
flowchart TB
    subgraph Users["Climber Browser (Client)"]
        UI["React + Vite + Tailwind SPA"]
    end

    subgraph GitHub["GitHub Actions CI/CD (Keyless OIDC)"]
        PR["pr-checks-and-plan.yml\n(Flake8, Vite Build, Terraform Plan)"]
        CD["deploy-main.yml\n(Terraform Apply, Docker Push, SWA Deploy)"]
    end

    subgraph Azure["Microsoft Azure (Frontend, Identity & Secrets)"]
        SWA["Azure Static Web Apps\n(Free SKU - Global CDN)"]
        ENTRA["Microsoft Entra ID\n(SPA App Registration / OIDC & JWT)"]
        AKV["Azure Key Vault\n(Stores Entra Client & Tenant IDs)"]
        AZ_STATE[("Azure Blob Storage\nTerraform Remote State")]
    end

    subgraph GCP["Google Cloud Platform (API, Data, Storage & Serverless Event Pipeline)"]
        AR["Artifact Registry\n(FastAPI Docker Images)"]
        CR["Google Cloud Run (v2)\nFastAPI Backend (0-2 instances)"]
        GSM["Google Secret Manager\n(ENTRA_CLIENT_ID, ENTRA_TENANT_ID,\nAPI_INTERNAL_SECRET)"]
        FS[("Cloud Firestore (Native)\nCollection: climbs")]
        GCS[("Private Cloud Storage Bucket\nuploads/ & thumbnails/")]
        EV["Eventarc Trigger\ngoogle.cloud.storage.object.v1.finalized"]
        CF["Cloud Run Functions (2nd Gen)\nPython 3.11 + Pillow Thumbnailer"]
        GCP_STATE[("GCS Bucket\nTerraform Remote State")]
    end

    subgraph Analytics["External Telemetry"]
        GA4["Google Analytics 4 (GA4)\nCustom Event: log_boulder_send"]
    end

    %% User Flows
    SWA -->|Serves Static Bundle| UI
    UI -->|1. OAuth2 PKCE Login| ENTRA
    ENTRA -->|Issues Signed JWT| UI
    UI -->|2. POST /climbs & GET /climbs\nAuthorization: Bearer JWT| CR
    CR -->|Validates JWT Signature via JWKS| ENTRA
    CR -->|Injects Secrets at Startup| GSM
    CR -->|Reads/Writes Climb Docs &\nGenerates V4 Signed URLs| FS
    CR -->|Signs PUT & GET V4 URLs| GCS
    UI -->|3. Direct HTTP PUT via V4 Signed URL| GCS
    UI -->|4. gtag | GA4

    %% Async Serverless Pipeline
    GCS -->|Object Finalized under uploads/| EV
    EV -->|CloudEvent Invocation| CF
    CF -->|Downloads Image & Writes\nthumbnails| GCS
    CF -->|Updates image_status='processed'\n+ image_metadata| FS

    %% CI/CD Flows
    CD -->|OIDC Federated Auth| Azure
    CD -->|Workload Identity Federation OIDC| GCP
    CD -->|Reads/Writes State| AZ_STATE
    CD -->|Reads/Writes State| GCP_STATE
    CD -->|Builds & Pushes Container| AR
    AR -->|Deploys Revision| CR
```

---

## 3. Multi-Cloud Component Breakdown & Architectural Justification

| Component | Cloud Provider & Service | Why This Cloud & Service Was Chosen |
| :--- | :--- | :--- |
| **Frontend Hosting** | **Azure Static Web Apps** (Free Tier) | Native global CDN hosting for React/Vite SPAs with zero idle cost, automatic HTTPS, and seamless integration with Azure identity ecosystems. |
| **Identity & Authentication** | **Microsoft Entra ID** (`azuread_application`) | Industry-standard enterprise identity provider supporting OAuth 2.0 / OIDC PKCE for SPAs (`@azure/msal-react`) and public JWKS endpoints for cross-cloud JWT verification. |
| **Azure Secret Management** | **Azure Key Vault** | Demonstrates native Azure secret governance by storing the provisioned Entra ID Client ID and Tenant ID with RBAC/Access Policies and soft-delete purge support. |
| **Containerized REST API** | **Google Cloud Run (v2)** | Serverless container execution for our Python 3.11 FastAPI backend. Scales automatically to zero (`min_instance_count = 0`) so there is no charge when idle, while validating Microsoft Entra ID JWTs across clouds. |
| **GCP Secret Management** | **Google Secret Manager** | Securely stores `ENTRA_CLIENT_ID`, `ENTRA_TENANT_ID`, and `API_INTERNAL_SECRET`, injected directly into Cloud Run environment variables via `value_source.secret_key_ref` without ever embedding secrets in container images. |
| **NoSQL Document Database** | **Google Cloud Firestore (Native Mode)** | Serverless, zero-maintenance document database ideal for storing hierarchical climb logs (`climbs/{climb_id}`) and receiving real-time/asynchronous metadata updates from Cloud Functions. |
| **Object Storage** | **Google Cloud Storage (Private Bucket)** | Enforces `public_access_prevention = "enforced"` and uniform bucket-level access. Clients never have direct bucket permissions; all uploads (`PUT`) and views (`GET`) use short-lived cryptographic **V4 Signed URLs**. |
| **Event-Driven Serverless Compute** | **Google Cloud Run Functions (2nd Gen) + Eventarc** | Triggered automatically by `google.cloud.storage.object.v1.finalized` when a user uploads a route photo. Uses `Pillow` to inspect dimensions and generate a `300x300` thumbnail under `thumbnails/{climb_id}/`, updating Firestore to `image_status = "processed"`. |
| **Product Telemetry** | **Google Analytics 4 (GA4)** | Tracks user engagement and climb logging behavior in real time via custom event `log_boulder_send` (`grade`, `style`, `has_photo`). |
| **CI/CD & IaC Automation** | **GitHub Actions + Terraform (OIDC)** | Eliminates long-lived static cloud credentials (`JSON` keys or client secrets) by using OpenID Connect (OIDC) federated trust with both Azure AD and GCP Workload Identity Federation. |

---

## 4. Repository Structure

```text
boulder-trainer/
├── .github/
│   └── workflows/
│       ├── pr-checks-and-plan.yml      # Lint, build, and Terraform Plan on PRs
│       └── deploy-main.yml             # Full multi-cloud apply & deployment on push to main
├── backend/                            # Google Cloud Run — FastAPI Service
│   ├── app/
│   │   ├── __init__.py
│   │   ├── auth.py                     # Microsoft Entra ID JWKS JWT verifier
│   │   ├── db.py                       # Google Cloud Firestore CRUD operations
│   │   ├── main.py                     # FastAPI routes & CORS middleware
│   │   └── storage.py                  # GCS V4 Signed URL generator (IAM signBlob compatible)
│   ├── .dockerignore
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/                           # Azure Static Web Apps — React + Vite + Tailwind SPA
│   ├── src/
│   │   ├── App.jsx                     # Dark-themed Bouldering UI, Entra Auth, Upload & Refresh
│   │   ├── analytics.js                # Google Analytics 4 initialization & custom event helper
│   │   ├── api.js                      # Cloud Run REST API & GCS Signed PUT client
│   │   ├── authConfig.js               # MSAL configuration for Microsoft Entra ID
│   │   ├── index.css                   # TailwindCSS directives
│   │   └── main.jsx                    # React root with MsalProvider
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── staticwebapp.config.json
│   ├── tailwind.config.js
│   └── vite.config.js
├── functions/
│   └── image_processor/                # Google Cloud Run Functions (2nd Gen)
│       ├── main.py                     # CloudEvent GCS trigger, Pillow 300x300 thumbnailer
│       └── requirements.txt
├── infra/
│   ├── azure/                          # Terraform Stack for Microsoft Azure
│   │   ├── backend.tf
│   │   ├── entra_id.tf
│   │   ├── key_vault.tf
│   │   ├── outputs.tf
│   │   ├── providers.tf
│   │   ├── static_web_app.tf
│   │   └── variables.tf
│   └── gcp/                            # Terraform Stack for Google Cloud Platform
│       ├── apis.tf
│       ├── artifact_registry.tf
│       ├── backend.tf
│       ├── cloud_run.tf
│       ├── firestore.tf
│       ├── function.tf
│       ├── iam.tf
│       ├── outputs.tf
│       ├── providers.tf
│       ├── secrets.tf
│       ├── storage.tf
│       └── variables.tf
└── README.md
```

---

## 5. Justification of Bootstrap Resources Created via CLI

A strict Infrastructure-as-Code best practice is avoiding the **"chicken-and-egg" bootstrap paradox**:
1. **Terraform Remote State Storage (`azurerm` Blob Container & `gcs` Bucket)** must exist *before* `terraform init` can run to store `.tfstate` files safely with state locking.
2. **GitHub OIDC Federated Identity Providers** (Azure Service Principal Federated Credential & GCP Workload Identity Pool/Provider) must exist *before* GitHub Actions can authenticate to run `terraform plan` and `terraform apply` without static keys.

Therefore, only these two bootstrap primitives are created once via CLI; **100% of application infrastructure** (Resource Groups, Entra SPA App Registration, Static Web App, Key Vault, Cloud Run, Firestore, GCS Buckets, Secret Manager, Service Accounts, IAM bindings, and 2nd Gen Cloud Functions) is managed by Terraform.

### 5.1 Bootstrap Commands — Microsoft Azure (State + GitHub OIDC)

```bash
# 1. Create Resource Group & Storage Account for Terraform Remote State
az group create --name rg-boulder-tfstate --location eastus2

az storage account create \
  --name stbouldertf1061 \
  --resource-group rg-boulder-tfstate \
  --location eastus2 \
  --sku Standard_LRS \
  --encryption-services blob

az storage container create \
  --name tfstate \
  --account-name stbouldertf1061

# 2. Create Azure Service Principal & Federated OIDC Credential for GitHub Actions
APP_ID=$(az ad app create --display-name "github-actions-boulder-trainer" --query appId -o tsv)
SP_OBJECT_ID=$(az ad sp create --id $APP_ID --query id -o tsv)
SUBSCRIPTION_ID=$(az account show --query id -o tsv)

az role assignment create \
  --assignee $SP_OBJECT_ID \
  --role "Contributor" \
  --scope "/subscriptions/$SUBSCRIPTION_ID"

# Configure Federated Credential for main branch and Pull Requests
az ad app federated-credential create --id $APP_ID --parameters '{
  "name": "github-oidc-main",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:<GITHUB_ORG>/<GITHUB_REPO>:ref:refs/heads/main",
  "audiences": ["api://AzureADTokenExchange"]
}'
```

### 5.2 Bootstrap Commands — Google Cloud Platform (State + GitHub OIDC)

```bash
export GCP_PROJECT_ID="your-gcp-project-id"
export GITHUB_REPO="your-github-username/boulder-trainer"

# 1. Create GCS Bucket for Terraform Remote State
gcloud storage buckets create gs://boulder-trainer-tfstate-gcp \
  --project="${GCP_PROJECT_ID}" \
  --location="europe-west1" \
  --uniform-bucket-level-access

# 2. Create Terraform Deployer Service Account & Workload Identity Pool for GitHub OIDC
gcloud iam service-accounts create terraform-deployer \
  --project="${GCP_PROJECT_ID}" \
  --display-name="GitHub Actions Terraform Deployer"

gcloud projects add-iam-policy-binding "${GCP_PROJECT_ID}" \
  --member="serviceAccount:terraform-deployer@${GCP_PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/editor"

gcloud projects add-iam-policy-binding "${GCP_PROJECT_ID}" \
  --member="serviceAccount:terraform-deployer@${GCP_PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/resourcemanager.projectIamAdmin"

gcloud projects add-iam-policy-binding "${GCP_PROJECT_ID}" \
  --member="serviceAccount:terraform-deployer@${GCP_PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.admin"

gcloud iam workload-identity-pools create "github-pool" \
  --project="${GCP_PROJECT_ID}" \
  --location="global" \
  --display-name="GitHub Actions Pool"

gcloud iam workload-identity-pools providers create-oidc "github-provider" \
  --project="${GCP_PROJECT_ID}" \
  --location="global" \
  --workload-identity-pool="github-pool" \
  --display-name="GitHub Provider" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository=='${GITHUB_REPO}'" \
  --issuer-uri="https://token.actions.githubusercontent.com"
```

---

## 6. Step-by-Step Deployment & Teardown (`terraform destroy`) Instructions

### 6.1 Required GitHub Repository Secrets
Configure these repository secrets in **Settings → Secrets and variables → Actions**:
- `AZURE_CLIENT_ID`: Bootstrap Service Principal Application ID
- `AZURE_TENANT_ID`: Azure Directory (Tenant) ID
- `AZURE_SUBSCRIPTION_ID`: Azure Subscription ID
- `GCP_PROJECT_ID`: Google Cloud Project ID
- `GCP_WORKLOAD_IDENTITY_PROVIDER`: Full resource name of the Workload Identity Provider
- `GCP_TERRAFORM_SERVICE_ACCOUNT`: `terraform-deployer@<GCP_PROJECT_ID>.iam.gserviceaccount.com`
- `VITE_GA4_MEASUREMENT_ID`: Google Analytics 4 Measurement ID (`G-XXXXXXXXXX`)

### 6.2 Manual / CLI Deployment Steps

```bash
# Step 1: Provision Azure Infrastructure (Entra ID SPA, Static Web App, Key Vault)
cd infra/azure
terraform init
terraform apply -auto-approve

export ENTRA_CLIENT_ID=$(terraform output -raw entra_client_id)
export ENTRA_TENANT_ID=$(terraform output -raw entra_tenant_id)
export SWA_HOSTNAME=$(terraform output -raw static_web_app_default_hostname)
cd ../..

# Step 2: Build & Push FastAPI Container Image to GCP Artifact Registry
cd infra/gcp
terraform init
terraform apply -auto-approve \
  -target=google_project_service.apis \
  -target=google_artifact_registry_repository.backend_repo \
  -var="project_id=${GCP_PROJECT_ID}" \
  -var="entra_client_id=${ENTRA_CLIENT_ID}" \
  -var="entra_tenant_id=${ENTRA_TENANT_ID}"

cd ../..
gcloud auth configure-docker europe-west1-docker.pkg.dev
docker build -t "europe-west1-docker.pkg.dev/${GCP_PROJECT_ID}/boulder-trainer/api:latest" ./backend
docker push "europe-west1-docker.pkg.dev/${GCP_PROJECT_ID}/boulder-trainer/api:latest"

# Step 3: Provision Full GCP Stack (Cloud Run, Firestore, Private GCS, Secrets, 2nd Gen Function)
cd infra/gcp
terraform apply -auto-approve \
  -var="project_id=${GCP_PROJECT_ID}" \
  -var="entra_client_id=${ENTRA_CLIENT_ID}" \
  -var="entra_tenant_id=${ENTRA_TENANT_ID}" \
  -var="frontend_url=https://${SWA_HOSTNAME}" \
  -var="container_image=europe-west1-docker.pkg.dev/${GCP_PROJECT_ID}/boulder-trainer/api:latest"
```

### 6.3 Clean Teardown (`terraform destroy`)
To avoid any post-grading charges after the instructor review:

```bash
# 1. Destroy Google Cloud Stack
cd infra/gcp
terraform destroy -auto-approve \
  -var="project_id=${GCP_PROJECT_ID}" \
  -var="entra_client_id=00000000-0000-0000-0000-000000000000" \
  -var="entra_tenant_id=00000000-0000-0000-0000-000000000000"

# 2. Destroy Azure Stack
cd ../azure
terraform destroy -auto-approve
```

---

## 7. FinOps & Monthly Cost Estimate Table ($0.00 Free Tier Architecture)

Every resource in **Boulder Trainer** is architected to stay strictly within the **Always Free / Free Tier** allowances of Microsoft Azure and Google Cloud Platform:

| Cloud | Resource / Service | SKU / Configuration | Free Tier Allowance | Estimated Project Usage | Estimated Monthly Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Azure** | Azure Static Web Apps | `Free` Tier | 100 GB bandwidth / month | < 1 GB | **$0.00** |
| **Azure** | Microsoft Entra ID | App Registration (SPA) | 50,000 MAU free | < 10 users | **$0.00** |
| **Azure** | Azure Key Vault | `Standard` SKU | $0.03 per 10,000 operations | < 100 ops (`~$0.00`) | **$0.00** |
| **GCP** | Cloud Run (FastAPI Backend) | `min_instance_count = 0`, `cpu_idle = true` | 2M requests, 180k vCPU-sec / month | < 1,000 requests | **$0.00** |
| **GCP** | Cloud Run Functions (2nd Gen) | 512 MB, triggered on upload | 2M invocations / month | < 200 invocations | **$0.00** |
| **GCP** | Cloud Firestore (Native) | `(default)` database | 1 GiB storage, 50k reads/day, 20k writes/day | < 5 MB, < 500 ops/day | **$0.00** |
| **GCP** | Cloud Storage (Private Buckets) | Standard (`europe-west1`), 90-day lifecycle | 5 GB-months free | < 100 MB | **$0.00** |
| **GCP** | Secret Manager | 3 active secret versions | 6 secret versions & 10k access ops free | 3 versions | **$0.00** |
| **GCP** | Artifact Registry | Docker repository | 0.5 GB storage free | ~180 MB (`python:3.11-slim`) | **$0.00** |
| **Google** | Google Analytics 4 (GA4) | Standard Property | Unlimited standard events | < 1,000 events | **$0.00** |
| **Total** | **Multi-Cloud Stack** | **100% Serverless Scale-to-Zero** | — | — | **$0.00 / month** |

