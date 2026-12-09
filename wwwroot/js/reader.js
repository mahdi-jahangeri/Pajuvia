(function () {
    "use strict";

    let currentArticleId = null;
    let selectedFileId = null;
    let pendingSelection = null;

    function getParagraphRawOffset(paragraphEl, node, offsetInNode) {
        const walker = document.createTreeWalker(paragraphEl, NodeFilter.SHOW_TEXT, null);
        let total = 0;
        let current = walker.nextNode();
        while (current) {
            if (current === node) {
                return total + offsetInNode;
            }
            total += current.textContent.length;
            current = walker.nextNode();
        }
        return -1;
    }

    function captureSelection() {
        const paper = document.getElementById("reader-paper-surface");
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

        const range = sel.getRangeAt(0);
        if (!paper.contains(range.commonAncestorContainer)) return;

        const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
        const endEl = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
        const startPara = startEl?.closest("[data-paragraph-id]");
        const endPara = endEl?.closest("[data-paragraph-id]");

        if (!startPara || !endPara || startPara !== endPara) {
            PajuviaUI.showToast("لطفاً متن انتخابی را درون یک پاراگراف انتخاب کنید تا موقعیت دقیق ثبت شود.", "warning");
            return;
        }

        const startOffset = getParagraphRawOffset(startPara, range.startContainer, range.startOffset);
        const endOffset = getParagraphRawOffset(startPara, range.endContainer, range.endOffset);
        const selectedText = sel.toString().trim();

        if (startOffset < 0 || endOffset <= startOffset || !selectedText) return;

        pendingSelection = {
            paragraphId: startPara.getAttribute("data-paragraph-id"),
            sectionId: startPara.getAttribute("data-section-id"),
            pageNumber: Number(startPara.getAttribute("data-page-number")) || 1,
            startOffset,
            endOffset,
            selectedText
        };

        const preview = document.getElementById("reader-selection-preview");
        preview.textContent = `«${selectedText.length > 65 ? selectedText.slice(0, 65) + "..." : selectedText}» (صفحه ${pendingSelection.pageNumber})`;
        preview.classList.add("font-semibold", "text-ink");
    }

    function renderParagraphWithAnnotations(rawText, anns) {
        if (!anns.length) return PajuviaUI.escapeHtml(rawText);

        // Sort by startOffset and clip overlapping ranges cleanly
        const sorted = [...anns].sort((a, b) => a.startOffset - b.startOffset);
        let cursor = 0;
        let html = "";

        sorted.forEach(ann => {
            const s = Math.max(cursor, Math.max(0, Math.min(rawText.length, ann.startOffset)));
            const e = Math.max(s, Math.min(rawText.length, ann.endOffset));
            if (s > cursor) {
                html += PajuviaUI.escapeHtml(rawText.slice(cursor, s));
            }
            if (e > s) {
                const slice = PajuviaUI.escapeHtml(rawText.slice(s, e));
                let cls = "pj-hl-gold";
                if (ann.type === "Underline") cls = "pj-underline";
                else if (ann.type === "TextNote") cls = "pj-textnote";
                else if (ann.color === "sage") cls = "pj-hl-sage";
                else if (ann.color === "sky") cls = "pj-hl-sky";

                const titleAttr = ann.noteText ? `title="${PajuviaUI.escapeHtml(ann.noteText)}"` : "";
                html += `<mark data-ann-id="${ann.id}" class="${cls}" ${titleAttr}>${slice}</mark>`;
                cursor = e;
            }
        });

        if (cursor < rawText.length) {
            html += PajuviaUI.escapeHtml(rawText.slice(cursor));
        }
        return html;
    }

    function render(db) {
        const root = document.getElementById("reader-root");
        const paramId = root.getAttribute("data-article-id") || new URLSearchParams(location.search).get("id");
        const activeArticles = db.articles.filter(a => !a.isDeleted);
        const art = (paramId && db.articles.find(a => a.id === paramId)) || activeArticles[0];

        if (!art) {
            document.getElementById("reader-paper-surface").innerHTML = `<p class="text-center text-sm text-ink/60">مقاله فعالی در کتابخانه یافت نشد.</p>`;
            return;
        }
        currentArticleId = art.id;

        if (art.isDeleted) {
            document.getElementById("reader-paper-surface").innerHTML = `<div class="rounded-2xl bg-terracotta/15 border border-terracotta/40 p-6 text-center text-sm text-red-900">این مقاله حذف نرم شده است (BR-12) و تا زمان بازیابی توسط مدیر سامانه قابل مطالعه عادی نیست.</div>`;
            return;
        }

        const user = PajuviaStore.getCurrentUser();
        const cat = db.categories.find(c => c.id === art.categoryId);
        document.getElementById("reader-category-badge").textContent = cat ? cat.name : "بدون دسته‌بندی";
        document.getElementById("reader-doi-badge").textContent = art.doi ? `DOI: ${art.doi}` : "بدون DOI";
        document.getElementById("reader-title").textContent = art.title;
        document.getElementById("reader-authors").textContent = `${(art.authors || []).join("، ")} · ${art.year} · ${art.journal}`;

        // File version selector (BR-36 / BR-37)
        const files = db.articleFiles.filter(f => f.articleId === art.id).sort((a, b) => b.versionNumber - a.versionNumber);
        const verSel = document.getElementById("reader-version-select");
        if (!selectedFileId || !files.some(f => f.id === selectedFileId)) {
            selectedFileId = art.currentFileVersionId || files[0]?.id || null;
        }
        verSel.innerHTML = files.map(f => `<option value="${f.id}">نسخه ${f.versionNumber} — ${PajuviaUI.escapeHtml(f.fileName)}</option>`).join("");
        if (selectedFileId) verSel.value = selectedFileId;

        const currentFile = files.find(f => f.id === selectedFileId) || files[0];

        // Reading status chevrons (FR-20, FR-22)
        const ua = user ? PajuviaStore.getUserReadingRecord(art.id, user.id) : null;
        const activeStatus = ua ? ua.readingStatus : null;
        document.querySelectorAll("[data-status-btn]").forEach(btn => {
            const s = btn.getAttribute("data-status-btn");
            const isCurr = s === activeStatus;
            const meta = PajuviaUI.STATUS_META[s];
            btn.className = `px-4 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${isCurr ? `${meta.badgeClass} shadow-xs scale-[1.03]` : "bg-paper/60 border-ink/15 text-ink/70 hover:bg-paper"}`;
        });
        if (ua) {
            document.getElementById("reader-bookmark-page").value = ua.lastPageNumber || 1;
            document.getElementById("reader-bookmark-section").value = ua.lastSectionHeading || "";
        }

        // Annotations: own private annotations (BR-35) + explicitly shared annotations (FR-30 / FR-31)
        const myAllAnns = user
            ? db.textAnnotations
                .filter(a => a.articleId === art.id && a.authorUserId === user.id)
                .map(a => ({ ...a, _isSharedReadOnly: false }))
            : [];

        const sharedAnns = [];
        if (user) {
            const activeIncoming = db.articleShares.filter(s =>
                s.articleId === art.id && s.recipientUserId === user.id && s.status === "Active"
            );
            activeIncoming.forEach(s => {
                const owner = db.users.find(u => u.id === s.ownerUserId);
                db.sharedContentPermissions
                    .filter(p => p.articleShareId === s.id && p.contentType === "TextAnnotation" && p.isAllowed)
                    .forEach(p => {
                        const ann = db.textAnnotations.find(a => a.id === p.contentId && a.articleId === art.id);
                        if (ann && !myAllAnns.some(m => m.id === ann.id) && !sharedAnns.some(sh => sh.id === ann.id)) {
                            sharedAnns.push({ ...ann, _isSharedReadOnly: true, _ownerName: owner ? owner.fullName : s.ownerUserId });
                        }
                    });
            });
        }

        const visibleAnns = [...myAllAnns, ...sharedAnns];
        const matchedAnns = [];
        const unresolvedAnns = [];

        visibleAnns.forEach(ann => {
            if (!currentFile) return;
            if (ann.articleFileId === currentFile.id) {
                matchedAnns.push(ann);
                return;
            }
            // BR-37: Check exact paragraph + exact text at exact offsets; NEVER guess!
            let exactMatch = false;
            for (const sec of currentFile.fullTextSections || []) {
                const para = (sec.paragraphs || []).find(p => p.id === ann.paragraphId);
                if (para && para.text.slice(ann.startOffset, ann.endOffset) === ann.selectedText) {
                    exactMatch = true;
                    break;
                }
            }
            if (exactMatch) matchedAnns.push(ann);
            else unresolvedAnns.push(ann);
        });

        // Render Paper Sections
        const paper = document.getElementById("reader-paper-surface");
        if (!currentFile || !(currentFile.fullTextSections || []).length) {
            paper.innerHTML = `<p class="text-sm text-ink/60">متن ساختاریافته‌ای برای این نسخه فایل ثبت نشده است.</p>`;
        } else {
            paper.innerHTML = `
                <div class="pb-4 border-b border-ink/10 flex flex-wrap items-center justify-between gap-2 text-xs text-ink/60">
                    <span>فایل فعال: <strong class="text-ink">${PajuviaUI.escapeHtml(currentFile.fileName)}</strong> (نسخه ${currentFile.versionNumber})</span>
                    <span>حجم: ${PajuviaUI.formatBytes(currentFile.fileSizeBytes)}</span>
                </div>
                ${currentFile.fullTextSections.map(sec => `
                    <section class="space-y-4">
                        <div class="flex items-center justify-between border-b border-ink/10 pb-1.5">
                            <h2 class="text-lg font-bold text-plum">${PajuviaUI.escapeHtml(sec.heading)}</h2>
                            <span class="text-xs px-2.5 py-0.5 rounded-full bg-white border border-ink/10 text-ink/65">صفحه ${sec.pageNumber}</span>
                        </div>
                        ${sec.paragraphs.map(p => {
                            const pAnns = matchedAnns.filter(a => a.paragraphId === p.id);
                            return `<p data-paragraph-id="${p.id}" data-section-id="${sec.sectionId}" data-page-number="${sec.pageNumber}" class="text-ink/90 text-justify leading-[2]">${renderParagraphWithAnnotations(p.text, pAnns)}</p>`;
                        }).join("")}
                    </section>
                `).join("")}
            `;
        }

        // Render Unresolved Version Mismatches (BR-37)
        const unresBox = document.getElementById("reader-unresolved-box");
        const unresList = document.getElementById("reader-unresolved-list");
        if (unresolvedAnns.length > 0) {
            unresBox.classList.remove("hidden");
            unresList.innerHTML = unresolvedAnns.map(u => `
                <div class="rounded-2xl bg-white/85 border border-amber-700/20 p-3 text-xs space-y-1">
                    <div class="flex items-center justify-between text-[11px] text-ink/65">
                        <span>ثبت‌شده در نسخه ${u.fileVersionNumber} · صفحه ${u.pageNumber}</span>
                        <span class="font-bold text-red-800">موقعیت نامشخص در نسخه ${currentFile.versionNumber}</span>
                    </div>
                    <p class="italic text-ink/80">«${PajuviaUI.escapeHtml(u.selectedText)}»</p>
                    ${u.noteText ? `<p class="text-ink font-medium">یادداشت: ${PajuviaUI.escapeHtml(u.noteText)}</p>` : ""}
                </div>
            `).join("");
        } else {
            unresBox.classList.add("hidden");
        }

        // Render Matched Annotations Sidebar (FR-60)
        document.getElementById("reader-ann-count").textContent = matchedAnns.length;
        const annList = document.getElementById("reader-annotations-list");
        if (!user) {
            annList.innerHTML = `<p class="text-xs text-ink/60 py-4 text-center">برای ثبت یا مشاهده حاشیه‌نویسی‌های شخصی وارد حساب کاربری شوید.</p>`;
        } else if (matchedAnns.length === 0) {
            annList.innerHTML = `<p class="text-xs text-ink/60 py-4 text-center">هنوز حاشیه‌نویسی در این نسخه ثبت نشده است. بخشی از متن را انتخاب کنید.</p>`;
        } else {
            const typeLabel = { Highlight: "هایلایت", Underline: "زیرخط", TextNote: "یادداشت متنی" };
            annList.innerHTML = matchedAnns.map(a => `
                <div class="rounded-2xl border ${a._isSharedReadOnly ? "border-sky-deep bg-sky/35" : "border-ink/10 bg-paper/50"} p-3.5 space-y-2 text-xs">
                    <div class="flex items-center justify-between text-[11px] text-ink/60">
                        <span class="font-semibold text-ink">${typeLabel[a.type] || a.type} · صفحه ${a.pageNumber}</span>
                        <span>${a._isSharedReadOnly ? `اشتراکی (${PajuviaUI.escapeHtml(a._ownerName)})` : `نسخه ${a.fileVersionNumber}`}</span>
                    </div>
                    <p class="text-ink/80 leading-relaxed bg-white rounded-xl p-2 border border-ink/10">«${PajuviaUI.escapeHtml(a.selectedText)}»</p>
                    ${a.type === "TextNote" ? `<p class="text-ink font-medium">${PajuviaUI.escapeHtml(a.noteText || "")}</p>` : ""}
                    ${a._isSharedReadOnly ? "" : `
                        <div class="flex items-center justify-end gap-2 pt-1">
                            ${a.type === "TextNote" ? `<button type="button" data-edit-ann="${a.id}" class="text-[11px] underline text-ink/75 hover:text-ink cursor-pointer">ویرایش یادداشت</button>` : ""}
                            <button type="button" data-del-ann="${a.id}" class="text-[11px] underline text-red-700 hover:text-red-900 cursor-pointer">حذف</button>
                        </div>
                    `}
                </div>
            `).join("");

            annList.querySelectorAll("[data-del-ann]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const res = PajuviaStore.deleteTextAnnotation(btn.getAttribute("data-del-ann"));
                    if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                    PajuviaUI.showToast("حاشیه‌نویسی حذف شد.", "info");
                    render(PajuviaStore.getState());
                });
            });

            annList.querySelectorAll("[data-edit-ann]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const id = btn.getAttribute("data-edit-ann");
                    const ann = db.textAnnotations.find(x => x.id === id);
                    const nextText = prompt("متن جدید یادداشت متصل به متن:", ann?.noteText || "");
                    if (nextText === null) return;
                    const res = PajuviaStore.updateTextAnnotationNote(id, nextText);
                    if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                    PajuviaUI.showToast("یادداشت به‌روزرسانی شد.", "success");
                    render(PajuviaStore.getState());
                });
            });
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const paper = document.getElementById("reader-paper-surface");
        paper.addEventListener("mouseup", captureSelection);
        paper.addEventListener("keyup", captureSelection);

        document.getElementById("reader-version-select").addEventListener("change", e => {
            selectedFileId = e.target.value;
            pendingSelection = null;
            document.getElementById("reader-selection-preview").textContent = "بخشی از متن مقاله زیر را با موس انتخاب کنید...";
            render(PajuviaStore.getState());
        });

        document.getElementById("reader-download-btn").addEventListener("click", () => {
            const db = PajuviaStore.getState();
            const f = db.articleFiles.find(x => x.id === selectedFileId);
            if (!f) return;
            PajuviaUI.showToast(`ارائه کنترل‌شده فایل (${f.fileName}) — دانلود در فاز ۳ از مسیر کنترل دسترسی سرور انجام می‌شود (NFR-04 / FR-41).`, "info");
        });

        document.querySelectorAll("[data-status-btn]").forEach(btn => {
            btn.addEventListener("click", () => {
                const status = btn.getAttribute("data-status-btn");
                const page = document.getElementById("reader-bookmark-page").value;
                const sec = document.getElementById("reader-bookmark-section").value;
                const res = PajuviaStore.updateReadingStatus(currentArticleId, status, page, sec);
                if (!res.ok) return PajuviaUI.showToast(res.error, "error");
                PajuviaUI.showToast(`وضعیت مطالعه به «${PajuviaUI.STATUS_META[status].label}» تغییر یافت.`, "success");
                render(PajuviaStore.getState());
            });
        });

        document.getElementById("reader-bookmark-form").addEventListener("submit", async e => {
            e.preventDefault();
            const db = PajuviaStore.getState();
            const ua = PajuviaStore.getUserReadingRecord(currentArticleId);
            const status = ua ? ua.readingStatus : "Reading";
            const page = parseInt(document.getElementById("reader-bookmark-page").value, 10) || 0;
            const sec = document.getElementById("reader-bookmark-section").value;
            const srv = await PajuviaUI.validateOnServer("/Articles/ValidateBookmark", {
                articleId: currentArticleId,
                pageNumber: page,
                sectionHeading: sec
            });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.updateReadingStatus(currentArticleId, status, page, sec, true);
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            PajuviaUI.showToast("موقعیت و بخش مطالعه‌شده ثبت شد (FR-54 / BR-51).", "success");
            render(db);
        });

        const composeBox = document.getElementById("reader-note-compose");
        const noteInput = document.getElementById("reader-note-input");

        async function commitAnnotation(type, color, noteText) {
            if (!pendingSelection) {
                PajuviaUI.showToast("ابتدا عبارتی از متن مقاله را با موس انتخاب کنید.", "warning");
                return;
            }
            const db = PajuviaStore.getState();
            const file = db.articleFiles.find(f => f.id === selectedFileId);
            if (!file) return;

            const srv = await PajuviaUI.validateOnServer("/Articles/ValidateAnnotation", {
                articleId: currentArticleId,
                type,
                pageNumber: parseInt(pendingSelection.pageNumber, 10) || 1,
                selectedText: pendingSelection.selectedText,
                noteText: noteText || null
            });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");

            const res = PajuviaStore.addTextAnnotation({
                articleId: currentArticleId,
                articleFileId: file.id,
                fileVersionNumber: file.versionNumber,
                type,
                color: color || "gold",
                noteText: noteText || null,
                ...pendingSelection
            });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");

            pendingSelection = null;
            window.getSelection()?.removeAllRanges();
            document.getElementById("reader-selection-preview").textContent = "بخشی از متن مقاله زیر را با موس انتخاب کنید...";
            composeBox.classList.add("hidden");
            noteInput.value = "";
            PajuviaUI.showToast("حاشیه‌نویسی دقیق روی متن ثبت شد (FR-59).", "success");
            render(PajuviaStore.getState());
        }

        document.querySelectorAll("[data-ann-action]").forEach(btn => {
            btn.addEventListener("click", () => {
                if (!pendingSelection) {
                    PajuviaUI.showToast("ابتدا بخشی از متن مقاله را با موس انتخاب کنید.", "warning");
                    return;
                }
                const action = btn.getAttribute("data-ann-action");
                const color = btn.getAttribute("data-ann-color") || "gold";
                if (action === "TextNote") {
                    composeBox.classList.remove("hidden");
                    noteInput.focus();
                } else {
                    commitAnnotation(action, color, null);
                }
            });
        });

        document.getElementById("reader-note-save-btn").addEventListener("click", () => {
            if (!noteInput.value.trim()) {
                PajuviaUI.showToast("لطفاً متن یادداشت را بنویسید.", "warning");
                return;
            }
            commitAnnotation("TextNote", "mauve", noteInput.value.trim());
        });

        document.getElementById("reader-note-cancel-btn").addEventListener("click", () => {
            composeBox.classList.add("hidden");
            noteInput.value = "";
        });
    });

    PajuviaUI.bootPage(render);
})();
