using System.Text;
using Mutalaa.Domain.Tests.Support;
using Mutalaa.Infrastructure.Manifests;

namespace Mutalaa.Publisher.Tests.Manifests;

/// <summary>
/// shared/test-vectors/manifest/schema.jsonl: Yayinlayici ile uygulama (apps/mobile manifest-verify.ts) ayni manifesti
/// kabul eder ve ayni manifesti reddeder (K-56 madde 5).
/// </summary>
public class ManifestVectorTests
{
    private const string FileName = "manifest/schema.jsonl";

    private static readonly ManifestSchemaValidator Validator =
        ManifestSchemaValidator.FromFile(Path.Combine(AppContext.BaseDirectory, "data", "manifest.schema.json"));

    public static TheoryData<string> Ids => VectorFile.Ids(FileName);

    [Theory]
    [MemberData(nameof(Ids))]
    public void The_validator_agrees_with_the_vector(string id)
    {
        VectorCase vector = VectorFile.Get(FileName, id);

        ManifestValidation result = Validator.Validate(Encoding.UTF8.GetBytes(vector.Input!.ToJsonString()));

        Assert.Equal(vector.Expected!["valid"]!.GetValue<bool>(), result.IsValid);
    }
}
