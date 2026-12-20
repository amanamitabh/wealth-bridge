using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Onboarding.Identity.Api;
using Onboarding.Identity.Infrastructure;
using Onboarding.Shared.Security;
using Onboarding.Shared.Contracts;

namespace Onboarding.Identity;

public static class IdentityModule
{
    public static IServiceCollection AddIdentityModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Onboarding")
            ?? throw new InvalidOperationException("The Onboarding connection string is not configured.");

        services.AddDbContext<IdentityDbContext>((serviceProvider, options) =>
            options.UseNpgsql(serviceProvider.GetRequiredService<Npgsql.NpgsqlConnection>()));

        services.AddScoped<ICustomerDirectory, CustomerDirectory>();

        services.AddIdentity<IdentityUser<Guid>, IdentityRole<Guid>>(options =>
            {
                options.Password.RequiredLength = 12;
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = true;
                options.Lockout.AllowedForNewUsers = true;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.User.RequireUniqueEmail = true;
            })
            .AddEntityFrameworkStores<IdentityDbContext>()
            .AddSignInManager()
            .AddDefaultTokenProviders();

        var signingKey = configuration["Jwt:SigningKey"];
        if (string.IsNullOrWhiteSpace(signingKey))
            throw new InvalidOperationException("Jwt:SigningKey is not configured.");

        services.AddAuthentication(options =>
            {
                options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
            })
            .AddJwtBearer(options =>
            {
                options.MapInboundClaims = false;
                options.RequireHttpsMetadata = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    RoleClaimType = "role",
                    NameClaimType = "sub",
                    ValidateIssuer = true,
                    ValidIssuer = configuration["Jwt:Issuer"],
                    ValidateAudience = true,
                    ValidAudience = configuration["Jwt:Audience"],
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
                    ClockSkew = TimeSpan.FromSeconds(30)
                };
            });

        services.AddAuthorization(options =>
        {
            options.AddPolicy("Authenticated", policy => policy.RequireAuthenticatedUser());
            options.AddPolicy("Customer", policy => policy.RequireRole(Roles.Customer));
            options.AddPolicy("Staff", policy => policy.RequireRole(Roles.Staff));
            options.AddPolicy("Reviewer", policy => policy.RequireRole(Roles.Reviewer));
            options.AddPolicy("Agent", policy => policy.RequireRole(Roles.Agent));
        });

        return services;
    }

    public static WebApplication MapIdentityEndpoints(this WebApplication app)
    {
        IdentityEndpoints.Map(app);
        return app;
    }

    public static async Task SeedIdentityAsync(this IServiceProvider services, CancellationToken cancellationToken = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser<Guid>>>();
        var configuration = scope.ServiceProvider.GetRequiredService<IConfiguration>();

        foreach (var roleName in new[] { Roles.Customer, Roles.Agent, Roles.Reviewer, Roles.Admin })
        {
            if (!await roles.RoleExistsAsync(roleName))
                await roles.CreateAsync(new IdentityRole<Guid> { Id = Guid.CreateVersion7(), Name = roleName, NormalizedName = roleName.ToUpperInvariant() });
        }

        var password = configuration["Seed:DemoPassword"];
        if (string.IsNullOrWhiteSpace(password))
            return;

        await SeedUserAsync(users, "customer@demo.local", Roles.Customer, password);
        await SeedUserAsync(users, "agent@demo.local", Roles.Agent, password);
        await SeedUserAsync(users, "reviewer@demo.local", Roles.Reviewer, password);
        await SeedUserAsync(users, "admin@demo.local", Roles.Admin, password);
    }

    private static async Task SeedUserAsync(
        UserManager<IdentityUser<Guid>> users,
        string email,
        string role,
        string password)
    {
        var normalizedEmail = email.ToUpperInvariant();
        var user = await users.FindByEmailAsync(normalizedEmail);
        if (user is null)
        {
            user = new IdentityUser<Guid>
            {
                Id = Guid.CreateVersion7(),
                UserName = normalizedEmail,
                Email = normalizedEmail,
                EmailConfirmed = true
            };

            var created = await users.CreateAsync(user, password);
            if (!created.Succeeded)
                throw new InvalidOperationException($"Demo user {email} could not be created: {string.Join("; ", created.Errors.Select(x => x.Description))}");
        }

        if (!await users.CheckPasswordAsync(user, password))
        {
            var resetToken = await users.GeneratePasswordResetTokenAsync(user);
            var reset = await users.ResetPasswordAsync(user, resetToken, password);
            if (!reset.Succeeded)
                throw new InvalidOperationException($"Demo user {email} password could not be reset: {string.Join("; ", reset.Errors.Select(x => x.Description))}");
        }

        if (!await users.IsInRoleAsync(user, role))
        {
            var added = await users.AddToRoleAsync(user, role);
            if (!added.Succeeded)
                throw new InvalidOperationException($"Role {role} could not be added to {email}.");
        }
    }
}
