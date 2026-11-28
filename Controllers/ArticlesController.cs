using Microsoft.AspNetCore.Mvc;

namespace Pajuvia.Controllers;

public class ArticlesController : Controller
{
    public IActionResult Index()
    {
        return View();
    }

    public IActionResult Create()
    {
        ViewBag.ArticleId = null;
        return View("Form");
    }

    public IActionResult Edit(string? id)
    {
        ViewBag.ArticleId = id;
        return View("Form");
    }

    public IActionResult Reader(string? id)
    {
        ViewBag.ArticleId = id;
        return View();
    }
}
