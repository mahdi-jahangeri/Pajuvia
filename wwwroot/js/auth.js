(function () {
    "use strict";

    function redirectAfterSignIn(user) {
        if (!user) return;
        const rawReturn = sessionStorage.getItem("pajuvia_return_url");
        sessionStorage.removeItem("pajuvia_return_url");
        if (user.role === "Admin") {
            location.href = (rawReturn && rawReturn.startsWith("/Admin")) ? rawReturn : "/Admin";
            return;
        }
        location.href = (rawReturn && !rawReturn.startsWith("/Admin") && !rawReturn.startsWith("/Account")) ? rawReturn : "/";
    }

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const activeCard = document.getElementById("auth-active-card");
        const guestBanner = document.getElementById("auth-guest-banner");
        const quickContainer = document.getElementById("quick-login-buttons");

        if (user) {
            if (guestBanner) guestBanner.classList.add("hidden");
            activeCard.classList.remove("hidden");
            document.getElementById("auth-current-name").textContent = user.fullName;
            document.getElementById("auth-current-email").textContent = `${user.email} · ${user.affiliation}`;
            const roleEl = document.getElementById("auth-current-role");
            roleEl.textContent = user.role === "Admin" ? "مدیر سامانه" : "پژوهشگر";
            roleEl.className = user.role === "Admin"
                ? "px-3 py-1 rounded-full text-xs font-medium bg-terracotta text-white"
                : "px-3 py-1 rounded-full text-xs font-medium bg-sage text-ink";
            document.getElementById("profile-fullname").value = user.fullName;
            document.getElementById("profile-affiliation").value = user.affiliation || "";
        } else {
            if (guestBanner) guestBanner.classList.remove("hidden");
            activeCard.classList.add("hidden");
        }

        quickContainer.innerHTML = db.users.map(u => `
            <button type="button" data-quick-uid="${u.id}" ${!u.isActive ? "disabled" : ""} class="px-3 py-1.5 rounded-full text-xs border border-ink/15 bg-paper hover:bg-ink hover:text-cream transition-colors disabled:opacity-40 cursor-pointer">
                ${PajuviaUI.escapeHtml(u.fullName)} (${u.role === "Admin" ? "مدیر" : "پژوهشگر"})
            </button>
        `).join("");

        quickContainer.querySelectorAll("[data-quick-uid]").forEach(btn => {
            btn.addEventListener("click", () => {
                const res = PajuviaStore.setCurrentUser(btn.getAttribute("data-quick-uid"));
                if (!res.ok) {
                    PajuviaUI.showToast(res.error, "error");
                    return;
                }
                PajuviaUI.populateHeaderControls();
                PajuviaUI.showToast(`ورود با حساب ${res.user.fullName}`, "success");
                redirectAfterSignIn(res.user);
            });
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const loginForm = document.getElementById("login-form");
        const regForm = document.getElementById("register-form");
        const profileForm = document.getElementById("auth-profile-form");
        const logoutBtn = document.getElementById("auth-logout-btn");

        loginForm.addEventListener("submit", async e => {
            e.preventDefault();
            const errEl = document.getElementById("login-error");
            errEl.classList.add("hidden");

            const email = document.getElementById("login-email").value.trim();
            const pass = document.getElementById("login-password").value;
            const srv = await PajuviaUI.validateOnServer("/Account/ValidateLogin", { email, password: pass });
            if (!srv.ok) {
                errEl.textContent = srv.error;
                errEl.classList.remove("hidden");
                return;
            }
            const res = PajuviaStore.loginByEmail(srv.normalizedEmail || email);
            if (!res.ok) {
                errEl.textContent = res.error;
                errEl.classList.remove("hidden");
                return;
            }
            PajuviaUI.populateHeaderControls();
            PajuviaUI.showToast(`خوش آمدید، ${res.user.fullName}`, "success");
            redirectAfterSignIn(res.user);
        });

        regForm.addEventListener("submit", async e => {
            e.preventDefault();
            const errEl = document.getElementById("register-error");
            errEl.classList.add("hidden");

            const fullName = document.getElementById("reg-fullname").value;
            const email = document.getElementById("reg-email").value;
            const affiliation = document.getElementById("reg-affiliation").value;
            const pass = document.getElementById("reg-password").value;
            const srv = await PajuviaUI.validateOnServer("/Account/ValidateRegister", {
                fullName,
                email,
                affiliation,
                password: pass
            });
            if (!srv.ok) {
                errEl.textContent = srv.error;
                errEl.classList.remove("hidden");
                return;
            }
            const res = PajuviaStore.registerUser({
                fullName: srv.fullName || fullName,
                email: srv.normalizedEmail || email,
                affiliation: srv.affiliation || affiliation
            });
            if (!res.ok) {
                errEl.textContent = res.error;
                errEl.classList.remove("hidden");
                return;
            }
            regForm.reset();
            PajuviaUI.populateHeaderControls();
            PajuviaUI.showToast("حساب جدید با نقش پژوهشگر ایجاد و فعال شد.", "success");
            redirectAfterSignIn(res.user);
        });

        profileForm.addEventListener("submit", async e => {
            e.preventDefault();
            const fullName = document.getElementById("profile-fullname").value;
            const affiliation = document.getElementById("profile-affiliation").value;
            const srv = await PajuviaUI.validateOnServer("/Account/ValidateProfile", { fullName, affiliation });
            if (!srv.ok) {
                PajuviaUI.showToast(srv.error, "error");
                return;
            }
            const res = PajuviaStore.updateProfile({
                fullName: srv.fullName || fullName,
                affiliation
            });
            if (!res.ok) {
                PajuviaUI.showToast(res.error, "error");
                return;
            }
            PajuviaUI.populateHeaderControls();
            render(PajuviaStore.getState());
            PajuviaUI.showToast("اطلاعات حساب با موفقیت به‌روزرسانی شد.", "success");
        });

        logoutBtn.addEventListener("click", () => {
            PajuviaStore.setCurrentUser(null);
            PajuviaUI.populateHeaderControls();
            render(PajuviaStore.getState());
            PajuviaUI.showToast("خروج امن انجام شد.", "info");
        });
    });

    PajuviaUI.bootPage(render, { allowGuest: true });
})();
