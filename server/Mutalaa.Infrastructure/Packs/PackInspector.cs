using Microsoft.Data.Sqlite;

namespace Mutalaa.Infrastructure.Packs;

/// <summary>pack_meta'dan okunan, manifestle karsilastirilan alanlar (yoksa null).</summary>
public sealed record PackFileMeta(string? PackId, string? Version, string? Flavor, string? SchemaVersion, string? ContentDigest);

/// <summary>unit_redirect satiri (paket dosyasindan geri okunan).</summary>
public sealed record PackRedirectInfo(string Anchor, string Successors);

/// <summary>attribution satiri (paket dosyasindan geri okunan).</summary>
public sealed record PackAttributionInfo(string SourceId, string Title, string? Version, string? SourceUrl, string RequiredCredit, string? NoticeText);

/// <summary>
/// Yazilmis bir paket dosyasini salt okunur acar (Pooling=False; Windows acik dosyayi tasitmaz/silemez). Yayinlayici onceki yayinin capalarini ve
/// verify komutu paket ust verisini buradan okur; SQLite API'si Publisher'a sizmaz. Tablo yoksa bos liste doner.
/// </summary>
public static class PackInspector
{
    public static PackFileMeta ReadMeta(string path)
    {
        using SqliteConnection connection = Open(path);
        Dictionary<string, string> meta = new(StringComparer.Ordinal);
        if (TableExists(connection, "pack_meta"))
        {
            using SqliteCommand command = connection.CreateCommand();
            command.CommandText = "SELECT key, value FROM pack_meta";
            using SqliteDataReader reader = command.ExecuteReader();
            while (reader.Read())
            {
                meta[reader.GetString(0)] = reader.GetString(1);
            }
        }

        return new PackFileMeta(
            meta.GetValueOrDefault("pack_id"),
            meta.GetValueOrDefault("version"),
            meta.GetValueOrDefault("flavor"),
            meta.GetValueOrDefault("schema_version"),
            meta.GetValueOrDefault("content_digest"));
    }

    /// <summary>pack_source.source_id degerleri (Ordinal sirali).</summary>
    public static IReadOnlyList<string> ReadPackSources(string path)
    {
        using SqliteConnection connection = Open(path);
        return Column(connection, "pack_source", "SELECT source_id FROM pack_source");
    }

    /// <summary>
    /// Paketin tasidigi butun capalar: unit ve unit_redirect birlesimi (yinelenmeden, Ordinal sirali). Onceki yayinin capalari budur (Yayin sureci 4 madde 2):
    /// yayimlanmis yonlendirme sonraki yayinda kaybolmaz. Sema 1 paketinde unit_redirect yoktur; yalniz unit capalari doner.
    /// </summary>
    public static IReadOnlyList<string> ReadAnchors(string path)
    {
        using SqliteConnection connection = Open(path);
        return
        [
            .. Column(connection, PackTables.Unit, "SELECT anchor FROM unit")
                .Concat(Column(connection, PackTables.UnitRedirect, "SELECT anchor FROM unit_redirect"))
                .Distinct(StringComparer.Ordinal)
                .Order(StringComparer.Ordinal),
        ];
    }

    /// <summary>unit_redirect satirlari (capaya gore Ordinal sirali); tablo yoksa bos.</summary>
    public static IReadOnlyList<PackRedirectInfo> ReadRedirects(string path)
    {
        using SqliteConnection connection = Open(path);
        List<PackRedirectInfo> rows = [];
        if (!TableExists(connection, PackTables.UnitRedirect))
        {
            return rows;
        }

        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = "SELECT anchor, successors FROM unit_redirect";
        using SqliteDataReader reader = command.ExecuteReader();
        while (reader.Read())
        {
            rows.Add(new PackRedirectInfo(reader.GetString(0), reader.GetString(1)));
        }

        rows.Sort((a, b) => string.CompareOrdinal(a.Anchor, b.Anchor));
        return rows;
    }

    /// <summary>unit.anchor degerleri (Ordinal sirali): paketteki etkin birimler.</summary>
    public static IReadOnlyList<string> ReadUnitAnchors(string path)
    {
        using SqliteConnection connection = Open(path);
        return Column(connection, "unit", "SELECT anchor FROM unit");
    }

    public static IReadOnlyList<PackAttributionInfo> ReadAttributions(string path)
    {
        using SqliteConnection connection = Open(path);
        List<PackAttributionInfo> rows = [];
        if (!TableExists(connection, "attribution"))
        {
            return rows;
        }

        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = "SELECT source_id, title, version, source_url, required_credit, notice_text FROM attribution";
        using SqliteDataReader reader = command.ExecuteReader();
        while (reader.Read())
        {
            rows.Add(new PackAttributionInfo(
                reader.GetString(0),
                reader.GetString(1),
                reader.IsDBNull(2) ? null : reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.GetString(4),
                reader.IsDBNull(5) ? null : reader.GetString(5)));
        }

        return rows;
    }

    /// <summary>
    /// Mushaf A satir duzeni denetiminin girdisi (page_line, page_layout, quran_word anahtarlari ve duzen kaynaginin attribution.version degeri). Kelime metni
    /// okunmaz. Tablolar yoksa bos girdi doner.
    /// </summary>
    public static MushafLayoutData ReadMushaf(string path, string sourceId)
    {
        using SqliteConnection connection = Open(path);
        return TableExists(connection, PackTables.PageLine) && TableExists(connection, PackTables.PageLayout)
            ? ReadMushaf(connection, sourceId)
            : MushafLayoutData.Empty;
    }

    internal static MushafLayoutData ReadMushaf(SqliteConnection connection, string sourceId)
    {
        List<PackPageLineRow> lines = Rows(
            connection,
            PackTables.PageLine,
            r => new PackPageLineRow(r.GetInt64(0), r.GetInt64(1), r.GetString(2), Long(r, 3), Text(r, 4), Text(r, 5), Text(r, 6), r.GetInt64(7), Long(r, 8)));
        List<PackPageLayoutRow> layouts = Rows(
            connection,
            PackTables.PageLayout,
            r => new PackPageLayoutRow(
                r.GetInt64(0),
                r.GetString(1),
                r.GetString(2),
                r.GetString(3),
                r.GetString(4),
                r.GetInt64(5),
                r.GetString(6),
                r.GetString(7),
                r.GetString(8),
                r.GetString(9),
                r.GetString(10),
                r.GetString(11),
                r.GetString(12)));
        List<MushafWord> words = Rows(connection, PackTables.QuranWord, r => new MushafWord(r.GetString(0), r.GetInt64(1), r.GetInt64(2)));

        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = "SELECT version FROM attribution WHERE source_id = $id";
        command.Parameters.AddWithValue("$id", sourceId);
        return new MushafLayoutData(lines, layouts, words, command.ExecuteScalar() as string);
    }

    // Sutun adlari ve sirasi PackTables.Columns'tadir.
    private static List<T> Rows<T>(SqliteConnection connection, string table, Func<SqliteDataReader, T> map)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = $"SELECT {string.Join(", ", PackTables.Columns(table))} FROM {table}";
        using SqliteDataReader reader = command.ExecuteReader();
        List<T> rows = [];
        while (reader.Read())
        {
            rows.Add(map(reader));
        }

        return rows;
    }

    private static long? Long(SqliteDataReader reader, int column) => reader.IsDBNull(column) ? null : reader.GetInt64(column);

    private static string? Text(SqliteDataReader reader, int column) => reader.IsDBNull(column) ? null : reader.GetString(column);

    private static List<string> Column(SqliteConnection connection, string table, string sql)
    {
        List<string> values = [];
        if (!TableExists(connection, table))
        {
            return values;
        }

        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        using SqliteDataReader reader = command.ExecuteReader();
        while (reader.Read())
        {
            values.Add(reader.GetString(0));
        }

        values.Sort(StringComparer.Ordinal);
        return values;
    }

    private static bool TableExists(SqliteConnection connection, string table)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = $name";
        command.Parameters.AddWithValue("$name", table);
        return command.ExecuteScalar() is not null;
    }

    private static SqliteConnection Open(string path)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(path);

        SqliteConnectionStringBuilder builder = new() { DataSource = path, Pooling = false, Mode = SqliteOpenMode.ReadOnly };
        SqliteConnection connection = new(builder.ConnectionString);
        try
        {
            connection.Open();
        }
        catch
        {
            connection.Dispose();
            throw;
        }

        return connection;
    }
}
