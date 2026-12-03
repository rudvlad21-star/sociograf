const AppResultsInput = {
    activeMethodId: null,
    activeStudentId: null,
    focusedQuestionIdx: 0,
    keyListenerBound: false,

    render() {
        const cls = AppClasses.getCurrentClass();
        const container = document.getElementById('tab-input');
        if (!cls || !container) return;

        this.bindKeyboardInput();

        const allMethods = AppMethods.getAllMethods();
        const assignedIds = cls.selectedMethods || cls.assignedMethods || [];
        const assignedMethods = allMethods.filter(m => assignedIds.includes(m.id));
        const activeStudents = (cls.students || []).filter(s => s.status === 'active' && !s.excludedFromDiag);

        if (assignedMethods.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding:36px 20px; color:var(--muted);">
                    <p style="font-size:16px; margin-bottom:12px;">Для класса <b>${cls.name}</b> ещё не выбраны методики.</p>
                    <button class="btn btn-primary" onclick="AppClasses.switchTab('tab-methods')">Перейти к выбору методик ➔</button>
                </div>`;
            return;
        }

        if (!this.activeMethodId || !assignedMethods.some(m => m.id === this.activeMethodId)) {
            this.activeMethodId = assignedMethods.at(0).id;
        }
        const method = assignedMethods.find(m => m.id === this.activeMethodId) || assignedMethods.at(0);

        if (activeStudents.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding:36px 20px; color:var(--muted);">
                    <p style="font-size:16px; margin-bottom:12px;">В классе <b>${cls.name}</b> нет учеников, участвующих в диагностике.</p>
                    <button class="btn btn-primary" onclick="AppClasses.switchTab('tab-students')">Перейти к списку класса ➔</button>
                </div>`;
            return;
        }

        if (!this.activeStudentId || !activeStudents.some(s => s.id === this.activeStudentId)) {
            this.activeStudentId = activeStudents.at(0).id;
        }
        const activeStudent = activeStudents.find(s => s.id === this.activeStudentId) || activeStudents.at(0);

        if (!cls.methodResults) cls.methodResults = {};
        if (!cls.methodResults[method.id]) cls.methodResults[method.id] = {};
        const methodData = cls.methodResults[method.id];

        const filledCount = activeStudents.filter(s => this.isStudentComplete(method, methodData[s.id])).length;

        container.innerHTML = `
            <div class="toolbar-row" style="justify-content:space-between; margin-bottom:12px;">
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    <label style="font-size:13.5px; font-weight:600;">Методика:</label>
                    <select onchange="AppResultsInput.selectMethod(this.value)" style="min-width:280px; font-weight:600;">
                        ${assignedMethods.map(m => `<option value="${m.id}" ${m.id === method.id ? 'selected' : ''}>${m.title}</option>`).join('')}
                    </select>
                    <span class="badge" style="background:var(--primary); color:#fff;">Заполнено: ${filledCount} из ${activeStudents.length}</span>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn btn-outline" onclick="AppResultsInput.openFolderScanModal()" title="Загрузить папку с Excel-таблицами всех классов сразу">📂 Пакетный импорт папки</button>
                    <button class="btn btn-outline" onclick="AppResultsInput.importFromExcel()">📥 Импорт (1 класс)</button>
                    <button class="btn btn-success" onclick="AppResultsInput.openExportModal()">📤 Экспорт / Печать протокола</button>
                </div>
            </div>

            <div class="card" style="padding:12px; margin-bottom:14px; cursor:default;">
                <div style="font-size:13px; color:var(--muted); margin-bottom:8px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
                    <span><b>Шаг 1. Выберите ученика</b> (зелёным отмечены заполненные бланки):</span>
                    <span>⌨️ Подсказка: можно вводить ответы <b>мышкой</b> или <b>цифрами с клавиатуры (1, 2, 3...)</b>, <b>Backspace</b> — шаг назад</span>
                </div>
                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap:6px;">
                    ${activeStudents.map((st, idx) => {
                        const res = methodData[st.id];
                        const isDone = this.isStudentComplete(method, res);
                        const isSelected = st.id === activeStudent.id;
                        let bg = 'var(--bg)', color = 'var(--text)', border = 'var(--border)';
                        if (isSelected) { bg = 'var(--primary)'; color = '#fff'; border = 'var(--primary)'; }
                        else if (isDone) { bg = '#dcfce7'; color = '#166534'; border = '#86efac'; }

                        return `
                            <button onclick="AppResultsInput.selectStudent('${st.id}')"
                                    title="${st.fio}"
                                    style="padding:7px 10px; border:2px solid ${border}; border-radius:6px; cursor:pointer; font-size:13px; text-align:left; background:${bg}; color:${color}; font-weight:${isSelected || isDone ? '600' : '400'};">
                                ${idx + 1}. ${AppCore.formatStudentName(st.fio)} ${isDone ? '✔' : ''}
                            </button>`;
                    }).join('')}
                </div>
            </div>

            ${this.renderStudentForm(cls, method, activeStudent, methodData)}
        `;
    },

    bindKeyboardInput() {
        if (this.keyListenerBound) return;
        this.keyListenerBound = true;

        document.addEventListener('keydown', (e) => {
            const tabResults = document.getElementById('tab-input');
            if (!tabResults || !tabResults.classList.contains('active')) return;
            if (document.querySelector('.modal.open')) return;
            const tag = (e.target && e.target.tagName) || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;

            const cls = AppClasses.getCurrentClass();
            if (!cls) return;
            const method = AppMethods.getAllMethods().find(m => m.id === this.activeMethodId);
            if (!method || !Array.isArray(method.questions) || method.questions.length === 0) return;

            const qIdx = Math.max(0, Math.min(method.questions.length - 1, this.focusedQuestionIdx || 0));
            const q = method.questions[qIdx];
            const optsCount = (typeof q === 'object' && Array.isArray(q.opts)) ? q.opts.length : (method.options || []).length;

            if (/^[1-9]$/.test(e.key)) {
                const optIdx = Number(e.key) - 1;
                if (optIdx < optsCount) {
                    e.preventDefault();
                    this.setAnswer(this.activeStudentId, qIdx, optIdx, true);
                }
            } else if (e.key === 'Backspace') {
                e.preventDefault();
                this.focusedQuestionIdx = Math.max(0, qIdx - 1);
                this.render();
            }
        });
    },
    selectMethod(mId) {
        this.activeMethodId = mId;
        this.focusedQuestionIdx = 0;
        this.render();
    },

    selectStudent(stId) {
        this.activeStudentId = stId;
        this.focusedQuestionIdx = 0;
        this.render();
    },

    isStudentComplete(method, res) {
        if (!res) return false;
        if (res.mode === 'quick') return typeof res.levelIndex === 'number';
        const ans = res.answers || res;
        const qs = method.questions || [];
        return qs.length > 0 && qs.every((_, idx) => ans[idx] !== undefined && ans[idx] !== null);
    },

    getAgeGroupForClass(clsName) {
        const num = parseInt(String(clsName || '').match(/^(\d{1,2})/)?.at(1) || '5', 10);
        return num <= 6 ? '10-12' : '13-16';
    },

    evaluateStudent(cls, method, stId) {
        const raw = cls.methodResults?.[method.id]?.[stId];
        if (!raw) return { total: 0, answeredCount: 0, level: null, subscales: [], missingIndices: [] };

        if (raw.mode === 'quick') {
            const lvl = (method.levels || []).at(raw.levelIndex) || null;
            return { total: lvl ? lvl.min : 0, answeredCount: 1, level: lvl, subscales: [], missingIndices: [] };
        }

        const ans = raw.answers || raw;
        const qs = method.questions || [];
        const opts = method.options || [];
        const maxOptScore = opts.length > 0 ? Math.max(...opts.map(o => Number(o.score) || 0)) : 1;
        const minOptScore = opts.length > 0 ? Math.min(...opts.map(o => Number(o.score) || 0)) : 0;

        let total = 0;
        let answeredCount = 0;
        const itemScores = {};
        const missingIndices = [];

        qs.forEach((q, idx) => {
            const qNum = idx + 1;
            const chosenIdx = ans[idx];
            if (chosenIdx === undefined || chosenIdx === null) {
                missingIndices.push(qNum);
                return;
            }
            answeredCount++;
            let val = 0;
            if (typeof q === 'object' && Array.isArray(q.opts)) {
                val = Number(q.opts.at(chosenIdx)?.s) || 0;
            } else {
                val = Number(opts.at(chosenIdx)?.score) || 0;
                if (typeof q === 'object' && q.inv) {
                    val = (maxOptScore + minOptScore) - val;
                }
            }
            itemScores[qNum] = val;
            total += val;
        });

        const subscales = [];
        if (Array.isArray(method.subscales) && method.subscales.length > 0) {
            method.subscales.forEach(sub => {
                let sSum = 0;
                if (sub.nums) {
                    sub.nums.split(/\s+/).forEach(n => { sSum += (itemScores[Number(n)] || 0); });
                } else if (sub.numsA || sub.numsB) {
                    (sub.numsA || '').split(/\s+/).filter(Boolean).forEach(n => { if (ans[Number(n) - 1] === 0) sSum++; });
                    (sub.numsB || '').split(/\s+/).filter(Boolean).forEach(n => { if (ans[Number(n) - 1] === 1) sSum++; });
                }
                subscales.push({ name: sub.name, score: sSum });
            });
        }

        if (method.hasAgeNorms && method.stenTable) {
            const ageKey = this.getAgeGroupForClass(cls.name);
            const table = method.stenTable[ageKey] || [];
            const foundSten = table.find(row => total >= row.min && total <= row.max);
            const stenNum = foundSten ? foundSten.sten : 5;
            let stenLabel = `${stenNum} стен(ов) [норма ${ageKey} лет]`;
            let isRisk = stenNum >= 9;
            let rec = 'Оптимальный уровень тревожности.';
            if (stenNum <= 2) { stenLabel += ' — «Чрезмерное спокойствие»'; rec = 'Защитное вытеснение тревоги.'; }
            else if (stenNum <= 6) { stenLabel += ' — Нормальный уровень'; }
            else if (stenNum <= 8) { stenLabel += ' — Повышенная тревожность'; rec = 'Рекомендуется освоение навыков саморегуляции.'; }
            else if (stenNum === 9) { stenLabel += ' — Высокая тревожность (группа риска)'; rec = 'Требуется индивидуальная психокоррекционная работа.'; }
            else { stenLabel += ' — Очень высокая тревожность (критический риск)'; rec = 'Необходима первоочередная консультация психолога и родителей.'; }

            return { total, answeredCount, level: { label: stenLabel, risk: isRisk, recommendation: rec }, subscales, missingIndices };
        }

        const matchedLevel = (method.levels || []).find(l => total >= l.min && total <= l.max) || (method.levels || []).at(0) || null;
        return { total, answeredCount, level: matchedLevel, subscales, missingIndices };
    },
    renderStudentForm(cls, method, student, methodData) {
        const raw = methodData[student.id] || {};
        const ans = raw.answers || (raw.mode === 'quick' ? {} : raw);
        const evalRes = this.evaluateStudent(cls, method, student.id);
        const qs = method.questions || [];
        const opts = method.options || [];

        const ansValues = Object.values(ans).filter(v => v !== undefined && v !== null);
        const allSameKey = qs.length >= 6 && ansValues.length === qs.length && new Set(ansValues).size === 1;

        return `
            <div class="card" style="padding:14px; cursor:default;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-bottom:1px solid var(--border); padding-bottom:10px; margin-bottom:12px;">
                    <div>
                        <span style="font-size:13px; color:var(--muted);">Шаг 2. Заполнение бланка ученика:</span>
                        <b style="font-size:16px; color:var(--primary); margin-left:6px;">${student.fio}</b>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                        <span style="font-size:12px; color:var(--muted);">Быстрый итог:</span>
                        ${(method.levels || []).map((lvl, lIdx) => {
                            const isQSel = raw.mode === 'quick' && raw.levelIndex === lIdx;
                            return `<button class="btn ${isQSel ? 'btn-primary' : 'btn-outline'}" style="padding:4px 9px; font-size:12px;"
                                            onclick="AppResultsInput.setQuickLevel('${student.id}', ${lIdx})">${lvl.label}</button>`;
                        }).join('')}
                        <button class="btn btn-outline" style="padding:4px 9px; font-size:12px; color:var(--danger);" onclick="AppResultsInput.clearStudent('${student.id}')">Очистить</button>
                    </div>
                </div>

                ${evalRes.answeredCount > 0 && evalRes.missingIndices.length > 0 ? `
                    <div style="margin-bottom:10px; padding:7px 12px; border-radius:6px; background:#fef3c7; color:#92400e; font-size:12.5px; border:1px solid #fcd34d;">
                        ⚠️ <b>Проверка пропуска:</b> не отмечены вопросы № ${evalRes.missingIndices.join(', ')}.
                    </div>
                ` : ''}

                ${allSameKey ? `
                    <div style="margin-bottom:10px; padding:7px 12px; border-radius:6px; background:#fef3c7; color:#92400e; font-size:12.5px; border:1px solid #fcd34d;">
                        ⚠️ <b>Проверка внимания:</b> на все вопросы выбран один и тот же вариант ответа. Проверьте, не залипла ли клавиша при вводе.
                    </div>
                ` : ''}

                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${qs.map((q, qIdx) => {
                        const qText = typeof q === 'object' ? (q.text || q.q || '') : q;
                        const qOpts = (typeof q === 'object' && Array.isArray(q.opts))
                            ? q.opts.map(o => ({ text: o.t, score: o.s }))
                            : opts.map(o => ({ text: o.label, score: o.score }));
                        const chosen = ans[qIdx];
                        const isFocused = qIdx === this.focusedQuestionIdx;

                        return `
                            <div onclick="AppResultsInput.focusedQuestionIdx=${qIdx}" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:7px 10px; border-radius:6px; background:var(--bg); border:1.5px solid ${isFocused ? 'var(--primary)' : 'var(--border)'};">
                                <div style="font-size:13.5px; flex:1; min-width:240px;">
                                    <b>${qIdx + 1}.</b> ${qText}
                                </div>
                                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                                    ${qOpts.map((opt, oIdx) => {
                                        const isPicked = chosen === oIdx;
                                        return `
                                            <button onclick="event.stopPropagation(); AppResultsInput.setAnswer('${student.id}', ${qIdx}, ${oIdx}, false)"
                                                    style="padding:5px 10px; border-radius:5px; border:1px solid ${isPicked ? 'var(--primary)' : 'var(--border)'}; cursor:pointer; font-size:12.5px; background:${isPicked ? 'var(--primary)' : 'var(--card)'}; color:${isPicked ? '#fff' : 'var(--text)'}; font-weight:${isPicked ? '600' : '400'};">
                                                <span style="opacity:0.7; font-size:11px;">[${oIdx + 1}]</span> ${opt.text}
                                            </button>`;
                                    }).join('')}
                                </div>
                            </div>`;
                    }).join('')}
                </div>

                <div style="margin-top:12px; padding:10px 12px; border-radius:8px; background:rgba(37,99,235,0.08); border:1px solid rgba(37,99,235,0.25); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div>
                        <b>Результат:</b> ${evalRes.answeredCount > 0 ? `<b>${evalRes.total} б.</b> — <span style="color:${evalRes.level?.risk ? '#dc2626' : '#16a34a'}; font-weight:700;">${evalRes.level?.label || ''}</span>` : 'Ответы пока не внесены'}
                        ${evalRes.subscales.length > 0 ? `<div style="font-size:12px; color:var(--muted); margin-top:3px;">Шкалы: ${evalRes.subscales.map(s => `${s.name}: <b>${s.score}</b>`).join(' | ')}</div>` : ''}
                    </div>
                </div>
            </div>`;
    },

    setAnswer(stId, qIdx, optIdx, advanceFocus = false) {
        const cls = AppClasses.getCurrentClass();
        const method = AppMethods.getAllMethods().find(m => m.id === this.activeMethodId);
        if (!cls || !method) return;

        if (!cls.methodResults) cls.methodResults = {};
        if (!cls.methodResults[method.id]) cls.methodResults[method.id] = {};
        const cur = cls.methodResults[method.id][stId];
        if (!cur || cur.mode === 'quick') {
            cls.methodResults[method.id][stId] = { answers: {} };
        }
        cls.methodResults[method.id][stId].answers[qIdx] = optIdx;
        if (advanceFocus && Array.isArray(method.questions)) {
            this.focusedQuestionIdx = Math.min(method.questions.length - 1, qIdx + 1);
        } else {
            this.focusedQuestionIdx = qIdx;
        }
        AppCore.triggerDataChange();
        this.render();
    },

    setQuickLevel(stId, levelIndex) {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        if (!cls.methodResults) cls.methodResults = {};
        if (!cls.methodResults[this.activeMethodId]) cls.methodResults[this.activeMethodId] = {};
        cls.methodResults[this.activeMethodId][stId] = { mode: 'quick', levelIndex };
        AppCore.triggerDataChange();
        this.render();
    },

    clearStudent(stId) {
        const cls = AppClasses.getCurrentClass();
        if (!cls || !cls.methodResults?.[this.activeMethodId]) return;
        delete cls.methodResults[this.activeMethodId][stId];
        this.focusedQuestionIdx = 0;
        AppCore.triggerDataChange();
        this.render();
    },
    importFromExcel() {
        const cls = AppClasses.getCurrentClass();
        const method = AppMethods.getAllMethods().find(m => m.id === this.activeMethodId);
        if (!cls || !method) return;

        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.xlsx,.xls,.csv';
        inp.onchange = (e) => {
            const file = Array.from(e.target.files).pop();
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
                    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames.at(0)], { header: 1 });
                    const students = (cls.students || []).filter(s => s.status === 'active');
                    let matched = 0;

                    if (!cls.methodResults) cls.methodResults = {};
                    if (!cls.methodResults[method.id]) cls.methodResults[method.id] = {};

                    rows.forEach(r => {
                        if (!Array.isArray(r) || r.length < 2) return;
                        const rowStr = r.join(' ').toLowerCase();
                        const st = students.find(s => rowStr.includes(s.fio.split(' ').at(0).toLowerCase()));
                        if (!st) return;

                        const lvlIdx = (method.levels || []).findIndex(l => rowStr.includes(l.label.toLowerCase().slice(0, 8)));
                        if (lvlIdx !== -1) {
                            cls.methodResults[method.id][st.id] = { mode: 'quick', levelIndex: lvlIdx };
                            matched++;
                        }
                    });
                    AppCore.triggerDataChange();
                    this.render();
                    alert(`Импорт завершён. Сопоставлено учеников: ${matched}`);
                } catch (err) {
                    alert("Ошибка чтения таблицы: " + err.message);
                }
            };
            reader.readAsArrayBuffer(file);
        };
        inp.click();
    },

    async openFolderScanModal() {
        if (!('showDirectoryPicker' in window)) {
            return alert("Выберите папку с Excel-таблицами по классам (поддерживается в Chrome/Edge).");
        }
        try {
            const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
            const sharedClasses = AppCore.getSharedClasses();
            const allMethods = AppMethods.getAllMethods();
            let filesProcessed = 0;
            let recordsImported = 0;

            for await (const entry of dirHandle.values()) {
                if (entry.kind !== 'file' || !/\.(xlsx|xls|csv)$/i.test(entry.name)) continue;
                const file = await entry.getFile();
                const buf = await file.arrayBuffer();
                if (typeof XLSX === 'undefined') continue;

                const wb = XLSX.read(buf, { type: 'array' });
                const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames.at(0)], { header: 1 });
                if (!rows || rows.length === 0) continue;

                const headerStr = (rows.at(0) || []).join(' ') + ' ' + entry.name;
                const clsMatch = headerStr.match(/(\d{1,2})\s*[«"']?\s*([А-ЯЁA-Z])\s*[»"']?/i);
                const clsName = clsMatch ? `${clsMatch.at(1)}${clsMatch.at(2)}`.toUpperCase() : '';
                const cls = sharedClasses.find(c => c.name.replace(/\s+/g, '').toUpperCase() === clsName);
                if (!cls) continue;

                const matchedMethod = allMethods.find(m => headerStr.toLowerCase().includes(m.title.split('(').at(0).trim().toLowerCase().slice(0, 10)))
                    || allMethods.find(m => (cls.selectedMethods || []).includes(m.id));
                if (!matchedMethod) continue;

                if (!cls.methodResults) cls.methodResults = {};
                if (!cls.methodResults[matchedMethod.id]) cls.methodResults[matchedMethod.id] = {};

                rows.forEach(r => {
                    if (!Array.isArray(r) || r.length < 2) return;
                    const rowStr = r.join(' ').toLowerCase();
                    const st = (cls.students || []).find(s => rowStr.includes(s.fio.split(' ').at(0).toLowerCase()));
                    if (!st) return;

                    const lvlIdx = (matchedMethod.levels || []).findIndex(l => rowStr.includes(l.label.toLowerCase().slice(0, 8)));
                    if (lvlIdx !== -1) {
                        cls.methodResults[matchedMethod.id][st.id] = { mode: 'quick', levelIndex: lvlIdx };
                        recordsImported++;
                    }
                });
                filesProcessed++;
            }

            AppCore.triggerDataChange();
            AppCore.renderDashboard();
            this.render();
            alert(`Пакетный импорт завершён! Файлов обработано: ${filesProcessed}, загружено результатов: ${recordsImported}.`);
        } catch (e) {
            if (e.name !== 'AbortError') alert("Ошибка сканирования папки: " + e.message);
        }
    },
    openExportModal() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const allMethods = AppMethods.getAllMethods();
        const assignedIds = cls.selectedMethods || cls.assignedMethods || [];
        const assignedMethods = allMethods.filter(m => assignedIds.includes(m.id));
        if (assignedMethods.length === 0) return alert("В классе нет выбранных методик.");

        const profName = AppCore.getCurrentProfile()?.name || '';
        const todayStr = new Date().toLocaleDateString('ru-RU');

        document.querySelectorAll('#modal-export-proto').forEach(el => el.remove());
        const modal = document.createElement('div');
        modal.id = 'modal-export-proto';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        modal.innerHTML = `
            <div class="modal-content" style="width:600px; max-width:95vw; max-height:90vh; overflow-y:auto; padding:18px;">
                <div class="modal-header" style="margin-bottom:12px;">
                    <h3>📤 Конструктор протокола / таблицы (${cls.name})</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-export-proto').remove()">✖</button>
                </div>

                <div style="display:flex; flex-direction:column; gap:10px; font-size:13.5px;">
                    <div>
                        <b>1. Какие методики включить в документ:</b>
                        <div style="display:flex; flex-direction:column; gap:4px; margin-top:4px; background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border);">
                            ${assignedMethods.map(m => `
                                <label style="cursor:pointer;">
                                    <input type="checkbox" class="exp-m-chk" value="${m.id}" ${m.id === this.activeMethodId ? 'checked' : ''}>
                                    ${m.title}
                                </label>`).join('')}
                        </div>
                    </div>

                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                        <label><b>2. Кого выгружать:</b>
                            <select id="exp-filter-students" style="width:100%; margin-top:3px;">
                                <option value="all">Весь список класса (участвующих)</option>
                                <option value="filled">Только заполненные бланки</option>
                            </select>
                        </label>
                        <label><b>3. Дата проведения:</b>
                            <input type="text" id="exp-date" value="${todayStr}" style="width:100%; margin-top:3px;">
                        </label>
                    </div>

                    <label><b>4. Педагог-психолог (для подписи):</b>
                        <input type="text" id="exp-psych-name" value="${profName.replace(/"/g, '&quot;')}" style="width:100%; margin-top:3px;">
                    </label>

                    <div style="background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border); display:flex; flex-direction:column; gap:4px;">
                        <b>5. Состав столбцов и аналитики:</b>
                        <label style="cursor:pointer;"><input type="checkbox" id="exp-col-answers"> Подробные ответы по каждому вопросу (1, 2, 3...)</label>
                        <label style="cursor:pointer;"><input type="checkbox" id="exp-col-subscales" checked> Показатели по отдельным шкалам</label>
                        <label style="cursor:pointer;"><input type="checkbox" id="exp-col-score" checked> Итоговый балл</label>
                        <label style="cursor:pointer;"><input type="checkbox" id="exp-col-level" checked> Уровень / заключение</label>
                        <label style="cursor:pointer;"><input type="checkbox" id="exp-col-rec" checked> Индивидуальная рекомендация</label>
                        <label style="cursor:pointer;"><input type="checkbox" id="exp-inc-report" checked> Добавить внизу сводную аналитическую справку по классу</label>
                    </div>

                    <label><b>6. Примечание (необязательно):</b>
                        <input type="text" id="exp-custom-note" placeholder="Например: Входная диагностика адаптации..." style="width:100%; margin-top:3px;">
                    </label>

                    <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:8px;">
                        <button class="btn btn-outline" onclick="AppResultsInput.runExport('excel')">📗 Скачать Excel (.xlsx)</button>
                        <button class="btn btn-primary" onclick="AppResultsInput.runExport('preview')">📝 Предпросмотр / Печать / Word</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    },

    runExport(format) {
        const cls = AppClasses.getCurrentClass();
        const allMethods = AppMethods.getAllMethods();
        const chosenIds = Array.from(document.querySelectorAll('.exp-m-chk:checked')).map(c => c.value);
        const methods = allMethods.filter(m => chosenIds.includes(m.id));
        if (methods.length === 0) return alert("Выберите хотя бы одну методику.");

        const opts = {
            onlyFilled: document.getElementById('exp-filter-students')?.value === 'filled',
            dateStr: document.getElementById('exp-date')?.value || '',
            psychName: document.getElementById('exp-psych-name')?.value || '',
            colAnswers: document.getElementById('exp-col-answers')?.checked,
            colSubscales: document.getElementById('exp-col-subscales')?.checked,
            colScore: document.getElementById('exp-col-score')?.checked,
            colLevel: document.getElementById('exp-col-level')?.checked,
            colRec: document.getElementById('exp-col-rec')?.checked,
            incReport: document.getElementById('exp-inc-report')?.checked,
            customNote: document.getElementById('exp-custom-note')?.value || ''
        };

        const allStudents = (cls.students || []).filter(s => s.status === 'active' && !s.excludedFromDiag);

        if (format === 'excel') {
            this.exportToExcel(cls, allStudents, methods, opts);
        } else {
            this.exportToPreview(cls, allStudents, methods, opts);
        }
        document.getElementById('modal-export-proto')?.remove();
    },
    buildAnalyticsRows(cls, allStudents, m, opts) {
        const rows = [];
        const buckets = {};
        let tested = 0;

        allStudents.forEach(st => {
            const ev = this.evaluateStudent(cls, m, st.id);
            if (ev.answeredCount === 0) return;
            tested++;
            const lbl = ev.level?.label || 'Без уровня';
            if (!buckets[lbl]) buckets[lbl] = { count: 0, names: [], rec: ev.level?.recommendation || '' };
            buckets[lbl].count++;
            buckets[lbl].names.push(AppCore.formatStudentName(st.fio));
        });

        rows.push([]);
        rows.push([`Аналитическая сводка по методике: ${m.title}`]);
        rows.push([`Всего обследовано: ${tested} из ${allStudents.length} чел.`, opts.dateStr ? `Дата: ${opts.dateStr}` : '']);
        rows.push(['Уровень / показатель', 'Кол-во', '%', 'Обучающиеся', 'Рекомендации']);
        Object.entries(buckets).forEach(([lbl, info]) => {
            const pct = tested > 0 ? Math.round((info.count / tested) * 100) : 0;
            rows.push([lbl, info.count, `${pct}%`, info.names.join(', '), info.rec]);
        });
        return rows;
    },

    buildExcelRows(cls, allStudents, m, opts) {
        const students = opts.onlyFilled
            ? allStudents.filter(s => this.evaluateStudent(cls, m, s.id).answeredCount > 0)
            : allStudents;

        const qs = m.questions || [];
        const header = ['№', 'ФИО', 'Пол'];
        if (opts.colAnswers) qs.forEach((_, idx) => header.push(`В${idx + 1}`));
        if (opts.colSubscales && Array.isArray(m.subscales)) m.subscales.forEach(s => header.push(s.name));
        if (opts.colScore) header.push('Баллы');
        if (opts.colLevel) header.push('Уровень / заключение');
        if (opts.colRec) header.push('Рекомендация');

        const rows = [
            [`Протокол диагностики: ${m.title} | Класс: ${cls.name}`],
            [`Дата: ${opts.dateStr}`, `Педагог-психолог: ${opts.psychName}`, opts.customNote],
            header
        ];

        students.forEach((st, idx) => {
            const ev = this.evaluateStudent(cls, m, st.id);
            const raw = cls.methodResults?.[m.id]?.[st.id];
            const ans = raw?.answers || raw || {};
            const row = [idx + 1, st.fio, st.gender || ''];

            if (opts.colAnswers) {
                qs.forEach((_, qIdx) => {
                    const ch = ans[qIdx];
                    row.push(ch !== undefined && ch !== null ? (ch + 1) : '');
                });
            }
            if (opts.colSubscales && Array.isArray(m.subscales)) {
                m.subscales.forEach(sub => {
                    const found = ev.subscales.find(x => x.name === sub.name);
                    row.push(ev.answeredCount > 0 && found ? found.score : '');
                });
            }
            if (opts.colScore) row.push(ev.answeredCount > 0 ? ev.total : '');
            if (opts.colLevel) row.push(ev.answeredCount > 0 ? (ev.level?.label || '') : '');
            if (opts.colRec) row.push(ev.answeredCount > 0 ? (ev.level?.recommendation || '') : '');

            rows.push(row);
        });

        if (opts.incReport) {
            rows.push(...this.buildAnalyticsRows(cls, allStudents, m, opts));
        }

        return rows;
    },

    exportToExcel(cls, allStudents, methods, opts) {
        if (typeof XLSX === 'undefined') return alert("Библиотека Excel не подключена.");
        const wb = XLSX.utils.book_new();
        methods.forEach((m, idx) => {
            const rows = this.buildExcelRows(cls, allStudents, m, opts);
            const ws = XLSX.utils.aoa_to_sheet(rows);
            const sheetName = `${idx + 1}_${m.title.replace(/[\\\/\?\*\[\]\:]/g, '').slice(0, 26)}`;
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
        });
        XLSX.writeFile(wb, `Протокол_${cls.name}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    },

    exportToPreview(cls, allStudents, methods, opts) {
        let bodyHtml = '';

        methods.forEach((m, mIndex) => {
            const students = opts.onlyFilled
                ? allStudents.filter(s => this.evaluateStudent(cls, m, s.id).answeredCount > 0)
                : allStudents;

            if (mIndex > 0) bodyHtml += `<div style="page-break-before:always;"></div>`;
            bodyHtml += `
                <h2 style="text-align:center; margin-bottom:4pt;">ПРОТОКОЛ И РЕЗУЛЬТАТЫ ПСИХОЛОГИЧЕСКОЙ ДИАГНОСТИКИ</h2>
                <p style="text-align:center; margin-top:0; font-size:12pt;"><b>Методика:</b> ${m.title}</p>
                <p style="font-size:11.5pt;">
                    <b>Класс:</b> ${cls.name} &nbsp;&nbsp;&nbsp;&nbsp;
                    ${opts.dateStr ? `<b>Дата:</b> ${opts.dateStr} &nbsp;&nbsp;&nbsp;&nbsp;` : ''}
                    <b>Специалист:</b> ${opts.psychName}
                </p>
                ${opts.customNote ? `<p style="font-size:11.5pt;"><b>Примечание:</b> ${opts.customNote}</p>` : ''}
            `;

            if (opts.incReport) {
                const repRows = this.buildAnalyticsRows(cls, allStudents, m, opts).slice(3);
                bodyHtml += `<h4>1. Аналитическая сводка по классу</h4>
                    <table border="1" cellspacing="0" cellpadding="4" style="width:100%; border-collapse:collapse; font-size:10.5pt; margin-bottom:10pt;">
                        ${repRows.filter(r => r.length > 0).map((r, rIdx) => {
                            const tag = rIdx === 0 ? 'th' : 'td';
                            return `<tr>${r.map((c, cIdx) => `<${tag} style="text-align:${cIdx === 1 || cIdx === 2 ? 'center' : 'left'};">${c}</${tag}>`).join('')}</tr>`;
                        }).join('')}
                    </table>`;
            }

            const qs = m.questions || [];
            bodyHtml += `<h4>${opts.incReport ? '2. Индивидуальные результаты обучающихся' : 'Индивидуальные результаты обучающихся'}</h4>
                <table border="1" cellspacing="0" cellpadding="4" style="width:100%; border-collapse:collapse; font-size:10pt;">
                    <thead>
                        <tr style="background:#f1f5f9;">
                            <th style="width:28px; text-align:center;">№</th>
                            <th>ФИО обучающегося</th>
                            <th style="width:36px; text-align:center;">Пол</th>
                            ${opts.colAnswers ? qs.map((_, i) => `<th style="text-align:center;">В${i + 1}</th>`).join('') : ''}
                            ${opts.colSubscales && Array.isArray(m.subscales) ? m.subscales.map(s => `<th style="text-align:center;">${s.name}</th>`).join('') : ''}
                            ${opts.colScore ? '<th style="width:52px; text-align:center;">Баллы</th>' : ''}
                            ${opts.colLevel ? '<th>Уровень / заключение</th>' : ''}
                            ${opts.colRec ? '<th>Рекомендация</th>' : ''}
                        </tr>
                    </thead>
                    <tbody>
                        ${students.map((st, idx) => {
                            const ev = this.evaluateStudent(cls, m, st.id);
                            const raw = cls.methodResults?.[m.id]?.[st.id];
                            const ans = raw?.answers || raw || {};
                            return `<tr>
                                <td style="text-align:center;">${idx + 1}</td>
                                <td>${st.fio}</td>
                                <td style="text-align:center;">${st.gender || ''}</td>
                                ${opts.colAnswers ? qs.map((_, qIdx) => `<td style="text-align:center;">${ans[qIdx] !== undefined ? ans[qIdx] + 1 : ''}</td>`).join('') : ''}
                                ${opts.colSubscales && Array.isArray(m.subscales) ? m.subscales.map(sub => {
                                    const f = ev.subscales.find(x => x.name === sub.name);
                                    return `<td style="text-align:center;">${ev.answeredCount > 0 && f ? f.score : ''}</td>`;
                                }).join('') : ''}
                                ${opts.colScore ? `<td style="text-align:center;"><b>${ev.answeredCount > 0 ? ev.total : ''}</b></td>` : ''}
                                ${opts.colLevel ? `<td>${ev.answeredCount > 0 ? (ev.level?.label || '') : ''}</td>` : ''}
                                ${opts.colRec ? `<td>${ev.answeredCount > 0 ? (ev.level?.recommendation || '') : ''}</td>` : ''}
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>
                <p style="margin-top:14pt; font-size:11.5pt;">Педагог-психолог: _______________________ / ${opts.psychName} /</p>`;
        });

        if (typeof AppPrintPreview !== 'undefined') {
            AppPrintPreview.open({
                title: `Протокол диагностики (${cls.name} класс)`,
                fileName: `Протокол_${cls.name}`,
                html: bodyHtml,
                orientation: 'portrait'
            });
        }
    }
};
