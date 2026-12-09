using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace Pajuvia.Services;

public static partial class PajuviaServerValidator
{
    public const long MaxFileBytes = 10L * 1024 * 1024;
    private static readonly string[] AllowedExtensions = [".pdf", ".png", ".jpg", ".jpeg", ".docx", ".txt"];

    public static string? CanonicalizeDoi(string? rawDoi)
    {
        if (string.IsNullOrWhiteSpace(rawDoi)) return null;
        var clean = rawDoi.Trim();
        clean = DoiPrefixRegex().Replace(clean, "");
        clean = clean.TrimEnd('/', '.', ';', ')', ' ');
        return string.IsNullOrWhiteSpace(clean) ? null : clean.ToLowerInvariant();
    }

    public static bool IsValidDoiSyntax(string canonicalDoi) =>
        DoiFormatRegex().IsMatch(canonicalDoi);

    public static (bool Ok, string? SanitizedUrl, string? Error) ValidateExternalUrl(string? rawUrl)
    {
        if (string.IsNullOrWhiteSpace(rawUrl)) return (true, null, null);
        var trimmed = rawUrl.Trim();
        if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) &&
            (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
        {
            return (true, uri.AbsoluteUri, null);
        }
        return (false, null, "آدرس لینک خارجی در بررسی سرور باید فقط با پروتکل معتبر http:// یا https:// باشد (BR-49).");
    }

    public static async Task<(bool Ok, string? Error)> ValidateUploadedFileAsync(IFormFile file)
    {
        if (file == null || string.IsNullOrWhiteSpace(file.FileName))
            return (false, "نام فایل نامعتبر است.");

        if (file.Length <= 0)
            return (false, "فایل خالی قابل ثبت نیست (FR-40).");

        if (file.Length > MaxFileBytes)
            return (false, "حجم فایل از حداکثر مجاز (۱۰ مگابایت) بیشتر است (FR-40).");

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedExtensions.Contains(ext))
            return (false, $"فرمت {ext} مجاز نیست. فرمت‌های مجاز: {string.Join(" , ", AllowedExtensions)}");

        await using var stream = file.OpenReadStream();
        var header = new byte[Math.Min(512, (int)Math.Min(file.Length, 512))];
        int read = await stream.ReadAsync(header.AsMemory(0, header.Length));
        var span = header.AsSpan(0, read);

        bool magicValid = ext switch
        {
            ".pdf" => span.Length >= 5 && span[0] == '%' && span[1] == 'P' && span[2] == 'D' && span[3] == 'F' && span[4] == '-',
            ".png" => span.Length >= 4 && span[0] == 0x89 && span[1] == 0x50 && span[2] == 0x4E && span[3] == 0x47,
            ".jpg" or ".jpeg" => span.Length >= 3 && span[0] == 0xFF && span[1] == 0xD8 && span[2] == 0xFF,
            ".docx" => span.Length >= 4 && span[0] == 0x50 && span[1] == 0x4B && span[2] == 0x03 && span[3] == 0x04,
            ".txt" => !span.Contains((byte)0),
            _ => false
        };

        if (!magicValid)
            return (false, $"محتوای باینری فایل با پسوند {ext} مطابقت ندارد — بررسی امضای باینری سرور (BR-33 / FR-40).");

        return (true, null);
    }

    public static IActionResult BuildErrorResponse(ModelStateDictionary modelState)
    {
        var errors = modelState
            .Where(kv => kv.Value?.Errors.Count > 0)
            .SelectMany(kv => kv.Value!.Errors.Select(e => string.IsNullOrWhiteSpace(e.ErrorMessage) ? "مقدار ورودی معتبر نیست." : e.ErrorMessage))
            .Distinct()
            .ToList();

        var first = errors.FirstOrDefault() ?? "داده‌های ارسالی نامعتبر هستند.";
        return new BadRequestObjectResult(new { ok = false, error = first, errors });
    }

    [GeneratedRegex(@"^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)", RegexOptions.IgnoreCase)]
    private static partial Regex DoiPrefixRegex();

    [GeneratedRegex(@"^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$")]
    private static partial Regex DoiFormatRegex();
}
