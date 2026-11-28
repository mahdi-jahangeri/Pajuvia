using Microsoft.AspNetCore.Mvc;

namespace Pajuvia.Controllers;

public class ReadingListController : Controller
{
    public IActionResult Index()
    {
        return View();
    }
}
