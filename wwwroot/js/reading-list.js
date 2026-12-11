(function () {
    "use strict";

    let activeFilter = "all";

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const addSel = document.getElementById("rl-add-select");
        const cardsEl = document.getElementById("rl-cards");

        const activeArticles = db.articles.filter(a => !a.isDeleted);
        addSel.innerHTML = activeArticles.map(a => `<option value="${a.id}">${PajuviaUI.escapeHtml(a.title)}</option>`).join("");

        document.querySelectorAll("[data-rl-filter]").forEach(btn => {
            const val = btn.getAttribute("data-rl-filter");
            const active = val === activeFilter;
            btn.classList.toggle("ring-2", active);
            btn.classList.toggle("ring-ink", active);
        });

        if (!user) {
            cardsEl.innerHTML = `<div class="md:col-span-2 lg:col-span-3 bg-white rounded-3xl border border-ink/10 p-8 text-center text-sm text-ink/70">برای مدیریت فهرست مطالعه شخصی، از منوی بالا یک پژوهشگر را انتخاب کنید یا وارد شوید.</div>`;
            return;
        }

        const activeMap = new Map(activeArticles.map(a => [a.id, a]));
        const records = db.userArticles.filter(ua =>
            ua.userId === user.id &&
            activeMap.has(ua.articleId) &&
            (activeFilter === "all" || ua.readingStatus === activeFilter)
        );

        if (records.length === 0) {
            cardsEl.innerHTML = `<div class="md:col-span-2 lg:col-span-3 paper-card rounded-3xl p-8 text-center text-sm text-ink/65">موردی در این وضعیت مطالعه ثبت نشده است.</div>`;
            return;
        }

        cardsEl.innerHTML = records.map(ua => {
            const art = activeMap.get(ua.articleId);
            const st = PajuviaUI.STATUS_META[ua.readingStatus];
            return `
                <article class="paper-card rounded-3xl p-5 flex flex-col justify-between gap-4">
                    <div class="space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${st.badgeClass}">${st.label}</span>
                            <span class="text-[11px] text-ink/55">به‌روزرسانی: ${PajuviaUI.formatFaDate(ua.updatedAt)}</span>
                        </div>
                        <h2 class="text-base font-bold text-ink leading-snug">${PajuviaUI.escapeHtml(art.title)}</h2>
                        <p class="text-xs text-ink/65">${PajuviaUI.escapeHtml((art.authors || []).join("، "))} · ${art.year}</p>
                        <p class="text-xs bg-white/80 rounded-xl border border-ink/10 px-3 py-2 text-ink/80">
                            موقعیت ثبت‌شده: صفحه ${ua.lastPageNumber} · ${PajuviaUI.escapeHtml(ua.lastSectionHeading)}
                        </p>
                    </div>

                    <div class="space-y-2.5 pt-3 border-t border-ink/10">
                        <label class="block text-[11px] text-ink/65">تغییر وضعیت مطالعه:</label>
                        <select data-change-status="${art.id}" class="w-full rounded-full border border-ink/15 bg-white px-3 py-1.5 text-xs">
                            <option value="Queued" ${ua.readingStatus === "Queued" ? "selected" : ""}>در صف مطالعه</option>
                            <option value="Reading" ${ua.readingStatus === "Reading" ? "selected" : ""}>در حال مطالعه</option>
                            <option value="Completed" ${ua.readingStatus === "Completed" ? "selected" : ""}>تمام‌شده</option>
                        </select>
                        <div class="flex items-center justify-between pt-1">
                            <a href="/Articles/Reader/${art.id}" class="px-3.5 py-1.5 rounded-full bg-ink text-cream text-xs font-medium">باز کردن محیط مطالعه</a>
                            <button type="button" data-remove-rl="${art.id}" class="text-xs text-red-700 hover:underline cursor-pointer">حذف از فهرست</button>
                        </div>
                    </div>
                </article>
            `;
        }).join("");

        cardsEl.querySelectorAll("[data-change-status]").forEach(sel => {
            sel.addEventListener("change", async () => {
                const artId = sel.getAttribute("data-change-status");
                const srv = await PajuviaUI.validateOnServer("/ReadingList/ValidateStatus", {
                    articleId: artId,
                    readingStatus: sel.value
                });
                if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
                const res = PajuviaStore.updateReadingStatus(artId, sel.value);
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.showToast("وضعیت مطالعه شخصی به‌روزرسانی شد.", "success");
                render(PajuviaStore.getState());
            });
        });

        cardsEl.querySelectorAll("[data-remove-rl]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.removeFromReadingList(btn.getAttribute("data-remove-rl"));
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.showToast("مقاله از فهرست مطالعه شخصی حذف شد.", "info");
                render(PajuviaStore.getState());
            });
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        document.querySelectorAll("[data-rl-filter]").forEach(btn => {
            btn.addEventListener("click", () => {
                activeFilter = btn.getAttribute("data-rl-filter");
                render(PajuviaStore.getState());
            });
        });

        document.getElementById("rl-add-btn").addEventListener("click", async () => {
            const artId = document.getElementById("rl-add-select").value;
            const srv = await PajuviaUI.validateOnServer("/ReadingList/ValidateStatus", {
                articleId: artId,
                readingStatus: "Queued"
            });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.addToReadingList(artId, "Queued");
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            PajuviaUI.showToast("مقاله با وضعیت «در صف مطالعه» افزوده شد.", "success");
            render(PajuviaStore.getState());
        });
    });

    PajuviaUI.bootPage(render);
})();
