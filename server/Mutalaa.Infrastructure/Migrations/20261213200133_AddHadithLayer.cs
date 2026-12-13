using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Mutalaa.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddHadithLayer : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "hadith_number_map_pkey",
                schema: "icerik",
                table: "hadith_number_map");

            migrationBuilder.AddColumn<bool>(
                name: "metin_degismez",
                schema: "icerik",
                table: "source",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "iliski",
                schema: "icerik",
                table: "hadith_number_map",
                type: "text",
                nullable: false,
                defaultValue: "tam");

            migrationBuilder.AddColumn<int>(
                name: "ord",
                schema: "icerik",
                table: "hadith_number_map",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddPrimaryKey(
                name: "hadith_number_map_pkey",
                schema: "icerik",
                table: "hadith_number_map",
                columns: new[] { "collection", "system", "number", "anchor" });

            migrationBuilder.AddCheckConstraint(
                name: "hadith_number_map_iliski_check",
                schema: "icerik",
                table: "hadith_number_map",
                sql: "iliski IN ('tam','parca','birlesik')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Geri alma eski anahtari (collection, system, number) kurar: ayni numaraya birden cok capa baglanmis satir varsa
            // AddPrimaryKey basarisiz olur; once bu satirlar elle daraltilir ya da yedekten donulur (scripts/backup-db.ps1).
            migrationBuilder.DropPrimaryKey(
                name: "hadith_number_map_pkey",
                schema: "icerik",
                table: "hadith_number_map");

            migrationBuilder.DropCheckConstraint(
                name: "hadith_number_map_iliski_check",
                schema: "icerik",
                table: "hadith_number_map");

            migrationBuilder.DropColumn(
                name: "metin_degismez",
                schema: "icerik",
                table: "source");

            migrationBuilder.DropColumn(
                name: "iliski",
                schema: "icerik",
                table: "hadith_number_map");

            migrationBuilder.DropColumn(
                name: "ord",
                schema: "icerik",
                table: "hadith_number_map");

            migrationBuilder.AddPrimaryKey(
                name: "hadith_number_map_pkey",
                schema: "icerik",
                table: "hadith_number_map",
                columns: new[] { "collection", "system", "number" });
        }
    }
}
