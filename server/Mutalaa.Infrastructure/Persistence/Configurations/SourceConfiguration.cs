using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Mutalaa.Domain.Content;

namespace Mutalaa.Infrastructure.Persistence.Configurations;

internal sealed class SourceConfiguration : IEntityTypeConfiguration<Source>
{
    public void Configure(EntityTypeBuilder<Source> b)
    {
        b.ToTable("source", t => t.HasCheckConstraint("source_dosya_sha256_check", "dosya_sha256 ~ '^[0-9a-f]{64}$'"));

        b.HasKey(x => x.Slug);
        b.Property(x => x.Slug).UseCollation(ConfigurationExtensions.CCollation);
        b.Property(x => x.DosyaSha256).HasColumnType("char(64)");
        b.Property(x => x.BaskiBilgisi).HasColumnType("jsonb");

        // K-53 madde 1: hat yazar (pipeline/sources/{kimlik}.toml > metin_degismez); varsayilan false.
        b.Property(x => x.MetinDegismez).HasAlwaysWrittenDefault(false);
        b.Property(x => x.CreatedAt).HasDefaultValueSql("now()");
        b.Property(x => x.UpdatedAt).HasDefaultValueSql("now()");
        b.UseXmin();
    }
}
