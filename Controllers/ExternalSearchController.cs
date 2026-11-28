using Microsoft.AspNetCore.Mvc;

namespace Pajuvia.Controllers;

public class ExternalSearchController : Controller
{
    public IActionResult Index()
    {
        return View();
    }
}
