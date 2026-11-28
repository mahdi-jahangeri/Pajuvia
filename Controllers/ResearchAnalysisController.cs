using Microsoft.AspNetCore.Mvc;

namespace Pajuvia.Controllers;

public class ResearchAnalysisController : Controller
{
    public IActionResult Index()
    {
        return View();
    }
}
