(function () {
    "use strict";

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const denied = document.getElementById("admin-denied-box");
        const main = document.getElementById("admin-main-content");

        if (!user || user.role !== "Admin") {
            denied.classList.remove("hidden");
            main.classList.add("hidden");
            return;
        }

        denied.classList.add("hidden");
        main.classList.remove("hidden");

        // 1. Users list
        const usersEl = document.getElementById("admin-users-list");
        usersEl.innerHTML = db.users.map(u => `
            <div class="py-2.5 flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <p class="font-semibold text-ink truncate">${PajuviaUI.escapeHtml(u.fullName)}</p>
                    <p class="text-[11px] text-ink/60">${PajuviaUI.escapeHtml(u.email)} · ${u.role === "Admin" ? "مدیر" : "پژوهشگر"}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-toggle-role="${u.id}" data-curr-role="${u.role}" class="px-2.5 py-1 rounded-full border border-ink/15 bg-paper hover:bg-white cursor-pointer">تغییر نقش</button>
                    <button type="button" data-toggle-active="${u.id}" class="px-2.5 py-1 rounded-full ${u.isActive ? "bg-sage text-ink" : "bg-terracotta text-white"} cursor-pointer">
                        ${u.isActive ? "فعال" : "غیرفعال"}
                    </button>
                </div>
            </div>
        `).join("");

        usersEl.querySelectorAll("[data-toggle-active]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.toggleUserStatus(btn.getAttribute("data-toggle-active"));
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.populateHeaderControls();
                render(PajuviaStore.getState());
                PajuviaUI.showToast("وضعیت حساب کاربر تغییر کرد.", "success");
            });
        });

        usersEl.querySelectorAll("[data-toggle-role]").forEach(btn => {
            btn.addEventListener("click", () => {
                const nextRole = btn.getAttribute("data-curr-role") === "Admin" ? "Researcher" : "Admin";
                const res = PajuviaStore.changeUserRole(btn.getAttribute("data-toggle-role"), nextRole);
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.populateHeaderControls();
                render(PajuviaStore.getState());
                PajuviaUI.showToast("نقش کاربر به‌روزرسانی شد.", "success");
            });
        });

        // 2. Categories list
        const catsEl = document.getElementById("admin-cats-list");
        catsEl.innerHTML = db.categories.map(c => `
            <div class="py-2.5 flex items-center justify-between gap-2">
                <span class="font-medium text-ink">${PajuviaUI.escapeHtml(c.name)}</span>
                <div class="flex items-center gap-2">
                    <button type="button" data-edit-cat="${c.id}" class="underline text-ink/70 hover:text-ink cursor-pointer">ویرایش</button>
                    <button type="button" data-del-cat="${c.id}" class="underline text-red-700 cursor-pointer">حذف</button>
                </div>
            </div>
        `).join("");

        catsEl.querySelectorAll("[data-edit-cat]").forEach(btn => {
            btn.addEventListener("click", () => {
                const cat = db.categories.find(x => x.id === btn.getAttribute("data-edit-cat"));
                const next = prompt("نام جدید دسته‌بندی:", cat?.name || "");
                if (!next) return;
                const res = PajuviaStore.updateCategory(cat.id, { name: next, description: cat.description });
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                render(PajuviaStore.getState());
                PajuviaUI.showToast("دسته‌بندی ویرایش شد.", "success");
            });
        });

        catsEl.querySelectorAll("[data-del-cat]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.deleteCategory(btn.getAttribute("data-del-cat"));
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                render(PajuviaStore.getState());
                PajuviaUI.showToast("دسته‌بندی حذف شد.", "info");
            });
        });

        // 3. Soft-deleted articles (FR-50)
        const delList = document.getElementById("admin-deleted-list");
        const deleted = db.articles.filter(a => a.isDeleted);
        delList.innerHTML = deleted.length === 0
            ? `<p class="text-ink/60">مقاله حذف‌نرم‌شده‌ای وجود ندارد.</p>`
            : deleted.map(a => `
                <div class="rounded-2xl bg-white border border-ink/10 p-3 space-y-2">
                    <p class="font-bold text-ink leading-snug">${PajuviaUI.escapeHtml(a.title)}</p>
                    <p class="text-[11px] text-ink/60">حذف‌شده در: ${PajuviaUI.formatFaDate(a.deletedAt)}</p>
                    <button type="button" data-restore-art="${a.id}" class="w-full py-1.5 rounded-full bg-ink text-cream font-medium cursor-pointer">بازیابی مقاله</button>
                </div>
            `).join("");

        delList.querySelectorAll("[data-restore-art]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.restoreArticle(btn.getAttribute("data-restore-art"));
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                render(PajuviaStore.getState());
                PajuviaUI.showToast("مقاله بازیابی شد؛ اشتراک‌های قبلی غیرفعال باقی ماندند (BR-14).", "success");
            });
        });

        // 4. Reports Filter Select
        const rep2Cat = document.getElementById("rep2-cat");
        const prevCat = rep2Cat.value || "all";
        rep2Cat.innerHTML = `<option value="all">همه دسته‌بندی‌ها</option>` +
            db.categories.map(c => `<option value="${c.id}">${PajuviaUI.escapeHtml(c.name)}</option>`).join("");
        if ([...rep2Cat.options].some(o => o.value === prevCat)) rep2Cat.value = prevCat;

        const reports = PajuviaStore.getAdminReports({
            categoryId: rep2Cat.value,
            fromDate: document.getElementById("rep2-from").value,
            toDate: document.getElementById("rep2-to").value
        });
        if (!reports.ok) return;

        // Report 1
        document.getElementById("rep-user-activity").innerHTML = reports.userActivity.map(r => `
            <tr>
                <td class="p-2.5 font-medium text-ink">${PajuviaUI.escapeHtml(r.fullName)}</td>
                <td class="p-2.5">${r.articlesCount}</td>
                <td class="p-2.5">${r.completedCount}</td>
                <td class="p-2.5 font-bold">${r.notesCountOnly}</td>
            </tr>
        `).join("");

        // Report 2: Horizontal Distribution Bars (inspired by Home Bar Chart)
        const barColors = { Queued: "bg-sky-deep", Reading: "bg-gold", Completed: "bg-sage" };
        document.getElementById("rep-status-bars").innerHTML = reports.statusDistribution.map(item => `
            <div class="space-y-1">
                <div class="flex justify-between text-xs">
                    <span class="font-medium text-ink">${item.label}</span>
                    <span class="text-ink/75">${item.count} مورد (${item.percent}%)</span>
                </div>
                <div class="h-3 rounded-full bg-paper overflow-hidden border border-ink/10">
                    <div class="h-full rounded-full ${barColors[item.status]} transition-all duration-500" style="width: ${item.percent}%"></div>
                </div>
            </div>
        `).join("") + `<p class="text-[11px] text-ink/55 pt-1">مجموع رکوردهای فیلترشده: ${reports.totalReadingRecords}</p>`;

        // Report 3
        document.getElementById("rep-shares").innerHTML = reports.sharesReport.map(s => `
            <tr>
                <td class="p-2.5 font-medium text-ink max-w-[160px] truncate">${PajuviaUI.escapeHtml(s.articleTitle)}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(s.ownerName)}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(s.recipientName)}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(PajuviaUI.PERMISSION_LABELS[s.permissionLevel] || s.permissionLevel)}</td>
                <td class="p-2.5">${s.status === "Active" ? "فعال" : "لغوشده"}</td>
                <td class="p-2.5">${PajuviaUI.formatFaDate(s.status === "Revoked" ? s.revokedAt : s.createdAt)}</td>
            </tr>
        `).join("");

        // Report 4
        document.getElementById("rep4-total-articles").textContent = `مقالات دارای بازخورد: ${reports.commentsReport.articlesWithFeedbackCount}`;
        document.getElementById("rep-comments").innerHTML = reports.commentsReport.rows.map(r => `
            <tr>
                <td class="p-2.5 font-medium text-ink">${PajuviaUI.escapeHtml(r.articleTitle)}</td>
                <td class="p-2.5 font-bold">${r.commentCount}</td>
                <td class="p-2.5">${r.participantCount}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(r.commentAuthors.join("، "))}</td>
            </tr>
        `).join("");
    }

    document.addEventListener("DOMContentLoaded", () => {
        document.getElementById("admin-cat-form").addEventListener("submit", e => {
            e.preventDefault();
            const input = document.getElementById("admin-cat-name");
            const res = PajuviaStore.createCategory({ name: input.value });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            input.value = "";
            PajuviaUI.showToast("دسته‌بندی جدید ثبت شد.", "success");
            render(PajuviaStore.getState());
        });

        ["rep2-cat", "rep2-from", "rep2-to"].forEach(id => {
            document.getElementById(id).addEventListener("change", () => render(PajuviaStore.getState()));
        });
    });

    PajuviaUI.bootPage(render);
})();
