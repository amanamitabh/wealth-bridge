# WealthBridge

WealthBridge is a secure banking platform for customer onboarding and product applications.

## Features

### Customer Portal
- Customer registration and profile management
- Banking product applications
- KYC document uploads
- Application status tracking
- Approval and rejection notifications

### Support Assistant
- Customer issue and ticket summarization
- Suggested agent responses
- Customer sentiment analysis
- Next-best action recommendations

## Development Status

- Implemented: API host middleware, shared results/kernel types, PostgreSQL-backed ASP.NET Core Identity, registration, login, JWT access tokens, rotating refresh tokens, logout, `/api/me`, role seeding, Development migrations, Platform audit persistence, and `/health/ready`.
- Implemented additionally: customer profile CRUD, product catalogue seeding, draft applications, application submission, eligibility checks, application timelines, transactional create/submission audit plus outbox records, and an SES-backed in-process outbox worker.
- Intentionally excluded: MFA and email verification. Staff protection depends on strong credentials, lockout, and rate limiting.
- Deferred: automated tests, architecture boundary tests, the frontend, reviewer transitions, KYC/Support behavior, AWS deployment, and full Compose app containers.
- Known limitation: RDS migration history and end-to-end RDS auth/audit smoke tests remain to be confirmed. Docker PostgreSQL is stopped. SES sender addresses and AWS credentials must be configured; SES identities must also be verified in the target region.

## Local Infrastructure

The local Docker PostgreSQL service is stopped. The current database target is AWS RDS PostgreSQL:

```text
wealthbridge-postgres.ci324ssconpb.us-east-1.rds.amazonaws.com:5432
Database: wealth_onboarding
Role: wealth_app
```

RDS is currently temporarily publicly reachable through an IP-restricted security-group rule. It must be made private before AWS deployment.

Development secrets must be supplied through ASP.NET Core user-secrets or environment variables:

```bash
cd backend/src/Onboarding.Api
dotnet user-secrets set "ConnectionStrings:Onboarding" "Host=wealthbridge-postgres.ci324ssconpb.us-east-1.rds.amazonaws.com;Port=5432;Database=wealth_onboarding;Username=wealth_app;Password=<rds-app-password>;SSL Mode=Require"
dotnet user-secrets set "Jwt:SigningKey" "<long-development-signing-key>"
dotnet user-secrets set "Seed:DemoPassword" "<strong-development-password>"
dotnet user-secrets set "Notifications:FromAddress" "<verified-ses-sender@example.com>"
dotnet user-secrets set "Notifications:ToAddress" "<verified-ses-recipient@example.com>"
```

SES uses the standard AWS credential chain. For local AWS credentials, use the AWS CLI profile or environment variables; never commit credentials.

Start the API:

```bash
cd D:/CodingProjects/CSharp/wealth-bridge/backend
dotnet run --project src/Onboarding.Api/Onboarding.Api.csproj --launch-profile http
```

Never commit real secrets or reuse the Development signing key outside local development.