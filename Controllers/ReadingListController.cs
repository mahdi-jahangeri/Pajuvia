using Microsoft.AspNetCore.Mvc;
using Pajuvia.Models;
using Pajuvia.Services;

namespace Pajuvia.Controllers;

public class ReadingListController : Controller
{
    public IActionResult Index()
    {
        return View();
    }

    [HttpPost]
    public IActionResult ValidateStatus([FromBody] ReadingStatusValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true });
    }
}
