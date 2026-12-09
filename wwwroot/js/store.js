/**
 * Pajuvia Phase 2 Client-Side State & Business Rules Engine
 * Loads locked mock JSON (/data/pajuvia-db.json) and persists interactive changes in localStorage.
 * Enforces Business Rules BR-01 through BR-44 on the client for realistic Phase 2 evaluation.
 */
(function (global) {
    "use strict";

    const STORAGE_KEY = "pajuvia_phase2_db_v2";
    const SESSION_KEY = "pajuvia_phase2_current_user_v1";
    const DEFAULT_USER_ID = ""; // BR-01: Must sign in before using system features

    const ALLOWED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".docx", ".txt"];
    const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

    let state = null;
    let initPromise = null;

    function clone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function nowIso() {
        return new Date().toISOString();
    }

    function uid(prefix) {
        return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    }

    function normalizeText(value) {
        return (value || "").trim().replace(/\s+/g, " ").toLowerCase();
    }

    // FR-68 / BR-10: Canonical DOI normalization
    function canonicalizeDoi(doi) {
        if (!doi) return "";
        return String(doi)
            .trim()
            .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
            .replace(/^doi:\s*/i, "")
            .trim()
            .toLowerCase();
    }

    // FR-68 / BR-11: Persian/Arabic character normalization & Levenshtein similarity
    function normalizeTitleForSim(text) {
        return String(text || "")
            .replace(/[\u064B-\u065F\u0670]/g, "")
            .replace(/ك/g, "ک")
            .replace(/[يى]/g, "ی")
            .replace(/[إأآا]/g, "ا")
            .replace(/[^\p{L}\p{N}\s]/gu, " ")
            .trim()
            .replace(/\s+/g, " ")
            .toLowerCase();
    }

    function computeSimilarity(a, b) {
        if (!a || !b) return 0;
        if (a === b) return 1;
        const m = a.length, n = b.length;
        const dp = Array.from({ length: n + 1 }, (_, i) => i);
        for (let i = 1; i <= m; i++) {
            let prev = i - 1;
            dp[0] = i;
            for (let j = 1; j <= n; j++) {
                const temp = dp[j];
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
                prev = temp;
            }
        }
        return 1 - dp[n] / Math.max(m, n);
    }

    // FR-69 / BR-49: Allow only http/https URIs
    function validateExternalUrl(url) {
        if (!url || !String(url).trim()) return { ok: true, value: null };
        const raw = String(url).trim();
        try {
            const parsed = new URL(raw);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                return { ok: false, error: "آدرس لینک خارجی فقط باید با پروتکل معتبر http:// یا https:// باشد (BR-49)." };
            }
            return { ok: true, value: raw };
        } catch (_) {
            return { ok: false, error: "قالب آدرس لینک خارجی معتبر نیست (مثال: https://example.org/paper.pdf)." };
        }
    }

    // BR-50: Formula-safe CSV export stringifier
    function buildSafeCsv(headers, rows) {
        const cleanCell = v => {
            let s = String(v ?? "");
            if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
            return `"${s.replace(/"/g, '""')}"`;
        };
        const lines = [headers.map(cleanCell).join(",")];
        rows.forEach(r => lines.push(r.map(cleanCell).join(",")));
        return "\uFEFF" + lines.join("\r\n");
    }

    function saveState() {
        if (!state) return;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    async function init() {
        if (initPromise) return initPromise;
        initPromise = (async () => {
            const cached = localStorage.getItem(STORAGE_KEY);
            if (cached) {
                try {
                    const parsed = JSON.parse(cached);
                    if (parsed && parsed.schemaVersion === "1.0.0") {
                        state = parsed;
                        return state;
                    }
                } catch (_) {
                    localStorage.removeItem(STORAGE_KEY);
                }
            }

            const res = await fetch("/data/pajuvia-db.json", { cache: "no-store" });
            if (!res.ok) throw new Error("خطا در بارگذاری داده‌های JSON سامانه");
            state = await res.json();
            saveState();
            if (localStorage.getItem(SESSION_KEY) === null) {
                localStorage.setItem(SESSION_KEY, DEFAULT_USER_ID);
            }
            return state;
        })();
        return initPromise;
    }

    async function resetDemoData() {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.setItem(SESSION_KEY, DEFAULT_USER_ID);
        initPromise = null;
        state = null;
        return init();
    }

    function getState() {
        return state;
    }

    function getCurrentUserId() {
        const val = localStorage.getItem(SESSION_KEY);
        if (!val) return null;
        return val;
    }

    function getCurrentUser() {
        if (!state) return null;
        const id = getCurrentUserId();
        if (!id) return null;
        return state.users.find(u => u.id === id) || null;
    }

    function setCurrentUser(userId) {
        if (!userId) {
            localStorage.setItem(SESSION_KEY, "");
            return { ok: true, user: null };
        }
        const target = state.users.find(u => u.id === userId);
        if (!target) return { ok: false, error: "کاربر انتخاب‌شده یافت نشد." };
        if (!target.isActive) return { ok: false, error: "این حساب کاربری غیرفعال شده است." };
        localStorage.setItem(SESSION_KEY, target.id);
        return { ok: true, user: target };
    }

    function logActivity(actorUserId, actionType, entityType, entityId, metadataSummary, auditReason = null) {
        state.activityLogs.unshift({
            id: uid("log"),
            actorUserId,
            actionType,
            entityType,
            entityId,
            metadataSummary,
            auditReason: auditReason || null,
            createdAt: nowIso()
        });
    }

    function recordExternalApiEvent(provider, target, success, summary) {
        if (!state) return;
        const actor = getCurrentUser();
        logActivity(
            actor ? actor.id : "system",
            success ? "ExternalApiCall" : "ExternalApiError",
            provider,
            target || provider,
            summary || (success ? `فراخوانی موفق ${provider}` : `خطا در فراخوانی ${provider}`)
        );
        saveState();
    }

    function addNotification(userId, title, message, relatedUrl) {
        state.notifications.unshift({
            id: uid("notif"),
            userId,
            title,
            message,
            isRead: false,
            relatedUrl: relatedUrl || "/",
            createdAt: nowIso()
        });
    }

    // --- File validation (FR-40 / BR-33) ---
    function validateFile(fileName, fileSizeBytes) {
        const actor = getCurrentUser();
        const rejectFile = msg => {
            if (state && actor) {
                logActivity(actor.id, "FileValidationRejected", "File", fileName || "unknown", msg);
                saveState();
            }
            return { ok: false, error: msg };
        };
        if (!fileName) return rejectFile("نام فایل معتبر نیست.");
        const lower = fileName.toLowerCase();
        const dotIdx = lower.lastIndexOf(".");
        const ext = dotIdx >= 0 ? lower.slice(dotIdx) : "";
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
            return rejectFile(`فرمت فایل مجاز نیست. فرمت‌های مجاز: ${ALLOWED_EXTENSIONS.join(" , ")}`);
        }
        if (typeof fileSizeBytes === "number" && fileSizeBytes > MAX_FILE_BYTES) {
            return rejectFile("حجم فایل از حداکثر مجاز (۱۰ مگابایت) بیشتر است.");
        }
        if (typeof fileSizeBytes === "number" && fileSizeBytes <= 0) {
            return rejectFile("فایل خالی قابل ثبت نیست.");
        }
        return { ok: true };
    }

    // --- Auth & Account (FR-01 to FR-06 / BR-01 to BR-03) ---
    function registerUser({ fullName, email, affiliation }) {
        const cleanEmail = normalizeText(email);
        if (!fullName || !fullName.trim()) return { ok: false, error: "نام و نام خانوادگی الزامی است." };
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return { ok: false, error: "قالب ایمیل صحیح نیست." };
        }
        if (state.users.some(u => normalizeText(u.email) === cleanEmail)) {
            return { ok: false, error: "کاربری با این ایمیل قبلاً ثبت‌نام کرده است." };
        }
        // BR-02: Regular users always register as Researcher
        const newUser = {
            id: uid("u"),
            fullName: fullName.trim(),
            email: cleanEmail,
            role: "Researcher",
            isActive: true,
            affiliation: (affiliation || "پژوهشگر مستقل").trim(),
            createdAt: nowIso()
        };
        state.users.push(newUser);
        localStorage.setItem(SESSION_KEY, newUser.id);
        logActivity(newUser.id, "UserRegistered", "User", newUser.id, "ثبت‌نام کاربر جدید با نقش پژوهشگر");
        saveState();
        return { ok: true, user: newUser };
    }

    function loginByEmail(email) {
        const cleanEmail = normalizeText(email);
        const user = state.users.find(u => normalizeText(u.email) === cleanEmail);
        if (!user) return { ok: false, error: "حساب کاربری با این ایمیل یافت نشد." };
        if (!user.isActive) return { ok: false, error: "حساب کاربری غیرفعال است و امکان ورود ندارد." };
        localStorage.setItem(SESSION_KEY, user.id);
        return { ok: true, user };
    }

    function updateProfile({ fullName, affiliation }) {
        const user = getCurrentUser();
        if (!user) return { ok: false, error: "ابتدا وارد حساب کاربری شوید." };
        if (!fullName || !fullName.trim()) return { ok: false, error: "نام نمایشی نمی‌تواند خالی باشد." };
        user.fullName = fullName.trim();
        user.affiliation = (affiliation || "").trim() || user.affiliation;
        saveState();
        return { ok: true, user };
    }

    // --- Categories & Tags (FR-07, FR-52, BR-24, BR-39) ---
    function createCategory({ name, description, colorToken }) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") return { ok: false, error: "فقط مدیر سامانه مجاز به تعریف دسته‌بندی است." };
        if (!name || !name.trim()) return { ok: false, error: "نام دسته‌بندی الزامی است." };
        if (state.categories.some(c => normalizeText(c.name) === normalizeText(name))) {
            return { ok: false, error: "دسته‌بندی با این نام از قبل وجود دارد." };
        }
        const cat = {
            id: uid("cat"),
            name: name.trim(),
            slug: normalizeText(name).replace(/\s+/g, "-"),
            description: (description || "").trim(),
            colorToken: colorToken || "sky",
            createdAt: nowIso()
        };
        state.categories.push(cat);
        logActivity(actor.id, "CategoryCreated", "Category", cat.id, `ایجاد دسته‌بندی ${cat.name}`);
        saveState();
        return { ok: true, category: cat };
    }

    function updateCategory(catId, { name, description, colorToken }) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") return { ok: false, error: "فقط مدیر سامانه مجاز است." };
        const cat = state.categories.find(c => c.id === catId);
        if (!cat) return { ok: false, error: "دسته‌بندی یافت نشد." };
        if (!name || !name.trim()) return { ok: false, error: "نام دسته‌بندی الزامی است." };
        cat.name = name.trim();
        cat.description = (description || "").trim();
        if (colorToken) cat.colorToken = colorToken;
        saveState();
        return { ok: true, category: cat };
    }

    function deleteCategory(catId, targetCategoryId = null) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") return { ok: false, error: "فقط مدیر سامانه مجاز است." };
        const connected = state.articles.filter(a => a.categoryId === catId);
        if (connected.length > 0) {
            if (!targetCategoryId || targetCategoryId === catId) {
                return {
                    ok: false,
                    requiresTransfer: true,
                    connectedCount: connected.length,
                    error: `این دسته‌بندی دارای ${connected.length} مقاله متصل است. برای حذف، ابتدا دسته‌بندی جایگزین را انتخاب کنید (BR-46 / FR-71).`
                };
            }
            const targetCat = state.categories.find(c => c.id === targetCategoryId);
            if (!targetCat) return { ok: false, error: "دسته‌بندی مقصد معتبر نیست." };
            connected.forEach(a => { a.categoryId = targetCategoryId; a.updatedAt = nowIso(); });
            logActivity(actor.id, "CategoryMergedAndDeleted", "Category", catId, `انتقال ${connected.length} مقاله به «${targetCat.name}» و حذف دسته‌بندی`);
        } else {
            logActivity(actor.id, "CategoryDeleted", "Category", catId, "حذف دسته‌بندی بدون مقاله متصل");
        }
        state.categories = state.categories.filter(c => c.id !== catId);
        saveState();
        return { ok: true, transferredCount: connected.length };
    }

    function addTagToArticle(articleId, tagName) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد حساب کاربری شوید." };
        const clean = (tagName || "").trim();
        if (!clean) return { ok: false, error: "عنوان برچسب خالی است." };

        let tag = state.tags.find(t => t.ownerUserId === actor.id && normalizeText(t.name) === normalizeText(clean));
        if (!tag) {
            tag = { id: uid("tag"), name: clean, ownerUserId: actor.id, createdAt: nowIso() };
            state.tags.push(tag);
        }
        const exists = state.articleTags.some(at => at.articleId === articleId && at.tagId === tag.id);
        if (!exists) {
            state.articleTags.push({
                id: uid("at"),
                articleId,
                tagId: tag.id,
                assignedByUserId: actor.id,
                createdAt: nowIso()
            });
            saveState();
        }
        return { ok: true, tag };
    }

    function removeTagFromArticle(articleId, tagId) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const tag = state.tags.find(t => t.id === tagId);
        if (tag && tag.ownerUserId !== actor.id && actor.role !== "Admin") {
            return { ok: false, error: "هر پژوهشگر فقط برچسب‌های متعلق به خود را مدیریت می‌کند (BR-39)." };
        }
        state.articleTags = state.articleTags.filter(at => !(at.articleId === articleId && at.tagId === tagId));
        saveState();
        return { ok: true };
    }

    // --- Articles CRUD & DOI Uniqueness (FR-08 to FR-16, FR-68, FR-69, BR-07 to BR-15, BR-42, BR-49) ---
    function checkDuplicateArticle({ id, doi, title, year }) {
        const canonDoi = canonicalizeDoi(doi);
        if (canonDoi) {
            const dup = state.articles.find(a =>
                !a.isDeleted &&
                a.id !== id &&
                a.doi &&
                canonicalizeDoi(a.doi) === canonDoi
            );
            if (dup) {
                return {
                    blocked: true,
                    reason: `مقاله فعال با DOI کانونیک یکسان قبلاً ثبت شده است: «${dup.title}» (BR-10 / FR-14 / FR-68).`
                };
            }
        }
        // BR-11 / FR-68: When no DOI, check normalized title similarity (>= 0.80) and year (±1)
        const cleanTitle = normalizeTitleForSim(title);
        const yr = Number(year);
        if (!canonDoi && cleanTitle && yr) {
            const similar = state.articles.find(a =>
                !a.isDeleted &&
                a.id !== id &&
                Math.abs(Number(a.year) - yr) <= 1 &&
                computeSimilarity(normalizeTitleForSim(a.title), cleanTitle) >= 0.80
            );
            if (similar) {
                return {
                    blocked: false,
                    warning: `هشدار احتمال تشابه (BR-11 / FR-68): مقاله‌ای با عنوان مشابه و بازه سال (±۱) («${similar.title}» - ${similar.year}) در کتابخانه وجود دارد.`
                };
            }
        }
        return { blocked: false, warning: null };
    }

    function saveArticle(payload, forceWithoutDoiWarning = false) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "برای ثبت یا ویرایش مقاله باید وارد حساب کاربری شوید (BR-01)." };

        const isEdit = Boolean(payload.id);
        let existing = null;
        if (isEdit) {
            existing = state.articles.find(a => a.id === payload.id);
            if (!existing) return { ok: false, error: "مقاله موردنظر یافت نشد." };
            // BR-08: Only creator or Admin can edit
            if (existing.createdByUserId !== actor.id && actor.role !== "Admin") {
                return { ok: false, error: "فقط ثبت‌کننده مقاله یا مدیر سامانه مجاز به ویرایش مشخصات اصلی مقاله است (BR-08)." };
            }
        }
        // BR-05 / FR-08: Admin has full operational authority alongside Researcher

        const title = (payload.title || "").trim();
        const authors = Array.isArray(payload.authors)
            ? payload.authors.map(x => x.trim()).filter(Boolean)
            : (payload.authorsText || "").split(",").map(x => x.trim()).filter(Boolean);
        const year = parseInt(payload.year, 10);
        const rawDoi = (payload.doi || "").trim();
        const doi = rawDoi ? canonicalizeDoi(rawDoi) : null;
        const journal = (payload.journal || "").trim();
        const abstract = (payload.abstract || "").trim();
        const categoryId = payload.categoryId || state.categories[0]?.id;

        if (!title) return { ok: false, error: "عنوان مقاله الزامی است." };
        if (authors.length === 0) return { ok: false, error: "حداقل یک نویسنده وارد کنید." };
        if (!year || year < 1900 || year > 2100) return { ok: false, error: "سال انتشار معتبر نیست." };
        if (doi && !/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(doi)) {
            return { ok: false, error: "فرمت DOI معتبر نیست (مثال صحیح: 10.1145/3613904.3642123)." };
        }
        const urlCheck = validateExternalUrl(payload.externalUrl);
        if (!urlCheck.ok) return urlCheck;

        const dupCheck = checkDuplicateArticle({ id: existing?.id, doi, title, year });
        if (dupCheck.blocked) return { ok: false, error: dupCheck.reason };
        if (dupCheck.warning && !forceWithoutDoiWarning) {
            return { ok: false, requiresWarningConfirm: true, warning: dupCheck.warning };
        }

        if (payload.fileMeta) {
            const fv = validateFile(payload.fileMeta.fileName, payload.fileMeta.fileSizeBytes);
            if (!fv.ok) return fv;
        }

        const ts = nowIso();
        let articleRecord;
        if (isEdit) {
            existing.title = title;
            existing.authors = authors;
            existing.year = year;
            existing.doi = doi;
            existing.journal = journal;
            existing.abstract = abstract;
            existing.externalUrl = urlCheck.value;
            existing.categoryId = categoryId;
            existing.updatedAt = ts;
            articleRecord = existing;
            logActivity(actor.id, "ArticleUpdated", "Article", existing.id, `ویرایش فراداده مقاله ${existing.id}`);
        } else {
            const artId = uid("art");
            const fileId = uid("af");
            const hasFullText = Boolean(payload.sampleText && payload.sampleText.trim());
            const sections = hasFullText
                ? [
                    {
                        sectionId: uid("sec"),
                        pageNumber: 1,
                        heading: "۱. متن ثبت‌شده مقاله",
                        paragraphs: payload.sampleText.trim().split(/\n+/).map((p, idx) => ({
                            id: `${artId}-p-${idx + 1}`,
                            text: p.trim()
                        })).filter(p => p.text)
                    }
                ]
                : [
                    {
                        sectionId: uid("sec"),
                        pageNumber: 1,
                        heading: "۱. چکیده و کلیات پژوهش",
                        paragraphs: [
                            {
                                id: `${artId}-p-1`,
                                text: abstract || "متن کامل این مقاله آماده مطالعه و حاشیه‌نویسی است. پژوهشگر می‌تواند بخش‌های موردنظر را انتخاب کرده و هایلایت، زیرخط یا یادداشت متصل به متن ثبت کند."
                            }
                        ]
                    }
                ];

            const fileRecord = {
                id: fileId,
                articleId: artId,
                versionNumber: 1,
                fileName: payload.fileMeta?.fileName || `${artId}_article.pdf`,
                fileType: payload.fileMeta?.fileType || "application/pdf",
                fileSizeBytes: payload.fileMeta?.fileSizeBytes || 1024000,
                externalUrl: urlCheck.value,
                isPrimary: true,
                uploadedByUserId: actor.id,
                uploadedAt: ts,
                fullTextSections: sections
            };
            state.articleFiles.push(fileRecord);

            articleRecord = {
                id: artId,
                title,
                authors,
                year,
                doi,
                journal: journal || "ثبت دستی",
                abstract: abstract || "ثبت‌شده توسط کاربر",
                categoryId,
                createdByUserId: actor.id,
                externalUrl: urlCheck.value,
                currentFileVersionId: fileId,
                isDeleted: false,
                deletedAt: null,
                restoredAt: null,
                createdAt: ts,
                updatedAt: ts
            };
            state.articles.unshift(articleRecord);
            logActivity(actor.id, "ArticleCreated", "Article", artId, `ثبت مقاله جدید ${artId}`);
        }

        // Optional: upload a new file version during edit (to demonstrate BR-36/BR-37)
        if (isEdit && payload.fileMeta) {
            const existingFiles = state.articleFiles.filter(f => f.articleId === articleRecord.id);
            const nextVer = existingFiles.reduce((m, f) => Math.max(m, f.versionNumber), 0) + 1;
            const newFileId = uid("af");
            const newSections = payload.sampleText && payload.sampleText.trim()
                ? [
                    {
                        sectionId: uid("sec"),
                        pageNumber: 1,
                        heading: `۱. متن نسخه جدید (${nextVer})`,
                        paragraphs: payload.sampleText.trim().split(/\n+/).map((p, idx) => ({
                            id: `${articleRecord.id}-v${nextVer}-p-${idx + 1}`,
                            text: p.trim()
                        })).filter(p => p.text)
                    }
                ]
                : clone(existingFiles[existingFiles.length - 1]?.fullTextSections || []);

            state.articleFiles.push({
                id: newFileId,
                articleId: articleRecord.id,
                versionNumber: nextVer,
                fileName: payload.fileMeta.fileName,
                fileType: payload.fileMeta.fileType || "application/pdf",
                fileSizeBytes: payload.fileMeta.fileSizeBytes || 1200000,
                externalUrl: payload.externalUrl ? payload.externalUrl.trim() : null,
                isPrimary: true,
                uploadedByUserId: actor.id,
                uploadedAt: ts,
                fullTextSections: newSections
            });
            articleRecord.currentFileVersionId = newFileId;
        }

        saveState();
        return { ok: true, article: articleRecord };
    }

    function softDeleteArticle(articleId) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const art = state.articles.find(a => a.id === articleId);
        if (!art) return { ok: false, error: "مقاله یافت نشد." };
        if (art.createdByUserId !== actor.id && actor.role !== "Admin") {
            return { ok: false, error: "فقط ثبت‌کننده مقاله یا مدیر مجاز به حذف نرم است (BR-08)." };
        }
        const ts = nowIso();
        art.isDeleted = true;
        art.deletedAt = ts;
        art.updatedAt = ts;
        // BR-14: Revoke active shares so restoring later does NOT auto-reactivate them
        state.articleShares.forEach(s => {
            if (s.articleId === articleId && s.status === "Active") {
                s.status = "Revoked";
                s.revokedAt = ts;
            }
        });
        logActivity(actor.id, "ArticleSoftDeleted", "Article", articleId, `حذف نرم مقاله ${articleId}`);
        saveState();
        return { ok: true };
    }

    function restoreArticle(articleId) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") {
            return { ok: false, error: "فقط مدیر سامانه مجاز به بازیابی مقاله حذف‌شده است (BR-13)." };
        }
        const art = state.articles.find(a => a.id === articleId && a.isDeleted);
        if (!art) return { ok: false, error: "مقاله حذف‌شده یافت نشد." };
        // BR-10 / BR-42: Ensure restoring does not violate active Canonical DOI uniqueness
        if (art.doi) {
            const canonTarget = canonicalizeDoi(art.doi);
            const activeConflict = state.articles.find(a =>
                !a.isDeleted &&
                a.id !== art.id &&
                a.doi &&
                canonicalizeDoi(a.doi) === canonTarget
            );
            if (activeConflict) {
                logActivity(actor.id, "BlockedRestoreDoi", "Article", articleId, `انسداد بازیابی ${articleId} به علت تداخل DOI با ${activeConflict.id}`);
                saveState();
                return {
                    ok: false,
                    error: `امکان بازیابی وجود ندارد: در حال حاضر مقاله فعال دیگری («${activeConflict.title}») با همین DOI ثبت شده است (BR-10 / BR-42).`
                };
            }
        }
        art.isDeleted = false;
        art.deletedAt = null;
        art.restoredAt = nowIso();
        art.updatedAt = nowIso();
        // BR-14: Prior revoked shares remain revoked!
        logActivity(actor.id, "ArticleRestored", "Article", articleId, `بازیابی مقاله ${articleId} (اشتراک‌های قبلی غیرفعال باقی ماندند)`);
        addNotification(art.createdByUserId, "بازیابی مقاله", `مقاله «${art.title}» توسط مدیر سامانه بازیابی شد.`, `/Articles/Reader/${art.id}`);
        saveState();
        return { ok: true, article: art };
    }

    // --- Reading List & Reading Status (FR-19 to FR-22, FR-54, BR-16 to BR-20, BR-51) ---
    function getUserReadingRecord(articleId, userId = getCurrentUserId()) {
        if (!userId) return null;
        return state.userArticles.find(ua => ua.userId === userId && ua.articleId === articleId) || null;
    }

    function addToReadingList(articleId, initialStatus = "Queued") {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const existing = getUserReadingRecord(articleId, actor.id);
        if (existing) {
            return { ok: false, error: "این مقاله قبلاً در فهرست مطالعه شخصی شما ثبت شده است (BR-17)." };
        }
        const ts = nowIso();
        const rec = {
            id: uid("ua"),
            userId: actor.id,
            articleId,
            readingStatus: initialStatus,
            statusChangedAt: ts,
            lastPageNumber: 1,
            lastSectionHeading: "شروع مطالعه",
            addedAt: ts,
            updatedAt: ts
        };
        state.userArticles.push(rec);
        saveState();
        return { ok: true, record: rec };
    }

    function updateReadingStatus(articleId, status, pageNumber, sectionHeading, bookmarkOnly = false) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const valid = ["Queued", "Reading", "Completed"];
        if (!valid.includes(status)) return { ok: false, error: "وضعیت مطالعه نامعتبر است (BR-18)." };
        let rec = getUserReadingRecord(articleId, actor.id);
        const ts = nowIso();
        if (!rec) {
            rec = {
                id: uid("ua"),
                userId: actor.id,
                articleId,
                readingStatus: status,
                statusChangedAt: ts,
                lastPageNumber: pageNumber ? Number(pageNumber) : 1,
                lastSectionHeading: sectionHeading || "شروع مطالعه",
                addedAt: ts,
                updatedAt: ts
            };
            state.userArticles.push(rec);
        } else {
            // BR-51: Only update statusChangedAt when status actually changes or not bookmarkOnly
            if (!bookmarkOnly && rec.readingStatus !== status) {
                rec.statusChangedAt = ts;
            }
            rec.readingStatus = status;
            if (pageNumber) rec.lastPageNumber = Number(pageNumber);
            if (sectionHeading) rec.lastSectionHeading = sectionHeading;
            rec.updatedAt = ts;
        }
        saveState();
        return { ok: true, record: rec };
    }

    function removeFromReadingList(articleId) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        state.userArticles = state.userArticles.filter(ua => !(ua.userId === actor.id && ua.articleId === articleId));
        saveState();
        return { ok: true };
    }

    // --- Summaries, Notes & Attachments (FR-23 to FR-27, FR-40, FR-73, BR-05, BR-21, BR-47, BR-52) ---
    function saveSummary({ id, articleId, title, content, attachment, auditReason, expectedUpdatedAt }) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        if (!articleId || !title?.trim() || !content?.trim()) {
            return { ok: false, error: "مقاله، عنوان خلاصه و متن خلاصه الزامی هستند." };
        }
        if (attachment) {
            const fv = validateFile(attachment.fileName, attachment.fileSizeBytes);
            if (!fv.ok) return fv;
        }

        const ts = nowIso();
        let rec;
        if (id) {
            rec = state.summaries.find(s => s.id === id);
            if (!rec) return { ok: false, error: "خلاصه یافت نشد." };
            if (!canUserEditContent(actor.id, rec.articleId, "Summary", rec.id, rec.authorUserId)) {
                return { ok: false, error: "شما مجوز ویرایش این خلاصه را ندارید." };
            }
            if (expectedUpdatedAt && rec.updatedAt && rec.updatedAt !== expectedUpdatedAt) {
                return { ok: false, error: "تعارض هم‌زمانی (BR-47): این خلاصه پیش‌تر توسط کاربر دیگری تغییر یافته است. صفحه را بازخوانی کنید." };
            }
            const isAdminOversight = actor.role === "Admin" && rec.authorUserId !== actor.id;
            if (isAdminOversight && (!auditReason || !auditReason.trim())) {
                return { ok: false, error: "برای ویرایش نظارتی محتوای خصوصی دیگران وارد کردن دلیل ممیزی الزامی است (BR-05 / BR-52)." };
            }
            rec.title = title.trim();
            rec.content = content.trim();
            rec.updatedAt = ts;
            if (isAdminOversight) {
                logActivity(actor.id, "AdminContentOversight", "Summary", rec.id, `ویرایش نظارتی خلاصه ${rec.id} متعلق به ${rec.authorUserId}`, auditReason.trim());
            }
        } else {
            rec = {
                id: uid("sum"),
                articleId,
                authorUserId: actor.id,
                title: title.trim(),
                content: content.trim(),
                isPrivate: true, // BR-21
                createdAt: ts,
                updatedAt: ts
            };
            state.summaries.unshift(rec);
        }

        if (attachment) {
            state.summaryAttachments.push({
                id: uid("sa"),
                summaryId: rec.id,
                fileName: attachment.fileName,
                fileType: attachment.fileType || "application/octet-stream",
                fileSizeBytes: attachment.fileSizeBytes,
                uploadedAt: ts
            });
        }
        saveState();
        return { ok: true, summary: rec };
    }

    function deleteSummary(summaryId, auditReason = null) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const rec = state.summaries.find(s => s.id === summaryId);
        if (!rec || (rec.authorUserId !== actor.id && actor.role !== "Admin")) {
            return { ok: false, error: "فقط مالک خلاصه یا مدیر ناظر مجاز به حذف آن است (BR-29 / BR-05)." };
        }
        const isAdminOversight = actor.role === "Admin" && rec.authorUserId !== actor.id;
        if (isAdminOversight) {
            if (!auditReason || !auditReason.trim()) {
                return { ok: false, error: "برای حذف نظارتی خلاصه کاربر دیگر وارد کردن دلیل ممیزی الزامی است (BR-52)." };
            }
            logActivity(actor.id, "AdminContentOversight", "Summary", rec.id, `حذف نظارتی خلاصه ${rec.id} متعلق به ${rec.authorUserId}`, auditReason.trim());
        }
        state.summaries = state.summaries.filter(s => s.id !== summaryId);
        state.summaryAttachments = state.summaryAttachments.filter(a => a.summaryId !== summaryId);
        state.sharedContentPermissions = state.sharedContentPermissions.filter(p => !(p.contentType === "Summary" && p.contentId === summaryId));
        saveState();
        return { ok: true };
    }

    function saveNote({ id, articleId, title, content, pageNumber, sectionLabel, auditReason, expectedUpdatedAt }) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        if (!articleId || !title?.trim() || !content?.trim()) {
            return { ok: false, error: "مقاله، عنوان یادداشت و متن آن الزامی هستند." };
        }
        const ts = nowIso();
        let rec;
        if (id) {
            rec = state.notes.find(n => n.id === id);
            if (!rec) return { ok: false, error: "یادداشت یافت نشد." };
            if (!canUserEditContent(actor.id, rec.articleId, "Note", rec.id, rec.authorUserId)) {
                return { ok: false, error: "شما مجوز ویرایش این یادداشت را ندارید." };
            }
            if (expectedUpdatedAt && rec.updatedAt && rec.updatedAt !== expectedUpdatedAt) {
                return { ok: false, error: "تعارض هم‌زمانی (BR-47): این یادداشت پیش‌تر تغییر یافته است." };
            }
            const isAdminOversight = actor.role === "Admin" && rec.authorUserId !== actor.id;
            if (isAdminOversight && (!auditReason || !auditReason.trim())) {
                return { ok: false, error: "برای ویرایش نظارتی یادداشت کاربر دیگر وارد کردن دلیل ممیزی الزامی است (BR-52)." };
            }
            rec.title = title.trim();
            rec.content = content.trim();
            rec.pageNumber = Number(pageNumber) || rec.pageNumber;
            rec.sectionLabel = (sectionLabel || "").trim() || rec.sectionLabel;
            rec.updatedAt = ts;
            if (isAdminOversight) {
                logActivity(actor.id, "AdminContentOversight", "Note", rec.id, `ویرایش نظارتی یادداشت ${rec.id} متعلق به ${rec.authorUserId}`, auditReason.trim());
            }
        } else {
            rec = {
                id: uid("note"),
                articleId,
                authorUserId: actor.id,
                title: title.trim(),
                content: content.trim(),
                pageNumber: Number(pageNumber) || 1,
                sectionLabel: (sectionLabel || "بخش عمومی").trim(),
                isPrivate: true, // BR-21
                createdAt: ts,
                updatedAt: ts
            };
            state.notes.unshift(rec);
        }
        saveState();
        return { ok: true, note: rec };
    }

    function deleteNote(noteId, auditReason = null) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const rec = state.notes.find(n => n.id === noteId);
        if (!rec || (rec.authorUserId !== actor.id && actor.role !== "Admin")) {
            return { ok: false, error: "فقط مالک یا مدیر ناظر مجاز به حذف است." };
        }
        const isAdminOversight = actor.role === "Admin" && rec.authorUserId !== actor.id;
        if (isAdminOversight) {
            if (!auditReason || !auditReason.trim()) {
                return { ok: false, error: "برای حذف نظارتی یادداشت کاربر دیگر دلیل ممیزی الزامی است (BR-52)." };
            }
            logActivity(actor.id, "AdminContentOversight", "Note", rec.id, `حذف نظارتی یادداشت ${rec.id} متعلق به ${rec.authorUserId}`, auditReason.trim());
        }
        state.notes = state.notes.filter(n => n.id !== noteId);
        state.sharedContentPermissions = state.sharedContentPermissions.filter(p => !(p.contentType === "Note" && p.contentId === noteId));
        saveState();
        return { ok: true };
    }

    // --- Text Annotations (FR-56 to FR-60, FR-72 / BR-35 to BR-37) ---
    function addTextAnnotation(payload) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        if (!payload.selectedText || payload.endOffset <= payload.startOffset) {
            return { ok: false, error: "ابتدا بخشی از متن مقاله را انتخاب کنید." };
        }
        const ts = nowIso();
        const ann = {
            id: uid("ann"),
            articleId: payload.articleId,
            articleFileId: payload.articleFileId,
            fileVersionNumber: payload.fileVersionNumber,
            authorUserId: actor.id,
            type: payload.type, // Highlight | Underline | TextNote
            pageNumber: Number(payload.pageNumber) || 1,
            sectionId: payload.sectionId,
            paragraphId: payload.paragraphId,
            startOffset: Number(payload.startOffset),
            endOffset: Number(payload.endOffset),
            selectedText: payload.selectedText,
            noteText: payload.type === "TextNote" ? (payload.noteText || "").trim() : null,
            color: payload.color || "gold",
            isPrivate: true, // BR-35
            isLocationUnresolved: false,
            createdAt: ts,
            updatedAt: ts
        };
        state.textAnnotations.unshift(ann);
        saveState();
        return { ok: true, annotation: ann };
    }

    function updateTextAnnotationNote(annId, noteText, auditReason = null) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const ann = state.textAnnotations.find(a => a.id === annId);
        if (!ann || (ann.authorUserId !== actor.id && actor.role !== "Admin")) {
            return { ok: false, error: "فقط ایجادکننده حاشیه‌نویسی یا مدیر ناظر مجاز به ویرایش است." };
        }
        if (actor.role === "Admin" && ann.authorUserId !== actor.id) {
            if (!auditReason || !auditReason.trim()) {
                return { ok: false, error: "برای ویرایش نظارتی حاشیه‌نویسی کاربر دیگر دلیل ممیزی الزامی است (BR-52)." };
            }
            logActivity(actor.id, "AdminContentOversight", "TextAnnotation", ann.id, `ویرایش نظارتی حاشیه‌نویسی ${ann.id}`, auditReason.trim());
        }
        ann.noteText = (noteText || "").trim();
        ann.updatedAt = nowIso();
        saveState();
        return { ok: true, annotation: ann };
    }

    function deleteTextAnnotation(annId, auditReason = null) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const ann = state.textAnnotations.find(a => a.id === annId);
        if (!ann || (ann.authorUserId !== actor.id && actor.role !== "Admin")) {
            return { ok: false, error: "فقط ایجادکننده یا مدیر ناظر مجاز به حذف است." };
        }
        if (actor.role === "Admin" && ann.authorUserId !== actor.id) {
            if (!auditReason || !auditReason.trim()) {
                return { ok: false, error: "برای حذف نظارتی حاشیه‌نویسی کاربر دیگر دلیل ممیزی الزامی است (BR-52)." };
            }
            logActivity(actor.id, "AdminContentOversight", "TextAnnotation", ann.id, `حذف نظارتی حاشیه‌نویسی ${ann.id}`, auditReason.trim());
        }
        state.textAnnotations = state.textAnnotations.filter(a => a.id !== annId);
        state.sharedContentPermissions = state.sharedContentPermissions.filter(p => !(p.contentType === "TextAnnotation" && p.contentId === annId));
        saveState();
        return { ok: true };
    }

    // --- Sharing & Permissions (FR-28 to FR-35, FR-76 / BR-22 to BR-32, BR-38, BR-05) ---
    function canUserEditContent(userId, articleId, contentType, contentId, authorUserId) {
        const actor = state.users.find(u => u.id === userId);
        if (actor && actor.role === "Admin") return true; // BR-05 / FR-73: Full Admin Oversight
        if (userId === authorUserId) return true;
        const share = state.articleShares.find(s =>
            s.articleId === articleId &&
            s.recipientUserId === userId &&
            s.status === "Active" &&
            s.permissionLevel === "CollaborateAndEdit"
        );
        if (!share) return false;
        return state.sharedContentPermissions.some(p =>
            p.articleShareId === share.id &&
            p.contentType === contentType &&
            p.contentId === contentId &&
            p.isAllowed
        );
    }

    function createShare({ articleId, recipientUserId, permissionLevel }) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const art = state.articles.find(a => a.id === articleId && !a.isDeleted);
        if (!art) return { ok: false, error: "مقاله فعال یافت نشد." };
        // BR-25: Cannot share with self
        if (recipientUserId === actor.id) {
            return { ok: false, error: "اشتراک‌گذاری با حساب کاربری خودتان مجاز نیست (BR-25)." };
        }
        const recUser = state.users.find(u => u.id === recipientUserId && u.isActive);
        if (!recUser) return { ok: false, error: "کاربر گیرنده معتبر نیست." };
        // BR-26: Fixed 3-tuple uniqueness per (ArticleId, OwnerUserId, RecipientUserId) Active
        const activeDup = state.articleShares.find(s =>
            s.articleId === articleId &&
            s.ownerUserId === actor.id &&
            s.recipientUserId === recipientUserId &&
            s.status === "Active"
        );
        if (activeDup) {
            return { ok: false, error: "شما پیش‌تر برای این مقاله و این گیرنده یک اشتراک فعال ثبت کرده‌اید (BR-26)." };
        }

        const share = {
            id: uid("sh"),
            articleId,
            ownerUserId: actor.id,
            recipientUserId,
            permissionLevel,
            status: "Active",
            createdAt: nowIso(),
            revokedAt: null
        };
        state.articleShares.unshift(share);
        logActivity(actor.id, "ShareCreated", "ArticleShare", share.id, `اشتراک مقاله ${articleId} با سطح ${permissionLevel}`);
        addNotification(recipientUserId, "اشتراک جدید مقاله", `${actor.fullName} مقاله «${art.title}» را با شما به اشتراک گذاشت.`, "/Shares");
        saveState();
        return { ok: true, share };
    }

    function toggleSharedContentPermission(shareId, contentType, contentId, isAllowed) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const share = state.articleShares.find(s => s.id === shareId);
        if (!share || (share.ownerUserId !== actor.id && actor.role !== "Admin")) {
            return { ok: false, error: "فقط مالک اشتراک یا مدیر ناظر می‌تواند مجوز محتوای خصوصی را تعیین کند (BR-23 / BR-38)." };
        }
        if (actor.role === "Admin" && share.ownerUserId !== actor.id) {
            logActivity(actor.id, "AdminContentOversight", "SharedContentPermission", shareId, `تغییر نظارتی مجوز قلم ${contentType}:${contentId} در اشتراک ${shareId}`, "مدیریت نظارتی اشتراک");
        }
        let perm = state.sharedContentPermissions.find(p =>
            p.articleShareId === shareId &&
            p.contentType === contentType &&
            p.contentId === contentId
        );
        if (perm) {
            perm.isAllowed = Boolean(isAllowed);
        } else {
            perm = {
                id: uid("scp"),
                articleShareId: shareId,
                contentType,
                contentId,
                grantedByUserId: actor.id,
                isAllowed: Boolean(isAllowed),
                createdAt: nowIso()
            };
            state.sharedContentPermissions.push(perm);
        }
        saveState();
        return { ok: true, permission: perm };
    }

    function revokeShare(shareId, auditReason = null) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const share = state.articleShares.find(s => s.id === shareId);
        if (!share || (share.ownerUserId !== actor.id && actor.role !== "Admin")) {
            return { ok: false, error: "فقط صاحب اشتراک یا مدیر ناظر می‌تواند آن را لغو کند (BR-30)." };
        }
        const art = state.articles.find(a => a.id === share.articleId);
        share.status = "Revoked";
        share.revokedAt = nowIso();
        // BR-31: Existing comments remain untouched!
        if (actor.role === "Admin" && share.ownerUserId !== actor.id) {
            logActivity(actor.id, "AdminContentOversight", "ArticleShare", share.id, `لغو نظارتی اشتراک مقاله ${share.articleId}`, auditReason || "لغو نظارتی توسط مدیر سامانه");
        } else {
            logActivity(actor.id, "ShareRevoked", "ArticleShare", share.id, `لغو اشتراک مقاله ${share.articleId}`);
        }
        addNotification(share.recipientUserId, "لغو اشتراک مقاله", `دسترسی شما به مقاله «${art ? art.title : share.articleId}» لغو شد.`, "/Shares");
        saveState();
        return { ok: true };
    }

    function addComment({ articleId, targetType, targetId, sectionReference, body, isStructuredFeedback }) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        if (!body || !body.trim()) return { ok: false, error: "متن نظر نمی‌تواند خالی باشد." };

        const art = state.articles.find(a => a.id === articleId && !a.isDeleted);
        if (!art) return { ok: false, error: "مقاله فعال نیست." };

        // Check permission: owner, Admin, or active share with ViewAndComment or CollaborateAndEdit
        const isOwner = art.createdByUserId === actor.id;
        const isAdmin = actor.role === "Admin";
        const activeShare = state.articleShares.find(s =>
            s.articleId === articleId &&
            s.recipientUserId === actor.id &&
            s.status === "Active"
        );
        const canComment = isOwner || isAdmin || (activeShare && (activeShare.permissionLevel === "ViewAndComment" || activeShare.permissionLevel === "CollaborateAndEdit"));
        if (!canComment) {
            return { ok: false, error: "مجوز ثبت نظر برای این مقاله در سطح دسترسی شما تعریف نشده است (BR-27)." };
        }

        const cleanTargetType = ["Article", "Section", "Summary", "Note"].includes(targetType) ? targetType : "Article";
        let resolvedTargetId = targetId || articleId;
        if (cleanTargetType === "Summary" || cleanTargetType === "Note") {
            const list = cleanTargetType === "Summary" ? state.summaries : state.notes;
            const item = list.find(x => x.id === resolvedTargetId && x.articleId === articleId);
            if (!item) {
                return { ok: false, error: "خلاصه یا یادداشت انتخاب‌شده برای ثبت نظر یافت نشد." };
            }
            const allowedPrivate = isAdmin || item.authorUserId === actor.id || (activeShare && state.sharedContentPermissions.some(p =>
                p.articleShareId === activeShare.id &&
                p.contentType === cleanTargetType &&
                p.contentId === item.id &&
                p.isAllowed
            ));
            if (!allowedPrivate) {
                return { ok: false, error: "شما مجوز دسترسی به این محتوای خصوصی برای ثبت نظر را ندارید (BR-28)." };
            }
            if (isAdmin && item.authorUserId !== actor.id) {
                logActivity(actor.id, "AdminContentOversight", cleanTargetType, item.id, `ثبت نظر نظارتی مدیر روی ${cleanTargetType} متعلق به ${item.authorUserId}`, "بازبینی و ثبت نظر نظارتی مدیر");
            }
        } else {
            resolvedTargetId = articleId;
        }

        const comment = {
            id: uid("com"),
            articleId,
            targetType: cleanTargetType,
            targetId: resolvedTargetId,
            sectionReference: (sectionReference || "").trim() || null,
            authorUserId: actor.id,
            body: body.trim(),
            isStructuredFeedback: Boolean(isStructuredFeedback),
            createdAt: nowIso()
        };
        state.comments.unshift(comment);
        logActivity(actor.id, "CommentCreated", "Comment", comment.id, `ثبت نظر روی مقاله ${articleId}`);
        if (art.createdByUserId !== actor.id) {
            addNotification(art.createdByUserId, "نظر جدید ثبت شد", `${actor.fullName} درباره مقاله «${art.title}» نظر ثبت کرد.`, "/Shares");
        }
        saveState();
        return { ok: true, comment };
    }

    function deleteComment(commentId, auditReason = null) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        const com = state.comments.find(c => c.id === commentId);
        if (!com) return { ok: false, error: "نظر یافت نشد." };
        // BR-31: Article owner cannot censor/delete critique comments written by others; only author or Admin (with audit reason) can!
        if (com.authorUserId !== actor.id && actor.role !== "Admin") {
            return { ok: false, error: "مجوز حذف نظر سایر کاربران را ندارید (BR-31: جلوگیری از حذف نقد علمی)." };
        }
        if (actor.role === "Admin" && com.authorUserId !== actor.id) {
            if (!auditReason || !auditReason.trim()) {
                return { ok: false, error: "برای حذف نظارتی نظر کاربر دیگر ثبت دلیل ممیزی الزامی است (BR-05 / BR-52)." };
            }
            logActivity(actor.id, "AdminContentOversight", "Comment", com.id, `حذف نظارتی نظر ${com.id} متعلق به ${com.authorUserId}`, auditReason.trim());
        }
        state.comments = state.comments.filter(c => c.id !== commentId);
        saveState();
        return { ok: true };
    }

    // --- Admin Direct Audited Content Oversight (FR-73 / BR-05 / BR-52) ---
    function adminInspectContent({ itemType, itemId, action = "view", auditReason, updatedTitle, updatedContent }) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") {
            return { ok: false, error: "این ابزار نظارتی فقط برای مدیر سامانه مجاز است (BR-03)." };
        }
        if (!auditReason || !auditReason.trim()) {
            return { ok: false, error: "ثبت دلیل ممیزی برای بازبینی یا تعدیل محتوای خصوصی کاربران الزامی است (BR-05 / BR-52)." };
        }
        const reason = auditReason.trim();
        let target = null;
        if (itemType === "Summary") target = state.summaries.find(s => s.id === itemId);
        else if (itemType === "Note") target = state.notes.find(n => n.id === itemId);
        else if (itemType === "TextAnnotation") target = state.textAnnotations.find(a => a.id === itemId);
        else if (itemType === "Comment") target = state.comments.find(c => c.id === itemId);
        if (!target) return { ok: false, error: "محتوای انتخاب‌شده یافت نشد." };

        if (action === "view") {
            logActivity(actor.id, "AdminContentOversight", itemType, itemId, `مشاهده نظارتی ${itemType} (${itemId}) توسط مدیر`, reason);
            saveState();
            return { ok: true, item: clone(target) };
        }
        if (action === "update") {
            const ts = nowIso();
            if (itemType === "Summary" || itemType === "Note") {
                if (updatedTitle?.trim()) target.title = updatedTitle.trim();
                if (updatedContent?.trim()) target.content = updatedContent.trim();
                target.updatedAt = ts;
            } else if (itemType === "TextAnnotation") {
                target.noteText = (updatedContent || "").trim();
                target.updatedAt = ts;
            } else if (itemType === "Comment") {
                if (updatedContent?.trim()) target.body = updatedContent.trim();
            }
            logActivity(actor.id, "AdminContentOversight", itemType, itemId, `ویرایش نظارتی ${itemType} (${itemId}) توسط مدیر`, reason);
            saveState();
            return { ok: true, item: clone(target) };
        }
        if (action === "delete") {
            if (itemType === "Summary") return deleteSummary(itemId, reason);
            if (itemType === "Note") return deleteNote(itemId, reason);
            if (itemType === "TextAnnotation") return deleteTextAnnotation(itemId, reason);
            if (itemType === "Comment") return deleteComment(itemId, reason);
        }
        return { ok: false, error: "عملیات نامعتبر است." };
    }

    // --- Evaluations, Evidence & Comparisons (FR-36 to FR-39) ---
    function saveEvaluation(payload) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        if (!payload.articleId || !payload.overallVerdict?.trim()) {
            return { ok: false, error: "انتخاب مقاله و جمع‌بندی ارزیابی الزامی است." };
        }
        const ts = nowIso();
        let ev = state.evaluations.find(e => e.articleId === payload.articleId && e.evaluatorUserId === actor.id);
        if (ev) {
            ev.methodologyScore = Number(payload.methodologyScore);
            ev.methodologyNotes = (payload.methodologyNotes || "").trim();
            ev.sampleScore = Number(payload.sampleScore);
            ev.sampleNotes = (payload.sampleNotes || "").trim();
            ev.analysisScore = Number(payload.analysisScore);
            ev.analysisNotes = (payload.analysisNotes || "").trim();
            ev.resultsScore = Number(payload.resultsScore);
            ev.resultsNotes = (payload.resultsNotes || "").trim();
            ev.overallVerdict = payload.overallVerdict.trim();
            ev.updatedAt = ts;
        } else {
            ev = {
                id: uid("eval"),
                articleId: payload.articleId,
                evaluatorUserId: actor.id,
                methodologyScore: Number(payload.methodologyScore) || 3,
                methodologyNotes: (payload.methodologyNotes || "").trim(),
                sampleScore: Number(payload.sampleScore) || 3,
                sampleNotes: (payload.sampleNotes || "").trim(),
                analysisScore: Number(payload.analysisScore) || 3,
                analysisNotes: (payload.analysisNotes || "").trim(),
                resultsScore: Number(payload.resultsScore) || 3,
                resultsNotes: (payload.resultsNotes || "").trim(),
                overallVerdict: payload.overallVerdict.trim(),
                createdAt: ts,
                updatedAt: ts
            };
            state.evaluations.unshift(ev);
        }
        saveState();
        return { ok: true, evaluation: ev };
    }

    function addEvidence({ evaluationId, articleId, pageNumber, sectionLabel, quoteExcerpt, claimRelation }) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        if (!quoteExcerpt?.trim() || !sectionLabel?.trim()) {
            return { ok: false, error: "نقل‌قول شاهد و بخش مقاله الزامی هستند." };
        }
        let targetEval = state.evaluations.find(e => e.id === evaluationId && e.evaluatorUserId === actor.id)
            || state.evaluations.find(e => e.articleId === articleId && e.evaluatorUserId === actor.id);
        if (!targetEval) {
            const ts = nowIso();
            targetEval = {
                id: uid("eval"),
                articleId,
                evaluatorUserId: actor.id,
                methodologyScore: 3,
                methodologyNotes: "در حال تکمیل ارزیابی",
                sampleScore: 3,
                sampleNotes: "در حال تکمیل ارزیابی",
                analysisScore: 3,
                analysisNotes: "در حال تکمیل ارزیابی",
                resultsScore: 3,
                resultsNotes: "در حال تکمیل ارزیابی",
                overallVerdict: "ارزیابی اولیه با ثبت شاهد",
                createdAt: ts,
                updatedAt: ts
            };
            state.evaluations.unshift(targetEval);
        }
        const item = {
            id: uid("ev"),
            evaluationId: targetEval.id,
            articleId,
            pageNumber: Number(pageNumber) || 1,
            sectionLabel: sectionLabel.trim(),
            quoteExcerpt: quoteExcerpt.trim(),
            claimRelation: claimRelation || "Supporting",
            createdAt: nowIso()
        };
        state.evidenceAnnotations.unshift(item);
        saveState();
        return { ok: true, evidence: item, evaluationId: targetEval.id };
    }

    function saveComparisonProject(payload) {
        const actor = getCurrentUser();
        if (!actor) return { ok: false, error: "ابتدا وارد شوید." };
        if (!payload.title?.trim() || !payload.researchQuestion?.trim()) {
            return { ok: false, error: "عنوان پروژه مقایسه و پرسش پژوهش الزامی هستند." };
        }
        if (!Array.isArray(payload.items) || payload.items.length < 2) {
            return { ok: false, error: "برای ایجاد پروژه مقایسه باید حداقل دو مقاله متمایز انتخاب شوند." };
        }

        const ts = nowIso();
        const project = {
            id: uid("cmp"),
            ownerUserId: actor.id,
            title: payload.title.trim(),
            researchQuestion: payload.researchQuestion.trim(),
            criteria: (payload.criteriaText || "روش‌شناسی، یافته‌ها، محدودیت‌ها").split("،").map(s => s.trim()).filter(Boolean),
            similarities: (payload.similarities || "").trim(),
            differences: (payload.differences || "").trim(),
            researchGaps: (payload.researchGaps || "").trim(),
            synthesisConclusion: (payload.synthesisConclusion || "").trim(),
            createdAt: ts,
            updatedAt: ts
        };
        state.comparisonProjects.unshift(project);
        payload.items.forEach(item => {
            state.comparisonItems.push({
                id: uid("ci"),
                comparisonProjectId: project.id,
                articleId: item.articleId,
                keyFindings: (item.keyFindings || "").trim() || "ثبت نشده",
                methodologySummary: (item.methodologySummary || "").trim() || "ثبت نشده",
                limitations: (item.limitations || "").trim() || "ثبت نشده",
                addedAt: ts
            });
        });
        saveState();
        return { ok: true, project };
    }

    // --- Admin Controls, Oversight & 6 Reports (FR-06, FR-42..45, FR-50, FR-71, FR-73..75, BR-05, BR-34, BR-43, BR-45, BR-52) ---
    function toggleUserStatus(userId) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") return { ok: false, error: "فقط مدیر سامانه مجاز است (BR-03)." };
        if (userId === actor.id) return { ok: false, error: "نمی‌توانید حساب فعال فعلی خود را غیرفعال کنید (BR-45)." };
        const user = state.users.find(u => u.id === userId);
        if (!user) return { ok: false, error: "کاربر یافت نشد." };
        if (user.isActive && user.role === "Admin") {
            const activeAdmins = state.users.filter(u => u.role === "Admin" && u.isActive);
            if (activeAdmins.length <= 1) {
                return { ok: false, error: "امکان غیرفعال‌سازی آخرین مدیر فعال سامانه وجود ندارد (BR-45 / FR-71)." };
            }
        }
        user.isActive = !user.isActive;
        logActivity(actor.id, "UserToggled", "User", user.id, `${user.isActive ? "فعال‌سازی" : "تعلیق"} حساب ${user.email}`);
        saveState();
        return { ok: true, user };
    }

    function changeUserRole(userId, newRole) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") return { ok: false, error: "فقط مدیر سامانه مجاز است." };
        if (!["Researcher", "Admin"].includes(newRole)) return { ok: false, error: "نقش نامعتبر است." };
        const user = state.users.find(u => u.id === userId);
        if (!user) return { ok: false, error: "کاربر یافت نشد." };
        if (user.role === "Admin" && newRole !== "Admin") {
            const activeAdmins = state.users.filter(u => u.role === "Admin" && u.isActive);
            if (activeAdmins.length <= 1) {
                return { ok: false, error: "تغییر نقش آخرین مدیر فعال سامانه مسدود است (BR-45 / FR-71)." };
            }
        }
        user.role = newRole;
        logActivity(actor.id, "UserRoleChanged", "User", user.id, `تغییر نقش کاربر ${user.email} به ${newRole}`);
        saveState();
        return { ok: true, user };
    }

    function getAdminReports({ categoryId = "all", fromDate = "", toDate = "", auditActionType = "all" } = {}) {
        const actor = getCurrentUser();
        if (!actor || actor.role !== "Admin") {
            return { ok: false, error: "گزارش‌های مدیریتی فقط برای حساب دارای نقش مدیر مجاز است (BR-03)." };
        }

        const inDateRange = iso => {
            if (!iso) return true;
            const d = iso.slice(0, 10);
            if (fromDate && d < fromDate) return false;
            if (toDate && d > toDate) return false;
            return true;
        };

        // Report 1: User Activity — strictly COUNTS per user (CTE style, no Cartesian product, no private text BR-34)
        const userActivity = state.users.map(u => {
            const createdCount = state.articles.filter(a => a.createdByUserId === u.id && !a.isDeleted).length;
            const completedCount = state.userArticles.filter(ua => ua.userId === u.id && ua.readingStatus === "Completed").length;
            const summariesCount = state.summaries.filter(s => s.authorUserId === u.id).length;
            const notesCount = state.notes.filter(n => n.authorUserId === u.id).length;
            const annCount = state.textAnnotations.filter(t => t.authorUserId === u.id).length;
            return {
                userId: u.id,
                fullName: u.fullName,
                email: u.email,
                role: u.role,
                articlesCount: createdCount,
                completedCount,
                notesCountOnly: summariesCount + notesCount + annCount,
                breakdown: { summariesCount, notesCount, annCount }
            };
        });

        // Report 2: Reading Status Distribution filtered by Category and StatusChangedAt (BR-51)
        const allowedArticleIds = new Set(
            state.articles
                .filter(a => !a.isDeleted && (categoryId === "all" || a.categoryId === categoryId))
                .map(a => a.id)
        );
        const filteredReading = state.userArticles.filter(ua =>
            allowedArticleIds.has(ua.articleId) && inDateRange(ua.statusChangedAt || ua.updatedAt)
        );
        const rawTotal = filteredReading.length;
        const denom = rawTotal || 1;
        const counts = {
            Queued: filteredReading.filter(r => r.readingStatus === "Queued").length,
            Reading: filteredReading.filter(r => r.readingStatus === "Reading").length,
            Completed: filteredReading.filter(r => r.readingStatus === "Completed").length
        };
        const statusDistribution = [
            { status: "Queued", label: "در صف مطالعه", count: counts.Queued, percent: rawTotal ? Math.round((counts.Queued / denom) * 100) : 0 },
            { status: "Reading", label: "در حال مطالعه", count: counts.Reading, percent: rawTotal ? Math.round((counts.Reading / denom) * 100) : 0 },
            { status: "Completed", label: "تمام‌شده", count: counts.Completed, percent: rawTotal ? Math.round((counts.Completed / denom) * 100) : 0 }
        ];

        // Report 3: Article Shares Status + attached items count + revocation rate
        const sharesReport = state.articleShares.map(s => {
            const art = state.articles.find(a => a.id === s.articleId);
            const owner = state.users.find(u => u.id === s.ownerUserId);
            const recipient = state.users.find(u => u.id === s.recipientUserId);
            const attachedCount = state.sharedContentPermissions.filter(p => p.articleShareId === s.id && p.isAllowed).length;
            return {
                shareId: s.id,
                articleTitle: art ? art.title : s.articleId,
                ownerName: owner ? owner.fullName : s.ownerUserId,
                recipientName: recipient ? recipient.fullName : s.recipientUserId,
                permissionLevel: s.permissionLevel,
                attachedCount,
                status: s.status,
                createdAt: s.createdAt,
                revokedAt: s.revokedAt
            };
        });
        const revokedSharesCount = state.articleShares.filter(s => s.status === "Revoked").length;
        const revocationRate = state.articleShares.length
            ? Math.round((revokedSharesCount / state.articleShares.length) * 100)
            : 0;

        // Report 4: Comments & Structured Feedback Activity
        const activeArts = state.articles.filter(a => !a.isDeleted);
        const articlesWithComments = activeArts.map(art => {
            const artComments = state.comments.filter(c => c.articleId === art.id);
            const structuredCount = artComments.filter(c => c.isStructuredFeedback).length;
            const authors = [...new Set(artComments.map(c => {
                const u = state.users.find(usr => usr.id === c.authorUserId);
                return u ? u.fullName : c.authorUserId;
            }))];
            return {
                articleId: art.id,
                articleTitle: art.title,
                commentCount: artComments.length,
                structuredCount,
                participantCount: authors.length,
                commentAuthors: authors
            };
        }).filter(row => row.commentCount > 0);
        const feedbackRatio = activeArts.length
            ? Math.round((articlesWithComments.length / activeArts.length) * 100)
            : 0;

        // Report 5 (FR-74): Admin Audit, Soft-Delete & Restore Log
        const auditLogs = state.activityLogs
            .filter(l => (auditActionType === "all" || l.actionType === auditActionType) && inDateRange(l.createdAt))
            .map(l => {
                const u = state.users.find(x => x.id === l.actorUserId);
                return {
                    ...l,
                    actorName: u ? u.fullName : l.actorUserId
                };
            });
        const pendingSoftDeleted = state.articles.filter(a => a.isDeleted).length;
        const adminOversightCount = state.activityLogs.filter(l => l.actionType === "AdminContentOversight").length;

        // Report 6 (FR-75): File Health & External API Status
        const totalArticleFiles = state.articleFiles.length;
        const totalAttachments = state.summaryAttachments.length;
        const totalBytes = state.articleFiles.reduce((s, f) => s + (Number(f.fileSizeBytes) || 0), 0)
            + state.summaryAttachments.reduce((s, a) => s + (Number(a.fileSizeBytes) || 0), 0);
        const rejectedFilesCount = state.activityLogs.filter(l => l.actionType === "FileValidationRejected").length;
        const apiSuccessLogs = state.activityLogs.filter(l => l.actionType === "ExternalApiCall").length;
        const apiErrorLogs = state.activityLogs.filter(l => l.actionType === "ExternalApiError").length;
        const apiTotalCalls = apiSuccessLogs + apiErrorLogs;
        const apiSuccessPct = apiTotalCalls ? Math.round((apiSuccessLogs / apiTotalCalls) * 100) : 100;

        return {
            ok: true,
            userActivity,
            statusDistribution,
            totalReadingRecords: rawTotal,
            sharesReport,
            revocationRate,
            commentsReport: {
                articlesWithFeedbackCount: articlesWithComments.length,
                feedbackRatio,
                rows: articlesWithComments
            },
            auditReport: {
                pendingSoftDeleted,
                adminOversightCount,
                rows: auditLogs
            },
            healthReport: {
                totalArticleFiles,
                totalAttachments,
                totalSizeMb: (totalBytes / (1024 * 1024)).toFixed(2),
                rejectedFilesCount,
                apiTotalCalls,
                apiErrorLogs,
                apiSuccessPct
            }
        };
    }

    function markNotificationRead(notifId) {
        const n = state.notifications.find(x => x.id === notifId);
        if (n) {
            n.isRead = true;
            saveState();
        }
    }

    global.PajuviaStore = {
        init,
        resetDemoData,
        getState,
        getCurrentUserId,
        getCurrentUser,
        setCurrentUser,
        validateFile,
        registerUser,
        loginByEmail,
        updateProfile,
        createCategory,
        updateCategory,
        deleteCategory,
        addTagToArticle,
        removeTagFromArticle,
        checkDuplicateArticle,
        saveArticle,
        softDeleteArticle,
        restoreArticle,
        getUserReadingRecord,
        addToReadingList,
        updateReadingStatus,
        removeFromReadingList,
        saveSummary,
        deleteSummary,
        saveNote,
        deleteNote,
        addTextAnnotation,
        updateTextAnnotationNote,
        deleteTextAnnotation,
        canUserEditContent,
        createShare,
        toggleSharedContentPermission,
        revokeShare,
        addComment,
        saveEvaluation,
        addEvidence,
        saveComparisonProject,
        toggleUserStatus,
        changeUserRole,
        getAdminReports,
        adminInspectContent,
        deleteComment,
        markNotificationRead,
        recordExternalApiEvent,
        canonicalizeDoi,
        validateExternalUrl,
        buildSafeCsv
    };
})(window);
