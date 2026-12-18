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
- Intentionally excluded: MFA and email verification. Staff protection depends on strong credentials, lockout, and rate limiting.
- Deferred: automated tests, architecture boundary tests, the frontend, Applications/KYC/Support behavior, AWS deployment, and full Compose app containers.
- Known limitation: refresh and authorization flows are implemented but have not yet completed end-to-end verification.

## Local Infrastructure

```bash
docker compose up -d db
cd backend
dotnet run --project src/Onboarding.Api
```

Development secrets must be supplied through ASP.NET Core user-secrets or environment variables:

```bash
cd backend/src/Onboarding.Api
dotnet user-secrets set "ConnectionStrings:Onboarding" "Host=localhost;Port=5432;Database=wealth_onboarding;Username=wealth_app;Password=<local-password>"
dotnet user-secrets set "Jwt:SigningKey" "<long-development-signing-key>"
dotnet user-secrets set "Seed:DemoPassword" "<strong-development-password>"
```

Never commit real secrets or reuse the Development signing key outside local development.