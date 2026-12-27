using System.Globalization;
using Mutalaa.Domain.Content;
using Mutalaa.Domain.Releases;
using Mutalaa.Domain.Releases.Gate;
using Mutalaa.Domain.Tests.Support;
using static Mutalaa.Domain.Tests.Support.GateFixtures;

namespace Mutalaa.Domain.Tests;

/// <summary>
/// Capa yonlendirmesi (K-47 madde 3-4, BC-51): hangi yonlendirme pakete girer ve hangisi yayini reddeder. Capalar yalniz kimliktir; metin yoktur.
/// Her test Invariant ve tr-TR kulturunde kosar.
/// </summary>
public class GateRedirectTests
{
    private const string Slug = "sentetik-kitap";

    private static string P(int n) => string.Create(CultureInfo.InvariantCulture, $"k:{Slug}:bolum-1:p{n}");

    private static GateUnit Active(int n, IReadOnlyList<GateSuccessor>? successors = null, TextStatus status = TextStatus.Onayli, int? length = null) =>
        Unit(P(n), Slug, status, successors: successors, textLength: length);

    private static GateUnit Gone(int n, params GateSuccessor[] successors) => Retired(P(n), successors) with { SourceSlug = Slug };

    private static GateSuccessor Range(int target, long from, long to, long delta) => new(P(target), from, to, delta);

    private static GateInput Input(params GateUnit[] units) => new()
    {
        Sources = [Src(Slug)],
        Units = units,
        Packs = [Pack("hadis-sentetik", [Slug])],
    };

    private static string[] Reasons(GateResult result) => [.. result.Report.Violations.Select(v => v.Subject + "=" + v.Reason)];

    private static void AssertRejected(GateInput input, params string[] expected)
    {
        foreach (BuildFlavor flavor in Enum.GetValues<BuildFlavor>())
        {
            GateResult result = GateEvaluator.Evaluate(flavor, input);
            Assert.True(result.Rejected, flavor.ToLabel());
            Assert.Equal(expected, Reasons(result));
            Assert.All(result.Report.Violations, v => Assert.Null(v.Rule));
        }
    }

    private static void AssertAccepted(GateInput input)
    {
        foreach (BuildFlavor flavor in Enum.GetValues<BuildFlavor>())
        {
            GateResult result = GateEvaluator.Evaluate(flavor, input);
            Assert.Equal([], Reasons(result));
        }
    }

    // ---------------------------------------------------------------- giris

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_retired_unit_is_a_redirect_and_a_split_unit_stays_a_unit(bool turkish) => CultureScope.For(turkish, () =>
    {
        GateInput input = Input(
            Gone(1, new GateSuccessor(P(2))),
            Active(2, [Range(3, 10, 20, -10)]),
            Active(3, length: 10));

        foreach (BuildFlavor flavor in Enum.GetValues<BuildFlavor>())
        {
            GateResult result = GateEvaluator.Evaluate(flavor, input);

            Assert.False(result.Rejected);
            Assert.Equal([P(1)], result.IncludedRedirects);
            Assert.Equal([P(2), P(3)], result.IncludedUnits.Order(StringComparer.Ordinal));
            Assert.Empty(result.IncludedUnits.Intersect(result.IncludedRedirects, StringComparer.Ordinal));
            GateReportRow row = Single(result, GateSubjectKind.Yonlendirme);
            Assert.Equal(new GateReportRow(GateSubjectKind.Yonlendirme, Slug, GateDecision.Girdi, null, GateReasons.Uygun, 1), row);
            Assert.Contains("{\"kind\":\"yonlendirme\",\"id\":\"sentetik-kitap\",\"decision\":\"girdi\",\"rule\":null,\"reason\":\"uygun\",\"count\":1}", result.Report.ToJson(), StringComparison.Ordinal);
        }
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void An_unapproved_retired_unit_is_kept_out_of_public_without_stopping_the_release(bool turkish) => CultureScope.For(turkish, () =>
    {
        // Hedefi de taslak: public'te ikisi de kapsam disidir ve yayin durmaz.
        GateInput input = Input(
            Gone(1, new GateSuccessor(P(2))) with { TextStatus = TextStatus.Taslak },
            Gone(3, new GateSuccessor(P(2))) with { TextStatus = TextStatus.Taslak, IsAiDraft = true },
            Active(2, status: TextStatus.Taslak),
            Active(4));

        GateResult publicResult = GateEvaluator.Evaluate(BuildFlavor.Public, input);

        Assert.False(publicResult.Rejected);
        Assert.Empty(publicResult.IncludedRedirects);
        GateReportRow[] rows = [.. publicResult.Report.Rows.Where(r => r.Kind == GateSubjectKind.Yonlendirme)];
        Assert.Equal(
            [
                new GateReportRow(GateSubjectKind.Yonlendirme, Slug, GateDecision.Girmedi, GateRule.P08, GateReasons.YapayZekaTaslagi, 1),
                new GateReportRow(GateSubjectKind.Yonlendirme, Slug, GateDecision.Girmedi, GateRule.P10, GateReasons.OnaysizBirim, 1),
            ],
            rows);

        GateResult dev = GateEvaluator.Evaluate(BuildFlavor.Dev, input);
        Assert.False(dev.Rejected);
        Assert.Equal([P(1), P(3)], dev.IncludedRedirects.Order(StringComparer.Ordinal));
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_published_anchor_keeps_its_redirect_even_when_the_retired_text_is_a_draft(bool turkish) => CultureScope.For(turkish, () =>
    {
        GateInput input = Input(Gone(1, new GateSuccessor(P(2))) with { TextStatus = TextStatus.Taslak }, Active(2)) with { PreviousAnchors = [P(1), P(2)] };

        GateResult result = GateEvaluator.Evaluate(BuildFlavor.Public, input);

        Assert.False(result.Rejected);
        Assert.Equal([P(1)], result.IncludedRedirects);
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_retired_unit_of_a_filtered_source_is_no_redirect_and_loses_continuity_with_the_source_reason(bool turkish) => CultureScope.For(turkish, () =>
    {
        const string gone = "k:test-kucuk:bolum-1:p1";
        GateInput input = Input(Active(2)) with
        {
            Sources = [Src(Slug), Src("test-kucuk")],
            Units = [Active(2), Retired(gone, To(P(2))) with { SourceSlug = "test-kucuk" }],
        };

        GateResult result = GateEvaluator.Evaluate(BuildFlavor.Public, input);
        Assert.False(result.Rejected);
        Assert.Empty(result.IncludedRedirects);

        Assert.Equal([gone + "=capa-kayboldu:test-oneki"], Reasons(GateEvaluator.Evaluate(BuildFlavor.Public, input with { PreviousAnchors = [gone] })));
        Assert.Equal([gone], GateEvaluator.Evaluate(BuildFlavor.Dev, input with { PreviousAnchors = [gone] }).IncludedRedirects);
    });

    // ---------------------------------------------------------------- ret nedenleri

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_quran_verse_is_neither_retired_nor_split(bool turkish) => CultureScope.For(turkish, () =>
    {
        const string ayah = "q:1:1";
        const string expected = ayah + "=yonlendirme-gecersiz:ayet-sabit";
        GateUnit retired = Retired(ayah, To(P(2))) with { SourceSlug = Slug };

        AssertRejected(Input(retired, Active(2)), expected);
        AssertRejected(Input(retired, Active(2)) with { PreviousAnchors = [ayah] }, expected);
        AssertRejected(Input(Unit(ayah, Slug, successors: [new GateSuccessor(P(2), 0, 1, 0)]), Active(2)), expected);
        AssertRejected(Input(Unit(ayah, Slug, successors: To(P(2))), Active(2)), expected);

        // Ayet hedef olabilir; yonlendirmesi olmayan ayet de yayimlanir.
        AssertAccepted(Input(Gone(1, new GateSuccessor(ayah)), Unit(ayah, Slug)));
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_meal_of_a_verse_may_be_retired_and_split(bool turkish) => CultureScope.For(turkish, () =>
        AssertAccepted(Input(
            Retired("meal:elmalili:1:1", To("meal:elmalili:1:2")) with { SourceSlug = Slug },
            Unit("meal:elmalili:1:2", Slug, successors: [new GateSuccessor("meal:elmalili:1:3", 5, 9, -5)]),
            Unit("meal:elmalili:1:3", Slug))));

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void An_empty_list_is_rejected_once_whether_or_not_the_anchor_was_published(bool turkish) => CultureScope.For(turkish, () =>
    {
        GateInput input = Input(Gone(1), Active(2, []));

        AssertRejected(input, P(1) + "=yonlendirme-gecersiz:bos-liste", P(2) + "=yonlendirme-gecersiz:bos-liste");
        AssertRejected(
            input with { PreviousAnchors = [P(1), P(2)] },
            P(1) + "=capa-kayboldu:yonlendirmesiz",
            P(2) + "=yonlendirme-gecersiz:bos-liste");

        // Alan hic yoksa (SQL NULL) etkin birim icin kusur degildir.
        AssertAccepted(Input(Active(2)));
        AssertRejected(Input(Active(2), Gone(1) with { Successors = null }), P(1) + "=yonlendirme-gecersiz:bos-liste");
    });

    public static TheoryData<string> NonUnitTargets() =>
    [
        "bozuk", "k:sentetik-kitap:bolum-1:p02", "k:sentetik-kitap:bolum-1:p2@0-5", "q:1:1:2", "q:1:1:2-3", "q:1:1-2", "konu:deneme", "rn:sozler:soz-1:p1:s2", "",
    ];

    [Theory]
    [MemberData(nameof(NonUnitTargets))]
    public void A_target_that_is_not_a_canonical_unit_anchor_is_rejected(string target)
    {
        foreach (bool turkish in new[] { false, true })
        {
            CultureScope.For(turkish, () =>
            {
                AssertRejected(Input(Gone(1, new GateSuccessor(target)), Active(2)), P(1) + "=yonlendirme-gecersiz:hedef-gecersiz:" + target);
                AssertRejected(Input(Active(2, [new GateSuccessor(target, 0, 1, 0)])), P(2) + "=yonlendirme-gecersiz:hedef-gecersiz:" + target);
            });
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_target_outside_the_scope_of_the_build_is_rejected(bool turkish) => CultureScope.For(turkish, () =>
    {
        AssertRejected(Input(Gone(1, new GateSuccessor(P(9))), Active(2)), P(1) + "=yonlendirme-gecersiz:hedef-kapsam-disi:" + P(9));

        // Taslak hedef yalniz public'te kapsam disidir.
        GateInput draft = Input(Gone(1, new GateSuccessor(P(2)), new GateSuccessor(P(3))), Active(2, status: TextStatus.Taslak), Active(3));
        Assert.Equal([P(1) + "=yonlendirme-gecersiz:hedef-kapsam-disi:" + P(2)], Reasons(GateEvaluator.Evaluate(BuildFlavor.Public, draft)));
        Assert.False(GateEvaluator.Evaluate(BuildFlavor.Internal, draft).Rejected);

        // Bolunen birimin hedefi de denetlenir.
        GateInput split = Input(Active(1, [Range(2, 5, 9, -5)]), Active(2, status: TextStatus.Taslak));
        Assert.Equal([P(1) + "=yonlendirme-gecersiz:hedef-kapsam-disi:" + P(2)], Reasons(GateEvaluator.Evaluate(BuildFlavor.Public, split)));
        Assert.False(GateEvaluator.Evaluate(BuildFlavor.Dev, split).Rejected);
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_repeated_target_in_one_list_is_rejected(bool turkish) => CultureScope.For(turkish, () =>
        AssertRejected(
            Input(Gone(1, Range(2, 0, 5, 0), Range(2, 5, 9, 1)), Active(2)),
            P(1) + "=yonlendirme-gecersiz:hedef-yineleniyor:" + P(2)));

    [Theory]
    [InlineData(5L, null, null)]
    [InlineData(null, 5L, null)]
    [InlineData(null, null, 5L)]
    [InlineData(0L, 5L, null)]
    [InlineData(0L, null, 5L)]
    [InlineData(null, 5L, 5L)]
    public void An_incomplete_from_to_delta_triple_is_rejected(long? from, long? to, long? delta)
    {
        foreach (bool turkish in new[] { false, true })
        {
            CultureScope.For(turkish, () => AssertRejected(
                Input(Gone(1, new GateSuccessor(P(2), from, to, delta)), Active(2)),
                P(1) + "=yonlendirme-gecersiz:eksik-uclu"));
        }
    }

    [Theory]
    [InlineData(-1, 5, 1)]
    [InlineData(5, 5, 0)]
    [InlineData(6, 5, 0)]
    [InlineData(3, 5, -4)]
    [InlineData(0, 3_000_000_000, 0)]
    public void An_impossible_range_is_rejected(long from, long to, long delta)
    {
        AssertRejected(Input(Gone(1, Range(2, from, to, delta)), Active(2)), P(1) + "=yonlendirme-gecersiz:aralik-gecersiz");
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Overlapping_source_ranges_are_rejected_and_touching_ranges_are_accepted(bool turkish) => CultureScope.For(turkish, () =>
    {
        AssertRejected(Input(Gone(1, Range(2, 5, 9, 0), Range(3, 0, 6, 0)), Active(2), Active(3)), P(1) + "=yonlendirme-gecersiz:aralik-ortusuyor");
        AssertRejected(Input(Active(1, [Range(2, 0, 9, 0), Range(3, 2, 3, 0)]), Active(2), Active(3)), P(1) + "=yonlendirme-gecersiz:aralik-ortusuyor");
        AssertAccepted(Input(Gone(1, Range(2, 5, 9, -5), Range(3, 0, 5, 0)), Active(2), Active(3)));

        // Araliksiz oge aralikla ortusmez.
        AssertAccepted(Input(Gone(1, new GateSuccessor(P(2)), Range(3, 0, 5, 0)), Active(2), Active(3)));
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_malformed_item_is_rejected(bool turkish) => CultureScope.For(turkish, () =>
        AssertRejected(
            Input(Gone(1, new GateSuccessor(P(2)), new GateSuccessor(string.Empty, Malformed: true)), Active(2)),
            P(1) + "=yonlendirme-gecersiz:oge-bozuk"));

    // ---------------------------------------------------------------- dongu ve zincir

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_cycle_is_rejected_once_and_named_from_its_smallest_anchor(bool turkish) => CultureScope.For(turkish, () =>
    {
        string cycle = "dongu:" + P(1) + ">" + P(3) + ">" + P(2) + ">" + P(1);
        AssertRejected(
            Input(Gone(3, new GateSuccessor(P(2))), Gone(2, new GateSuccessor(P(1))), Gone(1, new GateSuccessor(P(3))), Active(4)),
            P(1) + "=yonlendirme-gecersiz:" + cycle);

        // Donguye disaridan giren dugum ayni donguyu ikinci kez yazdirmaz.
        AssertRejected(
            Input(Gone(5, new GateSuccessor(P(4)), new GateSuccessor(P(1))), Gone(1, new GateSuccessor(P(2))), Gone(2, new GateSuccessor(P(1))), Active(4)),
            P(1) + "=yonlendirme-gecersiz:dongu:" + P(1) + ">" + P(2) + ">" + P(1));

        // Kendini gosteren hedef ve etkin birimden gecen dongu.
        AssertRejected(Input(Gone(1, new GateSuccessor(P(1)))), P(1) + "=yonlendirme-gecersiz:dongu:" + P(1) + ">" + P(1));
        AssertRejected(
            Input(Active(1, [Range(2, 5, 9, -5)]), Gone(2, new GateSuccessor(P(1)))),
            P(1) + "=yonlendirme-gecersiz:dongu:" + P(1) + ">" + P(2) + ">" + P(1));
    });

    /// <summary>p1 -> p2 -> ... -> p{hops} geri cekilmis, p{hops + 1} etkin: hops gecis.</summary>
    private static GateUnit[] Chain(int hops) =>
        [.. Enumerable.Range(1, hops).Select(n => Gone(n, new GateSuccessor(P(n + 1)))), Active(hops + 1)];

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Eight_hops_are_accepted_and_nine_are_rejected(bool turkish) => CultureScope.For(turkish, () =>
    {
        AssertAccepted(Input(Chain(1)));
        AssertAccepted(Input(Chain(8)));
        AssertRejected(Input(Chain(9)), P(1) + "=yonlendirme-gecersiz:zincir-uzun:9");

        // Etkin bolunmus birimin tasidigi aralik da bir gecistir.
        GateUnit[] split = [.. Chain(8)[..8], Active(9, [Range(10, 0, 5, 0)]), Active(10)];
        AssertRejected(Input(split), P(1) + "=yonlendirme-gecersiz:zincir-uzun:9");
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Branches_that_meet_again_are_no_cycle_and_the_longest_branch_counts(bool turkish) => CultureScope.For(turkish, () =>
    {
        AssertAccepted(Input(
            Gone(1, new GateSuccessor(P(2)), new GateSuccessor(P(3))),
            Gone(2, new GateSuccessor(P(4))),
            Gone(3, new GateSuccessor(P(4))),
            Active(4)));

        // Kisa dal (p1 -> p10) uzun dali (p1 -> p2 ... p10) gizlemez.
        GateUnit[] units = [Gone(1, new GateSuccessor(P(10)), new GateSuccessor(P(2))), .. Chain(9)[1..]];
        AssertRejected(Input(units), P(1) + "=yonlendirme-gecersiz:zincir-uzun:9");
    });

    [Fact]
    public void A_very_long_chain_does_not_exhaust_the_stack()
    {
        GateResult result = GateEvaluator.Evaluate(BuildFlavor.Dev, Input(Chain(20_000)));

        Assert.True(result.Rejected);
        Assert.Equal(20_000 - GateSuccessors.MaxHops, result.Report.Violations.Count);
    }

    // ---------------------------------------------------------------- uyari ve iki tablo

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_range_past_the_end_of_the_target_is_a_warning_row_not_a_rejection(bool turkish) => CultureScope.For(turkish, () =>
    {
        GateInput input = Input(
            Gone(1, Range(2, 0, 10, 5)),
            Active(2, length: 14),
            Active(3, [Range(4, 0, 10, 5)]),
            Active(4, length: 15),
            Gone(5, Range(6, 0, 10, 5)),
            Active(6, length: null));

        foreach (BuildFlavor flavor in Enum.GetValues<BuildFlavor>())
        {
            GateResult result = GateEvaluator.Evaluate(flavor, input);

            Assert.False(result.Rejected);
            GateReportRow warning = Assert.Single(result.Report.Rows, r => r.Reason.StartsWith(GateReasons.YonlendirmeAralikSonuAsiyor, StringComparison.Ordinal));
            Assert.Equal(
                new GateReportRow(GateSubjectKind.Yonlendirme, P(1), GateDecision.Girdi, null, "aralik-hedef-sonunu-asiyor:" + P(2), 1),
                warning);
            Assert.Contains(P(1), result.IncludedRedirects);
        }
    });

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void An_anchor_that_would_land_in_both_tables_is_rejected(bool turkish) => CultureScope.For(turkish, () =>
        AssertRejected(Input(Active(1), Gone(1, new GateSuccessor(P(2))), Active(2)), P(1) + "=yonlendirme-gecersiz:iki-tabloda"));

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void The_report_is_the_same_whatever_the_order_of_the_units(bool turkish) => CultureScope.For(turkish, () =>
    {
        GateUnit[] units =
        [
            Gone(1, new GateSuccessor(P(9)), Range(2, 0, 10, 5)), Active(2, length: 3), Gone(3, new GateSuccessor(P(4))), Gone(4, new GateSuccessor(P(3))), Gone(5), .. Chain(20)[9..],
        ];

        string forward = GateEvaluator.Evaluate(BuildFlavor.Dev, Input(units)).Report.ToJson();
        string backward = GateEvaluator.Evaluate(BuildFlavor.Dev, Input([.. units.Reverse()])).Report.ToJson();

        Assert.Equal(forward, backward);
    });

    // ---------------------------------------------------------------- JSON okuma

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("null")]
    public void A_missing_value_reads_as_no_list(string? json)
    {
        Assert.True(GateSuccessors.TryParse(json, out IReadOnlyList<GateSuccessor>? successors));
        Assert.Null(successors);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("\"k:a:b:p1\"")]
    [InlineData("[")]
    public void A_value_that_is_no_array_is_not_readable(string json) => Assert.False(GateSuccessors.TryParse(json, out _));

    [Fact]
    public void Items_are_read_in_order_with_their_ranges()
    {
        Assert.True(GateSuccessors.TryParse(
            "[{\"to\": 640, \"from\": 312, \"delta\": -312, \"anchor\": \"k:a:b:p2\"}, {\"anchor\": \"k:a:b:p3\"}]",
            out IReadOnlyList<GateSuccessor>? successors));

        Assert.Equal([new GateSuccessor("k:a:b:p2", 312, 640, -312), new GateSuccessor("k:a:b:p3")], successors);
        Assert.True(GateSuccessors.TryParse("[]", out successors));
        Assert.Empty(successors!);
    }

    [Theory]
    [InlineData("[1]")]
    [InlineData("[null]")]
    [InlineData("[{}]")]
    [InlineData("[{\"anchor\":\"\"}]")]
    [InlineData("[{\"anchor\":5}]")]
    [InlineData("[{\"anchor\":\"k:a:b:p2\",\"from\":\"0\",\"to\":5,\"delta\":0}]")]
    [InlineData("[{\"anchor\":\"k:a:b:p2\",\"from\":0.5,\"to\":5,\"delta\":0}]")]
    [InlineData("[{\"anchor\":\"k:a:b:p2\",\"from\":null,\"to\":null,\"delta\":null}]")]
    [InlineData("[{\"anchor\":\"k:a:b:p2\",\"note\":\"x\"}]")]
    public void An_item_that_breaks_the_contract_is_marked_malformed(string json)
    {
        Assert.True(GateSuccessors.TryParse(json, out IReadOnlyList<GateSuccessor>? successors));
        Assert.True(Assert.Single(successors!).Malformed);
        Assert.Equal([GateReasons.YonlendirmeOgeBozuk], GateSuccessors.FindDefects("k:a:b:p1", successors!));
    }
}
