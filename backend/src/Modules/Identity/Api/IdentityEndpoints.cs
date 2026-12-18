using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using Onboarding.Identity.Infrastructure;
using Onboarding.Platform.Contracts;
using Onboarding.Shared.Security;

namespace Onboarding.Identity.Api;

internal sealed record RegisterRequest(string Email, string Password);
internal sealed record LoginRequest(string Email, string Password);
internal sealed record AuthResponse(string AccessToken, DateTimeOffset AccessTokenExpiresAtUtc);

internal sealed record ProfileRequest(
    string? FirstName,
    string? LastName,
    DateOnly? DateOfBirth,
    string? PhoneNumber,
    string? AddressLine1,
    string? AddressLine2,
    string? City,
    string? Region,
    string? PostalCode,
    string? Country,
    string? EmployerName,
    string? JobTitle,
    decimal? AnnualIncome);

internal sealed record ProfileResponse(
    Guid UserId,
    string? FirstName,
    string? LastName,
    DateOnly? DateOfBirth,
    string? PhoneNumber,
    string? AddressLine1,
    string? AddressLine2,
    string? City,
    string? Region,
    string? PostalCode,
    string? Country,
    string? EmployerName,
    string? JobTitle,
    decimal? AnnualIncome);

internal static class IdentityEndpoints
{
    private const string RefreshCookieName = "wb_refresh";

    public static void Map(WebApplication app)
    {
        var auth = app.MapGroup("/api/auth").RequireRateLimiting("auth");

        auth.MapPost("/register", Register);
        auth.MapPost("/login", Login);
        auth.MapPost("/refresh", Refresh);
        auth.MapPost("/logout", Logout);

        app.MapGet("/api/me", GetMe)
            .RequireAuthorization("Authenticated");

        var profile = app.MapGroup("/api/profile").RequireAuthorization("Customer");
        profile.MapGet("", GetProfile);
        profile.MapPut("", UpsertProfile);
    }

    private static async Task<IResult> Register(
        [FromBody] RegisterRequest request,
        UserManager<IdentityUser<Guid>> users,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
        {
            await audit.WriteAsync(new AuditEvent("identity.registration", "failure", null, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "invalid_input" }), cancellationToken);
            return Results.BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Registration could not be completed",
                Detail = "Registration could not be completed."
            });
        }

        var email = request.Email.Trim().ToUpperInvariant();
        var existing = await users.FindByEmailAsync(email);
        if (existing is not null)
        {
            await audit.WriteAsync(new AuditEvent("identity.registration", "failure", null, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "duplicate_account" }), cancellationToken);
            return Results.BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Registration could not be completed",
                Detail = "Registration could not be completed."
            });
        }

        var user = new IdentityUser<Guid>
        {
            Id = Guid.CreateVersion7(),
            UserName = email,
            Email = email,
            EmailConfirmed = true
        };

        var created = await users.CreateAsync(user, request.Password);
        if (!created.Succeeded)
        {
            await audit.WriteAsync(new AuditEvent("identity.registration", "failure", null, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "password_error" }), cancellationToken);
            return Results.BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Registration could not be completed",
                Detail = "Registration could not be completed."
            });
        }

        var roleAdded = await users.AddToRoleAsync(user, Roles.Customer);
        if (!roleAdded.Succeeded)
        {
            await users.DeleteAsync(user);
            await audit.WriteAsync(new AuditEvent("identity.registration", "failure", null, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "role_error" }), cancellationToken);
            return Results.BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Registration could not be completed",
                Detail = "Registration could not be completed."
            });
        }

        await audit.WriteAsync(new AuditEvent("identity.registration", "success", user.Id, CorrelationId(http)), cancellationToken);
        return Results.Ok(new { status = "registered" });
    }

    private static async Task<IResult> Login(
        [FromBody] LoginRequest request,
        SignInManager<IdentityUser<Guid>> signIn,
        UserManager<IdentityUser<Guid>> users,
        IdentityDbContext db,
        IConfiguration configuration,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
        {
            await audit.WriteAsync(new AuditEvent("identity.login", "failure", null, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "invalid_input" }), cancellationToken);
            return InvalidLogin();
        }

        var email = request.Email.Trim().ToUpperInvariant();
        var user = await users.FindByEmailAsync(email);
        if (user is null)
        {
            await audit.WriteAsync(new AuditEvent("identity.login", "failure", null, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "invalid_credentials" }), cancellationToken);
            return InvalidLogin();
        }

        var signInResult = await signIn.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: true);
        if (!signInResult.Succeeded)
        {
            var reason = signInResult.IsLockedOut ? "lockout" : "invalid_credentials";
            await audit.WriteAsync(new AuditEvent("identity.login", signInResult.IsLockedOut ? "lockout" : "failure", user.Id,
                CorrelationId(http), new Dictionary<string, string> { ["reason"] = reason }), cancellationToken);
            return InvalidLogin();
        }

        var roles = await users.GetRolesAsync(user);
        var role = roles.FirstOrDefault();
        if (role is null)
        {
            await audit.WriteAsync(new AuditEvent("identity.login", "failure", user.Id, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "no_role" }), cancellationToken);
            return InvalidLogin();
        }

        await audit.WriteAsync(new AuditEvent("identity.login", "success", user.Id, CorrelationId(http)), cancellationToken);
        return await IssueTokensAsync(user, role, db, configuration, http, cancellationToken);
    }

    private static async Task<IResult> Refresh(
        IdentityDbContext db,
        UserManager<IdentityUser<Guid>> users,
        IConfiguration configuration,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var rawToken = http.Request.Cookies[RefreshCookieName];
        if (string.IsNullOrWhiteSpace(rawToken))
        {
            await audit.WriteAsync(new AuditEvent("identity.refresh", "failure", null, CorrelationId(http),
                new Dictionary<string, string> { ["reason"] = "missing_token" }), cancellationToken);
            return InvalidLogin();
        }

        var tokenHash = HashToken(rawToken);
        var now = DateTimeOffset.UtcNow;
        var stored = await db.RefreshTokens.SingleOrDefaultAsync(x => x.TokenHash == tokenHash, cancellationToken);

        if (stored is null || stored.RevokedAtUtc is not null || stored.ExpiresAtUtc <= now)
        {
            var reason = stored is null ? "unknown_token"
                : stored.RevokedAtUtc is not null ? "reuse_detected"
                : "expired";
            await audit.WriteAsync(new AuditEvent("identity.refresh", reason == "reuse_detected" ? "replay" : "failure",
                stored?.UserId, CorrelationId(http), new Dictionary<string, string> { ["reason"] = reason }), cancellationToken);

            if (stored is not null)
            {
                await RevokeFamilyAsync(db, stored.FamilyId, now, cancellationToken);
                ClearRefreshCookie(http);
            }
            return InvalidLogin();
        }

        var user = await users.FindByIdAsync(stored.UserId.ToString());
        if (user is null)
        {
            await RevokeFamilyAsync(db, stored.FamilyId, now, cancellationToken);
            ClearRefreshCookie(http);
            return InvalidLogin();
        }

        var roles = await users.GetRolesAsync(user);
        var role = roles.FirstOrDefault();
        if (role is null)
        {
            await RevokeFamilyAsync(db, stored.FamilyId, now, cancellationToken);
            ClearRefreshCookie(http);
            return InvalidLogin();
        }

        var rotated = await CreateRefreshTokenAsync(db, user.Id, stored.FamilyId, now, cancellationToken);
        stored.Revoke(now, rotated.Token.TokenHash);
        await db.SaveChangesAsync(cancellationToken);

        SetRefreshCookie(http, rotated.RawToken, rotated.ExpiresAtUtc);
        await audit.WriteAsync(new AuditEvent("identity.refresh", "success", user.Id, CorrelationId(http)), cancellationToken);
        return Results.Ok(CreateAuthResponse(user.Id, role, configuration, now));
    }

    private static async Task<IResult> Logout(
        IdentityDbContext db,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        Guid? actorUserId = null;
        var rawToken = http.Request.Cookies[RefreshCookieName];
        if (!string.IsNullOrWhiteSpace(rawToken))
        {
            var tokenHash = HashToken(rawToken);
            var stored = await db.RefreshTokens.SingleOrDefaultAsync(x => x.TokenHash == tokenHash, cancellationToken);
            if (stored is not null)
            {
                actorUserId = stored.UserId;
                await RevokeFamilyAsync(db, stored.FamilyId, DateTimeOffset.UtcNow, cancellationToken);
            }
        }

        ClearRefreshCookie(http);
        await audit.WriteAsync(new AuditEvent("identity.logout", "success", actorUserId, CorrelationId(http)), cancellationToken);
        return Results.NoContent();
    }

    private static async Task<IResult> GetMe(
        ICurrentUser currentUser,
        UserManager<IdentityUser<Guid>> users)
    {
        if (!currentUser.IsAuthenticated)
            return Results.Unauthorized();

        Guid userId;
        try
        {
            userId = currentUser.UserId;
        }
        catch
        {
            return Results.Unauthorized();
        }

        var user = await users.FindByIdAsync(userId.ToString());
        if (user is null)
            return Results.Unauthorized();

        var roles = await users.GetRolesAsync(user);
        return Results.Ok(new
        {
            userId = user.Id,
            email = user.Email,
            roles
        });
    }

    private static async Task<IResult> GetProfile(
        ICurrentUser currentUser,
        IdentityDbContext db,
        CancellationToken cancellationToken)
    {
        if (!currentUser.IsAuthenticated)
            return Results.Unauthorized();

        var profile = await db.CustomerProfiles
            .SingleOrDefaultAsync(x => x.CustomerUserId == currentUser.UserId, cancellationToken);

        if (profile is null)
            return Results.Ok(new ProfileResponse(currentUser.UserId, null, null, null, null, null, null, null, null, null, null, null, null, null));

        return Results.Ok(ToProfileResponse(profile));
    }

    private static async Task<IResult> UpsertProfile(
        [FromBody] ProfileRequest request,
        ICurrentUser currentUser,
        IdentityDbContext db,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        if (!currentUser.IsAuthenticated)
            return Results.Unauthorized();

        if (request.AnnualIncome is < 0)
            return Results.BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid profile",
                Detail = "Annual income cannot be negative."
            });

        var profile = await db.CustomerProfiles
            .SingleOrDefaultAsync(x => x.CustomerUserId == currentUser.UserId, cancellationToken);

        if (profile is null)
        {
            profile = CustomerProfile.Create(currentUser.UserId);
            await db.CustomerProfiles.AddAsync(profile, cancellationToken);
        }

        profile.Update(
            request.FirstName,
            request.LastName,
            request.DateOfBirth,
            request.PhoneNumber,
            request.AddressLine1,
            request.AddressLine2,
            request.City,
            request.Region,
            request.PostalCode,
            request.Country,
            request.EmployerName,
            request.JobTitle,
            request.AnnualIncome);

        await db.SaveChangesAsync(cancellationToken);
        await audit.WriteAsync(new AuditEvent("identity.profile.updated", "success", currentUser.UserId, CorrelationId(http)), cancellationToken);
        return Results.Ok(ToProfileResponse(profile));
    }

    private static ProfileResponse ToProfileResponse(CustomerProfile profile) => new(
        profile.CustomerUserId,
        profile.FirstName,
        profile.LastName,
        profile.DateOfBirth,
        profile.PhoneNumber,
        profile.AddressLine1,
        profile.AddressLine2,
        profile.City,
        profile.Region,
        profile.PostalCode,
        profile.Country,
        profile.EmployerName,
        profile.JobTitle,
        profile.AnnualIncome);

    private static async Task<IResult> IssueTokensAsync(
        IdentityUser<Guid> user,
        string role,
        IdentityDbContext db,
        IConfiguration configuration,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var refresh = await CreateRefreshTokenAsync(db, user.Id, Guid.CreateVersion7(), now, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        SetRefreshCookie(http, refresh.RawToken, refresh.ExpiresAtUtc);
        return Results.Ok(CreateAuthResponse(user.Id, role, configuration, now));
    }

    private static AuthResponse CreateAuthResponse(
        Guid userId,
        string role,
        IConfiguration configuration,
        DateTimeOffset now)
    {
        var issuer = configuration["Jwt:Issuer"]!;
        var audience = configuration["Jwt:Audience"]!;
        var signingKey = configuration["Jwt:SigningKey"]!;
        var minutes = configuration.GetValue<int>("Jwt:AccessTokenMinutes");

        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, userId.ToString()),
            new Claim("role", role),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.CreateVersion7().ToString())
        };

        var expires = now.AddMinutes(minutes);
        var token = new JwtSecurityToken(
            issuer,
            audience,
            claims,
            now.UtcDateTime,
            expires.UtcDateTime,
            credentials);

        return new AuthResponse(new JwtSecurityTokenHandler().WriteToken(token), expires);
    }

    private static async Task<(RefreshToken Token, string RawToken, DateTimeOffset ExpiresAtUtc)> CreateRefreshTokenAsync(
        IdentityDbContext db,
        Guid userId,
        Guid familyId,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var rawToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var expires = now.AddDays(7);
        var token = RefreshToken.Create(userId, familyId, HashToken(rawToken), now, expires);
        await db.RefreshTokens.AddAsync(token, cancellationToken);
        return (token, rawToken, expires);
    }

    private static async Task RevokeFamilyAsync(
        IdentityDbContext db,
        Guid familyId,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var family = await db.RefreshTokens
            .Where(x => x.FamilyId == familyId && x.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var token in family)
            token.Revoke(now);

        await db.SaveChangesAsync(cancellationToken);
    }

    private static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static void SetRefreshCookie(HttpContext http, string rawToken, DateTimeOffset expires)
    {
        http.Response.Cookies.Append(RefreshCookieName, rawToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth",
            Expires = expires
        });
    }

    private static void ClearRefreshCookie(HttpContext http)
    {
        http.Response.Cookies.Delete(RefreshCookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth"
        });
    }

    private static IResult InvalidLogin() => Results.Unauthorized();

    private static string? CorrelationId(HttpContext http) =>
        http.Items.TryGetValue("CorrelationId", out var value) ? value?.ToString() : null;
}
