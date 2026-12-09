/**
 * Pajuvia UI Helpers: Smart Header, Responsive Drawer, Toasts, Masked Reveal Observer, and Formatting
 */
(function (global) {
    "use strict";

    const STATUS_META = {
        Queued: { label: "در صف مطالعه", badgeClass: "bg-sky text-ink border-sky-deep" },
        Reading: { label: "در حال مطالعه", badgeClass: "bg-gold text-ink border-amber-400/60" },
        Completed: { label: "تمام‌شده", badgeClass: "bg-sage text-ink border-lime-700/25" }
    };

    const PERMISSION_LABELS = {
        ViewOnly: "فقط مشاهده",
        ViewAndComment: "مشاهده و ثبت نظر",
        CollaborateAndEdit: "همکاری و ویرایش محتوای مجاز"
    };

    function escapeHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function formatFaDate(iso) {
        if (!iso) return "—";
        try {
            return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(new Date(iso));
        } catch (_) {
            return iso.slice(0, 10);
        }
    }

    function formatBytes(bytes) {
        if (!bytes) return "0 KB";
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    function showToast(message, type = "info") {
        const container = document.getElementById("pj-toast-container");
        if (!container) return;

        const styles = {
            success: "bg-sage border-ink/20 text-ink",
            error: "bg-terracotta text-white border-red-900/20",
            warning: "bg-gold border-amber-700/25 text-ink",
            info: "bg-white border-ink/15 text-ink"
        };

        const el = document.createElement("div");
        el.className = `pointer-events-auto rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium shadow-lg transition-all duration-300 translate-y-2 opacity-0 flex items-start justify-between gap-3 ${styles[type] || styles.info}`;
        el.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" aria-label="بستن پیام" class="opacity-70 hover:opacity-100 font-bold cursor-pointer">×</button>`;
        el.querySelector("button").addEventListener("click", () => el.remove());

        container.appendChild(el);
        requestAnimationFrame(() => {
            el.classList.remove("translate-y-2", "opacity-0");
        });

        setTimeout(() => {
            el.classList.add("opacity-0", "translate-y-2");
            setTimeout(() => el.remove(), 300);
        }, 4200);
    }

    function populateHeaderControls() {
        const db = PajuviaStore.getState();
        if (!db) return;
        const currentUser = PajuviaStore.getCurrentUser();

        const roleBadge = document.getElementById("pj-role-badge");
        const authLabel = document.getElementById("pj-auth-label");
        const adminNav = document.getElementById("pj-nav-admin");
        const selectors = [
            document.getElementById("pj-user-switcher"),
            document.getElementById("pj-user-switcher-mobile")
        ].filter(Boolean);

        selectors.forEach(sel => {
            sel.innerHTML = "";
            const guestOpt = document.createElement("option");
            guestOpt.value = "";
            guestOpt.textContent = "مهمان (خارج‌شده)";
            sel.appendChild(guestOpt);

            db.users.forEach(u => {
                const opt = document.createElement("option");
                opt.value = u.id;
                opt.disabled = !u.isActive;
                const roleFa = u.role === "Admin" ? "مدیر" : "پژوهشگر";
                opt.textContent = `${u.fullName} (${roleFa})${!u.isActive ? " [غیرفعال]" : ""}`;
                sel.appendChild(opt);
            });

            sel.value = currentUser ? currentUser.id : "";
        });

        if (roleBadge) {
            if (!currentUser) {
                roleBadge.textContent = "مهمان";
                roleBadge.className = "text-[11px] font-medium px-2 py-0.5 rounded-full bg-paper border border-ink/15 text-ink/70";
            } else if (currentUser.role === "Admin") {
                roleBadge.textContent = "مدیر سامانه";
                roleBadge.className = "text-[11px] font-medium px-2 py-0.5 rounded-full bg-terracotta text-white";
            } else {
                roleBadge.textContent = "پژوهشگر";
                roleBadge.className = "text-[11px] font-medium px-2 py-0.5 rounded-full bg-sage text-ink";
            }
        }

        if (authLabel) {
            authLabel.textContent = currentUser ? currentUser.fullName.split(" ").slice(0, 2).join(" ") : "ورود / ثبت‌نام";
        }

        if (adminNav) {
            if (currentUser && currentUser.role === "Admin") {
                adminNav.classList.remove("opacity-60");
            } else {
                adminNav.classList.add("opacity-60");
            }
        }
    }

    function setupHeaderBehavior() {
        const header = document.getElementById("pj-header");
        const backTop = document.getElementById("pj-back-to-top");
        const menuBtn = document.getElementById("pj-mobile-menu-btn");
        const drawer = document.getElementById("pj-mobile-drawer");
        const iconOpen = document.getElementById("pj-menu-icon-open");
        const iconClose = document.getElementById("pj-menu-icon-close");

        function syncThemeLabels() {
            const isDark = document.documentElement.classList.contains("dark");
            const tIcon = document.getElementById("pj-theme-icon");
            const tLabel = document.getElementById("pj-theme-label");
            if (tIcon) tIcon.textContent = isDark ? "☀️" : "🌙";
            if (tLabel) tLabel.textContent = isDark ? "حالت روز" : "حالت شب";
        }
        syncThemeLabels();

        ["pj-theme-toggle", "pj-theme-toggle-mobile"].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener("click", () => {
                    const isDark = document.documentElement.classList.toggle("dark");
                    try { localStorage.setItem("pajuvia_theme", isDark ? "dark" : "light"); } catch (_) {}
                    syncThemeLabels();
                });
            }
        });

        let isDrawerOpen = false;
        let lastScrollY = window.scrollY;

        function setDrawer(open) {
            isDrawerOpen = open;
            if (!drawer || !menuBtn) return;
            drawer.classList.toggle("hidden", !open);
            menuBtn.setAttribute("aria-expanded", String(open));
            if (iconOpen && iconClose) {
                iconOpen.classList.toggle("hidden", open);
                iconClose.classList.toggle("hidden", !open);
            }
            if (open && header) header.classList.remove("-translate-y-full");
        }

        if (menuBtn) {
            menuBtn.addEventListener("click", () => setDrawer(!isDrawerOpen));
        }

        document.addEventListener("keydown", e => {
            if (e.key === "Escape" && isDrawerOpen) setDrawer(false);
        });

        window.addEventListener("scroll", () => {
            const currentY = window.scrollY;
            if (header && !isDrawerOpen) {
                if (currentY > 140 && currentY > lastScrollY) {
                    header.classList.add("-translate-y-full");
                } else {
                    header.classList.remove("-translate-y-full");
                }
            }
            if (backTop) {
                const show = currentY > 360;
                backTop.classList.toggle("opacity-0", !show);
                backTop.classList.toggle("pointer-events-none", !show);
                backTop.classList.toggle("translate-y-2", !show);
            }
            lastScrollY = currentY;
        }, { passive: true });

        if (backTop) {
            backTop.addEventListener("click", () => {
                window.scrollTo({ top: 0, behavior: "smooth" });
            });
        }

        const handleUserSwitch = e => {
            const res = PajuviaStore.setCurrentUser(e.target.value || null);
            if (!res.ok) {
                showToast(res.error, "error");
                populateHeaderControls();
                return;
            }
            populateHeaderControls();
            if (!res.user && !location.pathname.toLowerCase().startsWith("/account")) {
                location.replace("/Account/Auth");
                return;
            }
            showToast(res.user ? `کاربر فعال تغییر کرد: ${res.user.fullName}` : "از حساب کاربری خارج شدید.", "info");
            document.dispatchEvent(new CustomEvent("pajuvia:userChanged", { detail: res.user }));
        };

        ["pj-user-switcher", "pj-user-switcher-mobile"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener("change", handleUserSwitch);
        });

        ["pj-reset-btn", "pj-reset-btn-mobile"].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener("click", async () => {
                    await PajuviaStore.resetDemoData();
                    populateHeaderControls();
                    showToast("داده‌های نمونه JSON بازنشانی شدند؛ لطفاً وارد حساب کاربری شوید.", "success");
                    if (!location.pathname.toLowerCase().startsWith("/account")) {
                        setTimeout(() => location.replace("/Account/Auth"), 400);
                    } else {
                        document.dispatchEvent(new CustomEvent("pajuvia:dataReset"));
                    }
                });
            }
        });
    }

    function observeReveals() {
        const blocks = document.querySelectorAll(".reveal-block");
        if (!blocks.length) return;
        if (!("IntersectionObserver" in window)) {
            blocks.forEach(b => b.classList.add("is-visible"));
            return;
        }
        const obs = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        blocks.forEach(b => obs.observe(b));
    }

    function downloadTextFile(filename, content, mime = "application/json;charset=utf-8") {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    async function bootPage(onReady, options = {}) {
        const allowGuest = Boolean(options.allowGuest);
        setupHeaderBehavior();
        observeReveals();
        try {
            await PajuviaStore.init();
            populateHeaderControls();
            const currentUser = PajuviaStore.getCurrentUser();
            if (!allowGuest && !currentUser) {
                sessionStorage.setItem("pajuvia_return_url", location.pathname + location.search);
                location.replace("/Account/Auth");
                return;
            }
            if (typeof onReady === "function") onReady(PajuviaStore.getState());
            document.addEventListener("pajuvia:userChanged", () => {
                if (!allowGuest && !PajuviaStore.getCurrentUser()) {
                    location.replace("/Account/Auth");
                    return;
                }
                if (typeof onReady === "function") onReady(PajuviaStore.getState());
            });
            document.addEventListener("pajuvia:dataReset", () => {
                if (typeof onReady === "function") onReady(PajuviaStore.getState());
            });
        } catch (err) {
            showToast(err.message || "خطا در آماده‌سازی سامانه", "error");
        }
    }

    function getCsrfToken() {
        return document.querySelector('meta[name="csrf-token"]')?.getAttribute("content") || "";
    }

    async function validateOnServer(endpoint, dataOrFormData) {
        const isFormData = typeof FormData !== "undefined" && dataOrFormData instanceof FormData;
        const headers = {
            "RequestVerificationToken": getCsrfToken(),
            "X-Requested-With": "XMLHttpRequest"
        };
        if (!isFormData) {
            headers["Content-Type"] = "application/json";
        }
        try {
            const resp = await fetch(endpoint, {
                method: "POST",
                headers,
                body: isFormData ? dataOrFormData : JSON.stringify(dataOrFormData)
            });
            const json = await resp.json().catch(() => null);
            if (!resp.ok || !json || json.ok === false) {
                return {
                    ok: false,
                    error: json?.error || `اعتبارسنجی سرور ناموفق بود (HTTP ${resp.status}).`,
                    errors: json?.errors || []
                };
            }
            return json;
        } catch (_) {
            return {
                ok: false,
                error: "خطا در ارتباط با سرور جهت اعتبارسنجی ورودی.",
                errors: []
            };
        }
    }

    global.PajuviaUI = {
        STATUS_META,
        PERMISSION_LABELS,
        escapeHtml,
        formatFaDate,
        formatBytes,
        showToast,
        populateHeaderControls,
        observeReveals,
        downloadTextFile,
        validateOnServer,
        bootPage
    };
})(window);
