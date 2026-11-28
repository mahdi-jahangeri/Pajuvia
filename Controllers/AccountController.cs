using Microsoft.AspNetCore.Mvc;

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
}
