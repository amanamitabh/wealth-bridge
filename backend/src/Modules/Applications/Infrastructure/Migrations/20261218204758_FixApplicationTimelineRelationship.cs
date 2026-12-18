using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Onboarding.Applications.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class FixApplicationTimelineRelationship : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_application_timeline_applications_CustomerApplicationId",
                schema: "applications",
                table: "application_timeline");

            migrationBuilder.DropIndex(
                name: "IX_application_timeline_CustomerApplicationId",
                schema: "applications",
                table: "application_timeline");

            migrationBuilder.DropColumn(
                name: "CustomerApplicationId",
                schema: "applications",
                table: "application_timeline");

            migrationBuilder.AddForeignKey(
                name: "FK_application_timeline_applications_ApplicationId",
                schema: "applications",
                table: "application_timeline",
                column: "ApplicationId",
                principalSchema: "applications",
                principalTable: "applications",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_application_timeline_applications_ApplicationId",
                schema: "applications",
                table: "application_timeline");

            migrationBuilder.AddColumn<Guid>(
                name: "CustomerApplicationId",
                schema: "applications",
                table: "application_timeline",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_application_timeline_CustomerApplicationId",
                schema: "applications",
                table: "application_timeline",
                column: "CustomerApplicationId");

            migrationBuilder.AddForeignKey(
                name: "FK_application_timeline_applications_CustomerApplicationId",
                schema: "applications",
                table: "application_timeline",
                column: "CustomerApplicationId",
                principalSchema: "applications",
                principalTable: "applications",
                principalColumn: "Id");
        }
    }
}
