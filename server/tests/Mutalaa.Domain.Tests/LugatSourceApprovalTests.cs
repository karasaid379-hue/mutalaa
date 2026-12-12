using Mutalaa.Domain.Links;
using Mutalaa.Domain.Releases;
using Mutalaa.Domain.Reviews;

namespace Mutalaa.Domain.Tests;

/// <summary>
/// Lugat kaynagi toplu onay kurali (K-52 madde 17): kapsam, ozet, karar sirasi ve hedef anahtar. Basliksozler sentetiktir
/// ("deneme-sozcuk"), ozetler sabit onaltilik dizgilerdir; gercek lugat tanimi yoktur.
/// </summary>
public class LugatSourceApprovalTests
{
    private const string Source = "test-lugat-kaynak";

    private static string Hash(char c) => new(c, 64);

    private static List<LugatSourceItem> Items() =>
    [
        new(1, "deneme-sozcuk-a", Hash('a')),
        new(2, "deneme-sozcuk-a", Hash('b')),
        new(1, "deneme:iki-nokta", Hash('c')),
    ];

    [Fact]
    public void Digest_is_the_content_digest_of_lugat_keys_and_content_hashes_and_ignores_input_order()
    {
        List<LugatSourceItem> items = Items();
        string expected = ContentDigest.Compute(items.Select(i => new ContentDigestEntry(ReviewTargets.LugatKey(Source, i.AnlamNo, i.Basliksoz), i.ContentHash)));

        Assert.Equal(expected, LugatSourceApproval.ComputeDigest(Source, items));

        items.Reverse();
        Assert.Equal(expected, LugatSourceApproval.ComputeDigest(Source, items));
    }

    [Fact]
    public void Digest_changes_with_a_content_hash_a_new_item_or_another_source_and_empty_scope_is_the_empty_sha256()
    {
        string baseline = LugatSourceApproval.ComputeDigest(Source, Items());

        List<LugatSourceItem> changed = Items();
        changed[0] = changed[0] with { ContentHash = Hash('d') };
        Assert.NotEqual(baseline, LugatSourceApproval.ComputeDigest(Source, changed));

        List<LugatSourceItem> extra = Items();
        extra.Add(new LugatSourceItem(3, "deneme-sozcuk-a", Hash('e')));
        Assert.NotEqual(baseline, LugatSourceApproval.ComputeDigest(Source, extra));

        Assert.NotEqual(baseline, LugatSourceApproval.ComputeDigest("test-baska-kaynak", Items()));
        Assert.Equal("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", LugatSourceApproval.ComputeDigest(Source, []));
    }

    [Theory]
    [InlineData("kaynak", XrefStatus.Aday, "Deneme tanim", true)]
    [InlineData("kaynak", XrefStatus.Aday, " x ", true)]
    [InlineData("editor", XrefStatus.Aday, "Deneme tanim", false)]
    [InlineData("hat", XrefStatus.Aday, "Deneme tanim", false)]
    [InlineData("kaynak", XrefStatus.Onayli, "Deneme tanim", false)]
    [InlineData("kaynak", XrefStatus.Red, "Deneme tanim", false)]
    [InlineData("kaynak", XrefStatus.Aday, null, false)]
    [InlineData("kaynak", XrefStatus.Aday, "", false)]
    [InlineData("kaynak", XrefStatus.Aday, " \t\n\r\f\v", false)]
    public void Scope_is_kaynak_origin_candidates_with_a_definition(string origin, XrefStatus status, string? tanim, bool expected) =>
        Assert.Equal(expected, LugatSourceApproval.IsInScope(origin, status, tanim));

    [Fact]
    public void Origin_comparison_is_ordinal_and_case_sensitive() =>
        Assert.False(LugatSourceApproval.IsInScope("KAYNAK", XrefStatus.Aday, "Deneme tanim"));

    [Fact]
    public void Decide_approves_when_the_digest_matches()
    {
        LugatSourceAssessment assessment = LugatSourceApproval.Assess(Source, kaynakTotal: 5, Items());

        Assert.Equal(3, assessment.ToApprove);
        Assert.Equal(LugatSourceApprovalOutcome.Approve, LugatSourceApproval.Decide(assessment, assessment.Digest));
    }

    [Fact]
    public void Decide_reports_a_stale_digest_when_there_is_something_to_approve()
    {
        LugatSourceAssessment assessment = LugatSourceApproval.Assess(Source, kaynakTotal: 3, Items());

        Assert.Equal(LugatSourceApprovalOutcome.Stale, LugatSourceApproval.Decide(assessment, Hash('0')));
    }

    [Fact]
    public void A_source_without_kaynak_items_is_not_a_definition_source_whatever_the_digest()
    {
        LugatSourceAssessment assessment = LugatSourceApproval.Assess(Source, kaynakTotal: 0, []);

        Assert.Equal(LugatSourceApprovalOutcome.NotADefinitionSource, LugatSourceApproval.Decide(assessment, assessment.Digest));
        Assert.Equal(LugatSourceApprovalOutcome.NotADefinitionSource, LugatSourceApproval.Decide(assessment, Hash('0')));
    }

    [Fact]
    public void An_empty_scope_has_nothing_to_approve_before_the_digest_is_compared()
    {
        LugatSourceAssessment assessment = LugatSourceApproval.Assess(Source, kaynakTotal: 4, []);

        // Ayni If-Match ile ikinci cagri: kapsam bos, 412 degil onaylanacak madde yok.
        Assert.Equal(LugatSourceApprovalOutcome.NothingToApprove, LugatSourceApproval.Decide(assessment, Hash('0')));
        Assert.Equal(LugatSourceApprovalOutcome.NothingToApprove, LugatSourceApproval.Decide(assessment, assessment.Digest));
    }

    [Fact]
    public void Target_key_is_lugat_and_source_id() =>
        Assert.Equal("lugat:lugat-rnk", LugatSourceApproval.TargetKey("lugat-rnk"));

    [Fact]
    public void Assess_rejects_a_negative_total() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => LugatSourceApproval.Assess(Source, -1, []));
}
