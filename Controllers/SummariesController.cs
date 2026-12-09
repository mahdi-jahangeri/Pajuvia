using Microsoft.AspNetCore.Mvc;
using Pajuvia.Models;
using Pajuvia.Services;

namespace Pajuvia.Controllers;

public class SummariesController : Controller
{
    public IActionResult Index()
    {
        return View();
    }

    [HttpPost]
    public async Task<IActionResult> ValidateSummary([FromForm] SummaryValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);

        if (model.AttachmentFile != null)
        {
            var fileCheck = await PajuviaServerValidator.ValidateUploadedFileAsync(model.AttachmentFile);
            if (!fileCheck.Ok)
                return BadRequest(new { ok = false, error = fileCheck.Error, errors = new[] { fileCheck.Error } });
        }

        return Ok(new { ok = true, title = model.Title.Trim() });
    }

    [HttpPost]
    public IActionResult ValidateNote([FromBody] NoteValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true, title = model.Title.Trim() });
    }
}
