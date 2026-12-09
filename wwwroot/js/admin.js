(function () {
    "use strict";

    let pendingDeleteCatId = null;
    let currentInspected = null;

    function populateOversightItems(db) {
        const typeSel = document.getElementById("ovs-type");
        const itemSel = document.getElementById("ovs-item");
        if (!typeSel || !itemSel) return;

        const t = typeSel.value;
        const userMap = new Map(db.users.map(u => [u.id, u.fullName]));
        let options = [];

        if (t === "Summary") {
            options = db.summaries.map(s => ({
                id: s.id,
                label: `[${userMap.get(s.authorUserId) || s.authorUserId}] ${s.title}`
            }));
        } else if (t === "Note") {
            options = db.notes.map(n => ({
                id: n.id,
                label: `[${userMap.get(n.authorUserId) || n.authorUserId}] ${n.title} (ص ${n.pageNumber})`
            }));
        } else if (t === "TextAnnotation") {
            options = db.textAnnotations.map(a => ({
                id: a.id,
                label: `[${userMap.get(a.authorUserId) || a.authorUserId}] «${(a.selectedText || "").slice(0, 42)}...»`
            }));
        } else if (t === "Comment") {
            options = db.comments.map(c => ({
                id: c.id,
                label: `[${userMap.get(c.authorUserId) || c.authorUserId}] ${c.body.slice(0, 48)}...`
            }));
        }

        const prevVal = itemSel.value;
        itemSel.innerHTML = options.length
            ? options.map(o => `<option value="${o.id}">${PajuviaUI.escapeHtml(o.label)}</option>`).join("")
            : `<option value="">رکوردی موجود نیست</option>`;
        if (options.some(o => o.id === prevVal)) itemSel.value = prevVal;
    }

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
                    <p class="text-[11px] text-ink/60" dir="ltr">${PajuviaUI.escapeHtml(u.email)} · ${u.role === "Admin" ? "Admin" : "Researcher"}</p>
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

        // 2. Categories list + BR-46 merge/delete
        const catsEl = document.getElementById("admin-cats-list");
        catsEl.innerHTML = db.categories.map(c => {
            const cnt = db.articles.filter(a => a.categoryId === c.id).length;
            return `
                <div class="py-2.5 flex items-center justify-between gap-2">
                    <span class="font-medium text-ink">${PajuviaUI.escapeHtml(c.name)} <span class="text-[11px] text-ink/55">(${cnt} مقاله)</span></span>
                    <div class="flex items-center gap-2">
                        <button type="button" data-edit-cat="${c.id}" class="underline text-ink/70 hover:text-ink cursor-pointer">ویرایش</button>
                        <button type="button" data-del-cat="${c.id}" class="underline text-red-700 cursor-pointer">حذف</button>
                    </div>
                </div>
            `;
        }).join("");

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
                const cid = btn.getAttribute("data-del-cat");
                const res = PajuviaStore.deleteCategory(cid);
                if (!res.ok && res.requiresTransfer) {
                    const others = db.categories.filter(c => c.id !== cid);
                    if (!others.length) {
                        return PajuviaUI.showToast("دسته‌بندی جایگزینی برای انتقال مقالات وجود ندارد.", "error");
                    }
                    pendingDeleteCatId = cid;
                    const box = document.getElementById("admin-cat-transfer-box");
                    document.getElementById("admin-cat-transfer-msg").textContent = res.error;
                    document.getElementById("admin-cat-transfer-target").innerHTML = others
                        .map(o => `<option value="${o.id}">${PajuviaUI.escapeHtml(o.name)}</option>`)
                        .join("");
                    box.classList.remove("hidden");
                    return;
                }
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

        // 4. Oversight picker
        populateOversightItems(db);

        // 5. Reports Filter Select
        const rep2Cat = document.getElementById("rep2-cat");
        const prevCat = rep2Cat.value || "all";
        rep2Cat.innerHTML = `<option value="all">همه دسته‌بندی‌ها</option>` +
            db.categories.map(c => `<option value="${c.id}">${PajuviaUI.escapeHtml(c.name)}</option>`).join("");
        if ([...rep2Cat.options].some(o => o.value === prevCat)) rep2Cat.value = prevCat;

        const reports = PajuviaStore.getAdminReports({
            categoryId: rep2Cat.value,
            fromDate: document.getElementById("rep2-from").value,
            toDate: document.getElementById("rep2-to").value,
            auditActionType: document.getElementById("rep5-action-filter")?.value || "all"
        });
        if (!reports.ok) return;

        // RPT-01
        document.getElementById("rep-user-activity").innerHTML = reports.userActivity.map(r => `
            <tr>
                <td class="p-2.5 font-medium text-ink">${PajuviaUI.escapeHtml(r.fullName)}</td>
                <td class="p-2.5 font-mono text-[11px]" dir="ltr">${PajuviaUI.escapeHtml(r.email)}</td>
                <td class="p-2.5">${r.articlesCount}</td>
                <td class="p-2.5">${r.completedCount}</td>
                <td class="p-2.5 font-bold" title="خلاصه: ${r.breakdown.summariesCount} | یادداشت: ${r.breakdown.notesCount} | حاشیه: ${r.breakdown.annCount}">${r.notesCountOnly}</td>
            </tr>
        `).join("");

        // RPT-02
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
        `).join("") + `<p class="text-[11px] text-ink/55 pt-1">مجموع رکوردهای فیلترشده (بر اساس StatusChangedAt / BR-51): ${reports.totalReadingRecords}</p>`;

        // RPT-03
        document.getElementById("rep3-rev-rate").textContent = `نرخ لغو اشتراک‌ها: ${reports.revocationRate}%`;
        document.getElementById("rep-shares").innerHTML = reports.sharesReport.map(s => `
            <tr>
                <td class="p-2.5 font-medium text-ink max-w-[160px] truncate">${PajuviaUI.escapeHtml(s.articleTitle)}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(s.ownerName)}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(s.recipientName)}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(PajuviaUI.PERMISSION_LABELS[s.permissionLevel] || s.permissionLevel)} (${s.attachedCount})</td>
                <td class="p-2.5">${s.status === "Active" ? "فعال" : "لغوشده"}</td>
                <td class="p-2.5">${PajuviaUI.formatFaDate(s.status === "Revoked" ? s.revokedAt : s.createdAt)}</td>
            </tr>
        `).join("");

        // RPT-04
        document.getElementById("rep4-total-articles").textContent = `مقالات دارای بازخورد: ${reports.commentsReport.articlesWithFeedbackCount} (${reports.commentsReport.feedbackRatio}%)`;
        document.getElementById("rep-comments").innerHTML = reports.commentsReport.rows.map(r => `
            <tr>
                <td class="p-2.5 font-medium text-ink">${PajuviaUI.escapeHtml(r.articleTitle)}</td>
                <td class="p-2.5 font-bold">${r.commentCount} <span class="text-[11px] font-normal text-ink/60">(${r.structuredCount} ساختاریافته)</span></td>
                <td class="p-2.5">${r.participantCount}</td>
                <td class="p-2.5">${PajuviaUI.escapeHtml(r.commentAuthors.join("، "))}</td>
            </tr>
        `).join("");

        // RPT-05
        document.getElementById("rep5-kpis").textContent = `حذف‌نرم در انتظار بازیابی: ${reports.auditReport.pendingSoftDeleted} | رویدادهای بازبینی نظارتی مدیر: ${reports.auditReport.adminOversightCount}`;
        const auditBody = document.getElementById("rep-audit-logs");
        auditBody.innerHTML = reports.auditReport.rows.length === 0
            ? `<tr><td colspan="4" class="p-4 text-center text-ink/60">رویداد ممیزی در بازه انتخاب‌شده ثبت نشده است.</td></tr>`
            : reports.auditReport.rows.map(l => `
                <tr>
                    <td class="p-2.5 whitespace-nowrap">${PajuviaUI.formatFaDate(l.createdAt)}</td>
                    <td class="p-2.5 font-mono text-[11px]">${PajuviaUI.escapeHtml(l.actionType)}</td>
                    <td class="p-2.5">${PajuviaUI.escapeHtml(l.actorName)}</td>
                    <td class="p-2.5">
                        <span>${PajuviaUI.escapeHtml(l.metadataSummary)}</span>
                        ${l.auditReason ? `<span class="block text-[11px] text-plum font-semibold mt-0.5">دلیل ممیزی: ${PajuviaUI.escapeHtml(l.auditReason)}</span>` : ""}
                    </td>
                </tr>
            `).join("");

        // RPT-06
        const h = reports.healthReport;
        document.getElementById("rep6-api-badge").textContent = `نرخ موفقیت APIهای خارجی: ${h.apiSuccessPct}%`;
        document.getElementById("rep6-cards").innerHTML = `
            <div class="rounded-2xl bg-paper border border-ink/10 p-3.5">
                <span class="text-[11px] text-ink/65">فایل‌های مقاله و پیوست</span>
                <strong class="block text-lg font-bold text-ink mt-0.5">${h.totalArticleFiles + h.totalAttachments}</strong>
                <span class="text-[11px] text-ink/60">${h.totalArticleFiles} نسخه مقاله · ${h.totalAttachments} پیوست</span>
            </div>
            <div class="rounded-2xl bg-sky/55 border border-ink/10 p-3.5">
                <span class="text-[11px] text-ink/65">حجم کل ذخیره‌شده</span>
                <strong class="block text-lg font-bold text-ink mt-0.5" dir="ltr">${h.totalSizeMb} MB</strong>
                <span class="text-[11px] text-ink/60">سقف ۱۰MB به ازای هر فایل</span>
            </div>
            <div class="rounded-2xl bg-gold/55 border border-ink/10 p-3.5">
                <span class="text-[11px] text-ink/65">فایل‌های ردشده (FR-40)</span>
                <strong class="block text-lg font-bold text-ink mt-0.5">${h.rejectedFilesCount}</strong>
                <span class="text-[11px] text-ink/60">فرمت یا حجم غیرمجاز</span>
            </div>
            <div class="rounded-2xl bg-sage/60 border border-ink/10 p-3.5">
                <span class="text-[11px] text-ink/65">فراخوانی Crossref & OpenAlex</span>
                <strong class="block text-lg font-bold text-ink mt-0.5">${h.apiTotalCalls} <span class="text-xs font-normal">(خطا: ${h.apiErrorLogs})</span></strong>
                <span class="text-[11px] text-ink/60">پایدار با حفظ ورود دستی</span>
            </div>
        `;
    }

    document.addEventListener("DOMContentLoaded", () => {
        document.getElementById("admin-cat-form").addEventListener("submit", async e => {
            e.preventDefault();
            const input = document.getElementById("admin-cat-name");
            const srv = await PajuviaUI.validateOnServer("/Admin/ValidateCategory", { name: input.value });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.createCategory({ name: srv.name || input.value });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            input.value = "";
            PajuviaUI.showToast("دسته‌بندی جدید ثبت شد.", "success");
            render(PajuviaStore.getState());
        });

        document.getElementById("admin-cat-transfer-confirm").addEventListener("click", () => {
            if (!pendingDeleteCatId) return;
            const targetId = document.getElementById("admin-cat-transfer-target").value;
            const res = PajuviaStore.deleteCategory(pendingDeleteCatId, targetId);
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            pendingDeleteCatId = null;
            document.getElementById("admin-cat-transfer-box").classList.add("hidden");
            PajuviaUI.showToast(`تعداد ${res.transferredCount} مقاله منتقل و دسته‌بندی حذف شد.`, "success");
            render(PajuviaStore.getState());
        });

        document.getElementById("admin-cat-transfer-cancel").addEventListener("click", () => {
            pendingDeleteCatId = null;
            document.getElementById("admin-cat-transfer-box").classList.add("hidden");
        });

        ["rep2-cat", "rep2-from", "rep2-to", "rep5-action-filter"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener("change", () => render(PajuviaStore.getState()));
        });

        // Direct Audited Oversight controls
        document.getElementById("ovs-type").addEventListener("change", () => {
            document.getElementById("ovs-editor-box").classList.add("hidden");
            populateOversightItems(PajuviaStore.getState());
        });

        document.getElementById("ovs-view-btn").addEventListener("click", async () => {
            const itemType = document.getElementById("ovs-type").value;
            const itemId = document.getElementById("ovs-item").value;
            const auditReason = document.getElementById("ovs-reason").value;
            const srv = await PajuviaUI.validateOnServer("/Admin/ValidateOversight", { itemType, itemId, action: "view", auditReason });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.adminInspectContent({ itemType, itemId, action: "view", auditReason });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");

            currentInspected = { itemType, itemId };
            const box = document.getElementById("ovs-editor-box");
            const titleWrap = document.getElementById("ovs-title-wrap");
            const titleIn = document.getElementById("ovs-edit-title");
            const contentIn = document.getElementById("ovs-edit-content");

            document.getElementById("ovs-meta-line").textContent = `شناسه رکورد: ${itemId} · رویداد بازبینی نظارتی با موفقیت در ActivityLog ثبت شد.`;
            if (itemType === "Summary" || itemType === "Note") {
                titleWrap.classList.remove("hidden");
                titleIn.value = res.item.title || "";
                contentIn.value = res.item.content || "";
            } else if (itemType === "TextAnnotation") {
                titleWrap.classList.add("hidden");
                contentIn.value = res.item.noteText || res.item.selectedText || "";
            } else {
                titleWrap.classList.add("hidden");
                contentIn.value = res.item.body || "";
            }
            box.classList.remove("hidden");
            PajuviaUI.showToast("محتوا با ثبت رویداد ممیزی در RPT-05 بارگذاری شد.", "info");
            render(PajuviaStore.getState());
        });

        document.getElementById("ovs-save-btn").addEventListener("click", async () => {
            if (!currentInspected) return;
            const auditReason = document.getElementById("ovs-reason").value;
            const updatedContent = document.getElementById("ovs-edit-content").value;
            const srv = await PajuviaUI.validateOnServer("/Admin/ValidateOversight", {
                itemType: currentInspected.itemType,
                itemId: currentInspected.itemId,
                action: "update",
                auditReason,
                updatedContent
            });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.adminInspectContent({
                itemType: currentInspected.itemType,
                itemId: currentInspected.itemId,
                action: "update",
                auditReason,
                updatedTitle: document.getElementById("ovs-edit-title").value,
                updatedContent
            });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            PajuviaUI.showToast("تغییر نظارتی ذخیره و در گزارش ممیزی RPT-05 ثبت شد.", "success");
            render(PajuviaStore.getState());
        });

        document.getElementById("ovs-delete-btn").addEventListener("click", async () => {
            if (!currentInspected) return;
            const auditReason = document.getElementById("ovs-reason").value;
            const srv = await PajuviaUI.validateOnServer("/Admin/ValidateOversight", {
                itemType: currentInspected.itemType,
                itemId: currentInspected.itemId,
                action: "delete",
                auditReason
            });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.adminInspectContent({
                itemType: currentInspected.itemType,
                itemId: currentInspected.itemId,
                action: "delete",
                auditReason
            });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            currentInspected = null;
            document.getElementById("ovs-editor-box").classList.add("hidden");
            PajuviaUI.showToast("رکورد به‌صورت نظارتی حذف و در RPT-05 ثبت شد.", "warning");
            render(PajuviaStore.getState());
        });

        document.getElementById("admin-export-json").addEventListener("click", () => {
            const reports = PajuviaStore.getAdminReports({
                categoryId: document.getElementById("rep2-cat").value,
                fromDate: document.getElementById("rep2-from").value,
                toDate: document.getElementById("rep2-to").value,
                auditActionType: document.getElementById("rep5-action-filter")?.value || "all"
            });
            if (!reports.ok) return PajuviaUI.showToast(reports.error, "error");
            PajuviaUI.downloadTextFile("pajuvia-admin-reports.json", JSON.stringify(reports, null, 2));
            PajuviaUI.showToast("خروجی JSON گزارش‌های ۶گانه دانلود شد.", "success");
        });

        document.getElementById("admin-export-csv").addEventListener("click", () => {
            const reports = PajuviaStore.getAdminReports({
                categoryId: document.getElementById("rep2-cat").value,
                fromDate: document.getElementById("rep2-from").value,
                toDate: document.getElementById("rep2-to").value,
                auditActionType: document.getElementById("rep5-action-filter")?.value || "all"
            });
            if (!reports.ok) return PajuviaUI.showToast(reports.error, "error");
            const csv = PajuviaStore.buildSafeCsv(
                ["نام کاربر", "ایمیل", "نقش", "مقالات ثبت‌شده", "مطالعه‌های تکمیل‌شده", "شمارنده مستندات"],
                reports.userActivity.map(r => [r.fullName, r.email, r.role, r.articlesCount, r.completedCount, r.notesCountOnly])
            );
            PajuviaUI.downloadTextFile("pajuvia-rpt01-safe.csv", csv, "text/csv;charset=utf-8");
            PajuviaUI.showToast("خروجی CSV ایمن‌شده دانلود شد (BR-50).", "success");
        });
    });

    PajuviaUI.bootPage(render);
})();
