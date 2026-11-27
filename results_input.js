const AppResultsInput = {
    activeMethodId: null,
    activeStudentId: null,
    keyListenerAttached: false,

    // Расчёт баллов и уровня по выбранной методике для конкретного ученика
    evaluateStudent(cls, method, studentId) {
        if (!cls.methodResults) cls.methodResults = {};
        const stRes = (cls.methodResults[method.id] && cls.methodResults[method.id][studentId]) || {};
        const totalQ = method.questions.length;
        let answeredCount = 0;
        let rawScore = 0;
        let lieScore = 0;

        method.questions.forEach((q, idx) => {
            const chosenOptIdx = stRes[idx];
            if (chosenOptIdx !== undefined && chosenOptIdx !== null) {
                answeredCount++;
                const qNum = idx + 1;
                // Проверка на контрольную шкалу лжи (CMAS Прихожан)
                if (Array.isArray(method.lieQuestions) && method.lieQuestions.includes(qNum)) {
                    if (chosenOptIdx === 0) lieScore++;
                    return;
                }
                // Проверка на обратные вопросы (Тест Филлипса)
                if (Array.isArray(method.reverseQuestions) && method.reverseQuestions.includes(qNum)) {
                    rawScore += (chosenOptIdx === 1 ? 1 : 0);
                } else {
                    const opt = q.opts[chosenOptIdx];
                    if (opt) rawScore += Number(opt.s || 0);
                }
            }
        });

        const isComplete = totalQ > 0 && answeredCount === totalQ;
        let levelObj = { label: 'Не заполнено', risk: false };

        if (answeredCount > 0) {
            const found = method.levels.find(l => rawScore >= l.min && rawScore <= l.max);
            if (found) levelObj = found;
            else levelObj = { label: `Балл: ${rawScore}`, risk: false };
        }

        return { answeredCount, totalQ, isComplete, rawScore, lieScore, levelObj, stRes };
    },

    render() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const container = document.getElementById('tab-input');
        const students = (cls.students || []).filter(s => s.status === 'active');
        const lib = AppMethods.getLibrary();
        const assigned = (cls.assignedMethods || []).map(id => lib.find(m => m.id === id)).filter(Boolean);

        if (students.length === 0) {
            container.innerHTML = '<p style="color:var(--muted); padding:20px;">Сначала добавьте учеников во вкладке «1. Список класса».</p>';
            return;
        }
        if (assigned.length === 0) {
            container.innerHTML = '<p style="color:var(--muted); padding:20px;">Сначала выберите методики для этого класса во вкладке «3. Методики и бланки».</p>';
            return;
        }

        if (!this.activeMethodId || !assigned.some(m => m.id === this.activeMethodId)) {
            this.activeMethodId = assigned.at(0).id;
        }
        if (!this.activeStudentId || !students.some(s => s.id === this.activeStudentId)) {
            this.activeStudentId = students.at(0).id;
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

        container.innerHTML = `
            <div class="toolbar-row" style="justify-content:space-between;">
                <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
                    <span class="badge" style="background:var(--success);">Заполнено по методике: ${completedStudents} из ${students.length}</span>
                    <span style="font-size:13px; color:var(--muted);">⌨️ <b>↑ / ↓</b> — ученик, <b>← / →</b> — методика</span>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${assigned.map(m => `
                        <button class="btn ${m.id === activeMethod.id ? 'btn-primary' : 'btn-outline'}" style="padding:6px 12px; font-size:13px;"
                                onclick="AppResultsInput.selectMethod('${m.id}')">
                            ${m.title.split('(').at(0).trim()}
                        </button>
                    `).join('')}
                </div>
            </div>

            <!-- Сетка кнопок учеников рядами (зелёные = полностью заполнены по текущей методике) -->
            <div class="demo-box" style="margin-top:0; margin-bottom:16px; padding:14px;">
                <div style="font-weight:600; margin-bottom:8px; font-size:14px;">1. Выберите ученика (зелёным отмечены заполненные):</div>
                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap:6px;">
                    ${students.map((st, idx) => {
                        const isSel = st.id === activeStudent.id;
                        const stEval = this.evaluateStudent(cls, activeMethod, st.id);
                        let bg = 'var(--bg)', color = 'var(--text)', border = 'var(--border)';

                        if (isSel) { bg = 'var(--primary)'; color = '#fff'; border = 'var(--primary)'; }
                        else if (stEval.isComplete) { bg = '#dcfce7'; color = '#166534'; border = '#86efac'; }

                        return `
                            <button onclick="AppResultsInput.selectStudent('${st.id}')" data-full-fio="${st.fio}"
                                    style="padding:7px 10px; border:2px solid ${border}; border-radius:6px; cursor:pointer; font-size:13px; text-align:left; display:flex; justify-content:space-between; align-items:center;
                                    background:${bg}; color:${color}; font-weight:${isSel || stEval.isComplete ? '600' : '400'};">
                                <span>${idx + 1}. ${AppCore.formatStudentName(st.fio)}</span>
                                <span style="font-size:11px; opacity:0.85;">${stEval.answeredCount}/${stEval.totalQ}</span>
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>

            <!-- Блок ввода ответов выбранного ученика -->
            <div class="demo-box" style="margin-top:0; padding:16px;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px; border-bottom:1px solid var(--border); padding-bottom:10px;">
                    <div>
                        <span style="color:var(--muted); font-size:13px;">Ввод ответов:</span> 
                        <b style="font-size:17px; color:var(--primary);">${activeStudent.fio}</b>
                    </div>
                    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <span>Балл: <b>${evalData.rawScore}</b></span>
                        ${Array.isArray(activeMethod.lieQuestions) ? `<span style="font-size:12px; color:var(--muted);">(Шкала лжи: ${evalData.lieScore})</span>` : ''}
                        <span class="note-tag" style="${evalData.levelObj.risk ? 'background:#fee2e2; color:#991b1b; font-weight:700;' : 'background:#dcfce7; color:#166534;'}">
                            ${evalData.levelObj.label}
                        </span>
                        <button class="btn btn-outline" style="padding:4px 8px; font-size:12px; color:var(--danger);" onclick="AppResultsInput.clearStudentAnswers()">Очистить бланк</button>
                    </div>
                </div>

                ${this.renderQuestionsInput(activeMethod, evalData.stRes)}
            </div>
        `;
    },
    renderQuestionsInput(method, stRes) {
        // Для длинных опросников (Филлипс 58, CMAS 53, Басса-Дарки 75, Разуваева 29, УСК 44) делаем компактную сетку клика
        if (method.type.startsWith('grid_')) {
            return `
                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); gap:8px;">
                    ${method.questions.map((q, qIdx) => {
                        const chosen = stRes[qIdx];
                        return `
                            <div style="border:1px solid ${chosen !== undefined ? 'var(--primary)' : 'var(--border)'}; border-radius:6px; padding:6px; background:var(--bg); text-align:center;">
                                <div style="font-weight:700; font-size:13px; margin-bottom:5px;">Вопрос №${qIdx + 1}</div>
                                <div style="display:flex; gap:4px; justify-content:center; flex-wrap:wrap;">
                                    ${q.opts.map((opt, oIdx) => {
                                        const isSel = chosen === oIdx;
                                        return `
                                            <button onclick="AppResultsInput.pickAnswer(${qIdx}, ${oIdx})"
                                                    style="padding:4px 8px; border-radius:4px; border:1px solid var(--border); cursor:pointer; font-size:12px; font-weight:600;
                                                    background:${isSel ? 'var(--primary)' : 'var(--card)'}; color:${isSel ? '#fff' : 'var(--text)'};">
                                                ${opt.t}
                                            </button>`;
                                    }).join('')}
                                </div>
                            </div>`;
                    }).join('')}
                </div>`;
        }

        // Для обычных и проективных методик — крупные строки с кнопками-ответами
        return `
            <div style="display:flex; flex-direction:column; gap:8px;">
                ${method.questions.map((q, qIdx) => {
                    const chosen = stRes[qIdx];
                    return `
                        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:10px 12px; border-radius:8px; background:var(--bg); border:1px solid ${chosen !== undefined ? 'var(--success)' : 'var(--border)'};">
                            <div style="font-size:14px; font-weight:500; flex:1; min-width:240px;">${q.q}</div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                ${q.opts.map((opt, oIdx) => {
                                    const isSel = chosen === oIdx;
                                    return `
                                        <button onclick="AppResultsInput.pickAnswer(${qIdx}, ${oIdx})"
                                                style="padding:6px 12px; border-radius:6px; border:1.5px solid ${isSel ? 'var(--success)' : 'var(--border)'}; cursor:pointer; font-size:13px; font-weight:${isSel ? '700' : '500'};
                                                background:${isSel ? 'var(--success)' : 'var(--card)'}; color:${isSel ? '#fff' : 'var(--text)'};">
                                            ${isSel ? '✔ ' : ''}${opt.t}
                                        </button>`;
                                }).join('')}
                            </div>
                        </div>`;
                }).join('')}
            </div>`;
    },

    pickAnswer(qIdx, optIdx) {
        const cls = AppClasses.getCurrentClass();
        if (!cls.methodResults) cls.methodResults = {};
        if (!cls.methodResults[this.activeMethodId]) cls.methodResults[this.activeMethodId] = {};
        if (!cls.methodResults[this.activeMethodId][this.activeStudentId]) {
            cls.methodResults[this.activeMethodId][this.activeStudentId] = {};
        }

        cls.methodResults[this.activeMethodId][this.activeStudentId][qIdx] = optIdx;
        AppCore.triggerDataChange();
        this.render();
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

    selectStudent(id) {
        this.activeStudentId = id;
        this.render();
    },

    selectMethod(mId) {
        this.activeMethodId = mId;
        this.render();
    },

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
            const lib = AppMethods.getLibrary();
            const assigned = (cls.assignedMethods || []).map(id => lib.find(m => m.id === id)).filter(Boolean);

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
