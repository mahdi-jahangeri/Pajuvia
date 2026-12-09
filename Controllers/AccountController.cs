using Microsoft.AspNetCore.Mvc;
using Pajuvia.Models;
using Pajuvia.Services;

namespace Pajuvia.Controllers;

public class AccountController : Controller
{
    public IActionResult Auth()
    {
        return View();
    }

    public IActionResult Profile()
    {
        return View("Auth");
    }

    [HttpPost]
    public IActionResult ValidateLogin([FromBody] LoginValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true, normalizedEmail = model.Email.Trim().ToLowerInvariant() });
    }

    [HttpPost]
    public IActionResult ValidateRegister([FromBody] RegisterValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new
        {
            ok = true,
            fullName = model.FullName.Trim(),
            normalizedEmail = model.Email.Trim().ToLowerInvariant(),
            affiliation = string.IsNullOrWhiteSpace(model.Affiliation) ? "پژوهشگر مستقل" : model.Affiliation.Trim()
        });
    }

    [HttpPost]
    public IActionResult ValidateProfile([FromBody] ProfileValidationRequest model)
    {
        if (!ModelState.IsValid) return PajuviaServerValidator.BuildErrorResponse(ModelState);
        return Ok(new { ok = true, fullName = model.FullName.Trim() });
    }
}
