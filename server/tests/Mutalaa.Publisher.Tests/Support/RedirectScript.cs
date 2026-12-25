using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using DotNet.Testcontainers.Containers;
using Mutalaa.Api.Tests.Support;

namespace Mutalaa.Publisher.Tests.Support;

/// <summary>Betigin sonucu. Report yalniz cikis kodu 0 iken doludur (standart ciktinin tamami JSON'dur).</summary>
internal sealed record RedirectScriptResult(long ExitCode, string Error, JsonNode? Report)
{
    public int Changed => (int)Report!["degisen"]!;

    public int AlreadyThere => (int)Report!["zaten_hedefte"]!;
}

/// <summary>scripts/sql/unit-redirect.sql dosyasini test kabinin psql'i ile, belgelenen cagriyla calistirir (docker compose cp + psql -v girdi -v yon -f).</summary>
internal static class RedirectScript
{
    /// <summary>Girdi satiri. successors degerleri JSON metnidir ("null" ya da dizi).</summary>
    public static JsonObject Row(string anchor, string hash, (string Status, string Successors) old, (string Status, string Successors) next, int? oldLength = null)
    {
        JsonObject row = new()
        {
            ["anchor"] = anchor,
            ["content_hash"] = hash,
            ["eski"] = new JsonObject { ["status"] = old.Status, ["successors"] = JsonNode.Parse(old.Successors) },
            ["yeni"] = new JsonObject { ["status"] = next.Status, ["successors"] = JsonNode.Parse(next.Successors) },
        };
        if (oldLength is { } length)
        {
            row["eski_uzunluk"] = length;
        }

        return row;
    }

    public static string Document(params JsonObject[] rows) =>
        new JsonObject { ["satir_sayisi"] = rows.Length, ["satirlar"] = new JsonArray([.. rows.Select(r => r.DeepClone())]) }.ToJsonString();

    public static async Task<RedirectScriptResult> RunAsync(
        PostgresFixture postgres, TestDatabase database, string document, string? direction, CancellationToken cancellationToken, bool withInput = true)
    {
        string id = Guid.NewGuid().ToString("N", CultureInfo.InvariantCulture);
        string script = $"/tmp/{id}.sql";
        string input = $"/tmp/{id}.json";
        await postgres.WriteFileAsync(script, await File.ReadAllBytesAsync(RepoFiles.PathOf("scripts/sql/unit-redirect.sql"), cancellationToken), cancellationToken);
        await postgres.WriteFileAsync(input, Encoding.UTF8.GetBytes(document), cancellationToken);

        List<string> command = ["psql", "-X", "-U", "postgres", "-d", database.Name];
        if (withInput)
        {
            command.AddRange(["-v", "girdi=" + input]);
        }

        if (direction is not null)
        {
            command.AddRange(["-v", "yon=" + direction]);
        }

        command.AddRange(["-f", script]);
        ExecResult result = await postgres.ExecAsync(command, cancellationToken);
        return new RedirectScriptResult(result.ExitCode ?? -1, result.Stderr, result.ExitCode == 0 ? JsonNode.Parse(result.Stdout, documentOptions: new JsonDocumentOptions()) : null);
    }
}
