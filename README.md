# Pajuvia | پژوویا — فاز دوم پروژه درس طراحی وب (Frontend)

سامانه مدیریت، مطالعه، خلاصه‌نویسی، حاشیه‌نویسی متصل به متن و ارزیابی انتقادی مقالات علمی — پیاده‌سازی رابط کاربری مطابق سند فاز اول.

- **دانشجو:** محمد مهدی جهانگیری (`4011403202`)
- **فناوری‌های رابط کاربری (مطابق سند فاز اول):** ASP.NET Core MVC (.NET 9)، Razor Views (`.cshtml`)، HTML5، CSS3، Tailwind CSS v4، Vanilla JavaScript، Mock JSON
- **نکته معماری:** بدون استفاده از React، Angular، SPA مستقل، یا کتابخانه‌های بیرون از معماری فاز اول.

## ساختار پوشه‌ها
- `Models/` — مدل خطا (`ErrorViewModel.cs`) و ۱۶ مدل درخواست اعتبارسنجی سمت سرور (`ValidationModels.cs` با `DataAnnotations` و `IValidatableObject`)
- `Services/` — سرویس اعتبارسنجی سرور (`PajuviaServerValidator.cs` شامل کنترل `ModelState`، یکنواخت‌سازی DOI، پروتکل `http/https` و بررسی باینری Magic Bytes فایل‌ها)
- `Controllers/` — کنترلرهای MVC برای ۱۱ بخش اصلی سامانه (`Home`, `Account`, `Articles`, `ExternalSearch`, `ReadingList`, `Summaries`, `Shares`, `ResearchAnalysis`, `Admin`) همراه با متدهای `[HttpPost]` اعتبارسنجی سرور و محافظ `AutoValidateAntiforgeryToken`
- `Views/` — صفحات Razor (`.cshtml`) و لایه‌اوت مشترک `Views/Shared/_Layout.cshtml` (دارای متا-تگ `csrf-token` و سوییچر حالت شب/روز)
- `Styles/app.css` — فایل ورودی Tailwind CSS v4، توکن‌های طراحی کاغذی و استایل‌های حالت شب (`html.dark`)
- `wwwroot/css/site.css` — استایل خروجی کامپایل‌شده
- `wwwroot/data/` — قالب نهایی و قفل‌شده JSON:
  - `schema.json` (JSON Schema رسمی برای ۱۹ موجودیت)
  - `pajuvia-db.json` (داده‌های نمونه فارسی و انگلیسی)
  - `crossref-mock.json` و `openalex-mock.json` (داده‌های نمونه شبیه‌سازی APIهای خارجی)
- `wwwroot/js/` — ماژول‌های جاوااسکریپت سمت کاربر (`store.js` شامل قوانین `BR-01` تا `BR-52`، `ui.js` و ماژول‌های هر صفحه متصل به `PajuviaUI.validateOnServer`)
- `docs/Phase2_Report.html` و `Phase2_4011403202_MohammadMahdiJahangiri.pdf` — مستند ارتباط صفحات، نیازمندی‌ها، ساختار JSON و لینک مخزن Git

## راهنمای اجرا و مشاهده صفحات
1. اجرای برنامه:
   ```bash
   dotnet run
   ```
   سپس مرورگر را روی `http://localhost:5004` باز کنید (پورت پیش‌فرض تعریف‌شده در `Properties/launchSettings.json`).
2. در صورت ویرایش فایل `Styles/app.css`، بازسازی استایل Tailwind:
   ```bash
   npm run build:css
   ```
3. آدرس صفحات اصلی پس از اجرا:
   - `/` — صفحه اصلی و داشبورد پژوهشگر (شامل اعلان‌های داخلی `FR-55`)
   - `/Account/Auth` — ثبت‌نام، ورود، خروج و پروفایل
   - `/Articles` — کتابخانه مقالات، جست‌وجو، فیلتر و برچسب‌ها
   - `/Articles/Create` و `/Articles/Edit/{id}` — ثبت/ویرایش مقاله و استعلام Crossref DOI
   - `/ExternalSearch` — جست‌وجوی آثار علمی در OpenAlex
   - `/Articles/Reader/{id}` — مطالعه مقاله و ابزارهای هایلایت، زیرخط و یادداشت متصل به متن (`FR-56..60`)
   - `/ReadingList` — فهرست مطالعه و وضعیت مطالعه مستقل هر کاربر
   - `/Summaries` — خلاصه‌ها، یادداشت‌ها، پیوست‌ها و خروجی JSON
   - `/Shares` — اشتراک مقاله و محتوای انتخابی خصوصی + نظرات
   - `/ResearchAnalysis` — ارزیابی انتقادی، شواهد و پروژه‌های مقایسه چند مقاله
   - `/Admin` — مدیریت کاربران (محافظ آخرین مدیر)، ادغام دسته‌بندی‌ها، بازیابی مقالات حذف‌نرم‌شده، نظارت ممیزی‌شده محتوا (`FR-73` / `BR-52`) و ۶ گزارش مدیریتی (`RPT-01..06`) همراه با خروجی CSV ایمن و JSON

## تست سریع نقش‌ها
در صفحه `/Account/Auth` یا نوار بالای صفحه می‌توانید بین کاربران نمونه (**پژوهشگر ۱**، **دکتر سارا احمدی**، **علی رضایی** و **مدیر سامانه پژوویا**) جابه‌جا شوید، حالت **شب/روز** را تغییر دهید یا با دکمه **«بازنشانی JSON»** داده‌های اولیه را بازیابی کنید.
