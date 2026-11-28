using Microsoft.AspNetCore.Mvc;

namespace Pajuvia.Controllers;

public class SharesController : Controller
{
    public IActionResult Index()
    {
        return View();
    }
}
