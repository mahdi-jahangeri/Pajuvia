(function () {
    "use strict";

    let selectedArticleId = null;

    function populateFilters(db) {
        const user = PajuviaStore.getCurrentUser();
        const catSel = document.getElementById("lib-cat-filter");
        const tagSel = document.getElementById("lib-tag-filter");
        const currentCat = catSel.value;
        const currentTag = tagSel.value;

        catSel.innerHTML = `<option value="all">همه دسته‌بندی‌ها</option>` +
            db.categories.map(c => `<option value="${c.id}">${PajuviaUI.escapeHtml(c.name)}</option>`).join("");
        if ([...catSel.options].some(o => o.value === currentCat)) catSel.value = currentCat;

        const myTags = user ? db.tags.filter(t => t.ownerUserId === user.id) : [];
        tagSel.innerHTML = `<option value="all">همه برچسب‌ها</option>` +
            myTags.map(t => `<option value="${t.id}">${PajuviaUI.escapeHtml(t.name)}</option>`).join("");
        if ([...tagSel.options].some(o => o.value === currentTag)) tagSel.value = currentTag;
    }

    function getFilteredArticles(db) {
        const user = PajuviaStore.getCurrentUser();
        const query = document.getElementById("lib-search").value.trim().toLowerCase();
        const catId = document.getElementById("lib-cat-filter").value;
        const statusFilter = document.getElementById("lib-status-filter").value;
        const tagId = document.getElementById("lib-tag-filter").value;

        // BR-12: Exclude soft-deleted articles
        return db.articles.filter(art => {
            if (art.isDeleted) return false;

            if (query) {
                const hay = [
                    art.title,
                    (art.authors || []).join(" "),
                    art.doi || "",
                    art.journal || "",
                    art.abstract || "",
                    String(art.year)
                ].join(" ").toLowerCase();
                if (!hay.includes(query)) return false;
            }

            if (catId !== "all" && art.categoryId !== catId) return false;

            if (statusFilter !== "all") {
                const ua = user ? PajuviaStore.getUserReadingRecord(art.id, user.id) : null;
                if (statusFilter === "NotAdded" && ua) return false;
                if (statusFilter !== "NotAdded" && (!ua || ua.readingStatus !== statusFilter)) return false;
            }

            if (tagId !== "all") {
                const hasTag = db.articleTags.some(at =>
                    at.articleId === art.id &&
                    at.tagId === tagId &&
                    (!user || at.assignedByUserId === user.id)
                );
                if (!hasTag) return false;
            }

            return true;
        });
    }

    function renderPreview(db, articleId) {
        const previewEl = document.getElementById("lib-preview");
        const art = db.articles.find(a => a.id === articleId && !a.isDeleted);
        if (!art) {
            previewEl.innerHTML = `<p class="text-sm text-ink/55 text-center my-auto">مقاله‌ای انتخاب نشده است.</p>`;
            return;
        }

        const user = PajuviaStore.getCurrentUser();
        const cat = db.categories.find(c => c.id === art.categoryId);
        const creator = db.users.find(u => u.id === art.createdByUserId);
        const ua = user ? PajuviaStore.getUserReadingRecord(art.id, user.id) : null;
        const statusMeta = ua ? PajuviaUI.STATUS_META[ua.readingStatus] : null;
        const canEditOrDelete = user && (art.createdByUserId === user.id || user.role === "Admin");
        const extUrlCheck = art.externalUrl ? PajuviaStore.validateExternalUrl(art.externalUrl) : { ok: false };
        const safeExtUrl = extUrlCheck.ok && extUrlCheck.value ? extUrlCheck.value : null;

        // BR-39: Only researcher's own tags
        const myTagLinks = user
            ? db.articleTags.filter(at => at.articleId === art.id && at.assignedByUserId === user.id)
            : [];
        const myTagsHtml = myTagLinks.map(at => {
            const t = db.tags.find(tg => tg.id === at.tagId);
            if (!t) return "";
            return `
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-white border border-ink/15">
                    <span>#${PajuviaUI.escapeHtml(t.name)}</span>
                    <button type="button" data-remove-tag="${t.id}" class="text-ink/50 hover:text-red-600 cursor-pointer" title="حذف برچسب">×</button>
                </span>
            `;
        }).join("");

        previewEl.innerHTML = `
            <div class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="px-3 py-1 rounded-full text-xs font-medium bg-white border border-ink/15">${PajuviaUI.escapeHtml(cat ? cat.name : "بدون دسته‌بندی")}</span>
                    ${statusMeta
                        ? `<span class="px-3 py-1 rounded-full text-xs font-medium border ${statusMeta.badgeClass}">${statusMeta.label}</span>`
                        : `<span class="px-3 py-1 rounded-full text-xs bg-paper border border-ink/10 text-ink/60">خارج از فهرست مطالعه</span>`}
                </div>

                <div>
                    <h2 class="text-lg sm:text-xl font-bold text-ink leading-snug">${PajuviaUI.escapeHtml(art.title)}</h2>
                    <p class="text-xs text-ink/70 mt-1.5">
                        ${PajuviaUI.escapeHtml((art.authors || []).join("، "))} · <span>${art.year}</span> · <span>${PajuviaUI.escapeHtml(art.journal)}</span>
                    </p>
                    <p class="text-xs font-mono text-ink/65 mt-1" dir="ltr">DOI: ${PajuviaUI.escapeHtml(art.doi || "ندارد (ثبت دستی)")}</p>
                </div>

                <p class="text-xs sm:text-sm text-ink/80 leading-relaxed bg-white/80 rounded-2xl border border-ink/10 p-4">
                    ${PajuviaUI.escapeHtml(art.abstract)}
                </p>

                <!-- Tags (FR-52 / BR-39) -->
                <div class="space-y-2 pt-1">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-semibold text-ink/75">برچسب‌های شخصی شما (BR-24 / BR-39)</span>
                        <span class="text-[11px] text-ink/55">ثبت‌کننده: ${PajuviaUI.escapeHtml(creator ? creator.fullName : "نامشخص")}</span>
                    </div>
                    <div class="flex flex-wrap gap-1.5">${myTagsHtml || `<span class="text-xs text-ink/50">برچسبی ثبت نشده است</span>`}</div>
                    ${user ? `
                        <form id="preview-tag-form" class="flex gap-2 pt-1">
                            <input id="preview-tag-input" type="text" placeholder="افزودن برچسب جدید..." class="flex-1 rounded-full border border-ink/15 bg-white px-3.5 py-1.5 text-xs focus:outline-none focus:border-ink" />
                            <button type="submit" class="px-3.5 py-1.5 rounded-full bg-ink text-cream text-xs cursor-pointer">افزودن</button>
                        </form>
                    ` : ""}
                </div>
            </div>

            <div class="pt-5 mt-5 border-t border-ink/10 flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap gap-2">
                    <a href="/Articles/Reader/${art.id}" class="px-4 py-2 rounded-full bg-ink text-cream text-xs font-medium hover:opacity-90">مطالعه و حاشیه‌نویسی</a>
                    ${safeExtUrl ? `<a href="${PajuviaUI.escapeHtml(safeExtUrl)}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-2 rounded-full bg-sky/75 border border-ink/15 text-ink text-xs font-medium hover:opacity-90">پیوند منبع خارجی</a>` : ""}
                    ${!ua && user ? `<button id="preview-add-reading" type="button" class="px-4 py-2 rounded-full bg-gold border border-amber-700/20 text-ink text-xs font-semibold hover:brightness-95 cursor-pointer">+ افزودن به فهرست مطالعه</button>` : ""}
                </div>
                ${canEditOrDelete ? `
                    <div class="flex items-center gap-2">
                        <a href="/Articles/Edit/${art.id}" class="px-3.5 py-1.5 rounded-full bg-white border border-ink/15 text-xs hover:bg-paper">ویرایش</a>
                        <button id="preview-soft-delete" type="button" class="px-3.5 py-1.5 rounded-full bg-terracotta/15 border border-terracotta/40 text-red-900 text-xs hover:bg-terracotta hover:text-white transition-colors cursor-pointer">حذف نرم</button>
                    </div>
                ` : ""}
            </div>
        `;

        const tagForm = document.getElementById("preview-tag-form");
        if (tagForm) {
            tagForm.addEventListener("submit", e => {
                e.preventDefault();
                const input = document.getElementById("preview-tag-input");
                const res = PajuviaStore.addTagToArticle(art.id, input.value);
                if (!res.ok) {
                    PajuviaUI.showToast(res.error, "error");
                    return;
                }
                PajuviaUI.showToast("برچسب شخصی افزوده شد.", "success");
                renderAll(PajuviaStore.getState());
            });
        }

        previewEl.querySelectorAll("[data-remove-tag]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.removeTagFromArticle(art.id, btn.getAttribute("data-remove-tag"));
                if (!res.ok) {
                    PajuviaUI.showToast(res.error, "error");
                    return;
                }
                PajuviaUI.showToast("برچسب حذف شد.", "info");
                renderAll(PajuviaStore.getState());
            });
        });

        const addReadingBtn = document.getElementById("preview-add-reading");
        if (addReadingBtn) {
            addReadingBtn.addEventListener("click", () => {
                const res = PajuviaStore.addToReadingList(art.id, "Queued");
                if (!res.ok) {
                    PajuviaUI.showToast(res.error, "error");
                    return;
                }
                PajuviaUI.showToast("مقاله به فهرست مطالعه شخصی اضافه شد.", "success");
                renderAll(PajuviaStore.getState());
            });
        }

        const delBtn = document.getElementById("preview-soft-delete");
        if (delBtn) {
            delBtn.addEventListener("click", () => {
                if (!confirm("آیا از حذف نرم این مقاله مطمئن هستید؟ (مدیر سامانه امکان بازیابی دارد و اشتراک‌های فعال لغو می‌شوند)")) return;
                const res = PajuviaStore.softDeleteArticle(art.id);
                if (!res.ok) {
                    PajuviaUI.showToast(res.error, "error");
                    return;
                }
                PajuviaUI.showToast("مقاله به‌صورت نرم حذف شد و از جست‌وجو خارج گردید.", "warning");
                selectedArticleId = null;
                renderAll(PajuviaStore.getState());
            });
        }
    }

    function renderAll(db) {
        populateFilters(db);
        const list = getFilteredArticles(db);
        document.getElementById("lib-count").textContent = list.length;
        const listEl = document.getElementById("lib-list");

        if (list.length === 0) {
            listEl.innerHTML = `<div class="p-8 text-center text-sm text-ink/60">مقاله‌ای با این فیلتر یافت نشد.</div>`;
            renderPreview(db, null);
            return;
        }

        if (!selectedArticleId || !list.some(a => a.id === selectedArticleId)) {
            selectedArticleId = list[0].id;
        }

        const user = PajuviaStore.getCurrentUser();
        listEl.innerHTML = list.map((art, idx) => {
            const isSelected = art.id === selectedArticleId;
            const cat = db.categories.find(c => c.id === art.categoryId);
            const ua = user ? PajuviaStore.getUserReadingRecord(art.id, user.id) : null;
            const st = ua ? PajuviaUI.STATUS_META[ua.readingStatus] : null;
            const num = String(idx + 1).padStart(3, "0");

            return `
                <button type="button" data-art-row="${art.id}" class="w-full text-right px-5 py-4 transition-colors flex items-start justify-between gap-4 cursor-pointer ${isSelected ? "bg-paper" : "hover:bg-paper/50"}">
                    <div class="min-w-0 space-y-1">
                        <div class="flex flex-wrap items-center gap-2 text-[11px] text-ink/60">
                            <span>${PajuviaUI.escapeHtml(cat ? cat.name : "")}</span>
                            <span>·</span>
                            <span>${art.year}</span>
                            ${st ? `<span class="px-2 py-0.5 rounded-full border ${st.badgeClass}">${st.label}</span>` : ""}
                        </div>
                        <h3 class="text-sm font-semibold text-ink leading-snug">${PajuviaUI.escapeHtml(art.title)}</h3>
                        <p class="text-xs text-ink/65 truncate">${PajuviaUI.escapeHtml((art.authors || []).join("، "))}</p>
                    </div>
                    <span class="text-xs font-mono text-ink/45 shrink-0 pt-1">${num}</span>
                </button>
            `;
        }).join("");

        listEl.querySelectorAll("[data-art-row]").forEach(row => {
            row.addEventListener("click", () => {
                selectedArticleId = row.getAttribute("data-art-row");
                renderAll(PajuviaStore.getState());
            });
        });

        renderPreview(db, selectedArticleId);
    }

    document.addEventListener("DOMContentLoaded", () => {
        ["lib-search", "lib-cat-filter", "lib-status-filter", "lib-tag-filter"].forEach(id => {
            const el = document.getElementById(id);
            el.addEventListener("input", () => renderAll(PajuviaStore.getState()));
            el.addEventListener("change", () => renderAll(PajuviaStore.getState()));
        });
    });

    PajuviaUI.bootPage(renderAll);
})();
