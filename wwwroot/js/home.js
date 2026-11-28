(function () {
    "use strict";

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const nameEl = document.getElementById("home-user-name");
        const roleEl = document.getElementById("home-user-role-pill");
        const qEl = document.getElementById("kpi-queued");
        const rEl = document.getElementById("kpi-reading");
        const cEl = document.getElementById("kpi-completed");
        const nEl = document.getElementById("kpi-notes");
        const sEl = document.getElementById("kpi-shares");
        const listEl = document.getElementById("home-reading-list");
        const notifEl = document.getElementById("home-notifications");
        const notifCountEl = document.getElementById("home-notif-count");

        if (!user) {
            nameEl.textContent = "حالت مهمان (خارج‌شده)";
            roleEl.textContent = "بدون نشست";
            roleEl.className = "px-3 py-1 rounded-full text-xs font-medium bg-white border border-ink/15 text-ink/70";
            [qEl, rEl, cEl, nEl, sEl].forEach(el => { if (el) el.textContent = "0"; });
            listEl.innerHTML = `<div class="py-6 text-center text-sm text-ink/70">برای مشاهده فهرست مطالعه شخصی، از منوی بالای صفحه یک کاربر را انتخاب کنید یا <a href="/Account/Auth" class="underline font-medium text-ink">وارد شوید</a>.</div>`;
            notifEl.innerHTML = `<p class="text-xs text-ink/65">اعلانی در حالت مهمان نمایش داده نمی‌شود.</p>`;
            notifCountEl.textContent = "0";
            return;
        }

        nameEl.textContent = user.fullName;
        if (user.role === "Admin") {
            roleEl.textContent = "مدیر سامانه";
            roleEl.className = "px-3 py-1 rounded-full text-xs font-medium bg-terracotta text-white";
        } else {
            roleEl.textContent = "پژوهشگر";
            roleEl.className = "px-3 py-1 rounded-full text-xs font-medium bg-sage text-ink";
        }

        const myReadings = db.userArticles.filter(ua => ua.userId === user.id);
        const activeIds = new Set(db.articles.filter(a => !a.isDeleted).map(a => a.id));
        const activeReadings = myReadings.filter(ua => activeIds.has(ua.articleId));

        qEl.textContent = activeReadings.filter(x => x.readingStatus === "Queued").length;
        rEl.textContent = activeReadings.filter(x => x.readingStatus === "Reading").length;
        cEl.textContent = activeReadings.filter(x => x.readingStatus === "Completed").length;

        const myNotesTotal =
            db.summaries.filter(s => s.authorUserId === user.id).length +
            db.notes.filter(n => n.authorUserId === user.id).length +
            db.textAnnotations.filter(t => t.authorUserId === user.id).length;
        nEl.textContent = myNotesTotal;

        const myShares = db.articleShares.filter(s =>
            s.status === "Active" && (s.ownerUserId === user.id || s.recipientUserId === user.id)
        ).length;
        sEl.textContent = myShares;

        if (activeReadings.length === 0) {
            listEl.innerHTML = `<div class="py-6 text-center text-xs text-ink/70">هنوز مقاله‌ای در فهرست مطالعه شخصی شما نیست. از <a href="/Articles" class="underline text-ink font-medium">کتابخانه مقالات</a> اضافه کنید.</div>`;
        } else {
            listEl.innerHTML = activeReadings.slice(0, 4).map(ua => {
                const art = db.articles.find(a => a.id === ua.articleId);
                if (!art) return "";
                const st = PajuviaUI.STATUS_META[ua.readingStatus] || PajuviaUI.STATUS_META.Queued;
                return `
                    <div class="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="min-w-0">
                            <a href="/Articles/Reader/${art.id}" class="text-sm font-semibold text-ink hover:underline line-clamp-1">${PajuviaUI.escapeHtml(art.title)}</a>
                            <p class="text-xs text-ink/60 mt-0.5">صفحه ${ua.lastPageNumber} · ${PajuviaUI.escapeHtml(ua.lastSectionHeading)}</p>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${st.badgeClass}">${st.label}</span>
                            <a href="/Articles/Reader/${art.id}" class="px-3 py-1 rounded-full bg-paper border border-ink/15 text-xs hover:bg-ink hover:text-cream transition-colors">مطالعه</a>
                        </div>
                    </div>
                `;
            }).join("");
        }

        const myNotifs = db.notifications.filter(n => n.userId === user.id);
        const unread = myNotifs.filter(n => !n.isRead).length;
        notifCountEl.textContent = `${unread} خوانده‌نشده`;

        if (myNotifs.length === 0) {
            notifEl.innerHTML = `<p class="text-xs text-ink/65 py-4 text-center">اعلان جدیدی وجود ندارد.</p>`;
        } else {
            notifEl.innerHTML = myNotifs.map(n => `
                <div class="rounded-2xl border p-3.5 transition-colors ${n.isRead ? "bg-white/60 border-ink/10 opacity-75" : "bg-white border-ink/20 shadow-xs"}">
                    <div class="flex items-start justify-between gap-2">
                        <h3 class="text-xs font-bold text-ink">${PajuviaUI.escapeHtml(n.title)}</h3>
                        <span class="text-[10px] text-ink/55 shrink-0">${PajuviaUI.formatFaDate(n.createdAt)}</span>
                    </div>
                    <p class="text-xs text-ink/75 mt-1 leading-relaxed">${PajuviaUI.escapeHtml(n.message)}</p>
                    <div class="mt-2 flex items-center justify-between">
                        <a href="${PajuviaUI.escapeHtml(n.relatedUrl)}" class="text-[11px] font-medium text-ink underline">مشاهده بخش مرتبط</a>
                        ${!n.isRead ? `<button type="button" data-read-notif="${n.id}" class="text-[11px] text-ink/65 hover:text-ink cursor-pointer">علامت‌گذاری خوانده‌شده</button>` : `<span class="text-[10px] text-ink/50">خوانده شد</span>`}
                    </div>
                </div>
            `).join("");

            notifEl.querySelectorAll("[data-read-notif]").forEach(btn => {
                btn.addEventListener("click", () => {
                    PajuviaStore.markNotificationRead(btn.getAttribute("data-read-notif"));
                    render(PajuviaStore.getState());
                });
            });
        }
    }

    PajuviaUI.bootPage(render);
})();
