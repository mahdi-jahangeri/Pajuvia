# Pajuvia | سامانه پژوهش و مدیریت مقالات علمی پژوویا

سامانه وب مدیریت کتابخانه مقالات، مطالعه و حاشیه‌نویسی متصل به متن، خلاصه‌نویسی، اشتراک‌گذاری کنترل‌شده، ارزیابی انتقادی و گزارش‌گیری مدیریتی.

- **دانشجو:** محمد مهدی جهانگیری (`4011403202`)
- **فناوری‌ها:** ASP.NET Core MVC (.NET 9)، Razor Views (`.cshtml`)، HTML5، CSS3، Tailwind CSS v4، Vanilla JavaScript، JSON

## ساختار پوشه‌ها
- `Models/`: مدل خطا (`ErrorViewModel.cs`) و مدل‌های درخواست اعتبارسنجی سمت سرور (`ValidationModels.cs` با `DataAnnotations` و `IValidatableObject`)
- `Services/`: سرویس اعتبارسنجی سرور (`PajuviaServerValidator.cs` شامل کنترل `ModelState`، یکنواخت‌سازی DOI، بررسی پروتکل `http/https` و بررسی باینری فایل‌ها)
- `Controllers/`: کنترلرهای MVC بخش‌های سامانه (`Home`, `Account`, `Articles`, `ExternalSearch`, `ReadingList`, `Summaries`, `Shares`, `ResearchAnalysis`, `Admin`) به‌همراه اکشن‌های `[HttpPost]` و محافظ `AutoValidateAntiforgeryToken`
- `Views/`: صفحات Razor (`.cshtml`) و لایه‌اوت مشترک `Views/Shared/_Layout.cshtml`
- `Styles/app.css`: فایل منبع استایل Tailwind CSS v4 و توکن‌های تم روشن و تیره (`html.dark`)
- `wwwroot/css/site.css`: فایل استایل کامپایل‌شده
- `wwwroot/data/`:
  - `schema.json`: تعریف ساختار داده‌های سامانه
  - `pajuvia-db.json`: داده‌های نمونه فارسی و انگلیسی
  - `crossref-mock.json` و `openalex-mock.json`: داده‌های نمونه استعلام DOI و جست‌وجوی آثار علمی
- `wwwroot/js/`: اسکریپت‌های سمت کاربر (`store.js`، `ui.js` و اسکریپت اختصاصی صفحات)
- `docs/Phase2_Report.html` و `Phase2_4011403202_MohammadMahdiJahangiri.pdf`: مستند معرفی صفحات، ساختار داده‌ها و راهنمای مخزن

## راهنمای اجرا
1. اجرای برنامه از ریشه پروژه:
   ```bash
   dotnet run
   ```
   سپس مرورگر را روی `http://localhost:5004` باز کنید.
2. در صورت تغییر `Styles/app.css`، بازسازی استایل‌ها:
   ```bash
   npm run build:css
   ```
3. بخش‌های اصلی سامانه:
   - `/`: داشبورد پژوهشگر و اعلان‌ها
   - `/Account/Auth` و `/Account/Profile`: ورود، ثبت‌نام، خروج و پروفایل
   - `/Articles`: کتابخانه مقالات، جست‌وجو، فیلتر و برچسب‌های شخصی
   - `/Articles/Create` و `/Articles/Edit/{id}`: ثبت و ویرایش مقاله و استعلام DOI
   - `/ExternalSearch`: جست‌وجوی آثار علمی در OpenAlex
   - `/Articles/Reader/{id}`: مطالعه متن مقاله، هایلایت، زیرخط و یادداشت متصل به متن
   - `/ReadingList`: فهرست مطالعه شخصی و وضعیت خواندن
   - `/Summaries`: خلاصه‌ها، یادداشت‌ها، پیوست‌ها و خروجی JSON
   - `/Shares`: اشتراک‌گذاری انتخابی محتوای خصوصی و ثبت نظرات
   - `/ResearchAnalysis`: ارزیابی انتقادی مقالات، ثبت شواهد و پروژه مقایسه چند مقاله
   - `/Admin`: مدیریت کاربران، دسته‌بندی‌ها، بازیابی مقالات حذف‌شده، بازبینی نظارتی و گزارش‌های مدیریتی با خروجی CSV و JSON

## حساب‌های نمونه
در نوار بالای صفحه و در `/Account/Auth` می‌توانید بین حساب‌های نمونه (**پژوهشگر ۱**، **دکتر سارا احمدی**، **علی رضایی** و **مدیر سامانه پژوویا**) جابه‌جا شوید، تم روشن/تیره را تغییر دهید یا با دکمه **«بازنشانی JSON»** داده‌های اولیه را برگردانید.
