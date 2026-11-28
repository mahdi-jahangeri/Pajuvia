using Microsoft.AspNetCore.Mvc;

namespace Pajuvia.Controllers;

public class AdminController : Controller
{
    public IActionResult Index()
    {
        return View();
    }
}
