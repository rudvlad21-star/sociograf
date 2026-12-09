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

    getDiagShortMark(diagStatus) {
        if (diagStatus === 'absent') return ' ⏳';
        if (diagStatus === 'refusal') return ' 🚫';
        if (diagStatus === 'home') return ' 🏠';
        return '';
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

        container.innerHTML = ` ${AppCore.renderHint('tab_input', 'Используйте стрелки <b>↑ / ↓</b> для смены ученика и <b>← / →</b> для смены методики. Значки <b>⏳ / 🚫 / 🏠</b> подтягиваются из статуса участия в карте ученика.')}     
            <div class="toolbar-row" style="justify-content:space-between; margin-bottom:12px;">
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <span class="badge" style="background:var(--success); color:#fff;">Заполнено: ${completedStudents} из ${students.length}</span>
                    <button class="btn btn-primary" style="padding:5px 12px; font-size:12.5px;" onclick="AppResultsInput.openExportModal()">📥 Экспорт (Excel / Word)</button>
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
                            const mark = this.getDiagShortMark(st.diagStatus);
                            return `
                                <tr style="cursor:default;">
                                    <td>${idx + 1}</td>
                                    <td><b>${AppCore.formatStudentName(st.fio)}${mark}</b></td>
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
                        const mark = this.getDiagShortMark(st.diagStatus);
                        let bg = 'var(--bg)', color = 'var(--text)', border = 'var(--border)';
                        if (isSel) { bg = 'var(--primary)'; color = '#fff'; border = 'var(--primary)'; }
                        else if (stEval.isComplete) { bg = '#dcfce7'; color = '#166534'; border = '#86efac'; }
                        return `
                            <button onclick="AppResultsInput.selectStudent('${st.id}')"
                                    style="padding:7px 10px; border:2px solid ${border}; border-radius:6px; cursor:pointer; font-size:13px; text-align:left; display:flex; justify-content:space-between; align-items:center; background:${bg}; color:${color}; font-weight:${isSel || stEval.isComplete ? '600' : '400'};">
                                <span>${idx + 1}. ${AppCore.formatStudentName(st.fio)}${mark}</span>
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
    },
    openExportModal() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const lib = AppMethods.getAllMethods();
        const selectedIds = cls.selectedMethods || cls.assignedMethods || [];
        const assigned = selectedIds.map(id => lib.find(m => m.id === id)).filter(Boolean);
        const activeMethod = assigned.find(m => m.id === this.activeMethodId) || assigned.at(0);
        if (!activeMethod) return alert("Нет активной методики для экспорта.");

        document.querySelectorAll('#modal-results-export').forEach(el => el.remove());

        const modal = document.createElement('div');
        modal.id = 'modal-results-export';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        modal.innerHTML = `
            <div class="modal-content" style="width:600px; max-width:95vw; padding:20px;">
                <div class="modal-header" style="margin-bottom:14px;">
                    <h3>📥 Универсальный конструктор экспорта (${cls.name} класс)</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-results-export').remove()">✖</button>
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:14px;">
                    <div style="border:1px solid var(--border); border-radius:8px; padding:10px; background:var(--bg);">
                        <div style="font-weight:600; font-size:13px; margin-bottom:6px;">1. Формат файла:</div>
                        <label class="toggle-row" style="font-size:13px;">
                            <input type="radio" name="exp-format" value="xlsx" checked> 📊 Excel (.xlsx — книга с листами)
                        </label>
                        <label class="toggle-row" style="font-size:13px;">
                            <input type="radio" name="exp-format" value="doc"> 📝 Word (.doc — документ по ГОСТ)
                        </label>
                    </div>

                    <div style="border:1px solid var(--border); border-radius:8px; padding:10px; background:var(--bg);">
                        <div style="font-weight:600; font-size:13px; margin-bottom:6px;">2. Охват данных:</div>
                        <label class="toggle-row" style="font-size:13px;">
                            <input type="radio" name="exp-scope" value="current" checked> Только «${activeMethod.title.split('(').at(0).trim()}»
                        </label>
                        <label class="toggle-row" style="font-size:13px;">
                            <input type="radio" name="exp-scope" value="all"> Все методики класса (${assigned.length} шт.)
                        </label>
                        <label class="toggle-row" style="font-size:13px; margin-top:4px; border-top:1px dashed var(--border); padding-top:4px;">
                            <input type="checkbox" id="exp-only-filled"> Выгружать только заполненных
                        </label>
                    </div>
                </div>

                <div style="border:1px solid var(--border); border-radius:8px; padding:12px; background:var(--bg); margin-bottom:14px;">
                    <div style="font-weight:600; font-size:13px; margin-bottom:8px;">3. Какие разделы включить в файл (можно отметить всё):</div>
                    <label class="toggle-row" style="font-size:13.5px;">
                        <input type="checkbox" id="exp-inc-summary" checked> <b>Итоговые баллы и уровни по классу</b> (с выделением группы риска)
                    </label>
                    <label class="toggle-row" style="font-size:13.5px;">
                        <input type="checkbox" id="exp-inc-raw" checked> <b>Сырые ответы по каждому вопросу</b> (таблица «Ученик × Вопросы»)
                    </label>
                    <div style="margin-left:24px; margin-bottom:6px; display:flex; gap:14px; font-size:12.5px; color:var(--muted);">
                        <label style="cursor:pointer;"><input type="radio" name="exp-raw-mode" value="both" checked> Вариант + балл (напр. «Да (1)»)</label>
                        <label style="cursor:pointer;"><input type="radio" name="exp-raw-mode" value="score"> Только балл с учётом инверсии</label>
                        <label style="cursor:pointer;"><input type="radio" name="exp-raw-mode" value="label"> Только текст ответа</label>
                    </div>
                    <label class="toggle-row" style="font-size:13.5px;">
                        <input type="checkbox" id="exp-inc-report" checked> <b>Аналитический отчёт и выводы</b> (проценты по уровням и список риска)
                    </label>
                </div>

                <div style="border:1px solid var(--border); border-radius:8px; padding:12px; background:var(--bg); margin-bottom:16px;">
                    <div style="font-weight:600; font-size:13px; margin-bottom:8px;">4. Дополнительные поля и подписи:</div>
                    <div style="display:flex; gap:14px; flex-wrap:wrap; margin-bottom:8px; font-size:13px;">
                        <label class="toggle-row"><input type="checkbox" id="exp-col-gender" checked> Столбец «Пол»</label>
                        <label class="toggle-row"><input type="checkbox" id="exp-col-note" checked> Столбец «Заметка психолога»</label>
                        <label class="toggle-row"><input type="checkbox" id="exp-col-date" checked> Дата проведения в шапке</label>
                    </div>
                    <input type="text" id="exp-custom-note" placeholder="Свой комментарий / цель диагностики для заголовка (необязательно)" style="width:100%;">
                </div>

                <div style="display:flex; justify-content:flex-end; gap:10px;">
                    <button class="btn btn-outline" onclick="document.getElementById('modal-results-export').remove()">Отмена</button>
                    <button class="btn btn-success" style="font-weight:600;" onclick="AppResultsInput.executeExport()">📥 Сформировать и скачать файл</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
    },

    executeExport() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const format = document.querySelector('input[name="exp-format"]:checked')?.value || 'xlsx';
        const scope = document.querySelector('input[name="exp-scope"]:checked')?.value || 'current';
        const rawMode = document.querySelector('input[name="exp-raw-mode"]:checked')?.value || 'both';
        const onlyFilled = Boolean(document.getElementById('exp-only-filled')?.checked);

        const incSummary = Boolean(document.getElementById('exp-inc-summary')?.checked);
        const incRaw = Boolean(document.getElementById('exp-inc-raw')?.checked);
        const incReport = Boolean(document.getElementById('exp-inc-report')?.checked);

        if (!incSummary && !incRaw && !incReport) {
            return alert("Отметьте хотя бы один раздел для выгрузки (Итоги, Сырые ответы или Отчёт).");
        }

        const addGender = Boolean(document.getElementById('exp-col-gender')?.checked);
        const addNote = Boolean(document.getElementById('exp-col-note')?.checked);
        const addDate = Boolean(document.getElementById('exp-col-date')?.checked);
        const customNote = (document.getElementById('exp-custom-note')?.value || '').trim();

        const lib = AppMethods.getAllMethods();
        const selectedIds = cls.selectedMethods || cls.assignedMethods || [];
        const allAssigned = selectedIds.map(id => lib.find(m => m.id === id)).filter(Boolean);
        const methodsToExport = scope === 'all'
            ? allAssigned
            : allAssigned.filter(m => m.id === this.activeMethodId);

        const allStudents = (cls.students || []).filter(s => s.status === 'active');
        const todayStr = new Date().toLocaleDateString('ru-RU');
        const prof = AppCore.getCurrentProfile();
        const psychName = prof ? prof.name : 'Педагог-психолог';

        if (format === 'xlsx') {
            this.exportToExcel(cls, allStudents, methodsToExport, {
                onlyFilled, incSummary, incRaw, incReport, rawMode,
                addGender, addNote, addDate, customNote, todayStr, psychName
            });
        } else {
            this.exportToWord(cls, allStudents, methodsToExport, {
                onlyFilled, incSummary, incRaw, incReport, rawMode,
                addGender, addNote, addDate, customNote, todayStr, psychName
            });
        }

        document.getElementById('modal-results-export')?.remove();
    },
    exportToExcel(cls, allStudents, methods, opts) {
        if (typeof XLSX === 'undefined') {
            return alert("Библиотека Excel (XLSX) не загружена. Попробуйте выгрузку в Word.");
        }
        const wb = XLSX.utils.book_new();
        const usedSheetNames = new Set();
        const makeSheetName = (base) => {
            let clean = base.replace(/[\\/?*[\]:]/g, '').slice(0, 28) || 'Лист';
            let finalName = clean;
            let counter = 2;
            while (usedSheetNames.has(finalName)) {
                finalName = clean.slice(0, 25) + '_' + counter++;
            }
            usedSheetNames.add(finalName);
            return finalName;
        };

        methods.forEach((m) => {
            const shortTitle = m.title.split('(').at(0).trim();
            const students = opts.onlyFilled
                ? allStudents.filter(s => this.evaluateStudent(cls, m, s.id).answeredCount > 0)
                : allStudents;

            if (opts.incSummary) {
                const rows = [];
                rows.push([`Протокол диагностики: ${m.title}`]);
                rows.push([`Класс: ${cls.name}`, opts.addDate ? `Дата: ${opts.todayStr}` : '', `Специалист: ${opts.psychName}`]);
                if (opts.customNote) rows.push([`Примечание: ${opts.customNote}`]);
                rows.push([]);

                const header = ['№', 'ФИО ученика'];
                if (opts.addGender) header.push('Пол');
                header.push('Отвечено вопросов', 'Набранный балл', 'Уровень / Заключение', 'Группа риска');
                if (opts.addNote) header.push('Заметка психолога');
                rows.push(header);

                students.forEach((st, idx) => {
                    const ev = this.evaluateStudent(cls, m, st.id);
                    const r = [idx + 1, st.fio];
                    if (opts.addGender) r.push(st.gender === 'Ж' ? 'Ж' : 'М');
                    r.push(
                        `${ev.answeredCount}/${ev.totalQ}`,
                        ev.answeredCount > 0 ? ev.rawScore : '',
                        ev.levelObj.label,
                        ev.levelObj.risk ? 'ДА (требует внимания)' : 'Нет'
                    );
                    if (opts.addNote) r.push(st.note || '');
                    rows.push(r);
                });

                const ws = XLSX.utils.aoa_to_sheet(rows);
                XLSX.utils.book_append_sheet(wb, ws, makeSheetName(`Итоги_${shortTitle}`));
            }

            if (opts.incRaw) {
                const questions = m.questions || [];
                const rows = [];
                rows.push([`Сырые ответы по вопросам: ${m.title} (${cls.name} класс)`]);
                if (opts.addDate) rows.push([`Дата выгрузки: ${opts.todayStr}`]);
                rows.push([]);

                const header = ['№', 'ФИО ученика'];
                questions.forEach((q, qIdx) => {
                    const invMark = this.isQuestionInverted(q) ? ' [инв.]' : '';
                    header.push(`В${qIdx + 1}${invMark}: ${this.getQuestionText(q).slice(0, 45)}`);
                });
                header.push('Итоговый балл', 'Уровень');
                rows.push(header);

                students.forEach((st, idx) => {
                    const ev = this.evaluateStudent(cls, m, st.id);
                    const r = [idx + 1, st.fio];
                    questions.forEach((q, qIdx) => {
                        const chosenIdx = ev.stRes[qIdx];
                        if (chosenIdx === undefined || chosenIdx === null) {
                            r.push('');
                            return;
                        }
                        const qOpts = this.getQuestionOptions(m, q);
                        const chosenOpt = qOpts[chosenIdx];
                        if (!chosenOpt) {
                            r.push('');
                            return;
                        }
                        const effIdx = this.isQuestionInverted(q) ? (qOpts.length - 1 - chosenIdx) : chosenIdx;
                        const effScore = Number(qOpts[effIdx]?.score || 0);

                        if (opts.rawMode === 'score') r.push(effScore);
                        else if (opts.rawMode === 'label') r.push(chosenOpt.label);
                        else r.push(`${chosenOpt.label} (${effScore})`);
                    });
                    r.push(ev.answeredCount > 0 ? ev.rawScore : '', ev.levelObj.label);
                    rows.push(r);
                });

                const wsRaw = XLSX.utils.aoa_to_sheet(rows);
                XLSX.utils.book_append_sheet(wb, wsRaw, makeSheetName(`Сырые_${shortTitle}`));
            }

            if (opts.incReport) {
                const repRows = this.buildAnalyticsRows(cls, allStudents, m, opts);
                const wsRep = XLSX.utils.aoa_to_sheet(repRows);
                XLSX.utils.book_append_sheet(wb, wsRep, makeSheetName(`Отчёт_${shortTitle}`));
            }
        });

        const fileTag = methods.length === 1 ? methods.at(0).title.split('(').at(0).trim().replace(/\s+/g, '_') : 'Все_методики';
        XLSX.writeFile(wb, `${cls.name}_${fileTag}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    },

    buildAnalyticsRows(cls, allStudents, m, opts) {
        const tested = allStudents.filter(s => this.evaluateStudent(cls, m, s.id).answeredCount > 0);
        const totalActive = allStudents.length;
        const rows = [
            [`Аналитическая справка по результатам диагностики`],
            [`Методика: ${m.title}`],
            [`Класс: ${cls.name}`, opts.addDate ? `Дата: ${opts.todayStr}` : '', `Педагог-психолог: ${opts.psychName}`],
            opts.customNote ? [`Примечание: ${opts.customNote}`] : [],
            [],
            ['Всего учеников в классе', totalActive],
            ['Приняли участие в диагностике', `${tested.length} (${totalActive ? Math.round((tested.length / totalActive) * 100) : 0}%)`],
            [],
            ['Распределение по уровням', 'Количество учеников', 'Доля от обследованных (%)']
        ];

        const counts = {};
        const riskStudents = [];
        tested.forEach(st => {
            const ev = this.evaluateStudent(cls, m, st.id);
            const lbl = ev.levelObj.label;
            counts[lbl] = (counts[lbl] || 0) + 1;
            if (ev.levelObj.risk) {
                riskStudents.push(`${st.fio} (${ev.rawScore} б. — ${lbl})`);
            }
        });

        Object.entries(counts).forEach(([lbl, cnt]) => {
            const pct = tested.length ? Math.round((cnt / tested.length) * 100) : 0;
            rows.push([lbl, cnt, `${pct}%`]);
        });

        rows.push([]);
        rows.push(['Группа риска / требуют индивидуального сопровождения:']);
        if (riskStudents.length === 0) {
            rows.push(['Выраженных показателей риска не выявлено.']);
        } else {
            riskStudents.forEach((txt, i) => rows.push([`${i + 1}. ${txt}`]));
        }

        return rows;
    },
    exportToWord(cls, allStudents, methods, opts) {
        let bodyHtml = '';

        methods.forEach((m, mIndex) => {
            const students = opts.onlyFilled
                ? allStudents.filter(s => this.evaluateStudent(cls, m, s.id).answeredCount > 0)
                : allStudents;

            if (mIndex > 0) bodyHtml += '<br clear="all" style="page-break-before:always;">';
            bodyHtml += `
                <h2 style="text-align:center; margin-bottom:4px;">ПРОТОКОЛ И РЕЗУЛЬТАТЫ ПСИХОЛОГИЧЕСКОЙ ДИАГНОСТИКИ</h2>
                <p style="text-align:center; margin-top:0; font-size:13pt;"><b>Методика:</b> ${m.title}</p>
                <p style="font-size:12pt;">
                    <b>Класс:</b> ${cls.name} &nbsp;&nbsp;|&nbsp;&nbsp;
                    ${opts.addDate ? `<b>Дата:</b> ${opts.todayStr} &nbsp;&nbsp;|&nbsp;&nbsp;` : ''}
                    <b>Специалист:</b> ${opts.psychName}
                </p>
                ${opts.customNote ? `<p style="font-size:12pt;"><b>Примечание:</b> ${opts.customNote}</p>` : ''}
            `;

            if (opts.incReport) {
                const repRows = this.buildAnalyticsRows(cls, allStudents, m, opts).slice(5);
                bodyHtml += `<h3>1. Аналитическая сводка по классу</h3>
                    <table border="1" cellspacing="0" cellpadding="5" style="width:100%; border-collapse:collapse; font-size:11pt; margin-bottom:14px;">
                        ${repRows.filter(r => r.length > 0).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}
                    </table>`;
            }

            if (opts.incSummary) {
                bodyHtml += `<h3>2. Сводная ведомость результатов учеников</h3>
                    <table border="1" cellspacing="0" cellpadding="5" style="width:100%; border-collapse:collapse; font-size:11pt; margin-bottom:14px;">
                        <thead>
                            <tr style="background:#f1f5f9;">
                                <th>№</th>
                                <th>ФИО ученика</th>
                                ${opts.addGender ? '<th>Пол</th>' : ''}
                                <th>Заполнено</th>
                                <th>Балл</th>
                                <th>Уровень / Заключение</th>
                                ${opts.addNote ? '<th>Заметка</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>
                            ${students.map((st, idx) => {
                                const ev = this.evaluateStudent(cls, m, st.id);
                                const rowBg = ev.levelObj.risk ? 'background:#fee2e2;' : '';
                                return `<tr style="${rowBg}">
                                    <td align="center">${idx + 1}</td>
                                    <td>${st.fio}</td>
                                    ${opts.addGender ? `<td align="center">${st.gender === 'Ж' ? 'Ж' : 'М'}</td>` : ''}
                                    <td align="center">${ev.answeredCount}/${ev.totalQ}</td>
                                    <td align="center"><b>${ev.answeredCount > 0 ? ev.rawScore : '—'}</b></td>
                                    <td>${ev.levelObj.label}</td>
                                    ${opts.addNote ? `<td>${st.note || ''}</td>` : ''}
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>`;
            }

            if (opts.incRaw) {
                const questions = m.questions || [];
                bodyHtml += `<h3>3. Сырые ответы по вопросам бланка</h3>
                    <table border="1" cellspacing="0" cellpadding="4" style="width:100%; border-collapse:collapse; font-size:9.5pt; margin-bottom:14px;">
                        <thead>
                            <tr style="background:#f1f5f9;">
                                <th>№</th>
                                <th>ФИО</th>
                                ${questions.map((_, qIdx) => `<th>В${qIdx + 1}</th>`).join('')}
                                <th>Балл</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${students.map((st, idx) => {
                                const ev = this.evaluateStudent(cls, m, st.id);
                                return `<tr>
                                    <td align="center">${idx + 1}</td>
                                    <td>${AppCore.formatStudentName(st.fio)}</td>
                                    ${questions.map((q, qIdx) => {
                                        const cIdx = ev.stRes[qIdx];
                                        if (cIdx === undefined || cIdx === null) return '<td align="center">—</td>';
                                        const qOpts = this.getQuestionOptions(m, q);
                                        const cOpt = qOpts[cIdx];
                                        if (!cOpt) return '<td align="center">—</td>';
                                        const effIdx = this.isQuestionInverted(q) ? (qOpts.length - 1 - cIdx) : cIdx;
                                        const sc = Number(qOpts[effIdx]?.score || 0);
                                        const cellVal = opts.rawMode === 'score' ? sc : (opts.rawMode === 'label' ? cOpt.label : `${cOpt.label} (${sc})`);
                                        return `<td align="center">${cellVal}</td>`;
                                    }).join('')}
                                    <td align="center"><b>${ev.answeredCount > 0 ? ev.rawScore : '—'}</b></td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>`;
            }

            bodyHtml += `<p style="margin-top:24px; font-size:12pt;">Педагог-психолог: _____________________ / ${psychName} /</p>`;
        });

        const fullDoc = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns="http://w3.org">
            <head><meta charset="utf-8"><title>Протокол диагностики</title>
            <style>body { font-family: "Times New Roman", serif; font-size: 12pt; }</style></head>
            <body>${bodyHtml}</body></html>`;

        const blob = new Blob(['\ufeff', fullDoc], { type: 'application/msword;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const fileTag = methods.length === 1 ? methods.at(0).title.split('(').at(0).trim().replace(/\s+/g, '_') : 'Все_методики';
        a.download = `${cls.name}_${fileTag}_${new Date().toISOString().slice(0, 10)}.doc`;
        a.click();
        URL.revokeObjectURL(url);
    }
};
