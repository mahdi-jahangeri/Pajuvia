using Microsoft.AspNetCore.Mvc;
using Pajuvia.Models;
using Pajuvia.Services;

namespace Pajuvia.Controllers;

public class ArticlesController : Controller
{
    public IActionResult Index()
    {
        return View();
    }

    public IActionResult Create()
    {
        ViewBag.ArticleId = null;
        return View("Form");
    }

    public IActionResult Edit(string? id)
    {
        ViewBag.ArticleId = id;
        return View("Form");
    }

    public IActionResult Reader(string? id)
    {
        ViewBag.ArticleId = id;
        return View();
    }

    [HttpPost]
    public async Task<IActionResult> ValidateSave([FromForm] ArticleValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);

        if (model.ArticleFile != null)
        {
            var fileCheck = await PajuviaServerValidator.ValidateUploadedFileAsync(model.ArticleFile);
            if (!fileCheck.Ok)
                return BadRequest(new { ok = false, error = fileCheck.Error, errors = new[] { fileCheck.Error } });
        }

        return Ok(new
        {
            ok = true,
            canonicalDoi = PajuviaServerValidator.CanonicalizeDoi(model.Doi),
            externalUrl = PajuviaServerValidator.ValidateExternalUrl(model.ExternalUrl).SanitizedUrl
        });
    }

    [HttpPost]
    public IActionResult ValidateAnnotation([FromBody] TextAnnotationValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true });
    }

    [HttpPost]
    public IActionResult ValidateBookmark([FromBody] BookmarkValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true });
    }
}
