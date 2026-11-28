const AppResultsInput = {
    activeMethodId: null,
    activeStudentId: null,
    inputMode: 'student', // 'student' | 'class_list'
    keyListenerAttached: false,

    getQuestionText(q) {
        return typeof q === 'string' ? q : (q.text || q.q || '');
    },

    isQuestionInverted(q) {
        return typeof q === 'object' && Boolean(q.inv);
    },

    getQuestionOptions(method, q) {
        if (typeof q === 'object' && Array.isArray(q.opts)) {
            return q.opts.map(o => ({ label: o.t, score: Number(o.s || 0) }));
        }
        return Array.isArray(method.options) ? method.options : [];
    },

    evaluateStudent(cls, method, studentId) {
        if (!cls.methodResults) cls.methodResults = {};
        const stRes = (cls.methodResults[method.id] && cls.methodResults[method.id][studentId]) || {};
        const totalQ = (method.questions || []).length;
        let answeredCount = 0;
        let rawScore = 0;

        (method.questions || []).forEach((q, idx) => {
            const chosenOptIdx = stRes[idx];
            if (chosenOptIdx !== undefined && chosenOptIdx !== null) {
                answeredCount++;
                const opts = this.getQuestionOptions(method, q);
                if (opts[chosenOptIdx]) {
                    const effectiveIdx = this.isQuestionInverted(q) ? (opts.length - 1 - chosenOptIdx) : chosenOptIdx;
                    rawScore += Number(opts[effectiveIdx].score || 0);
                }
            }
        });

        const isComplete = totalQ > 0 && answeredCount === totalQ;
        let levelObj = { label: 'Не заполнено', risk: false };

        if (answeredCount > 0 && Array.isArray(method.levels)) {
            const found = method.levels.find(l => rawScore >= l.min && rawScore <= l.max);
            if (found) levelObj = found;
            else levelObj = { label: `Набранный балл: ${rawScore}`, risk: false };
        }

        return { answeredCount, totalQ, isComplete, rawScore, levelObj, stRes };
    },

    render() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const container = document.getElementById('tab-input');
        const students = (cls.students || []).filter(s => s.status === 'active');
        const lib = AppMethods.getAllMethods();
        const selectedIds = cls.selectedMethods || cls.assignedMethods || [];
        const assigned = selectedIds.map(id => lib.find(m => m.id === id)).filter(Boolean);

        if (students.length === 0) {
            container.innerHTML = '<p style="color:var(--muted); padding:20px;">Сначала добавьте учеников во вкладке «1. Список класса».</p>';
            return;
        }
        if (assigned.length === 0) {
            container.innerHTML = '<p style="color:var(--muted); padding:20px;">Сначала выберите методики для этого класса во вкладке «3. Методики и бланки».</p>';
            return;
        }

        if (!this.activeMethodId || !assigned.some(m => m.id === this.activeMethodId)) {
            this.activeMethodId = assigned[0].id;
        }
        if (!this.activeStudentId || !students.some(s => s.id === this.activeStudentId)) {
            this.activeStudentId = students[0].id;
        }

        this.attachKeyboardNavigation();
        this.renderUI(cls, students, assigned);
    },
    renderUI(cls, students, assigned) {
        const container = document.getElementById('tab-input');
        const activeMethod = assigned.find(m => m.id === this.activeMethodId);
        const activeStudent = students.find(s => s.id === this.activeStudentId);
        const evalData = this.evaluateStudent(cls, activeMethod, activeStudent.id);
        const completedStudents = students.filter(s => this.evaluateStudent(cls, activeMethod, s.id).isComplete).length;
        const canClassList = (activeMethod.questions || []).length <= 3;

        container.innerHTML = `
            <div class="toolbar-row" style="justify-content:space-between; margin-bottom:12px;">
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                    <span class="badge" style="background:var(--success); color:#fff;">Заполнено: ${completedStudents} из ${students.length}</span>
                    ${canClassList ? `
                        <div style="display:inline-flex; border:1px solid var(--border); border-radius:6px; overflow:hidden;">
                            <button class="btn ${this.inputMode === 'student' ? 'btn-primary' : 'btn-outline'}" style="border:none; border-radius:0; padding:5px 10px; font-size:12px;" onclick="AppResultsInput.setInputMode('student')">👤 По ученику</button>
                            <button class="btn ${this.inputMode === 'class_list' ? 'btn-primary' : 'btn-outline'}" style="border:none; border-radius:0; padding:5px 10px; font-size:12px;" onclick="AppResultsInput.setInputMode('class_list')">📋 Ведомостью по классу</button>
                        </div>
                    ` : `<span style="font-size:13px; color:var(--muted);">⌨️ <b>↑ / ↓</b> — ученик, <b>← / →</b> — методика</span>`}
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${assigned.map(m => `
                        <button class="btn ${m.id === activeMethod.id ? 'btn-primary' : 'btn-outline'}" style="padding:6px 12px; font-size:13px;"
                                onclick="AppResultsInput.selectMethod('${m.id}')">
                            ${m.title.split('(').at(0).trim()}
                        </button>`).join('')}
                </div>
            </div>

            ${(canClassList && this.inputMode === 'class_list')
                ? this.renderClassListMode(cls, students, activeMethod)
                : this.renderSingleStudentMode(cls, students, activeMethod, activeStudent, evalData)}
        `;
    },

    setInputMode(mode) {
        this.inputMode = mode;
        this.render();
    },

    renderClassListMode(cls, students, method) {
        const questions = method.questions || [];
        return `
            <div class="card" style="padding:14px; cursor:default; overflow-x:auto;">
                <div style="font-weight:600; margin-bottom:10px; font-size:14px;">Быстрый ввод по всему классу: <span style="color:var(--primary);">${method.title}</span></div>
                <table class="data-table" style="margin-top:0;">
                    <thead>
                        <tr>
                            <th style="width:40px;">№</th>
                            <th style="min-width:190px;">Ученик</th>
                            ${questions.map((q, idx) => `<th>${questions.length > 1 ? `Вопрос ${idx + 1}` : 'Выбор / результат'}</th>`).join('')}
                            <th>Итог / Уровень</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${students.map((st, idx) => {
                            const stEval = this.evaluateStudent(cls, method, st.id);
                            return `
                                <tr style="cursor:default;">
                                    <td>${idx + 1}</td>
                                    <td><b>${AppCore.formatStudentName(st.fio)}</b></td>
                                    ${questions.map((q, qIdx) => {
                                        const opts = this.getQuestionOptions(method, q);
                                        const chosen = stEval.stRes[qIdx];
                                        return `
                                            <td>
                                                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                                                    ${opts.map((opt, oIdx) => {
                                                        const isSel = chosen === oIdx;
                                                        const shortLbl = opt.label.split('—').at(0).trim();
                                                        return `
                                                            <button onclick="AppResultsInput.pickAnswerForStudent('${st.id}', ${qIdx}, ${oIdx})"
                                                                    title="${opt.label.replace(/"/g, '&quot;')}"
                                                                    style="padding:4px 8px; border-radius:5px; border:1px solid ${isSel ? 'var(--success)' : 'var(--border)'}; cursor:pointer; font-size:12px; font-weight:${isSel ? '700' : '400'}; background:${isSel ? 'var(--success)' : 'var(--card)'}; color:${isSel ? '#fff' : 'var(--text)'};">
                                                                ${shortLbl}
                                                            </button>`;
                                                    }).join('')}
                                                </div>
                                            </td>`;
                                    }).join('')}
                                    <td>
                                        <span class="note-tag" style="${stEval.answeredCount === 0 ? 'opacity:0.6;' : (stEval.levelObj.risk ? 'background:#fee2e2; color:#991b1b; font-weight:700;' : 'background:#dcfce7; color:#166534;')}">
                                            ${stEval.levelObj.label}
                                        </span>
                                    </td>
                                </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>`;
    },
    renderSingleStudentMode(cls, students, activeMethod, activeStudent, evalData) {
        return `
            <div class="card" style="margin-bottom:14px; padding:12px; cursor:default;">
                <div style="font-weight:600; margin-bottom:8px; font-size:14px;">1. Выберите ученика (зелёным отмечены заполненные):</div>
                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap:6px;">
                    ${students.map((st, idx) => {
                        const isSel = st.id === activeStudent.id;
                        const stEval = this.evaluateStudent(cls, activeMethod, st.id);
                        let bg = 'var(--bg)', color = 'var(--text)', border = 'var(--border)';
                        if (isSel) { bg = 'var(--primary)'; color = '#fff'; border = 'var(--primary)'; }
                        else if (stEval.isComplete) { bg = '#dcfce7'; color = '#166534'; border = '#86efac'; }
                        return `
                            <button onclick="AppResultsInput.selectStudent('${st.id}')"
                                    style="padding:7px 10px; border:2px solid ${border}; border-radius:6px; cursor:pointer; font-size:13px; text-align:left; display:flex; justify-content:space-between; align-items:center; background:${bg}; color:${color}; font-weight:${isSel || stEval.isComplete ? '600' : '400'};">
                                <span>${idx + 1}. ${AppCore.formatStudentName(st.fio)}</span>
                                <span style="font-size:11px; opacity:0.85;">${stEval.answeredCount}/${stEval.totalQ}</span>
                            </button>`;
                    }).join('')}
                </div>
            </div>

            <div class="card" style="padding:14px; cursor:default;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px; border-bottom:1px solid var(--border); padding-bottom:10px;">
                    <div>
                        <span style="color:var(--muted); font-size:13px;">Ввод ответов с бумажного бланка:</span>
                        <b style="font-size:16px; color:var(--primary); margin-left:6px;">${activeStudent.fio}</b>
                    </div>
                    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <span>Балл: <b>${evalData.rawScore}</b></span>
                        <span class="note-tag" style="${evalData.levelObj.risk ? 'background:#fee2e2; color:#991b1b; font-weight:700;' : 'background:#dcfce7; color:#166534;'}">
                            ${evalData.levelObj.label}
                        </span>
                        <button class="btn btn-outline" style="padding:4px 8px; font-size:12px; color:var(--danger);" onclick="AppResultsInput.clearStudentAnswers()">Очистить бланк</button>
                    </div>
                </div>
                ${this.renderQuestionsInput(activeMethod, evalData.stRes)}
            </div>`;
    },

    renderQuestionsInput(method, stRes) {
        const questions = method.questions || [];
        const isGrid = questions.length >= 20;

        if (isGrid) {
            return `
                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap:8px;">
                    ${questions.map((q, qIdx) => {
                        const chosen = stRes[qIdx];
                        const opts = this.getQuestionOptions(method, q);
                        const qText = this.getQuestionText(q);
                        return `
                            <div title="${qText.replace(/"/g, '&quot;')}" style="border:1px solid ${chosen !== undefined ? 'var(--primary)' : 'var(--border)'}; border-radius:6px; padding:6px; background:var(--bg); text-align:center;">
                                <div style="font-weight:700; font-size:13px; margin-bottom:5px;">№ ${qIdx + 1}</div>
                                <div style="display:flex; gap:4px; justify-content:center; flex-wrap:wrap;">
                                    ${opts.map((opt, oIdx) => {
                                        const isSel = chosen === oIdx;
                                        const shortLbl = opt.label.split('(').at(0).trim();
                                        return `
                                            <button onclick="AppResultsInput.pickAnswer(${qIdx}, ${oIdx})"
                                                    style="padding:4px 8px; border-radius:4px; border:1px solid var(--border); cursor:pointer; font-size:12px; font-weight:600; background:${isSel ? 'var(--primary)' : 'var(--card)'}; color:${isSel ? '#fff' : 'var(--text)'};">
                                                ${shortLbl}
                                            </button>`;
                                    }).join('')}
                                </div>
                            </div>`;
                    }).join('')}
                </div>`;
        }

        return `
            <div style="display:flex; flex-direction:column; gap:8px;">
                ${questions.map((q, qIdx) => {
                    const chosen = stRes[qIdx];
                    const opts = this.getQuestionOptions(method, q);
                    const qText = this.getQuestionText(q);
                    return `
                        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:10px 12px; border-radius:8px; background:var(--bg); border:1px solid ${chosen !== undefined ? 'var(--success)' : 'var(--border)'};">
                            <div style="font-size:14px; font-weight:500; flex:1; min-width:240px;">${qText}</div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                ${opts.map((opt, oIdx) => {
                                    const isSel = chosen === oIdx;
                                    return `
                                        <button onclick="AppResultsInput.pickAnswer(${qIdx}, ${oIdx})"
                                                style="padding:6px 12px; border-radius:6px; border:1.5px solid ${isSel ? 'var(--success)' : 'var(--border)'}; cursor:pointer; font-size:13px; font-weight:${isSel ? '700' : '500'}; background:${isSel ? 'var(--success)' : 'var(--card)'}; color:${isSel ? '#fff' : 'var(--text)'};">
                                            ${isSel ? '✔ ' : ''}${opt.label}
                                        </button>`;
                                }).join('')}
                            </div>
                        </div>`;
                }).join('')}
            </div>`;
    },

    pickAnswerForStudent(studentId, qIdx, optIdx) {
        const cls = AppClasses.getCurrentClass();
        if (!cls.methodResults) cls.methodResults = {};
        if (!cls.methodResults[this.activeMethodId]) cls.methodResults[this.activeMethodId] = {};
        if (!cls.methodResults[this.activeMethodId][studentId]) {
            cls.methodResults[this.activeMethodId][studentId] = {};
        }
        cls.methodResults[this.activeMethodId][studentId][qIdx] = optIdx;
        AppCore.triggerDataChange();
        this.render();
    },

    pickAnswer(qIdx, optIdx) {
        this.pickAnswerForStudent(this.activeStudentId, qIdx, optIdx);
    },

    clearStudentAnswers() {
        if (!confirm("Очистить все ответы этого ученика по текущей методике?")) return;
        const cls = AppClasses.getCurrentClass();
        if (cls.methodResults && cls.methodResults[this.activeMethodId]) {
            delete cls.methodResults[this.activeMethodId][this.activeStudentId];
            AppCore.triggerDataChange();
            this.render();
        }
    },

    selectStudent(id) { this.activeStudentId = id; this.render(); },
    selectMethod(mId) { this.activeMethodId = mId; this.render(); },

    attachKeyboardNavigation() {
        if (this.keyListenerAttached) return;
        this.keyListenerAttached = true;
        document.addEventListener('keydown', (e) => {
            const inputTab = document.getElementById('tab-input');
            if (!inputTab || !inputTab.classList.contains('active')) return;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
            const cls = AppClasses.getCurrentClass();
            if (!cls) return;
            const students = (cls.students || []).filter(s => s.status === 'active');
            const lib = AppMethods.getAllMethods();
            const selectedIds = cls.selectedMethods || cls.assignedMethods || [];
            const assigned = selectedIds.map(id => lib.find(m => m.id === id)).filter(Boolean);

            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const idx = students.findIndex(s => s.id === this.activeStudentId);
                if (idx === -1) return;
                const next = e.key === 'ArrowDown' ? Math.min(students.length - 1, idx + 1) : Math.max(0, idx - 1);
                this.selectStudent(students[next].id);
            } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const mIdx = assigned.findIndex(m => m.id === this.activeMethodId);
                if (mIdx === -1) return;
                const nextM = e.key === 'ArrowRight' ? Math.min(assigned.length - 1, mIdx + 1) : Math.max(0, mIdx - 1);
                this.selectMethod(assigned[nextM].id);
            }
        });
    }
};
