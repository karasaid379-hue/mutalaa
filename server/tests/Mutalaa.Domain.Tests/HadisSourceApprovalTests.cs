using Mutalaa.Domain.Content;
using Mutalaa.Domain.Releases;
using Mutalaa.Domain.Reviews;

namespace Mutalaa.Domain.Tests;

/// <summary>
/// Hadis kaynagi toplu durum onayi kurali (K-53 madde 8): kapsam, girmeyen nedenleri, ozet, koleksiyon ve karar sirasi. Capalar ve ozetler
/// sentetiktir (<c>h:test-a:1</c>, sabit onaltilik dizgiler); gercek hadis metni yoktur.
/// </summary>
public class HadisSourceApprovalTests
{
    private static string Hash(char c) => new(c, 64);

    private static HadisUnitFacts Unit(
        string anchor,
        char hash,
        TextStatus text = TextStatus.Taslak,
        UnitStatus status = UnitStatus.Etkin,
        bool ocr = false,
        bool weak = false,
        bool warning = false,
        bool quality = false) =>
        new(anchor, Hash(hash), text, status, ocr, quality, weak, warning);

    [Theory]
    [InlineData(TextStatus.Taslak, UnitStatus.Etkin, false, false, false, true)]
    [InlineData(TextStatus.Incelemede, UnitStatus.Etkin, false, false, false, false)]
    [InlineData(TextStatus.Onayli, UnitStatus.Etkin, false, false, false, false)]
    [InlineData(TextStatus.Taslak, UnitStatus.KullanimDisi, false, false, false, false)]
    [InlineData(TextStatus.Taslak, UnitStatus.Etkin, true, false, false, false)]
    [InlineData(TextStatus.Taslak, UnitStatus.Etkin, false, true, false, false)]
    [InlineData(TextStatus.Taslak, UnitStatus.Etkin, false, false, true, false)]
    [InlineData(TextStatus.Taslak, UnitStatus.Etkin, true, true, true, false)]
    public void Scope_is_an_active_draft_unit_without_ocr_weak_pairing_or_an_open_review_warning(
        TextStatus text,
        UnitStatus status,
        bool ocr,
        bool weak,
        bool warning,
        bool expected) =>
        Assert.Equal(expected, HadisSourceApproval.IsInScope(Unit("ht:test-tr:test-a:1", 'a', text, status, ocr, weak, warning)));

    [Fact]
    public void A_unit_with_a_non_ocr_quality_warning_is_out_of_scope_and_a_clean_one_is_in()
    {
        Assert.False(HadisSourceApproval.IsInScope(Unit("ht:test-tr:test-a:1", 'a', quality: true)));
        Assert.False(HadisSourceApproval.IsInScope(Unit("ht:test-tr:test-a:1", 'a', ocr: true, quality: true)));
        Assert.True(HadisSourceApproval.IsInScope(Unit("ht:test-tr:test-a:1", 'a')));
    }

    [Fact]
    public void Exclusion_reasons_combine_as_flags()
    {
        Assert.Equal(HadisApprovalExclusion.None, HadisSourceApproval.Exclusions(Unit("h:test-a:1", 'a')));
        Assert.Equal(HadisApprovalExclusion.QualityWarning, HadisSourceApproval.Exclusions(Unit("h:test-a:1", 'a', quality: true)));
        Assert.Equal(
            HadisApprovalExclusion.OcrText | HadisApprovalExclusion.QualityWarning,
            HadisSourceApproval.Exclusions(Unit("h:test-a:1", 'a', ocr: true, quality: true)));
        Assert.Equal(HadisApprovalExclusion.OcrText, HadisSourceApproval.Exclusions(Unit("h:test-a:1", 'a', ocr: true)));
        Assert.Equal(HadisApprovalExclusion.WeakPairing, HadisSourceApproval.Exclusions(Unit("h:test-a:1", 'a', weak: true)));
        Assert.Equal(HadisApprovalExclusion.OpenReviewWarning, HadisSourceApproval.Exclusions(Unit("h:test-a:1", 'a', warning: true)));
        Assert.Equal(
            HadisApprovalExclusion.OcrText | HadisApprovalExclusion.WeakPairing | HadisApprovalExclusion.OpenReviewWarning,
            HadisSourceApproval.Exclusions(Unit("h:test-a:1", 'a', ocr: true, weak: true, warning: true)));
    }

    [Fact]
    public void Digest_is_the_content_digest_of_anchors_and_hashes_and_ignores_input_order()
    {
        (string, string)[] scope = [("h:test-a:1", Hash('a')), ("h:test-a:2", Hash('b')), ("h:test-b:1", Hash('c'))];
        string expected = ContentDigest.Compute(scope.Select(s => new ContentDigestEntry(s.Item1, s.Item2)));

        Assert.Equal(expected, HadisSourceApproval.ComputeDigest(scope));
        Assert.Equal(expected, HadisSourceApproval.ComputeDigest(scope.Reverse()));
        Assert.Equal("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", HadisSourceApproval.ComputeDigest([]));
    }

    [Fact]
    public void Assess_counts_the_scope_the_reasons_separately_and_each_excluded_unit_once()
    {
        HadisUnitFacts[] units =
        [
            Unit("ht:test-tr:test-a:1", 'a'),
            Unit("ht:test-tr:test-a:2", 'b'),
            Unit("ht:test-tr:test-a:3", 'c', ocr: true),
            Unit("ht:test-tr:test-a:4", 'd', ocr: true, weak: true, warning: true),
            Unit("ht:test-tr:test-a:5", 'e', weak: true, warning: true),
            Unit("ht:test-tr:test-a:6", 'f', warning: true),
            Unit("ht:test-tr:test-a:7", 'a', text: TextStatus.Onayli),
            Unit("ht:test-tr:test-a:8", 'b', text: TextStatus.Incelemede),
            Unit("ht:test-tr:test-a:9", 'c', status: UnitStatus.KullanimDisi),
            Unit("ht:test-tr:test-a:10", 'd', quality: true),
            Unit("ht:test-tr:test-a:11", 'e', ocr: true, quality: true),
        ];

        HadisSourceAssessment assessment = HadisSourceApproval.Assess(units);

        Assert.Equal(11, assessment.Total);
        Assert.Equal(8, assessment.Draft);
        Assert.Equal(1, assessment.Approved);
        Assert.Equal(2, assessment.ToApprove);
        Assert.Equal(3, assessment.ExcludedOcr);
        Assert.Equal(2, assessment.ExcludedQualityWarning);
        Assert.Equal(2, assessment.ExcludedWeak);
        Assert.Equal(3, assessment.ExcludedOpenWarning);
        Assert.Equal(6, assessment.ExcludedTotal);
        Assert.Equal(["ht:test-tr:test-a:1", "ht:test-tr:test-a:2"], assessment.ToApproveAnchors);
        Assert.Equal(
            HadisSourceApproval.ComputeDigest([("ht:test-tr:test-a:1", Hash('a')), ("ht:test-tr:test-a:2", Hash('b'))]),
            assessment.Digest);
    }

    [Fact]
    public void Collection_is_the_single_collection_name_of_h_and_ht_anchors_and_null_for_none_or_many()
    {
        Assert.Equal("test-a", HadisSourceApproval.Assess([Unit("h:test-a:1", 'a'), Unit("h:test-a:2", 'b')]).Collection);
        Assert.Equal("test-a", HadisSourceApproval.Assess([Unit("ht:test-tr:test-a:1", 'a')]).Collection);

        HadisSourceAssessment many = HadisSourceApproval.Assess([Unit("h:test-b:1", 'a'), Unit("h:test-a:1", 'b'), Unit("h:test-a:2", 'c')]);
        Assert.Null(many.Collection);
        Assert.Equal(["test-a", "test-b"], many.Collections);

        Assert.Null(HadisSourceApproval.Assess([]).Collection);
    }

    [Fact]
    public void Collections_also_come_from_units_that_are_not_candidates()
    {
        HadisSourceAssessment assessment = HadisSourceApproval.Assess([Unit("h:test-a:1", 'a', text: TextStatus.Onayli)]);

        Assert.Equal("test-a", assessment.Collection);
        Assert.Equal(0, assessment.ToApprove);
    }

    [Fact]
    public void Confirmation_compares_collection_ordinally_and_the_count_exactly()
    {
        HadisSourceAssessment assessment = HadisSourceApproval.Assess([Unit("h:test-a:1", 'a'), Unit("h:test-a:2", 'b')]);

        Assert.True(HadisSourceApproval.CollectionMatches(assessment, "test-a"));
        Assert.False(HadisSourceApproval.CollectionMatches(assessment, "TEST-A"));
        Assert.False(HadisSourceApproval.CollectionMatches(assessment, null));
        Assert.True(HadisSourceApproval.CountMatches(assessment, 2));
        Assert.False(HadisSourceApproval.CountMatches(assessment, 3));
        Assert.False(HadisSourceApproval.CountMatches(assessment, null));

        HadisSourceAssessment none = HadisSourceApproval.Assess([Unit("h:test-a:1", 'a'), Unit("h:test-b:1", 'b')]);
        Assert.True(HadisSourceApproval.CollectionMatches(none, null));
        Assert.False(HadisSourceApproval.CollectionMatches(none, "test-a"));
    }

    [Fact]
    public void Decide_approves_when_digest_collection_and_count_match()
    {
        HadisSourceAssessment assessment = HadisSourceApproval.Assess([Unit("h:test-a:1", 'a'), Unit("h:test-a:2", 'b')]);

        Assert.Equal(HadisSourceApprovalOutcome.Approve, HadisSourceApproval.Decide(assessment, assessment.Digest, "test-a", 2));
    }

    [Fact]
    public void Decide_reports_a_stale_digest_before_checking_the_confirmation()
    {
        HadisSourceAssessment assessment = HadisSourceApproval.Assess([Unit("h:test-a:1", 'a')]);

        Assert.Equal(HadisSourceApprovalOutcome.Stale, HadisSourceApproval.Decide(assessment, Hash('0'), "yanlis", 99));
    }

    [Theory]
    [InlineData("test-a", 3)]
    [InlineData("test-b", 2)]
    [InlineData(null, 2)]
    [InlineData("test-a", null)]
    public void Decide_reports_a_confirmation_mismatch_when_the_digest_matches_but_the_body_differs(string? collection, int? count)
    {
        HadisSourceAssessment assessment = HadisSourceApproval.Assess([Unit("h:test-a:1", 'a'), Unit("h:test-a:2", 'b')]);

        Assert.Equal(HadisSourceApprovalOutcome.ConfirmationMismatch, HadisSourceApproval.Decide(assessment, assessment.Digest, collection, count));
    }

    [Fact]
    public void A_source_without_hadis_units_has_nothing_whatever_the_digest()
    {
        HadisSourceAssessment assessment = HadisSourceApproval.Assess([]);

        Assert.Equal(HadisSourceApprovalOutcome.NoHadisUnits, HadisSourceApproval.Decide(assessment, assessment.Digest, null, 0));
        Assert.Equal(HadisSourceApprovalOutcome.NoHadisUnits, HadisSourceApproval.Decide(assessment, Hash('0'), "x", 1));
    }

    [Fact]
    public void An_empty_scope_has_nothing_to_approve_before_the_digest_is_compared()
    {
        HadisSourceAssessment assessment = HadisSourceApproval.Assess([Unit("h:test-a:1", 'a', ocr: true), Unit("h:test-a:2", 'b', text: TextStatus.Onayli)]);

        // Ayni If-Match ile ikinci cagri: kapsam bos, 412 degil onaylanacak birim yok.
        Assert.Equal(HadisSourceApprovalOutcome.NothingToApprove, HadisSourceApproval.Decide(assessment, Hash('0'), "test-a", 0));
        Assert.Equal(HadisSourceApprovalOutcome.NothingToApprove, HadisSourceApproval.Decide(assessment, assessment.Digest, "test-a", 0));
    }

    [Fact]
    public void Target_key_is_hadis_and_source_id() =>
        Assert.Equal("hadis:buhari-sofuoglu", HadisSourceApproval.TargetKey("buhari-sofuoglu"));

    [Fact]
    public void Markers_match_the_pipeline_values()
    {
        Assert.Equal("ocr_metni", HadisSourceApproval.OcrMark);
        Assert.Equal("zayif", HadisSourceApproval.WeakLabel);
    }
}
