using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Mutalaa.Domain.Content;

namespace Mutalaa.Infrastructure.Persistence.Configurations;

internal sealed class HadithNumberMapConfiguration : IEntityTypeConfiguration<HadithNumberMap>
{
    public void Configure(EntityTypeBuilder<HadithNumberMap> b)
    {
        // K-53 madde 2: anahtar (collection, system, number, anchor); iliski tam, parca ya da birlesik.
        b.ToTable("hadith_number_map", t => t.HasCheckConstraint("hadith_number_map_iliski_check", "iliski IN ('tam','parca','birlesik')"));
        b.HasKey(x => new { x.Collection, x.System, x.Number, x.Anchor });
        b.Property(x => x.Iliski).HasAlwaysWrittenDefault(HadithNumberRelations.Tam);
        b.Property(x => x.Ord).HasAlwaysWrittenDefault(0);
        b.UseXmin();
    }
}
