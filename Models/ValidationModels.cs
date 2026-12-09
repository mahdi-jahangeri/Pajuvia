using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;
using Pajuvia.Services;

namespace Pajuvia.Models;

public class LoginValidationRequest
{
    [Required(ErrorMessage = "لطفاً ایمیل خود را وارد کنید.")]
    [EmailAddress(ErrorMessage = "قالب ایمیل واردشده معتبر نیست.")]
    public string Email { get; set; } = "";

    [Required(ErrorMessage = "وارد کردن رمز عبور الزامی است.")]
    [MinLength(6, ErrorMessage = "رمز عبور باید حداقل ۶ کاراکتر باشد.")]
    public string Password { get; set; } = "";
}

public class RegisterValidationRequest
{
    [Required(ErrorMessage = "نام و نام خانوادگی الزامی است.")]
    [StringLength(120, MinimumLength = 2, ErrorMessage = "نام و نام خانوادگی باید بین ۲ تا ۱۲۰ کاراکتر باشد.")]
    public string FullName { get; set; } = "";

    [Required(ErrorMessage = "وارد کردن ایمیل الزامی است.")]
    [EmailAddress(ErrorMessage = "قالب ایمیل صحیح نیست.")]
    public string Email { get; set; } = "";

    [StringLength(150, ErrorMessage = "نام دانشگاه یا وابستگی حداکثر ۱۵۰ کاراکتر است.")]
    public string? Affiliation { get; set; }

    [Required(ErrorMessage = "رمز عبور الزامی است.")]
    [MinLength(6, ErrorMessage = "رمز عبور باید حداقل ۶ کاراکتر باشد.")]
    public string Password { get; set; } = "";
}

public class ProfileValidationRequest
{
    [Required(ErrorMessage = "نام و نام خانوادگی الزامی است.")]
    [StringLength(120, MinimumLength = 2, ErrorMessage = "نام و نام خانوادگی باید بین ۲ تا ۱۲۰ کاراکتر باشد.")]
    public string FullName { get; set; } = "";

    [StringLength(150, ErrorMessage = "وابستگی دانشگاهی حداکثر ۱۵۰ کاراکتر است.")]
    public string? Affiliation { get; set; }
}

public class ArticleValidationRequest : IValidatableObject
{
    public string? Id { get; set; }

    [Required(ErrorMessage = "عنوان مقاله الزامی است.")]
    [StringLength(300, MinimumLength = 3, ErrorMessage = "عنوان مقاله باید بین ۳ تا ۳۰۰ کاراکتر باشد.")]
    public string Title { get; set; } = "";

    [Required(ErrorMessage = "حداقل یک نویسنده وارد کنید.")]
    public string AuthorsText { get; set; } = "";

    [Range(1900, 2100, ErrorMessage = "سال انتشار باید عددی بین ۱۹۰۰ تا ۲۱۰۰ باشد.")]
    public int Year { get; set; }

    [Required(ErrorMessage = "انتخاب دسته‌بندی الزامی است.")]
    public string CategoryId { get; set; } = "";

    public string? Doi { get; set; }

    [StringLength(200, ErrorMessage = "نام نشریه حداکثر ۲۰۰ کاراکتر است.")]
    public string? Journal { get; set; }

    [StringLength(5000, ErrorMessage = "چکیده بیش از حد طولانی است.")]
    public string? Abstract { get; set; }

    public string? ExternalUrl { get; set; }

    public IFormFile? ArticleFile { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        var authors = AuthorsText.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (authors.Length == 0)
            yield return new ValidationResult("حداقل یک نویسنده معتبر وارد کنید.", [nameof(AuthorsText)]);

        var canonDoi = PajuviaServerValidator.CanonicalizeDoi(Doi);
        if (!string.IsNullOrWhiteSpace(Doi) && (canonDoi == null || !PajuviaServerValidator.IsValidDoiSyntax(canonDoi)))
            yield return new ValidationResult("فرمت DOI در بررسی سرور معتبر نیست (مثال: 10.1145/3613904.3642123).", [nameof(Doi)]);

        var urlCheck = PajuviaServerValidator.ValidateExternalUrl(ExternalUrl);
        if (!urlCheck.Ok && urlCheck.Error != null)
            yield return new ValidationResult(urlCheck.Error, [nameof(ExternalUrl)]);
    }
}

public class SummaryValidationRequest
{
    public string? Id { get; set; }

    [Required(ErrorMessage = "انتخاب مقاله مرتبط الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Required(ErrorMessage = "عنوان خلاصه الزامی است.")]
    [StringLength(250, MinimumLength = 2, ErrorMessage = "عنوان خلاصه باید بین ۲ تا ۲۵۰ کاراکتر باشد.")]
    public string Title { get; set; } = "";

    [Required(ErrorMessage = "متن خلاصه نمی‌تواند خالی باشد.")]
    [MinLength(2, ErrorMessage = "متن خلاصه باید حداقل ۲ کاراکتر باشد.")]
    public string Content { get; set; } = "";

    public IFormFile? AttachmentFile { get; set; }
}

public class NoteValidationRequest
{
    public string? Id { get; set; }

    [Required(ErrorMessage = "انتخاب مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Required(ErrorMessage = "عنوان یادداشت الزامی است.")]
    [StringLength(250, MinimumLength = 2, ErrorMessage = "عنوان یادداشت باید بین ۲ تا ۲۵۰ کاراکتر باشد.")]
    public string Title { get; set; } = "";

    [Range(1, 2000, ErrorMessage = "شماره صفحه باید بین ۱ تا ۲۰۰۰ باشد.")]
    public int PageNumber { get; set; } = 1;

    [StringLength(120, ErrorMessage = "نام بخش حداکثر ۱۲۰ کاراکتر است.")]
    public string? SectionLabel { get; set; }

    [Required(ErrorMessage = "متن یادداشت الزامی است.")]
    [MinLength(2, ErrorMessage = "متن یادداشت باید حداقل ۲ کاراکتر باشد.")]
    public string Content { get; set; } = "";
}

public class ShareValidationRequest : IValidatableObject
{
    [Required(ErrorMessage = "انتخاب مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Required(ErrorMessage = "انتخاب پژوهشگر گیرنده الزامی است.")]
    public string RecipientUserId { get; set; } = "";

    [Required(ErrorMessage = "تعیین سطح دسترسی الزامی است.")]
    public string PermissionLevel { get; set; } = "";

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (PermissionLevel is not ("ViewOnly" or "ViewAndComment" or "CollaborateAndEdit"))
            yield return new ValidationResult("سطح دسترسی انتخاب‌شده معتبر نیست (BR-27).", [nameof(PermissionLevel)]);
    }
}

public class CommentValidationRequest : IValidatableObject
{
    [Required(ErrorMessage = "انتخاب مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Required(ErrorMessage = "نوع هدف نظر الزامی است.")]
    public string TargetType { get; set; } = "Article";

    public string? TargetId { get; set; }
    public string? SectionReference { get; set; }

    [Required(ErrorMessage = "متن نظر نمی‌تواند خالی باشد.")]
    [StringLength(2000, MinimumLength = 2, ErrorMessage = "متن نظر باید بین ۲ تا ۲۰۰۰ کاراکتر باشد.")]
    public string Body { get; set; } = "";

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (TargetType is not ("Article" or "Summary" or "Note" or "Section"))
            yield return new ValidationResult("نوع هدف نظر معتبر نیست.", [nameof(TargetType)]);
    }
}

public class EvaluationValidationRequest
{
    [Required(ErrorMessage = "انتخاب مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Range(1, 5, ErrorMessage = "امتیاز روش‌شناسی باید بین ۱ تا ۵ باشد.")]
    public int MethodologyScore { get; set; }

    [Range(1, 5, ErrorMessage = "امتیاز کفایت نمونه باید بین ۱ تا ۵ باشد.")]
    public int SampleScore { get; set; }

    [Range(1, 5, ErrorMessage = "امتیاز تحلیل داده‌ها باید بین ۱ تا ۵ باشد.")]
    public int AnalysisScore { get; set; }

    [Range(1, 5, ErrorMessage = "امتیاز نتایج باید بین ۱ تا ۵ باشد.")]
    public int ResultsScore { get; set; }

    [Required(ErrorMessage = "جمع‌بندی نهایی ارزیابی الزامی است.")]
    [MinLength(3, ErrorMessage = "جمع‌بندی نهایی باید حداقل ۳ کاراکتر باشد.")]
    public string OverallVerdict { get; set; } = "";
}

public class EvidenceValidationRequest : IValidatableObject
{
    [Required(ErrorMessage = "انتخاب مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Range(1, 2000, ErrorMessage = "شماره صفحه شاهد باید بین ۱ تا ۲۰۰۰ باشد.")]
    public int PageNumber { get; set; }

    [Required(ErrorMessage = "نام بخش مرتبط با شاهد الزامی است.")]
    [StringLength(120, MinimumLength = 1)]
    public string SectionLabel { get; set; } = "";

    [Required]
    public string ClaimRelation { get; set; } = "Supporting";

    [Required(ErrorMessage = "متن نقل‌قول شاهد الزامی است.")]
    [MinLength(3, ErrorMessage = "متن نقل‌قول باید حداقل ۳ کاراکتر باشد.")]
    public string QuoteExcerpt { get; set; } = "";

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (ClaimRelation is not ("Supporting" or "Limitation" or "Contradicting"))
            yield return new ValidationResult("نوع ارتباط شاهد معتبر نیست.", [nameof(ClaimRelation)]);
    }
}

public class ComparisonValidationRequest : IValidatableObject
{
    [Required(ErrorMessage = "عنوان پروژه مقایسه الزامی است.")]
    [StringLength(250, MinimumLength = 3, ErrorMessage = "عنوان پروژه باید بین ۳ تا ۲۵۰ کاراکتر باشد.")]
    public string Title { get; set; } = "";

    [Required(ErrorMessage = "پرسش اصلی پژوهش الزامی است.")]
    [StringLength(500, MinimumLength = 3, ErrorMessage = "پرسش پژوهش باید بین ۳ تا ۵۰۰ کاراکتر باشد.")]
    public string ResearchQuestion { get; set; } = "";

    public List<string> ArticleIds { get; set; } = new();

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (ArticleIds == null || ArticleIds.Distinct().Count() < 2)
            yield return new ValidationResult("در بررسی سرور، پروژه مقایسه باید حداقل ۲ مقاله غیرتکراری داشته باشد (FR-38).", [nameof(ArticleIds)]);
    }
}

public class CategoryValidationRequest
{
    [Required(ErrorMessage = "نام دسته‌بندی الزامی است.")]
    [StringLength(100, MinimumLength = 2, ErrorMessage = "نام دسته‌بندی باید بین ۲ تا ۱۰۰ کاراکتر باشد.")]
    public string Name { get; set; } = "";
}

public class OversightValidationRequest : IValidatableObject
{
    [Required(ErrorMessage = "نوع محتوا الزامی است.")]
    public string ItemType { get; set; } = "";

    [Required(ErrorMessage = "انتخاب رکورد هدف الزامی است.")]
    public string ItemId { get; set; } = "";

    [Required(ErrorMessage = "نوع عملیات نظارتی مشخص نیست.")]
    public string Action { get; set; } = "view";

    [Required(ErrorMessage = "دلیل ممیزی نظارتی برای ثبت در ActivityLog الزامی است (BR-52).")]
    [MinLength(3, ErrorMessage = "دلیل ممیزی باید حداقل ۳ کاراکتر معنی‌دار باشد (BR-52).")]
    public string AuditReason { get; set; } = "";

    public string? UpdatedContent { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (ItemType is not ("Summary" or "Note" or "TextAnnotation" or "Comment"))
            yield return new ValidationResult("نوع محتوای انتخاب‌شده معتبر نیست.", [nameof(ItemType)]);
        if (Action is not ("view" or "update" or "delete"))
            yield return new ValidationResult("عملیات ممیزی نامعتبر است.", [nameof(Action)]);
        if (Action == "update" && string.IsNullOrWhiteSpace(UpdatedContent))
            yield return new ValidationResult("متن اصلاح‌شده نمی‌تواند خالی باشد.", [nameof(UpdatedContent)]);
    }
}

public class TextAnnotationValidationRequest : IValidatableObject
{
    [Required(ErrorMessage = "شناسه مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Required(ErrorMessage = "نوع نشانه‌گذاری مشخص نیست.")]
    public string Type { get; set; } = "Highlight";

    [Range(1, 2000, ErrorMessage = "شماره صفحه معتبر نیست.")]
    public int PageNumber { get; set; } = 1;

    [Required(ErrorMessage = "متن انتخاب‌شده نمی‌تواند خالی باشد.")]
    public string SelectedText { get; set; } = "";

    public string? NoteText { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (Type is not ("Highlight" or "Underline" or "TextNote"))
            yield return new ValidationResult("نوع حاشیه‌نویسی نامعتبر است.", [nameof(Type)]);
        if (Type == "TextNote" && string.IsNullOrWhiteSpace(NoteText))
            yield return new ValidationResult("برای یادداشت متصل به متن، وارد کردن متن یادداشت الزامی است.", [nameof(NoteText)]);
    }
}

public class BookmarkValidationRequest
{
    [Required(ErrorMessage = "شناسه مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Range(1, 2000, ErrorMessage = "شماره صفحه نشانه باید بین ۱ تا ۲۰۰۰ باشد.")]
    public int PageNumber { get; set; } = 1;

    [StringLength(150, ErrorMessage = "نام بخش حداکثر ۱۵۰ کاراکتر است.")]
    public string? SectionHeading { get; set; }
}

public class ReadingStatusValidationRequest : IValidatableObject
{
    [Required(ErrorMessage = "شناسه مقاله الزامی است.")]
    public string ArticleId { get; set; } = "";

    [Required(ErrorMessage = "وضعیت مطالعه الزامی است.")]
    public string ReadingStatus { get; set; } = "Queued";

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (ReadingStatus is not ("Queued" or "Reading" or "Completed"))
            yield return new ValidationResult("وضعیت مطالعه معتبر نیست (Queued/Reading/Completed).", [nameof(ReadingStatus)]);
    }
}
