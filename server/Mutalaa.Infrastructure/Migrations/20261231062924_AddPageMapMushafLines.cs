using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Mutalaa.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddPageMapMushafLines : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "start_mark_ayah",
                schema: "icerik",
                table: "page_map",
                type: "text",
                nullable: true,
                collation: "C");

            migrationBuilder.AddColumn<int>(
                name: "width_milli",
                schema: "icerik",
                table: "page_map",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "start_mark_ayah",
                schema: "icerik",
                table: "page_map");

            migrationBuilder.DropColumn(
                name: "width_milli",
                schema: "icerik",
                table: "page_map");
        }
    }
}
