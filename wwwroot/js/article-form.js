(function () {
    "use strict";

    let crossrefMockData = null;
    let lastSuggestedRecord = null;
    let articleId = "";

    async function loadCrossrefMock() {
        if (crossrefMockData) return crossrefMockData;
        const res = await fetch("/data/crossref-mock.json");
        crossrefMockData = await res.json();
        return crossrefMockData;
    }

    function fillFormFromRecord(rec) {
        document.getElementById("art-title").value = rec.title || "";
        document.getElementById("art-authors").value = (rec.authors || []).join(", ");
        document.getElementById("art-year").value = rec.year || 2025;
        document.getElementById("art-doi").value = rec.doi || "";
        document.getElementById("art-journal").value = rec.journal || "";
        document.getElementById("art-abstract").value = rec.abstract || "";
        if (rec.suggestedCategoryId) {
            const catEl = document.getElementById("art-category");
            if ([...catEl.options].some(o => o.value === rec.suggestedCategoryId)) {
                catEl.value = rec.suggestedCategoryId;
            }
        }
    }

    function render(db) {
        const root = document.getElementById("article-form-root");
        articleId = root.getAttribute("data-article-id") || new URLSearchParams(location.search).get("id") || "";

        const user = PajuviaStore.getCurrentUser();
        const fb = document.getElementById("art-form-feedback");
        if (!articleId && user && user.role === "Admin") {
            fb.className = "rounded-2xl border border-amber-700/25 bg-gold/65 p-3.5 text-xs text-ink";
            fb.textContent = "توجه (جدول نقش‌های فاز اول): ثبت مقاله جدید فقط در نقش پژوهشگر مجاز است؛ در نقش مدیر تنها ویرایش یا بازیابی مقالات موجود امکان‌پذیر است.";
            fb.classList.remove("hidden");
        } else if (fb) {
            fb.classList.add("hidden");
        }

        const catSel = document.getElementById("art-category");
        catSel.innerHTML = db.categories.map(c => `<option value="${c.id}">${PajuviaUI.escapeHtml(c.name)}</option>`).join("");

        // Check if draft imported from OpenAlex page
        const pendingOpenAlex = sessionStorage.getItem("pajuvia_pending_import");
        if (!articleId && pendingOpenAlex) {
            try {
                const parsed = JSON.parse(pendingOpenAlex);
                fillFormFromRecord(parsed);
                sessionStorage.removeItem("pajuvia_pending_import");
                PajuviaUI.showToast("اطلاعات انتخاب‌شده از OpenAlex منتقل شد؛ لطفاً بررسی و ذخیره کنید (FR-63).", "info");
            } catch (_) {}
        }

        if (articleId) {
            const art = db.articles.find(a => a.id === articleId);
            if (!art) {
                PajuviaUI.showToast("مقاله موردنظر برای ویرایش یافت نشد.", "error");
                return;
            }
            fillFormFromRecord(art);
            catSel.value = art.categoryId;
            const currentFile = db.articleFiles.find(f => f.id === art.currentFileVersionId);
            if (currentFile?.externalUrl) document.getElementById("art-url").value = currentFile.externalUrl;
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const lookupBtn = document.getElementById("doi-lookup-btn");
        const applyBtn = document.getElementById("crossref-apply-btn");
        const mainForm = document.getElementById("article-main-form");

        document.querySelectorAll("[data-sample-doi]").forEach(btn => {
            btn.addEventListener("click", () => {
                document.getElementById("doi-lookup-input").value = btn.getAttribute("data-sample-doi");
            });
        });

        lookupBtn.addEventListener("click", async () => {
            const doi = document.getElementById("doi-lookup-input").value.trim();
            const simErr = document.getElementById("crossref-simulate-error").checked;
            const previewBox = document.getElementById("crossref-preview-box");
            const errorBox = document.getElementById("crossref-error-box");

            previewBox.classList.add("hidden");
            errorBox.classList.add("hidden");
            lastSuggestedRecord = null;

            if (!doi) {
                errorBox.textContent = "لطفاً یک شناسه DOI وارد کنید.";
                errorBox.classList.remove("hidden");
                return;
            }

            if (simErr) {
                errorBox.textContent = "خطا در ارتباط با Crossref (شبیه‌سازی‌شده): طبق قانون BR-41 و FR-64، فرم ورود دستی همچنان فعال است و می‌توانید اطلاعات را دستی وارد کنید.";
                errorBox.classList.remove("hidden");
                return;
            }

            const mock = await loadCrossrefMock();
            const found = mock.records.find(r => r.doi.toLowerCase() === doi.toLowerCase());
            if (!found) {
                errorBox.textContent = "نتیجه‌ای برای این DOI در پاسخ Crossref یافت نشد. طبق FR-64 می‌توانید مشخصات را به صورت دستی در فرم زیر ثبت کنید.";
                errorBox.classList.remove("hidden");
                return;
            }

            lastSuggestedRecord = found;
            document.getElementById("crossref-preview-body").innerHTML = `
                <p><strong>عنوان پیشنهادی:</strong> ${PajuviaUI.escapeHtml(found.title)}</p>
                <p><strong>نویسندگان:</strong> ${PajuviaUI.escapeHtml(found.authors.join(", "))} (${found.year})</p>
                <p><strong>نشریه:</strong> ${PajuviaUI.escapeHtml(found.journal)}</p>
            `;
            previewBox.classList.remove("hidden");
        });

        applyBtn.addEventListener("click", () => {
            if (!lastSuggestedRecord) return;
            fillFormFromRecord(lastSuggestedRecord);
            PajuviaUI.showToast("فراداده پیشنهادی به فرم منتقل شد. پس از بررسی دکمه ذخیره را بزنید.", "success");
        });

        mainForm.addEventListener("submit", e => {
            e.preventDefault();
            const fb = document.getElementById("art-form-feedback");
            fb.classList.add("hidden");

            const fileInput = document.getElementById("art-file");
            const f = fileInput.files && fileInput.files[0];
            const fileMeta = f ? { fileName: f.name, fileType: f.type || "application/pdf", fileSizeBytes: f.size } : null;

            const payload = {
                id: articleId || null,
                title: document.getElementById("art-title").value,
                authorsText: document.getElementById("art-authors").value,
                year: document.getElementById("art-year").value,
                categoryId: document.getElementById("art-category").value,
                doi: document.getElementById("art-doi").value,
                journal: document.getElementById("art-journal").value,
                abstract: document.getElementById("art-abstract").value,
                externalUrl: document.getElementById("art-url").value,
                sampleText: document.getElementById("art-sample-text").value,
                fileMeta
            };

            let res = PajuviaStore.saveArticle(payload, false);
            if (!res.ok && res.requiresWarningConfirm) {
                if (confirm(`${res.warning}\n\nآیا با وجود شباهت، مایل به ثبت مقاله هستید؟`)) {
                    res = PajuviaStore.saveArticle(payload, true);
                } else {
                    fb.className = "rounded-2xl border border-amber-600/30 bg-gold/60 p-3.5 text-xs text-ink";
                    fb.textContent = res.warning;
                    fb.classList.remove("hidden");
                    return;
                }
            }

            if (!res.ok) {
                fb.className = "rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-800";
                fb.textContent = res.error;
                fb.classList.remove("hidden");
                PajuviaUI.showToast(res.error, "error");
                return;
            }

            PajuviaUI.showToast("مقاله با موفقیت ذخیره شد.", "success");
            setTimeout(() => {
                location.href = `/Articles/Reader/${res.article.id}`;
            }, 500);
        });
    });

    PajuviaUI.bootPage(render);
})();
