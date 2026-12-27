using System.Globalization;
using Mutalaa.Domain.Content;

namespace Mutalaa.Domain.Releases.Gate;

/// <summary>
/// Capa yonlendirmesi (K-47 madde 3-4, BC-51). Geri cekilen birim (kullanim_disi) pakette unit_redirect satiridir; bolunen birim etkin kalir ve tasinan araligini
/// unit.successors'ta tasir. Kapi pakete girecek butun yonlendirmeleri denetler; ihlal yayini reddeder (kural kodu yok, "yonlendirme-gecersiz:{alt}").
/// </summary>
public static partial class GateEvaluator
{
    /// <summary>
    /// Geri cekilen birimin yonlendirmesi bu derlemeye giriyor mu. Kaynagi girmis olmalidir (cagiran denetler). Onaysiz birimin yonlendirmesi public'e girmez
    /// (P-08/P-10 birimle ayni); ama capasi onceki yayinda varsa girer: yayimlanmis capa sessizce kaybolmaz (K-47 madde 2).
    /// </summary>
    private static (GateDecision Decision, GateRule? Rule, string Reason) DecideRedirect(BuildFlavor flavor, GateUnit unit, HashSet<string> previousAnchors)
    {
        (GateDecision Decision, GateRule? Rule, string Reason) asActive = DecideUnitText(flavor, unit);
        return asActive.Decision == GateDecision.Girmedi && previousAnchors.Contains(unit.Anchor)
            ? (GateDecision.Girdi, null, GateReasons.Dogrulanmamis)
            : asActive;
    }

    /// <summary>
    /// Pakete girecek yonlendirmelerin denetimi: yonlendirilmis Kur'an ayeti, liste kusurlari (<see cref="GateSuccessors.FindDefects"/>), kapsam disi hedef, iki tabloda birden bulunan capa,
    /// dongu ve <see cref="GateSuccessors.MaxHops"/> gecisten uzun zincir. Hedef metnin sonunu asan aralik ihlal degil, rapor satiridir (istemci o araligi yalniz
    /// gezinmeye indirir). Zincirde etkin bolunmus birimin tasidigi aralik da bir gecis sayilir: ofsetli capa oradan da devam eder.
    /// Yayimlanmis ayet capasi icin yonlendirme yoksa sureklilik denetimi reddeder ("capa-kayboldu").
    /// </summary>
    private static void CheckRedirects(
        GateInput input,
        HashSet<string> includedUnits,
        HashSet<string> includedRedirects,
        Dictionary<string, GateUnit> unitsByAnchor,
        List<GateReportRow> rows,
        List<GateViolation> violations)
    {
        Dictionary<string, string[]> edges = new(StringComparer.Ordinal);
        foreach (GateUnit unit in input.Units)
        {
            bool inScope = unit.Status == UnitStatus.Etkin ? includedUnits.Contains(unit.Anchor) : includedRedirects.Contains(unit.Anchor);
            if (!inScope || unit.Successors is not { } successors)
            {
                continue;
            }

            // Ayet capalari sabittir: unit_redirect satiri da bolunmus ayet de yayini reddeder. Yazma betigi de reddeder; bu denetim elle yapilan kaydi yakalar.
            if (unit.Anchor.StartsWith("q:", StringComparison.Ordinal))
            {
                violations.Add(RedirectViolation(unit.Anchor, GateReasons.YonlendirmeAyetSabit));
            }

            foreach (string defect in GateSuccessors.FindDefects(unit.Anchor, successors))
            {
                violations.Add(RedirectViolation(unit.Anchor, defect));
            }

            List<string> targets = [];
            foreach (GateSuccessor item in successors)
            {
                if (item.Malformed || !GateSuccessors.IsUnitAnchor(item.Anchor) || string.Equals(item.Anchor, unit.Anchor, StringComparison.Ordinal))
                {
                    continue;
                }

                if (!targets.Contains(item.Anchor, StringComparer.Ordinal))
                {
                    targets.Add(item.Anchor);
                    if (!includedUnits.Contains(item.Anchor) && !includedRedirects.Contains(item.Anchor))
                    {
                        violations.Add(RedirectViolation(unit.Anchor, GateReasons.YonlendirmeHedefKapsamDisi + ":" + item.Anchor));
                    }
                }

                if (item.HasRange
                    && unitsByAnchor.TryGetValue(item.Anchor, out GateUnit? target)
                    && target.TextLength is { } length
                    && item.To.Value + item.Delta.Value > length)
                {
                    rows.Add(new GateReportRow(
                        GateSubjectKind.Yonlendirme,
                        unit.Anchor,
                        GateDecision.Girdi,
                        null,
                        GateReasons.YonlendirmeAralikSonuAsiyor + ":" + item.Anchor));
                }
            }

            targets.Sort(StringComparer.Ordinal);
            edges.TryAdd(unit.Anchor, [.. targets]);
        }

        foreach (string anchor in includedRedirects)
        {
            if (includedUnits.Contains(anchor))
            {
                violations.Add(RedirectViolation(anchor, GateReasons.YonlendirmeIkiTabloda));
            }
        }

        CheckRedirectChains(edges, violations);
    }

    // Uzunluk yapraktan koke dogru hesaplanir (ozyineleme yok: zincir uzunlugu girdiye baglidir). Hedeflerinin hepsi cozulen dugum cozulur; hic cozulemeyen
    // dugum bir donguye ulasiyordur.
    private static void CheckRedirectChains(Dictionary<string, string[]> edges, List<GateViolation> violations)
    {
        Dictionary<string, List<string>> parents = new(StringComparer.Ordinal);
        Dictionary<string, int> open = new(StringComparer.Ordinal);
        Dictionary<string, int> hops = new(StringComparer.Ordinal);
        Queue<string> ready = new();
        foreach ((string anchor, string[] targets) in edges)
        {
            int waiting = 0;
            foreach (string target in targets)
            {
                if (!edges.ContainsKey(target))
                {
                    continue;
                }

                waiting++;
                if (!parents.TryGetValue(target, out List<string>? sources))
                {
                    parents[target] = sources = [];
                }

                sources.Add(anchor);
            }

            open[anchor] = waiting;
            if (waiting == 0)
            {
                ready.Enqueue(anchor);
            }
        }

        while (ready.TryDequeue(out string? anchor))
        {
            string[] targets = edges[anchor];
            int length = targets.Length == 0 ? 0 : 1 + targets.Max(t => hops.GetValueOrDefault(t));
            hops[anchor] = length;
            if (length > GateSuccessors.MaxHops)
            {
                violations.Add(RedirectViolation(
                    anchor,
                    string.Create(CultureInfo.InvariantCulture, $"{GateReasons.YonlendirmeZincirUzun}:{length}")));
            }

            foreach (string parent in parents.GetValueOrDefault(anchor) ?? [])
            {
                if (--open[parent] == 0)
                {
                    ready.Enqueue(parent);
                }
            }
        }

        // Kalan dugumler: her birinden cozulememis en kucuk hedefe yurunur; yurume kendi izine donerse dongu bulunmustur (kucuk capadan baslatilip yazilir).
        HashSet<string> walked = new(StringComparer.Ordinal);
        foreach (string start in edges.Keys.Where(a => !hops.ContainsKey(a)).Order(StringComparer.Ordinal))
        {
            List<string> path = [];
            string current = start;
            while (walked.Add(current))
            {
                path.Add(current);
                current = edges[current].First(t => edges.ContainsKey(t) && !hops.ContainsKey(t));
            }

            int from = path.IndexOf(current);
            if (from < 0)
            {
                continue;
            }

            List<string> cycle = path[from..];
            int smallest = cycle.IndexOf(cycle.Min(StringComparer.Ordinal)!);
            IEnumerable<string> rotated = cycle.Skip(smallest).Concat(cycle.Take(smallest)).Append(cycle[smallest]);
            violations.Add(RedirectViolation(cycle[smallest], GateReasons.YonlendirmeDongu + ":" + string.Join('>', rotated)));
        }
    }

    private static GateViolation RedirectViolation(string anchor, string detail) => new(null, anchor, GateReasons.YonlendirmeGecersiz + ":" + detail);
}
