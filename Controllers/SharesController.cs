using Microsoft.AspNetCore.Mvc;
using Pajuvia.Models;
using Pajuvia.Services;

namespace Pajuvia.Controllers;

public class SharesController : Controller
{
    public IActionResult Index()
    {
        return View();
    }

    [HttpPost]
    public IActionResult ValidateShare([FromBody] ShareValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true });
    }

    [HttpPost]
    public IActionResult ValidateComment([FromBody] CommentValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true, body = model.Body.Trim() });
    }
}
