(function () {
    "use strict";

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const activeArticles = db.articles.filter(a => !a.isDeleted);
        const optionsHtml = activeArticles.map(a => `<option value="${a.id}">${PajuviaUI.escapeHtml(a.title)}</option>`).join("");

        ["sum-article", "note-article"].forEach(id => {
            const el = document.getElementById(id);
            const prev = el.value;
            el.innerHTML = optionsHtml;
            if ([...el.options].some(o => o.value === prev)) el.value = prev;
        });

        const sumList = document.getElementById("summaries-list");
        const noteList = document.getElementById("notes-list");

        if (!user) {
            sumList.innerHTML = `<div class="bg-white rounded-3xl border border-ink/10 p-6 text-center text-xs text-ink/65">برای مدیریت خلاصه‌ها وارد حساب پژوهشگر شوید.</div>`;
            noteList.innerHTML = `<div class="bg-white rounded-3xl border border-ink/10 p-6 text-center text-xs text-ink/65">برای مدیریت یادداشت‌ها وارد حساب پژوهشگر شوید.</div>`;
            return;
        }

        const mySummaries = db.summaries.filter(s =>
            s.authorUserId === user.id ||
            (user.role !== "Admin" && PajuviaStore.canUserEditContent(user.id, s.articleId, "Summary", s.id, s.authorUserId))
        );
        const myNotes = db.notes.filter(n =>
            n.authorUserId === user.id ||
            (user.role !== "Admin" && PajuviaStore.canUserEditContent(user.id, n.articleId, "Note", n.id, n.authorUserId))
        );

        sumList.innerHTML = mySummaries.length === 0
            ? `<div class="bg-white rounded-3xl border border-ink/10 p-6 text-center text-xs text-ink/60">خلاصه‌ای ثبت نشده است.</div>`
            : mySummaries.map(s => {
                const art = db.articles.find(a => a.id === s.articleId);
                const atts = db.summaryAttachments.filter(att => att.summaryId === s.id);
                const isOwner = s.authorUserId === user.id;
                return `
                    <article class="bg-white rounded-3xl border border-ink/10 p-5 space-y-2.5 shadow-xs">
                        <div class="flex items-center justify-between gap-2 text-[11px] text-ink/60">
                            <span>${PajuviaUI.escapeHtml(art ? art.title : s.articleId)}</span>
                            <span class="px-2 py-0.5 rounded-full bg-paper border border-ink/10">${isOwner ? "خصوصی (مالک)" : "اشتراکی مجاز (ویرایش)"}</span>
                        </div>
                        <h3 class="text-sm font-bold text-ink">${PajuviaUI.escapeHtml(s.title)}</h3>
                        <p class="text-xs text-ink/80 leading-relaxed">${PajuviaUI.escapeHtml(s.content)}</p>
                        ${atts.length ? `
                            <div class="flex flex-wrap gap-1.5 pt-1">
                                ${atts.map(a => `<span class="px-2.5 py-0.5 rounded-full bg-sky/55 border border-sky-deep text-[11px]">📎 ${PajuviaUI.escapeHtml(a.fileName)} (${PajuviaUI.formatBytes(a.fileSizeBytes)})</span>`).join("")}
                            </div>
                        ` : ""}
                        <div class="flex items-center justify-end gap-3 pt-2 border-t border-ink/10 text-xs">
                            <button type="button" data-edit-sum="${s.id}" class="underline text-ink/75 hover:text-ink cursor-pointer">ویرایش</button>
                            ${isOwner ? `<button type="button" data-del-sum="${s.id}" class="underline text-red-700 cursor-pointer">حذف</button>` : ""}
                        </div>
                    </article>
                `;
            }).join("");

        noteList.innerHTML = myNotes.length === 0
            ? `<div class="bg-white rounded-3xl border border-ink/10 p-6 text-center text-xs text-ink/60">یادداشتی ثبت نشده است.</div>`
            : myNotes.map(n => {
                const art = db.articles.find(a => a.id === n.articleId);
                const isOwner = n.authorUserId === user.id;
                return `
                    <article class="bg-white rounded-3xl border border-ink/10 p-5 space-y-2.5 shadow-xs">
                        <div class="flex items-center justify-between gap-2 text-[11px] text-ink/60">
                            <span>صفحه ${n.pageNumber} · ${PajuviaUI.escapeHtml(n.sectionLabel)}</span>
                            <span class="px-2 py-0.5 rounded-full bg-paper border border-ink/10">${isOwner ? "خصوصی (مالک)" : "اشتراکی مجاز (ویرایش)"}</span>
                        </div>
                        <p class="text-[11px] text-ink/55">${PajuviaUI.escapeHtml(art ? art.title : n.articleId)}</p>
                        <h3 class="text-sm font-bold text-ink">${PajuviaUI.escapeHtml(n.title)}</h3>
                        <p class="text-xs text-ink/80 leading-relaxed">${PajuviaUI.escapeHtml(n.content)}</p>
                        <div class="flex items-center justify-end gap-3 pt-2 border-t border-ink/10 text-xs">
                            <button type="button" data-edit-note="${n.id}" class="underline text-ink/75 hover:text-ink cursor-pointer">ویرایش</button>
                            ${isOwner ? `<button type="button" data-del-note="${n.id}" class="underline text-red-700 cursor-pointer">حذف</button>` : ""}
                        </div>
                    </article>
                `;
            }).join("");

        sumList.querySelectorAll("[data-edit-sum]").forEach(btn => {
            btn.addEventListener("click", () => {
                const s = db.summaries.find(x => x.id === btn.getAttribute("data-edit-sum"));
                if (!s) return;
                document.getElementById("sum-edit-id").value = s.id;
                document.getElementById("sum-article").value = s.articleId;
                document.getElementById("sum-title").value = s.title;
                document.getElementById("sum-content").value = s.content;
                document.getElementById("sum-form-heading").textContent = "ویرایش خلاصه";
                document.getElementById("sum-cancel-edit").classList.remove("hidden");
                window.scrollTo({ top: 0, behavior: "smooth" });
            });
        });

        sumList.querySelectorAll("[data-del-sum]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.deleteSummary(btn.getAttribute("data-del-sum"));
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.showToast("خلاصه حذف شد.", "info");
                render(PajuviaStore.getState());
            });
        });

        noteList.querySelectorAll("[data-edit-note]").forEach(btn => {
            btn.addEventListener("click", () => {
                const n = db.notes.find(x => x.id === btn.getAttribute("data-edit-note"));
                if (!n) return;
                document.getElementById("note-edit-id").value = n.id;
                document.getElementById("note-article").value = n.articleId;
                document.getElementById("note-title").value = n.title;
                document.getElementById("note-page").value = n.pageNumber;
                document.getElementById("note-section").value = n.sectionLabel;
                document.getElementById("note-content").value = n.content;
                document.getElementById("note-form-heading").textContent = "ویرایش یادداشت";
                document.getElementById("note-cancel-edit").classList.remove("hidden");
                window.scrollTo({ top: 0, behavior: "smooth" });
            });
        });

        noteList.querySelectorAll("[data-del-note]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.deleteNote(btn.getAttribute("data-del-note"));
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.showToast("یادداشت حذف شد.", "info");
                render(PajuviaStore.getState());
            });
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const sumForm = document.getElementById("summary-form");
        const noteForm = document.getElementById("note-form");

        document.getElementById("sum-cancel-edit").addEventListener("click", () => {
            document.getElementById("sum-edit-id").value = "";
            sumForm.reset();
            document.getElementById("sum-form-heading").textContent = "ثبت خلاصه جدید (FR-23)";
            document.getElementById("sum-cancel-edit").classList.add("hidden");
        });

        document.getElementById("note-cancel-edit").addEventListener("click", () => {
            document.getElementById("note-edit-id").value = "";
            noteForm.reset();
            document.getElementById("note-form-heading").textContent = "ثبت یادداشت شخصی (FR-26)";
            document.getElementById("note-cancel-edit").classList.add("hidden");
        });

        sumForm.addEventListener("submit", async e => {
            e.preventDefault();
            const fInput = document.getElementById("sum-attachment");
            const f = fInput.files && fInput.files[0];
            const attachment = f ? { fileName: f.name, fileType: f.type, fileSizeBytes: f.size } : null;

            const sumId = document.getElementById("sum-edit-id").value || "";
            const articleId = document.getElementById("sum-article").value;
            const title = document.getElementById("sum-title").value;
            const content = document.getElementById("sum-content").value;

            const fd = new FormData();
            if (sumId) fd.append("Id", sumId);
            fd.append("ArticleId", articleId || "");
            fd.append("Title", title);
            fd.append("Content", content);
            if (f) fd.append("AttachmentFile", f);

            const srv = await PajuviaUI.validateOnServer("/Summaries/ValidateSummary", fd);
            if (!srv.ok) {
                if (f) PajuviaStore.validateFile(f.name, f.size);
                return PajuviaUI.showToast(srv.error, "error");
            }

            const res = PajuviaStore.saveSummary({
                id: sumId || null,
                articleId,
                title: srv.title || title,
                content,
                attachment
            });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");

            document.getElementById("sum-edit-id").value = "";
            sumForm.reset();
            document.getElementById("sum-form-heading").textContent = "ثبت خلاصه جدید (FR-23)";
            document.getElementById("sum-cancel-edit").classList.add("hidden");
            PajuviaUI.showToast("خلاصه با موفقیت ثبت شد.", "success");
            render(PajuviaStore.getState());
        });

        noteForm.addEventListener("submit", async e => {
            e.preventDefault();
            const notePayload = {
                id: document.getElementById("note-edit-id").value || null,
                articleId: document.getElementById("note-article").value,
                title: document.getElementById("note-title").value,
                pageNumber: parseInt(document.getElementById("note-page").value, 10) || 0,
                sectionLabel: document.getElementById("note-section").value,
                content: document.getElementById("note-content").value
            };
            const srv = await PajuviaUI.validateOnServer("/Summaries/ValidateNote", notePayload);
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");

            const res = PajuviaStore.saveNote(notePayload);
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");

            document.getElementById("note-edit-id").value = "";
            noteForm.reset();
            document.getElementById("note-form-heading").textContent = "ثبت یادداشت شخصی (FR-26)";
            document.getElementById("note-cancel-edit").classList.add("hidden");
            PajuviaUI.showToast("یادداشت شخصی ثبت شد.", "success");
            render(PajuviaStore.getState());
        });

        document.getElementById("sum-export-btn").addEventListener("click", () => {
            const user = PajuviaStore.getCurrentUser();
            const db = PajuviaStore.getState();
            if (!user) return PajuviaUI.showToast("ابتدا وارد حساب شوید.", "warning");
            const exportPayload = {
                exportedAt: new Date().toISOString(),
                researcher: user.fullName,
                summaries: db.summaries.filter(s => s.authorUserId === user.id),
                notes: db.notes.filter(n => n.authorUserId === user.id)
            };
            PajuviaUI.downloadTextFile("pajuvia-my-summaries-notes.json", JSON.stringify(exportPayload, null, 2));
            PajuviaUI.showToast("فایل خروجی خلاصه‌ها و یادداشت‌ها دانلود شد (FR-53).", "success");
        });
    });

    PajuviaUI.bootPage(render);
})();
