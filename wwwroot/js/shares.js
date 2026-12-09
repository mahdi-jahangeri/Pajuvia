(function () {
    "use strict";

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const activeArticles = db.articles.filter(a => !a.isDeleted);

        const artSel = document.getElementById("share-article");
        const recSel = document.getElementById("share-recipient");
        const comArtSel = document.getElementById("com-article");

        artSel.innerHTML = activeArticles.map(a => `<option value="${a.id}">${PajuviaUI.escapeHtml(a.title)}</option>`).join("");
        comArtSel.innerHTML = activeArticles.map(a => `<option value="${a.id}">${PajuviaUI.escapeHtml(a.title)}</option>`).join("");
        recSel.innerHTML = db.users
            .filter(u => u.isActive && (!user || u.id !== user.id))
            .map(u => `<option value="${u.id}">${PajuviaUI.escapeHtml(u.fullName)} (${u.email})</option>`)
            .join("");

        const outEl = document.getElementById("outgoing-shares-list");
        const inEl = document.getElementById("incoming-shares-list");
        const comEl = document.getElementById("comments-list");

        if (!user) {
            outEl.innerHTML = `<div class="bg-white rounded-3xl border border-ink/10 p-6 text-center text-xs text-ink/65">برای مدیریت اشتراک‌ها وارد حساب پژوهشگر شوید.</div>`;
            inEl.innerHTML = `<div class="text-xs text-ink/65 text-center py-4">ورود به حساب کاربری الزامی است.</div>`;
            comEl.innerHTML = "";
            return;
        }

        // Outgoing shares
        const outgoing = db.articleShares.filter(s => s.ownerUserId === user.id);
        outEl.innerHTML = outgoing.length === 0
            ? `<div class="bg-white rounded-3xl border border-ink/10 p-6 text-center text-xs text-ink/60">اشتراکی ارسال نکرده‌اید.</div>`
            : outgoing.map(s => {
                const art = db.articles.find(a => a.id === s.articleId);
                const rec = db.users.find(u => u.id === s.recipientUserId);
                const permLabel = PajuviaUI.PERMISSION_LABELS[s.permissionLevel] || s.permissionLevel;
                const isActive = s.status === "Active";

                // Owner's private items on this article for opt-in permission matrix (FR-30, BR-23, BR-38)
                const mySums = db.summaries.filter(x => x.articleId === s.articleId && x.authorUserId === user.id);
                const myNotes = db.notes.filter(x => x.articleId === s.articleId && x.authorUserId === user.id);
                const myAnns = db.textAnnotations.filter(x => x.articleId === s.articleId && x.authorUserId === user.id);

                const isAllowed = (type, id) => db.sharedContentPermissions.some(p =>
                    p.articleShareId === s.id && p.contentType === type && p.contentId === id && p.isAllowed
                );

                return `
                    <article class="bg-white rounded-3xl border border-ink/10 p-5 space-y-3 shadow-xs">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium ${isActive ? "bg-sage text-ink" : "bg-paper text-ink/60"}">
                                ${isActive ? "اشتراک فعال" : "لغوشده"}
                            </span>
                            <span class="text-[11px] text-ink/60">${PajuviaUI.escapeHtml(permLabel)}</span>
                        </div>
                        <div>
                            <h3 class="text-sm font-bold text-ink">${PajuviaUI.escapeHtml(art ? art.title : s.articleId)}</h3>
                            <p class="text-xs text-ink/65 mt-0.5">گیرنده: <strong>${PajuviaUI.escapeHtml(rec ? rec.fullName : s.recipientUserId)}</strong> · ایجاد: ${PajuviaUI.formatFaDate(s.createdAt)}</p>
                        </div>

                        ${isActive ? `
                            <div class="rounded-2xl bg-paper/70 border border-ink/10 p-3 space-y-2 text-xs">
                                <p class="font-semibold text-ink/80">انتخاب صریح محتوای خصوصی مجاز برای این گیرنده (FR-30):</p>
                                ${[...mySums.map(x => ({ type: "Summary", id: x.id, label: `خلاصه: ${x.title}` })),
                                   ...myNotes.map(x => ({ type: "Note", id: x.id, label: `یادداشت: ${x.title}` })),
                                   ...myAnns.map(x => ({ type: "TextAnnotation", id: x.id, label: `حاشیه‌نویسی (ص ${x.pageNumber}): ${x.selectedText.slice(0, 35)}...` }))
                                ].map(item => `
                                    <label class="flex items-center gap-2 cursor-pointer">
                                        <input type="checkbox" data-perm-share="${s.id}" data-perm-type="${item.type}" data-perm-id="${item.id}" ${isAllowed(item.type, item.id) ? "checked" : ""} />
                                        <span class="text-ink/80">${PajuviaUI.escapeHtml(item.label)}</span>
                                    </label>
                                `).join("") || `<span class="text-[11px] text-ink/55">خلاصه یا یادداشتی برای این مقاله ثبت نکرده‌اید.</span>`}
                            </div>
                            <div class="flex justify-end">
                                <button type="button" data-revoke-share="${s.id}" class="px-3.5 py-1.5 rounded-full bg-terracotta/15 border border-terracotta/40 text-red-900 text-xs hover:bg-terracotta hover:text-white transition-colors cursor-pointer">
                                    لغو اشتراک (BR-30)
                                </button>
                            </div>
                        ` : `<p class="text-[11px] text-ink/55">این اشتراک در تاریخ ${PajuviaUI.formatFaDate(s.revokedAt)} لغو شده است (امکان ایجاد اشتراک جدید وجود دارد — BR-32).</p>`}
                    </article>
                `;
            }).join("");

        // Incoming shares
        const incoming = db.articleShares.filter(s => s.recipientUserId === user.id && s.status === "Active");
        inEl.innerHTML = incoming.length === 0
            ? `<p class="text-xs text-ink/60 py-4 text-center">مقاله فعالی با شما به اشتراک گذاشته نشده است.</p>`
            : incoming.map(s => {
                const art = db.articles.find(a => a.id === s.articleId && !a.isDeleted);
                if (!art) return "";
                const owner = db.users.find(u => u.id === s.ownerUserId);
                const permLabel = PajuviaUI.PERMISSION_LABELS[s.permissionLevel];
                const allowedPerms = db.sharedContentPermissions.filter(p => p.articleShareId === s.id && p.isAllowed);

                const allowedHtml = allowedPerms.map(p => {
                    if (p.contentType === "Summary") {
                        const sum = db.summaries.find(x => x.id === p.contentId);
                        return sum ? `<div class="rounded-xl bg-white p-2.5 border border-ink/10"><strong>خلاصه مجاز:</strong> ${PajuviaUI.escapeHtml(sum.title)} — <span class="text-ink/75">${PajuviaUI.escapeHtml(sum.content)}</span></div>` : "";
                    }
                    if (p.contentType === "Note") {
                        const note = db.notes.find(x => x.id === p.contentId);
                        return note ? `<div class="rounded-xl bg-white p-2.5 border border-ink/10"><strong>یادداشت مجاز:</strong> ${PajuviaUI.escapeHtml(note.title)} — <span class="text-ink/75">${PajuviaUI.escapeHtml(note.content)}</span></div>` : "";
                    }
                    if (p.contentType === "TextAnnotation") {
                        const ann = db.textAnnotations.find(x => x.id === p.contentId);
                        return ann ? `<div class="rounded-xl bg-white p-2.5 border border-ink/10"><strong>حاشیه‌نویسی مجاز (ص ${ann.pageNumber}):</strong> «${PajuviaUI.escapeHtml(ann.selectedText)}» ${ann.noteText ? `— ${PajuviaUI.escapeHtml(ann.noteText)}` : ""}</div>` : "";
                    }
                    return "";
                }).join("");

                return `
                    <div class="rounded-2xl bg-white/90 border border-ink/15 p-4 space-y-2.5 text-xs">
                        <div class="flex items-center justify-between gap-2">
                            <span class="font-semibold text-ink">از طرف: ${PajuviaUI.escapeHtml(owner ? owner.fullName : s.ownerUserId)}</span>
                            <span class="px-2.5 py-0.5 rounded-full bg-sky border border-sky-deep text-[11px]">${permLabel}</span>
                        </div>
                        <h3 class="text-sm font-bold text-ink">${PajuviaUI.escapeHtml(art.title)}</h3>
                        <div class="space-y-1.5">
                            ${allowedHtml || `<p class="text-[11px] text-ink/55">فقط اصل مقاله در دسترس است؛ محتوای خصوصی برای این اشتراک مجاز نشده است (BR-22).</p>`}
                        </div>
                        <div class="pt-1 flex justify-end">
                            <a href="/Articles/Reader/${art.id}" class="underline font-medium text-ink">باز کردن مقاله</a>
                        </div>
                    </div>
                `;
            }).join("");

        // Comments visible to current user (owner, Admin, or recipient with access — BR-48 private isolation)
        const visibleComments = db.comments.filter(c => {
            const art = db.articles.find(a => a.id === c.articleId && !a.isDeleted);
            if (!art) return false;
            if (user.role === "Admin" || c.authorUserId === user.id) return true;
            if (c.targetType === "Summary" || c.targetType === "Note") {
                const list = c.targetType === "Summary" ? db.summaries : db.notes;
                const targetItem = list.find(x => x.id === c.targetId);
                if (targetItem && targetItem.authorUserId === user.id) return true;
                const sh = db.articleShares.find(s => s.articleId === art.id && s.recipientUserId === user.id && s.status === "Active");
                return Boolean(sh && db.sharedContentPermissions.some(p => p.articleShareId === sh.id && p.contentType === c.targetType && p.contentId === c.targetId && p.isAllowed));
            }
            if (art.createdByUserId === user.id) return true;
            return db.articleShares.some(s => s.articleId === art.id && s.recipientUserId === user.id && s.status === "Active");
        });

        const targetLabel = { Article: "کل مقاله", Section: "بخش مقاله", Summary: "خلاصه", Note: "یادداشت" };
        comEl.innerHTML = visibleComments.length === 0
            ? `<p class="text-xs text-ink/60">نظری برای نمایش وجود ندارد.</p>`
            : visibleComments.map(c => {
                const art = db.articles.find(a => a.id === c.articleId);
                const author = db.users.find(u => u.id === c.authorUserId);
                const canDelete = c.authorUserId === user.id || user.role === "Admin";
                return `
                    <div class="rounded-2xl border border-ink/10 bg-paper/50 p-3 text-xs space-y-1">
                        <div class="flex items-center justify-between text-[11px] text-ink/60 gap-2">
                            <span><strong>${PajuviaUI.escapeHtml(author ? author.fullName : c.authorUserId)}</strong> · ${PajuviaUI.escapeHtml(art ? art.title : "")}</span>
                            <div class="flex items-center gap-2 shrink-0">
                                <span>${targetLabel[c.targetType] || c.targetType} · ${c.isStructuredFeedback ? "بازخورد ساختاریافته" : "نظر"} · ${PajuviaUI.formatFaDate(c.createdAt)}</span>
                                ${canDelete ? `<button type="button" data-del-comment="${c.id}" data-owner-id="${c.authorUserId}" class="text-red-700 underline cursor-pointer">حذف</button>` : ""}
                            </div>
                        </div>
                        ${c.sectionReference ? `<p class="text-[11px] text-plum font-medium">مرجع: ${PajuviaUI.escapeHtml(c.sectionReference)}</p>` : ""}
                        <p class="text-ink/85 leading-relaxed">${PajuviaUI.escapeHtml(c.body)}</p>
                    </div>
                `;
            }).join("");

        comEl.querySelectorAll("[data-del-comment]").forEach(btn => {
            btn.addEventListener("click", () => {
                const ownerId = btn.getAttribute("data-owner-id");
                let reason = null;
                if (user.role === "Admin" && ownerId !== user.id) {
                    reason = prompt("ثبت دلیل ممیزی برای حذف نظارتی این نظر (BR-05 / BR-52):");
                    if (!reason || !reason.trim()) return;
                }
                const res = PajuviaStore.deleteComment(btn.getAttribute("data-del-comment"), reason);
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.showToast("نظر حذف شد.", "info");
                render(PajuviaStore.getState());
            });
        });

        function populateCommentTargetItems() {
            const artId = comArtSel.value;
            const tType = document.getElementById("com-target-type").value;
            const wrap = document.getElementById("com-target-item-wrap");
            const itemSel = document.getElementById("com-target-item");
            if (tType !== "Summary" && tType !== "Note") {
                wrap.classList.add("hidden");
                itemSel.innerHTML = "";
                return;
            }
            wrap.classList.remove("hidden");
            const activeShare = db.articleShares.find(s =>
                s.articleId === artId && s.recipientUserId === user.id && s.status === "Active"
            );
            const list = (tType === "Summary" ? db.summaries : db.notes).filter(x =>
                x.articleId === artId && (
                    user.role === "Admin" ||
                    x.authorUserId === user.id ||
                    (activeShare && db.sharedContentPermissions.some(p =>
                        p.articleShareId === activeShare.id && p.contentType === tType && p.contentId === x.id && p.isAllowed
                    ))
                )
            );
            itemSel.innerHTML = list.length
                ? list.map(x => `<option value="${x.id}">${PajuviaUI.escapeHtml(x.title)}</option>`).join("")
                : `<option value="">مورد مجازی یافت نشد</option>`;
        }

        comArtSel.onchange = populateCommentTargetItems;
        document.getElementById("com-target-type").onchange = populateCommentTargetItems;
        populateCommentTargetItems();

        // Bind permission toggles & revoke buttons
        outEl.querySelectorAll("[data-perm-share]").forEach(chk => {
            chk.addEventListener("change", () => {
                const res = PajuviaStore.toggleSharedContentPermission(
                    chk.getAttribute("data-perm-share"),
                    chk.getAttribute("data-perm-type"),
                    chk.getAttribute("data-perm-id"),
                    chk.checked
                );
                if (!res.ok) {
                    chk.checked = !chk.checked;
                    return PajuviaUI.showToast(res.error, "error");
                }
                PajuviaUI.showToast(chk.checked ? "دسترسی به این قلم خصوصی اعطا شد." : "دسترسی به این قلم لغو شد.", "success");
                render(PajuviaStore.getState());
            });
        });

        outEl.querySelectorAll("[data-revoke-share]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.revokeShare(btn.getAttribute("data-revoke-share"));
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.showToast("اشتراک لغو شد؛ نظرات ثبت‌شده قبلی محفوظ ماندند (BR-31).", "warning");
                render(PajuviaStore.getState());
            });
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        document.getElementById("share-create-form").addEventListener("submit", async e => {
            e.preventDefault();
            const payload = {
                articleId: document.getElementById("share-article").value,
                recipientUserId: document.getElementById("share-recipient").value,
                permissionLevel: document.getElementById("share-permission").value
            };
            const srv = await PajuviaUI.validateOnServer("/Shares/ValidateShare", payload);
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.createShare(payload);
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            PajuviaUI.showToast("اشتراک جدید ایجاد شد.", "success");
            render(PajuviaStore.getState());
        });

        document.getElementById("comment-form").addEventListener("submit", async e => {
            e.preventDefault();
            const targetType = document.getElementById("com-target-type").value;
            const targetId = (targetType === "Summary" || targetType === "Note")
                ? document.getElementById("com-target-item").value
                : document.getElementById("com-article").value;
            const payload = {
                articleId: document.getElementById("com-article").value,
                targetType,
                targetId,
                sectionReference: document.getElementById("com-section").value,
                body: document.getElementById("com-body").value,
                isStructuredFeedback: document.getElementById("com-structured").checked
            };
            const srv = await PajuviaUI.validateOnServer("/Shares/ValidateComment", payload);
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.addComment(payload);
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            document.getElementById("com-body").value = "";
            document.getElementById("com-section").value = "";
            PajuviaUI.showToast("نظر شما ثبت شد.", "success");
            render(PajuviaStore.getState());
        });
    });

    PajuviaUI.bootPage(render);
})();
