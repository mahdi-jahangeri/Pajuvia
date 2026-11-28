(function () {
    "use strict";

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const activeCard = document.getElementById("auth-active-card");
        const quickContainer = document.getElementById("quick-login-buttons");

        if (user) {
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
                render(PajuviaStore.getState());
                PajuviaUI.showToast(`ورود با حساب ${res.user.fullName}`, "success");
            });
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const loginForm = document.getElementById("login-form");
        const regForm = document.getElementById("register-form");
        const profileForm = document.getElementById("auth-profile-form");
        const logoutBtn = document.getElementById("auth-logout-btn");

        loginForm.addEventListener("submit", e => {
            e.preventDefault();
            const errEl = document.getElementById("login-error");
            errEl.classList.add("hidden");

            const email = document.getElementById("login-email").value.trim();
            const pass = document.getElementById("login-password").value;
            if (!email || !pass || pass.length < 6) {
                errEl.textContent = "لطفاً ایمیل معتبر و رمز عبور حداقل ۶ کاراکتری وارد کنید.";
                errEl.classList.remove("hidden");
                return;
            }
            const res = PajuviaStore.loginByEmail(email);
            if (!res.ok) {
                errEl.textContent = res.error;
                errEl.classList.remove("hidden");
                return;
            }
            PajuviaUI.populateHeaderControls();
            render(PajuviaStore.getState());
            PajuviaUI.showToast(`خوش آمدید، ${res.user.fullName}`, "success");
        });

        regForm.addEventListener("submit", e => {
            e.preventDefault();
            const errEl = document.getElementById("register-error");
            errEl.classList.add("hidden");

            const fullName = document.getElementById("reg-fullname").value;
            const email = document.getElementById("reg-email").value;
            const affiliation = document.getElementById("reg-affiliation").value;
            const pass = document.getElementById("reg-password").value;
            if (!pass || pass.length < 6) {
                errEl.textContent = "رمز عبور باید حداقل ۶ کاراکتر باشد.";
                errEl.classList.remove("hidden");
                return;
            }
            const res = PajuviaStore.registerUser({ fullName, email, affiliation });
            if (!res.ok) {
                errEl.textContent = res.error;
                errEl.classList.remove("hidden");
                return;
            }
            regForm.reset();
            PajuviaUI.populateHeaderControls();
            render(PajuviaStore.getState());
            PajuviaUI.showToast("حساب جدید با نقش پژوهشگر ایجاد و فعال شد.", "success");
        });

        profileForm.addEventListener("submit", e => {
            e.preventDefault();
            const res = PajuviaStore.updateProfile({
                fullName: document.getElementById("profile-fullname").value,
                affiliation: document.getElementById("profile-affiliation").value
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

    PajuviaUI.bootPage(render);
})();
