(function () {
    "use strict";

    let oaData = null;

    async function loadOpenAlex() {
        if (oaData) return oaData;
        const res = await fetch("/data/openalex-mock.json");
        oaData = await res.json();
        return oaData;
    }

    function renderResults(items) {
        const container = document.getElementById("oa-results");
        if (!items.length) {
            container.innerHTML = `<div class="md:col-span-2 py-8 text-center text-sm text-ink/65">نتیجه‌ای یافت نشد. طبق FR-64 می‌توانید از <a href="/Articles/Create" class="underline font-medium text-ink">فرم ثبت دستی مقاله</a> استفاده کنید.</div>`;
            return;
        }

        container.innerHTML = items.map((item, idx) => `
            <article class="paper-card rounded-3xl p-5 flex flex-col justify-between gap-4">
                <div class="space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink/60">
                        <span>${PajuviaUI.escapeHtml(item.journal)} · ${item.year}</span>
                        <span class="font-mono" dir="ltr">${PajuviaUI.escapeHtml(item.doi)}</span>
                    </div>
                    <h2 class="text-base font-bold text-ink leading-snug">${PajuviaUI.escapeHtml(item.title)}</h2>
                    <p class="text-xs text-ink/70">${PajuviaUI.escapeHtml(item.authors.join("، "))}</p>
                    <p class="text-[11px] text-ink/60">مؤسسات: ${PajuviaUI.escapeHtml(item.institutions.join("، "))}</p>
                    <p class="text-xs text-ink/80 leading-relaxed bg-white/75 rounded-2xl border border-ink/10 p-3">${PajuviaUI.escapeHtml(item.abstract)}</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${item.concepts.map(c => `<span class="px-2.5 py-0.5 rounded-full bg-white border border-ink/10 text-[11px]">${PajuviaUI.escapeHtml(c)}</span>`).join("")}
                    </div>
                </div>
                <div class="pt-3 border-t border-ink/10 flex items-center justify-between">
                    <span class="text-[11px] text-ink/55">نیازمند بررسی و تأیید پیش از ثبت (FR-63)</span>
                    <button type="button" data-import-idx="${idx}" class="px-4 py-2 rounded-full bg-ink text-cream text-xs font-medium hover:opacity-90 cursor-pointer">
                        انتخاب و بررسی برای ثبت
                    </button>
                </div>
            </article>
        `).join("");

        container.querySelectorAll("[data-import-idx]").forEach(btn => {
            btn.addEventListener("click", () => {
                const rec = items[Number(btn.getAttribute("data-import-idx"))];
                sessionStorage.setItem("pajuvia_pending_import", JSON.stringify(rec));
                location.href = "/Articles/Create";
            });
        });
    }

    async function runSearch() {
        const user = PajuviaStore.getCurrentUser();
        const fb = document.getElementById("oa-feedback");
        if (user && user.role === "Admin") {
            document.getElementById("oa-results").innerHTML = "";
            fb.className = "rounded-2xl border border-amber-700/25 bg-gold/65 p-4 text-xs sm:text-sm text-ink";
            fb.textContent = "طبق ماتریس دسترسی فاز اول، جست‌وجو و ثبت مقاله از OpenAlex مخصوص نقش پژوهشگر است (در صورت فعالیت به‌عنوان پژوهشگر با حساب پژوهشگر وارد شوید).";
            fb.classList.remove("hidden");
            return;
        }
        const q = document.getElementById("oa-query").value.trim().toLowerCase();
        const simErr = document.getElementById("oa-simulate-error").checked;
        fb.classList.add("hidden");

        if (simErr) {
            document.getElementById("oa-results").innerHTML = "";
            fb.className = "rounded-2xl border border-amber-700/25 bg-gold/65 p-4 text-xs sm:text-sm text-ink";
            fb.innerHTML = `خطا یا زمان‌بر شدن پاسخ OpenAlex (NFR-06 / BR-41): ورود دستی مقاله همچنان بدون توقف در دسترس است ← <a href="/Articles/Create" class="underline font-bold">ثبت دستی مقاله</a>`;
            fb.classList.remove("hidden");
            return;
        }

        const data = await loadOpenAlex();
        const matched = !q
            ? data.results
            : data.results.filter(r => [r.title, r.journal, r.doi, ...r.authors, ...r.institutions, ...r.concepts, r.abstract].join(" ").toLowerCase().includes(q));
        renderResults(matched);
    }

    document.addEventListener("DOMContentLoaded", () => {
        document.getElementById("oa-search-form").addEventListener("submit", e => {
            e.preventDefault();
            runSearch();
        });
    });

    PajuviaUI.bootPage(() => runSearch());
})();
