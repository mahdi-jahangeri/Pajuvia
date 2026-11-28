using Microsoft.AspNetCore.Mvc;

namespace Pajuvia.Controllers;

public class SummariesController : Controller
{
    public IActionResult Index()
    {
        return View();
    }
}
