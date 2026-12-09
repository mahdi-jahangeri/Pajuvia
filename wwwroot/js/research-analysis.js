(function () {
    "use strict";

    let comparisonViewMode = "cards"; // cards | table
    let currentEvalId = null;

    function render(db) {
        const user = PajuviaStore.getCurrentUser();
        const activeArticles = db.articles.filter(a => !a.isDeleted);

        const evalSel = document.getElementById("eval-article");
        const prevArt = evalSel.value;
        evalSel.innerHTML = activeArticles.map(a => `<option value="${a.id}">${PajuviaUI.escapeHtml(a.title)}</option>`).join("");
        if ([...evalSel.options].some(o => o.value === prevArt)) evalSel.value = prevArt;

        const selectedArtId = evalSel.value;
        const existingEval = user
            ? db.evaluations.find(e => e.articleId === selectedArtId && e.evaluatorUserId === user.id)
            : null;
        currentEvalId = existingEval ? existingEval.id : null;

        if (existingEval) {
            document.getElementById("eval-meth-score").value = existingEval.methodologyScore;
            document.getElementById("eval-meth-notes").value = existingEval.methodologyNotes;
            document.getElementById("eval-sample-score").value = existingEval.sampleScore;
            document.getElementById("eval-sample-notes").value = existingEval.sampleNotes;
            document.getElementById("eval-analysis-score").value = existingEval.analysisScore;
            document.getElementById("eval-analysis-notes").value = existingEval.analysisNotes;
            document.getElementById("eval-results-score").value = existingEval.resultsScore;
            document.getElementById("eval-results-notes").value = existingEval.resultsNotes;
            document.getElementById("eval-verdict").value = existingEval.overallVerdict;
        } else {
            document.getElementById("eval-verdict").value = "";
            ["eval-meth-notes", "eval-sample-notes", "eval-analysis-notes", "eval-results-notes"].forEach(id => {
                document.getElementById(id).value = "";
            });
        }

        // Evidence list — strictly scoped to active researcher's evaluation (BR-04 / privacy)
        const evListEl = document.getElementById("evidence-list");
        const relLabel = { Supporting: "مؤید", Limitation: "محدودیت", Contradicting: "متعارض" };
        const relClass = { Supporting: "bg-sage", Limitation: "bg-gold", Contradicting: "bg-terracotta/25" };
        const evItems = existingEval
            ? db.evidenceAnnotations.filter(ev => ev.evaluationId === existingEval.id)
            : [];

        evListEl.innerHTML = evItems.length === 0
            ? `<p class="text-xs text-ink/60">شاهد ثبت‌شده‌ای توسط شما برای این مقاله وجود ندارد.</p>`
            : evItems.map(ev => `
                <div class="rounded-2xl bg-white border border-ink/10 p-3 text-xs space-y-1">
                    <div class="flex items-center justify-between text-[11px]">
                        <span class="font-semibold">صفحه ${ev.pageNumber} · ${PajuviaUI.escapeHtml(ev.sectionLabel)}</span>
                        <span class="px-2 py-0.5 rounded-full ${relClass[ev.claimRelation] || "bg-paper"}">${relLabel[ev.claimRelation] || ev.claimRelation}</span>
                    </div>
                    <p class="text-ink/80 italic leading-relaxed">«${PajuviaUI.escapeHtml(ev.quoteExcerpt)}»</p>
                </div>
            `).join("");

        // Comparison checkboxes + dynamic per-article inputs
        const chkBox = document.getElementById("cmp-article-checkboxes");
        const prevChecked = new Set([...document.querySelectorAll('input[name="cmp-art"]:checked')].map(c => c.value));
        chkBox.innerHTML = activeArticles.map(a => `
            <label class="flex items-center gap-2 rounded-xl bg-white border border-ink/10 px-3 py-2 cursor-pointer">
                <input type="checkbox" name="cmp-art" value="${a.id}" ${prevChecked.has(a.id) ? "checked" : ""} />
                <span class="truncate">${PajuviaUI.escapeHtml(a.title)}</span>
            </label>
        `).join("");

        function renderPerArticleComparisonInputs() {
            const perEl = document.getElementById("cmp-per-article-inputs");
            const checkedIds = [...document.querySelectorAll('input[name="cmp-art"]:checked')].map(c => c.value);
            if (checkedIds.length === 0) {
                perEl.innerHTML = "";
                return;
            }
            perEl.innerHTML = checkedIds.map(id => {
                const art = activeArticles.find(a => a.id === id);
                const ev = user ? db.evaluations.find(x => x.articleId === id && x.evaluatorUserId === user.id) : null;
                return `
                    <div class="rounded-2xl bg-white border border-ink/10 p-3.5 space-y-2 text-xs" data-cmp-item-box="${id}">
                        <p class="font-bold text-ink">${PajuviaUI.escapeHtml(art ? art.title : id)}</p>
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                            <input type="text" data-cmp-field="keyFindings" value="${PajuviaUI.escapeHtml(ev?.overallVerdict || "")}" placeholder="یافته‌های کلیدی مقاله..." class="rounded-xl border border-ink/15 bg-paper/40 px-3 py-1.5" />
                            <input type="text" data-cmp-field="methodologySummary" value="${PajuviaUI.escapeHtml(ev?.methodologyNotes || "")}" placeholder="خلاصه روش‌شناسی..." class="rounded-xl border border-ink/15 bg-paper/40 px-3 py-1.5" />
                            <input type="text" data-cmp-field="limitations" value="${PajuviaUI.escapeHtml(ev?.sampleNotes || "")}" placeholder="محدودیت‌ها..." class="rounded-xl border border-ink/15 bg-paper/40 px-3 py-1.5" />
                        </div>
                    </div>
                `;
            }).join("");
        }

        chkBox.querySelectorAll('input[name="cmp-art"]').forEach(chk => {
            chk.addEventListener("change", renderPerArticleComparisonInputs);
        });
        renderPerArticleComparisonInputs();

        // Switcher buttons styling
        document.querySelectorAll("[data-cmp-view]").forEach(btn => {
            const active = btn.getAttribute("data-cmp-view") === comparisonViewMode;
            btn.className = active
                ? "px-3.5 py-1 rounded-full bg-ink text-cream font-medium cursor-pointer"
                : "px-3.5 py-1 rounded-full text-ink/75 hover:text-ink cursor-pointer";
        });

        // Render Comparison Projects owned by active researcher
        const cmpEl = document.getElementById("comparison-projects-container");
        const myProjects = user ? db.comparisonProjects.filter(p => p.ownerUserId === user.id) : [];
        if (myProjects.length === 0) {
            cmpEl.innerHTML = `<p class="text-xs text-ink/60 text-center py-4">هنوز پروژه مقایسه‌ای توسط شما ایجاد نشده است.</p>`;
            return;
        }

        cmpEl.innerHTML = myProjects.map(p => {
            const items = db.comparisonItems.filter(ci => ci.comparisonProjectId === p.id);
            const itemsView = comparisonViewMode === "table"
                ? `
                    <div class="overflow-x-auto rounded-2xl border border-ink/10">
                        <table class="w-full text-right text-xs">
                            <thead class="bg-paper text-ink/75">
                                <tr>
                                    <th class="p-3">عنوان مقاله</th>
                                    <th class="p-3">یافته‌های کلیدی</th>
                                    <th class="p-3">روش‌شناسی</th>
                                    <th class="p-3">محدودیت‌ها</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-ink/10 bg-white">
                                ${items.map(it => {
                                    const art = db.articles.find(a => a.id === it.articleId);
                                    return `
                                        <tr>
                                            <td class="p-3 font-semibold text-ink">${PajuviaUI.escapeHtml(art ? art.title : it.articleId)}</td>
                                            <td class="p-3 text-ink/80">${PajuviaUI.escapeHtml(it.keyFindings)}</td>
                                            <td class="p-3 text-ink/80">${PajuviaUI.escapeHtml(it.methodologySummary)}</td>
                                            <td class="p-3 text-ink/80">${PajuviaUI.escapeHtml(it.limitations)}</td>
                                        </tr>
                                    `;
                                }).join("")}
                            </tbody>
                        </table>
                    </div>
                `
                : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        ${items.map(it => {
                            const art = db.articles.find(a => a.id === it.articleId);
                            return `
                                <div class="rounded-2xl bg-white border border-ink/10 p-4 text-xs space-y-1.5">
                                    <h4 class="font-bold text-ink">${PajuviaUI.escapeHtml(art ? art.title : it.articleId)}</h4>
                                    <p><strong>یافته کلیدی:</strong> ${PajuviaUI.escapeHtml(it.keyFindings)}</p>
                                    <p><strong>روش‌شناسی:</strong> ${PajuviaUI.escapeHtml(it.methodologySummary)}</p>
                                    <p><strong>محدودیت:</strong> ${PajuviaUI.escapeHtml(it.limitations)}</p>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `;

            return `
                <article class="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
                    <div>
                        <h3 class="text-base sm:text-lg font-bold text-ink">${PajuviaUI.escapeHtml(p.title)}</h3>
                        <p class="text-xs text-ink/70 mt-0.5">پرسش پژوهش: ${PajuviaUI.escapeHtml(p.researchQuestion)}</p>
                    </div>
                    ${itemsView}
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2">
                        <div class="rounded-2xl bg-sage/45 border border-ink/10 p-3.5"><strong>شباهت‌ها:</strong> ${PajuviaUI.escapeHtml(p.similarities)}</div>
                        <div class="rounded-2xl bg-sky/45 border border-ink/10 p-3.5"><strong>تفاوت‌ها:</strong> ${PajuviaUI.escapeHtml(p.differences)}</div>
                        <div class="rounded-2xl bg-gold/45 border border-ink/10 p-3.5"><strong>شکاف‌های پژوهشی:</strong> ${PajuviaUI.escapeHtml(p.researchGaps)}</div>
                        <div class="rounded-2xl bg-white border border-ink/15 p-3.5"><strong>سنتز نهایی:</strong> ${PajuviaUI.escapeHtml(p.synthesisConclusion)}</div>
                    </div>
                </article>
            `;
        }).join("");
    }

    document.addEventListener("DOMContentLoaded", () => {
        document.getElementById("eval-article").addEventListener("change", () => render(PajuviaStore.getState()));

        document.getElementById("eval-form").addEventListener("submit", async e => {
            e.preventDefault();
            const payload = {
                articleId: document.getElementById("eval-article").value,
                methodologyScore: parseInt(document.getElementById("eval-meth-score").value, 10) || 0,
                methodologyNotes: document.getElementById("eval-meth-notes").value,
                sampleScore: parseInt(document.getElementById("eval-sample-score").value, 10) || 0,
                sampleNotes: document.getElementById("eval-sample-notes").value,
                analysisScore: parseInt(document.getElementById("eval-analysis-score").value, 10) || 0,
                analysisNotes: document.getElementById("eval-analysis-notes").value,
                resultsScore: parseInt(document.getElementById("eval-results-score").value, 10) || 0,
                resultsNotes: document.getElementById("eval-results-notes").value,
                overallVerdict: document.getElementById("eval-verdict").value
            };
            const srv = await PajuviaUI.validateOnServer("/ResearchAnalysis/ValidateEvaluation", payload);
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.saveEvaluation(payload);
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            PajuviaUI.showToast("ارزیابی انتقادی مقاله ذخیره شد.", "success");
            render(PajuviaStore.getState());
        });

        document.getElementById("evidence-form").addEventListener("submit", async e => {
            e.preventDefault();
            const artId = document.getElementById("eval-article").value;
            const payload = {
                evaluationId: currentEvalId || "eval-temp",
                articleId: artId,
                pageNumber: parseInt(document.getElementById("ev-page").value, 10) || 0,
                sectionLabel: document.getElementById("ev-section").value,
                claimRelation: document.getElementById("ev-relation").value,
                quoteExcerpt: document.getElementById("ev-quote").value
            };
            const srv = await PajuviaUI.validateOnServer("/ResearchAnalysis/ValidateEvidence", payload);
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "error");
            const res = PajuviaStore.addEvidence(payload);
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            document.getElementById("ev-quote").value = "";
            document.getElementById("ev-section").value = "";
            PajuviaUI.showToast("شاهد به بخش مشخص مقاله متصل و ثبت شد.", "success");
            render(PajuviaStore.getState());
        });

        document.querySelectorAll("[data-cmp-view]").forEach(btn => {
            btn.addEventListener("click", () => {
                comparisonViewMode = btn.getAttribute("data-cmp-view");
                render(PajuviaStore.getState());
            });
        });

        document.getElementById("comparison-form").addEventListener("submit", async e => {
            e.preventDefault();
            const checked = [...document.querySelectorAll('input[name="cmp-art"]:checked')].map(c => c.value);
            const title = document.getElementById("cmp-title").value;
            const researchQuestion = document.getElementById("cmp-question").value;
            const srv = await PajuviaUI.validateOnServer("/ResearchAnalysis/ValidateComparison", {
                title,
                researchQuestion,
                articleIds: checked
            });
            if (!srv.ok) return PajuviaUI.showToast(srv.error, "warning");
            const items = checked.map(id => {
                const box = document.querySelector(`[data-cmp-item-box="${id}"]`);
                return {
                    articleId: id,
                    keyFindings: box?.querySelector('[data-cmp-field="keyFindings"]')?.value || "",
                    methodologySummary: box?.querySelector('[data-cmp-field="methodologySummary"]')?.value || "",
                    limitations: box?.querySelector('[data-cmp-field="limitations"]')?.value || ""
                };
            });

            const res = PajuviaStore.saveComparisonProject({
                title,
                researchQuestion,
                similarities: document.getElementById("cmp-similarities").value,
                differences: document.getElementById("cmp-differences").value,
                researchGaps: document.getElementById("cmp-gaps").value,
                synthesisConclusion: document.getElementById("cmp-synthesis").value,
                items
            });
            if (!res.ok) return PajuviaUI.showToast(res.error, "error");
            e.target.reset();
            PajuviaUI.showToast("پروژه مقایسه چند مقاله ایجاد شد.", "success");
            render(PajuviaStore.getState());
        });

        document.getElementById("ra-export-btn").addEventListener("click", () => {
            const db = PajuviaStore.getState();
            const payload = {
                exportedAt: new Date().toISOString(),
                evaluations: db.evaluations,
                evidenceAnnotations: db.evidenceAnnotations,
                comparisonProjects: db.comparisonProjects,
                comparisonItems: db.comparisonItems
            };
            PajuviaUI.downloadTextFile("pajuvia-evaluation-comparison.json", JSON.stringify(payload, null, 2));
            PajuviaUI.showToast("خروجی ارزیابی و مقایسه دریافت شد (FR-53).", "success");
        });
    });

    PajuviaUI.bootPage(render);
})();
