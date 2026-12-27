using System.Text.Json.Nodes;
using Mutalaa.Domain.Releases.Gate;
using Mutalaa.Domain.Tests.Support;

namespace Mutalaa.Domain.Tests;

/// <summary>
/// successors sozlesmesi (K-47 madde 4): packages/reader-core ile ayni vektor satirlari. Kapinin istemciden siki oldugu yerler (bilinmeyen alan)
/// vektorde yoktur. Her satir Invariant ve tr-TR kulturunde kosar.
/// </summary>
public class SuccessorVectorTests
{
    private const string File = "successors/successors.jsonl";

    /// <summary>Listenin sahibi birim; hicbir satirin hedefi degildir (kendine yonlendirme cizge kuralidir, vektorde yoktur).</summary>
    private const string Source = "k:deneme:kaynak:p1";

    public static TheoryData<string> Ids() => VectorFile.Ids(File);

    [Theory]
    [MemberData(nameof(Ids))]
    public void The_list_is_read_as_the_vector_says(string id)
    {
        VectorCase vector = VectorFile.Get(File, id);
        string input = vector.Input!.GetValue<string>();
        JsonArray? items = vector.Expected!["items"]?.AsArray();

        foreach (bool turkish in new[] { false, true })
        {
            CultureScope.For(turkish, () =>
            {
                bool accepted = GateSuccessors.TryParse(input, out IReadOnlyList<GateSuccessor>? successors)
                    && successors is not null
                    && GateSuccessors.FindDefects(Source, successors).Count == 0;

                Assert.Equal(items is not null, accepted);
                if (items is not null)
                {
                    Assert.Equal(items.Select(Item), successors!);
                }
            });
        }
    }

    private static GateSuccessor Item(JsonNode? item) => new(
        item!["anchor"]!.GetValue<string>(),
        item["from"]?.GetValue<long>(),
        item["to"]?.GetValue<long>(),
        item["delta"]?.GetValue<long>());
}
