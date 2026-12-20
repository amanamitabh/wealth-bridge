# WealthBridge

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/wealthbridge-logo-reversed.svg">
    <img src="frontend/public/brand/wealthbridge-logo.svg" alt="WealthBridge logo" width="360">
  </picture>
</p>

WealthBridge is an onboarding portal for a wealth management business. Customers apply for an account, upload identity documents and follow every step of the review. Compliance reviewers verify documents and decide applications. Support agents answer customer questions, helped by an AI assistant that summarises each conversation and drafts a reply.

It is a .NET 10 modular monolith with a React front end, PostgreSQL, and AWS services for document storage (S3), email (SES) and the language model (Bedrock).

- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Running locally](#running-locally)
- [Configuration reference](#configuration-reference)
- [API overview](#api-overview)
- [Security](#security)

## Features

### Customers

- **Account and profile.** Register, sign in, and keep personal, address and employment details up to date.
- **Applications.** Choose one of three products and save the application as a draft. Send it for review with an annual income, which is checked against the product's minimum.

  | Product | Minimum annual income |
  |---|---|
  | Everyday Current Account | none |
  | Wealth Saver | 25,000 |
  | Premier Investment | 75,000 |

- **Progress tracking.** Each application shows its status and a full history. When a reviewer needs more information, the reason is shown in plain words with a link to upload what's missing.
- **Identity documents.** Upload a photo ID, proof of address, proof of income or another document as a PDF, JPEG or PNG of up to 10 MB. Files go straight to private S3 storage.
- **Help and support.** Open a conversation about the account or a specific application, and reply in a thread.
- **Email notifications** when a reviewer starts reviewing an application and when they decide it, including a request for more information.

### Compliance reviewers

- **Application queue**, filterable by status, showing which applications have documents waiting.
- **Application review.** Start a review, then approve, reject or ask the customer for more. Every decision is recorded on the application's history.
- **Document queue.** View, verify or reject uploaded documents. A document can be rejected only while its application is under review. Rejecting one moves the application to *Info required* and shows the reason to the customer in the app and on the application's history; no email is sent to the customer. Verifying one moves it into review automatically.

### Support agents

- **Ticket queue**, filterable by status, with escalated tickets flagged.
- **Ticket view.** Read the thread, reply, escalate to a senior colleague, or mark the ticket resolved. Resolved tickets reopen if the customer replies.
- **AI assistant** (human in the loop: nothing is sent without the agent):
  - a summary of the conversation;
  - the customer's sentiment, its trend, and a flag when escalation is advisable;
  - suggested next steps (request a document, escalate, offer a callback);
  - a draft reply that the agent copies into their reply box and edits before sending.

  Personal data is masked before any text leaves the API (see [Security](#security)). If the model is unavailable, a built-in rules engine answers instead.

## Architecture

![WealthBridge architecture: React SPA, Onboarding.Api modular monolith, SupportAgent service, and AWS RDS PostgreSQL, S3, SES and Bedrock](docs/architecture.svg)

### The API: a modular monolith

`Onboarding.Api` is one deployable process made of five modules. Each module owns its own endpoints, domain model, EF Core `DbContext` and **PostgreSQL schema**. Modules talk to each other only through contracts in `Contracts/` folders, never through each other's tables.

| Module | Schema | Responsibility |
|---|---|---|
| Identity | `identity` | ASP.NET Core Identity, JWT access tokens, rotating refresh tokens, roles (Customer, Reviewer, Agent, Admin), customer profiles |
| Applications | `applications` | Product catalogue, application lifecycle and status history, reviewer decisions |
| Kyc | `kyc` | Document uploads via presigned S3 URLs, file validation, reviewer verification and rejection |
| Support | `support` | Tickets and messages, agent queue, escalation and resolution, calls to the SupportAgent service |
| Platform | `platform` | Audit log and the transactional outbox for email notifications |

**Application lifecycle**

![Application lifecycle: Draft, Submitted, KycPending, UnderReview, InfoRequired, Approved and Rejected, with the customer and reviewer actions that move an application between them](docs/application-lifecycle.svg)

A reviewer can start a review from *Submitted* or *KycPending*. Verifying a document also moves the application into review; while the application is in *InfoRequired*, verifying fails. Asking for more, or rejecting a document, moves it to *InfoRequired*. A document can be rejected only while the application is *UnderReview*; otherwise the API returns `409 Conflict`. Customers can upload documents in *Submitted*, *KycPending* and *InfoRequired*, but not during *UnderReview*. The customer's next upload sends it back to *KycPending*.

**Document lifecycle:**
1. `Pending`: the upload has started. When the customer confirms it, the file's size, content type and leading bytes are checked.
2. `Quarantined`: those checks passed and the file is being scanned. The scanner is currently a mock that passes every file.
3. `ScanPassed`: the scan passed and the document is waiting for a reviewer.
4. `Verified` or `Rejected`: the reviewer's decision. A file that fails a check or the scan is rejected automatically.

**Notifications** use a transactional outbox. A status change and its outbox row are written in the same database transaction. A background worker then sends each outbox event as an email through SES, retrying with backoff. Events for a review starting and for a reviewer's decision go to the customer; every other event goes to the address in `Notifications:ToAddress`. The email body contains the event's payload.

Audit rows carry identifiers and event types only. Outbox rows carry identifiers and event types too, except that review-started and decision events also hold the customer's email address, and decision events hold the reviewer's reason.

### The SupportAgent service

`SupportAgent` is a small separate ASP.NET Core service, so the language model never has direct access to the main database. The API sends it the ticket's messages over HTTP. Calls are authenticated with a shared `X-Service-Key` and wrapped in Polly retry and timeout policies.

For each request, the service:

1. Masks personal data in each message. Emails, phone numbers, card numbers (Luhn-checked), IBANs, national ID numbers, dates and long account or document numbers become placeholders such as `[EMAIL_1]`.
2. Builds a prompt and calls the configured provider:
   - `Mock`: an offline rules engine, the default.
   - `Bedrock`: Amazon Nova Micro through the Bedrock Converse API.
3. Validates the model's JSON output against a strict schema. If the model fails or times out, it falls back to the rules engine.
4. Returns the summary, sentiment, next steps and draft reply, along with metadata: provider used, whether it fell back, and how many items were masked.

### Front end

A React single-page app in `frontend/` with one shell per audience:
- a public layout for the landing, sign-in and registration pages;
- a role-based workspace with a sidebar for customers, reviewers and agents.

## Tech stack

| Area | Technology |
|---|---|
| API | .NET 10, ASP.NET Core minimal APIs, EF Core 10, Npgsql, ASP.NET Core Identity, JWT bearer, Serilog, built-in rate limiting and health checks |
| SupportAgent | .NET 10, AWS SDK for Bedrock Runtime, `Microsoft.Extensions.Http.Resilience` (Polly) in the API client |
| Front end | React 19, TypeScript, Vite, MUI 9, TanStack Query 5, React Router 7, React Hook Form, Zod |
| Data | PostgreSQL 16 on Amazon RDS |
| AWS | S3 (documents, SSE-S3 encryption), SES (email), Bedrock (Nova Micro) |

## Repository layout

```text
backend/
  Onboarding.slnx
  src/
    Onboarding.Api/          host: Program.cs, middleware, rate limiting, health checks
    Onboarding.Shared/       shared primitives (Result types, etc.)
    Modules/
      Identity/  Applications/  Kyc/  Support/  Platform/
                             each with Api/, Domain/, Infrastructure/, Contracts/, Migrations/
    SupportAgent/            AI assist service: Redaction/, Llm/, Analysis/, Prompts/, Security/
frontend/
  src/
    components/              shell, page header, panels, timeline, brand
    pages/                   landing, auth, customer pages
    features/review/         reviewer workspace
    features/support/        customer support and agent workspace
    api/  auth/  theme.ts
docs/                        architecture diagram
```

## Running locally

### Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js](https://nodejs.org/) 20 or later
- An AWS account for the database (RDS), document uploads (S3) and, optionally, email (SES) and the AI assistant (Bedrock)

### 1. Create the database

Create an Amazon RDS for PostgreSQL 16 instance with a database named `wealth_onboarding`. Add a dedicated application role, `wealth_app`, rather than connecting as the master user, and require TLS. Keep the instance private, or limit its security group's inbound rule on port 5432 to the addresses that need it.

The API creates its schemas and tables itself: in Development it applies all EF Core migrations on startup.

### 2. Set up AWS services

Use an IAM user or role with only the permissions it needs. Supply credentials through the standard AWS credential chain (environment variables or a named profile), never in configuration files.

- **S3**: create a private bucket with *Block all public access* on and default SSE-S3 encryption. Grant `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on the bucket's objects. Because the browser uploads directly to S3, add a CORS rule that allows `PUT` and `GET` from `http://localhost:5173` with the `Content-Type` and `x-amz-server-side-encryption` headers.
- **SES** (optional): verify the sender and recipient identities in your region and grant `ses:SendEmail`. Without it, outbox emails retry and then give up, but the app works.
- **Bedrock** (optional): enable access to `amazon.nova-micro-v1:0` in `us-east-1` and grant `bedrock:InvokeModel` on that model only. Without it, keep `Llm:Provider` set to `Mock`.

### 3. Configure secrets

Secrets go in [user-secrets](https://learn.microsoft.com/aspnet/core/security/app-secrets), never in `appsettings*.json`.

```bash
cd backend/src/Onboarding.Api
dotnet user-secrets set "ConnectionStrings:Onboarding" "Host=<your-rds-endpoint>;Port=5432;Database=wealth_onboarding;Username=wealth_app;Password=<db-password>;SSL Mode=Require"
dotnet user-secrets set "Jwt:SigningKey" "<random string of at least 32 bytes>"
dotnet user-secrets set "S3:BucketName" "<your-bucket>"
dotnet user-secrets set "SupportAgent:ApiKey" "<shared service key>"
dotnet user-secrets set "Seed:DemoPassword" "<password for the demo accounts>"
# optional, for email
dotnet user-secrets set "Notifications:FromAddress" "<verified sender>"
dotnet user-secrets set "Notifications:ToAddress" "<verified recipient>"

cd ../SupportAgent
dotnet user-secrets set "ServiceAuth:ApiKey" "<the same shared service key>"
# optional, to use the real model instead of the rules engine
dotnet user-secrets set "Llm:Provider" "Bedrock"
```

### 4. Run the services

Use three terminals.

```bash
# SupportAgent on http://localhost:5310
cd backend
dotnet run --project src/SupportAgent/SupportAgent.csproj --launch-profile http
```

```bash
# API on http://localhost:5299
cd backend
dotnet run --project src/Onboarding.Api/Onboarding.Api.csproj --launch-profile http
```

```bash
# Front end on http://localhost:5173
cd frontend
npm install
npm run dev
```

In Development, the API applies all EF Core migrations on startup and seeds:
- the roles;
- the three products;
- the demo accounts below, if `Seed:DemoPassword` is set;
- a few sample support tickets for the demo customer.

| Account | Role |
|---|---|
| `customer@demo.local` | Customer |
| `reviewer@demo.local` | Reviewer |
| `agent@demo.local` | Agent |
| `admin@demo.local` | Admin |

All four use the password you set in `Seed:DemoPassword`. You can also register a new customer from the landing page.

Open http://localhost:5173.

### Useful commands

| Command | Where | What it does |
|---|---|---|
| `npm run build` | `frontend/` | Type-checks and builds the production bundle |
| `npm run lint` | `frontend/` | Runs ESLint |
| `dotnet build Onboarding.slnx` | `backend/` | Builds every project |
| `curl http://localhost:5299/health/ready` | anywhere | Checks that the API can reach the database |

## Configuration reference

### Onboarding.Api

| Key | Default | Notes |
|---|---|---|
| `ConnectionStrings:Onboarding` | | **Secret.** PostgreSQL connection string |
| `Jwt:SigningKey` | | **Secret.** HMAC key for access tokens |
| `Jwt:Issuer`, `Jwt:Audience` | `WealthOnboarding`, `WealthOnboarding.Api` | |
| `Jwt:AccessTokenMinutes` | `15` | Refresh tokens rotate on every use |
| `S3:BucketName` | | Private KYC bucket |
| `S3:Region` | `us-east-1` | |
| `S3:PresignedUploadMinutes` / `PresignedDownloadMinutes` | `10` / `5` | |
| `S3:MaxFileBytes` | `10485760` | 10 MB |
| `Notifications:FromAddress` / `ToAddress` | | SES identities |
| `Notifications:MaxAttempts`, `RetryBaseSeconds` | `5`, `30` | Outbox retry policy |
| `SupportAgent:BaseUrl` | `http://127.0.0.1:5310` (Development) | |
| `SupportAgent:ApiKey` | | **Secret.** Must match the agent's `ServiceAuth:ApiKey` |
| `SupportAgent:AttemptTimeoutSeconds` / `TotalTimeoutSeconds` | `30` / `40` | |
| `Seed:DemoPassword` | | **Secret.** Development only; demo users are created only when set |

### SupportAgent

| Key | Default | Notes |
|---|---|---|
| `ServiceAuth:ApiKey` | | **Secret.** Required on every `/analyze` call |
| `Llm:Provider` | `Mock` | `Mock` or `Bedrock` |
| `Llm:TimeoutSeconds` | `15` | After this, the rules engine answers instead |
| `Llm:Bedrock:ModelId` | `amazon.nova-micro-v1:0` | |
| `Llm:Bedrock:Region` | `us-east-1` | |
| `Llm:Bedrock:Profile` | | Optional named AWS profile |
| `Llm:Bedrock:MaxTokens`, `Temperature` | `2000`, `0.2` | |

## API overview

Endpoints carry the role policy shown. All but `/api/auth/*` and `/health/*` need a bearer token.

| Area | Endpoints | Role |
|---|---|---|
| Auth | `POST /api/auth/register`, `login`, `refresh`, `logout`; `GET /api/me` | public, then any signed-in user |
| Profile | `GET`, `PUT /api/profile` | Customer |
| Products | `GET /api/products` | any signed-in user |
| Applications | `GET`, `POST /api/applications`; `GET /api/applications/{id}`; `PUT .../{id}/draft`; `POST .../{id}/submit` | Customer |
| Documents | `POST /api/applications/{id}/documents/upload`, `.../{docId}/confirm`; `GET .../documents`, `.../{docId}/download`; `DELETE .../{docId}` | Customer |
| Review | `GET /api/reviewer/applications[/{id}]`; `POST .../{id}/under-review`, `.../{id}/decision` | Reviewer |
| Document review | `GET /api/reviewer/kyc/documents[/{docId}]`; `POST .../{docId}/verify`, `.../{docId}/reject` | Reviewer |
| Support | `GET`, `POST /api/support/tickets`; `GET .../{id}`; `POST .../{id}/messages` | Customer |
| Agent desk | `GET /api/agent/tickets[/{id}]`; `POST .../{id}/messages`, `escalate`, `resolve`, `assist` | Agent |
| Health | `GET /health/live`, `/health/ready` | public |

In Development, the OpenAPI document is served at `/openapi/v1.json`. `Onboarding.Api.http` and `SupportAgent.http` contain ready-made requests.

## Security

- **Authentication:** short-lived JWT access tokens with rotating refresh tokens, and account lockout. Every endpoint is behind a role policy.
- **Rate limits** (fixed one-minute windows):
  - 100 requests per client overall;
  - 10 per client on `/api/auth/*`;
  - 20 per user on the AI assist endpoint.
- **Documents:**
  - Never pass through the API. The browser uploads and downloads with short-lived presigned URLs.
  - Stored in a private bucket with SSE-S3 encryption.
  - Checked for size, content type and leading bytes before they can be reviewed.
  - Every reviewer view of a document is written to the audit log.
- **Personal data:**
  - Kept out of logs and audit entries, which carry IDs and event types only.
  - Outbox rows for review-started and decision events hold the customer's email address, and decision events also hold the reviewer's reason.
  - Masked before any support text is sent to the language model.
  - AI output is treated as untrusted: validated against a schema and rendered as plain text.
- **Service-to-service:** the API calls the SupportAgent with a shared `X-Service-Key`.
- **Secrets:**
  - Supplied through user-secrets or environment variables locally, and through a secrets manager when deployed.
  - `db.csv` and other credential files are git-ignored and must never be committed.
- **HTTP:** security headers on every response, and a correlation ID on every request for tracing.
