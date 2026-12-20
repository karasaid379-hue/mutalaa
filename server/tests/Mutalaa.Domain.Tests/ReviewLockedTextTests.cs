using System.Text;
using Mutalaa.Domain.Content;
using Mutalaa.Domain.Reviews;
using Mutalaa.Domain.Text;
using Mutalaa.Domain.Tests.Support;
using static Mutalaa.Domain.Tests.Support.ReviewFixtures;

namespace Mutalaa.Domain.Tests;

/// <summary>
/// Kaynagi <c>metin_degismez</c> birim (K-53 madde 1, BC-52): metni degistiren karar 422 <c>degistirilemez-metin</c>; durum onayi ve ret
/// serbest ve metne dokunmaz (NFC dahil). Kur'an metni (ayet, kuran_metni) icin bugunku davranis (her onay 422) degismez.
/// Metin SENTETIK Arapca harf + sedde + fetha dizisidir (NFC degil); gercek hadis metni degildir.
/// </summary>
public class ReviewLockedTextTests
{
    // be + sedde + fetha, bosluk, te + sedde + fetha: NFC fetha'yi (ccc 30) seddenin (ccc 33) onune alir.
    private static readonly string NonNfc = new(['ب', 'ّ', 'َ', ' ', 'ت', 'ّ', 'َ']);

    private static UnitReviewState Locked(UnitKind kind = UnitKind.Hadis, TextStatus durum = TextStatus.Taslak) =>
        Unit(kind, durum, metin: NonNfc, sourceKind: SourceKind.Hadis, metinDegismez: true);

    private static Review StatusReview(string? onerilen) => UnitReview(onceki: Payload(NonNfc), onerilen: onerilen ?? "null");

    [Fact]
    public void The_fixture_is_not_nfc()
    {
        Assert.NotEqual(NonNfc, NonNfc.Normalize(NormalizationForm.FormC));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_status_approval_approves_the_unit_and_leaves_the_text_alone(bool carriesOwnText) => CultureScope.For(true, () =>
    {
        Review review = StatusReview(carriesOwnText ? Payload(NonNfc) : null);

        ReviewOutcome outcome = ReviewDecisions.Approve(review, Request(), ReviewTargetState.ForUnit(Locked()));

        Assert.Equal(ReviewStatus.Onaylandi, outcome.Durum);
        Assert.Equal("onayla", outcome.Eylem);
        Assert.Equal(TextStatus.Onayli, outcome.UnitMetinDurumu);
        Assert.Null(outcome.UnitText);
        Assert.Null(outcome.Duzenlenen);
    });

    [Fact]
    public void ApplyUnitText_never_canonicalizes_a_locked_text()
    {
        Assert.Null(ReviewDecisions.ApplyUnitText(Locked(), Payload(NonNfc), Payload(NonNfc), null));
        Assert.Null(ReviewDecisions.ApplyUnitText(Locked(), Payload(NonNfc), null, null));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void An_edited_value_is_refused_even_when_it_equals_the_text(bool sameText)
    {
        Review review = StatusReview(null);
        string edit = Payload(sameText ? NonNfc : EditedText);

        Assert.Equal(
            DomainErrorCodes.DegistirilemezMetin,
            CodeOf(() => ReviewDecisions.Approve(review, Request(duzenlenen: edit), ReviewTargetState.ForUnit(Locked()))));
        Assert.Equal(DomainErrorCodes.DegistirilemezMetin, CodeOf(() => ReviewDecisions.ApplyUnitText(Locked(), null, null, edit)));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_proposal_that_changes_the_text_is_refused(bool nfcOnly)
    {
        // NFC'li bicim de baska bir kod noktasi dizisidir: "yalniz bicim farki" metin degisikligidir.
        string proposed = nfcOnly ? NonNfc.Normalize(NormalizationForm.FormC) : ProposedText;
        Review review = StatusReview(Payload(proposed));

        Assert.Equal(DomainErrorCodes.DegistirilemezMetin, CodeOf(() => ReviewDecisions.Approve(review, Request(), ReviewTargetState.ForUnit(Locked()))));
    }

    [Fact]
    public void A_rejection_is_allowed()
    {
        Review review = UnitReview(onceki: Payload(NonNfc));

        ReviewOutcome outcome = ReviewDecisions.Reject(review, Request(), ReviewTargetState.ForUnit(Locked()));

        Assert.Equal(ReviewStatus.Reddedildi, outcome.Durum);
        Assert.Null(outcome.UnitText);
    }

    [Theory]
    [InlineData(UnitKind.Meal)]
    [InlineData(UnitKind.Tefsir)]
    public void The_first_stage_of_a_two_stage_unit_already_refuses_a_text_change(UnitKind kind)
    {
        ReviewTargetState target = ReviewTargetState.ForUnit(Locked(kind));

        Assert.Equal(
            DomainErrorCodes.DegistirilemezMetin,
            CodeOf(() => ReviewDecisions.Approve(StatusReview(Payload(ProposedText)), Request(), target)));
        ReviewOutcome status = ReviewDecisions.Approve(StatusReview(null), Request(), target);
        Assert.Equal(ReviewStatus.Acik, status.Durum);
        Assert.Equal(TextStatus.Incelemede, status.UnitMetinDurumu);
    }

    [Fact]
    public void A_stale_target_still_blocks_the_status_approval()
    {
        Review review = UnitReview(onceki: Payload("Deneme paragrafi 0"), onerilen: "null");

        Assert.Equal(DomainErrorCodes.DurumGecisiGecersiz, CodeOf(() => ReviewDecisions.Approve(review, Request(), ReviewTargetState.ForUnit(Locked()))));
    }

    [Theory]
    [InlineData(UnitKind.Ayet, SourceKind.Hadis)]
    [InlineData(UnitKind.Hadis, SourceKind.KuranMetni)]
    public void Quran_text_keeps_refusing_every_approval_even_with_the_flag(UnitKind kind, SourceKind sourceKind)
    {
        UnitReviewState unit = Unit(kind, sourceKind: sourceKind, metinDegismez: true);

        Assert.Equal(DomainErrorCodes.DegistirilemezMetin, CodeOf(() => ReviewDecisions.Approve(UnitReview(onerilen: "null"), Request(), ReviewTargetState.ForUnit(unit))));
    }

    [Fact]
    public void An_unflagged_hadith_translation_is_still_canonicalized_on_approval()
    {
        UnitReviewState unit = Unit(UnitKind.HadisCeviri, sourceKind: SourceKind.HadisCeviri);

        UnitTextUpdate update = ReviewDecisions.ApplyUnitText(unit, null, Payload("  Deneme\t paragrafi   2 "), null)!.Value;

        Assert.Equal("Deneme paragrafi 2", update.Metin);
        Assert.Equal(ContentHash.Compute("Deneme paragrafi 2"), update.ContentHash);
    }
}
