const AppSociometry = {
    rulesPanelOpen: false,
    summaryModalOpen: false,
    activeStudentId: null,
    activeQuestionId: null,
    classmateFilter: '',
    keyListenerAttached: false,

    getDefaultConfig() {
        return {
            questions: [
                { id: 'q1', title: '1. Учёба (с кем сесть за парту)', type: 'positive', inSum: true },
                { id: 'q2', title: '2. Досуг (кого пригласить на день рождения)', type: 'positive', inSum: true },
                { id: 'q3', title: '3. Помощь (к кому обратиться в трудной ситуации)', type: 'positive', inSum: true },
                { id: 'q4', title: '4. Команда (кого взять в свою команду)', type: 'positive', inSum: true },
                { id: 'q5', title: '5. Отвержение (с кем бы не хотел общаться)', type: 'negative', inSum: false }
            ],
            thresholds: {
                explicitLeader: 5,
                popular: 3,
                accepted: 1,
                rejected: 3
            }
        };
    },

    ensureClassData(cls) {
        if (!cls.sociometry) {
            cls.sociometry = {
                config: this.getDefaultConfig(),
                choices: {}
            };
        }
        return cls.sociometry;
    },

    // Подсчёт, на сколько критериев уже дан ответ у конкретного ученика
    getStudentProgress(soc, studentId) {
        const questions = soc.config.questions;
        const stData = soc.choices[studentId] || {};
        let answered = 0;
        questions.forEach(q => {
            if (Array.isArray(stData[q.id])) answered++;
        });
        return { answered, total: questions.length, isComplete: questions.length > 0 && answered === questions.length };
    },

    render() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const soc = this.ensureClassData(cls);
        const students = (cls.students || []).filter(s => s.status === 'active');

        if (students.length === 0) {
            document.getElementById('tab-sociometry').innerHTML = 
                '<p style="color:var(--muted); padding:20px;">Сначала добавьте учеников во вкладке «1. Список класса».</p>';
            return;
        }

        if (!this.activeStudentId || !students.some(s => s.id === this.activeStudentId)) {
            this.activeStudentId = students.at(0).id;
        }
        if (!this.activeQuestionId || !soc.config.questions.some(q => q.id === this.activeQuestionId)) {
            this.activeQuestionId = soc.config.questions.at(0).id;
        }

        this.attachKeyboardNavigation();
        this.renderUI(cls, soc, students);
    },
    renderUI(cls, soc, students) {
        const container = document.getElementById('tab-sociometry');
        const cfg = soc.config;
        const activeStudent = students.find(s => s.id === this.activeStudentId);
        const activeQuestion = cfg.questions.find(q => q.id === this.activeQuestionId);
        
        const stQData = soc.choices[activeStudent.id] ? soc.choices[activeStudent.id][activeQuestion.id] : undefined;
        const isExplicitEmpty = Array.isArray(stQData) && stQData.length === 0;
        const chosenIds = Array.isArray(stQData) ? stQData : [];
        const completedCount = students.filter(s => this.getStudentProgress(soc, s.id).isComplete).length;

        const classmates = students.filter(s => 
            s.id !== activeStudent.id && 
            s.fio.toLowerCase().includes(this.classmateFilter.toLowerCase())
        );

        container.innerHTML = `
            <div class="toolbar-row" style="justify-content:space-between;">
                <div style="display:flex; gap:15px; align-items:center; flex-wrap:wrap;">
                    <span class="badge" style="background:var(--success);">Заполнено полностью: ${completedCount} из ${students.length}</span>
                    <span style="font-size:13px; color:var(--muted);">⌨️ <b>↑ / ↓</b> — ученик, <b>← / →</b> — вопрос</span>
                </div>
                <div style="display:flex; gap:8px;">
<button class="btn btn-success" onclick="AppSociogram.open()">🎯 Социограмма (Мишень / Граф)</button>
                    <button class="btn btn-primary" onclick="AppSociometry.toggleSummaryModal(true)">📊 Итоги и статусы</button>
                    <button class="btn btn-outline" onclick="AppSociometry.toggleRulesPanel()">
                        ${this.rulesPanelOpen ? '▲ Скрыть настройки' : '⚙️ Вопросы и пороги'}
                    </button>
                </div>
            </div>

            <div id="soc-rules-panel" class="demo-box" style="display:${this.rulesPanelOpen ? 'block' : 'none'}; margin-top:0; margin-bottom:16px;">
                <h4 style="margin-top:0;">Настройка критериев (вопросов) и порогов статусов</h4>
                <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:15px;">
                    ${cfg.questions.map((q, idx) => `
                        <div style="display:flex; gap:8px; align-items:center;">
                            <input type="text" value="${q.title}" onchange="AppSociometry.updateQuestion(${idx}, 'title', this.value)" style="flex:1;">
                            <select onchange="AppSociometry.updateQuestion(${idx}, 'type', this.value)">
                                <option value="positive" ${q.type === 'positive' ? 'selected' : ''}>Положительный (+)</option>
                                <option value="negative" ${q.type === 'negative' ? 'selected' : ''}>Отвержение (-)</option>
                            </select>
                            <label style="font-size:12px;"><input type="checkbox" ${q.inSum ? 'checked' : ''} onchange="AppSociometry.updateQuestion(${idx}, 'inSum', this.checked)"> В сумму лидера</label>
                            <button class="delete-prof-btn" style="position:static;" onclick="AppSociometry.removeQuestion(${idx})">✖</button>
                        </div>
                    `).join('')}
                </div>
                <button class="btn btn-outline" onclick="AppSociometry.addQuestion()" style="margin-bottom:15px;">+ Добавить вопрос</button>

                <div style="display:flex; gap:15px; flex-wrap:wrap; border-top:1px solid var(--border); padding-top:12px;">
                    <label>Явный лидер (от): <input type="number" min="1" value="${cfg.thresholds.explicitLeader}" onchange="AppSociometry.updateThreshold('explicitLeader', this.value)" style="width:65px;"></label>
                    <label>Популярный (от): <input type="number" min="1" value="${cfg.thresholds.popular}" onchange="AppSociometry.updateThreshold('popular', this.value)" style="width:65px;"></label>
                    <label>Принимаемый (от): <input type="number" min="1" value="${cfg.thresholds.accepted}" onchange="AppSociometry.updateThreshold('accepted', this.value)" style="width:65px;"></label>
                    <label>Отвергаемый (от -): <input type="number" min="1" value="${cfg.thresholds.rejected}" onchange="AppSociometry.updateThreshold('rejected', this.value)" style="width:65px;"></label>
                </div>
            </div>            
<div class="demo-box" style="margin-top:0; margin-bottom:16px; padding:14px;">
                <div style="font-weight:600; margin-bottom:10px; font-size:14px;">1. Выберите ученика (зелёным отмечены заполненные по всем ${cfg.questions.length} критериям):</div>
                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap:6px;">
                    ${students.map((st, i) => {
                        const isSel = st.id === activeStudent.id;
                        const prog = this.getStudentProgress(soc, st.id);
                        let bg = 'var(--bg)', color = 'var(--text)', border = 'var(--border)';

                        if (isSel) { bg = 'var(--primary)'; color = '#fff'; border = 'var(--primary)'; }
                        else if (prog.isComplete) { bg = '#dcfce7'; color = '#166534'; border = '#86efac'; }

                        return `
                            <button onclick="AppSociometry.selectStudent('${st.id}')" data-full-fio="${st.fio}"
                                    style="padding:7px 10px; border:2px solid ${border}; border-radius:6px; cursor:pointer; font-size:13px; text-align:left; display:flex; justify-content:space-between; align-items:center;
                                    background:${bg}; color:${color}; font-weight:${isSel || prog.isComplete ? '600' : '400'};">
                                <span>${i + 1}. ${AppCore.formatStudentName(st.fio)}</span>
                                <span style="font-size:11px; opacity:0.85;">${prog.answered}/${prog.total}</span>
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>

            <div class="demo-box" style="margin-top:0; padding:16px;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
                    <div>
                        <span style="color:var(--muted); font-size:13px;">Заполняем бланк:</span> 
                        <b style="font-size:17px; color:var(--primary);">${activeStudent.fio}</b>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${cfg.questions.map((q, idx) => {
                            const isQ = q.id === activeQuestion.id;
                            const qArr = soc.choices[activeStudent.id] ? soc.choices[activeStudent.id][q.id] : undefined;
                            const isAnswered = Array.isArray(qArr);
                            const badgeText = isAnswered ? (qArr.length === 0 ? '' : `[${qArr.length}]`) : '';
                            return `
                                <button class="btn ${isQ ? 'btn-primary' : 'btn-outline'}" style="padding:6px 12px; font-size:13px; ${!isQ && isAnswered ? 'border-color:var(--success); color:var(--success);' : ''}"
                                        onclick="AppSociometry.selectQuestion('${q.id}')">
                                    В${idx + 1} (${q.type === 'positive' ? '+' : '-'}) ${badgeText}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <div style="background:var(--bg); padding:10px 14px; border-radius:6px; margin-bottom:12px; font-size:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div><b>Критерий:</b> ${activeQuestion.title}</div>
                    <button class="btn ${isExplicitEmpty ? 'btn-danger' : 'btn-outline'}" style="padding:5px 12px; font-size:13px; ${isExplicitEmpty ? 'background:var(--danger); color:#fff;' : ''}"
                            onclick="AppSociometry.setNoOneSelected()">
                        ${isExplicitEmpty ? '✔ Никого не выбрано' : '🚫 Никого не выбираю'}
                    </button>
                </div>

                <input type="text" id="soc-search-input" placeholder="🔍 Быстрый фильтр одноклассников по первым буквам..." value="${this.classmateFilter}"
                       oninput="AppSociometry.filterClassmates(this.value)" style="width:100%; max-width:380px; margin-bottom:12px;">

                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap:8px;">
                    ${classmates.map(cm => {
                        const picked = chosenIds.includes(cm.id);
                        const bg = picked ? (activeQuestion.type === 'positive' ? 'var(--success)' : 'var(--danger)') : 'var(--bg)';
                        return `
                            <div onclick="AppSociometry.toggleChoice('${cm.id}')" data-full-fio="${cm.fio}"
                                 style="padding:8px 10px; border:1px solid var(--border); border-radius:6px; cursor:pointer; font-size:13px;
                                 background:${bg}; color:${picked ? '#fff' : 'var(--text)'}; font-weight:${picked ? '600' : '400'};">
                                ${picked ? '✔ ' : ''}${AppCore.formatStudentName(cm.fio)}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>

            <div id="modal-soc-summary" class="modal ${this.summaryModalOpen ? 'open' : ''}">
                <div class="modal-content" style="width:820px; max-height:90vh; overflow-y:auto;">
                    <div class="modal-header">
                        <h3>Итоги социометрии и статусы класса</h3>
                        <button class="close-btn" onclick="AppSociometry.toggleSummaryModal(false)">✖</button>
                    </div>
                    <div id="soc-summary-content"></div>
                </div>
            </div>
        `;

        if (this.summaryModalOpen) {
            const stats = this.calculateStats(soc, students);
            this.renderSummaryModalContent(stats, students, cfg);
        }
    },
    attachKeyboardNavigation() {
        if (this.keyListenerAttached) return;
        this.keyListenerAttached = true;

        document.addEventListener('keydown', (e) => {
            const socTab = document.getElementById('tab-sociometry');
            if (!socTab || !socTab.classList.contains('active')) return;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

            const cls = AppClasses.getCurrentClass();
            if (!cls || !cls.sociometry) return;
            const students = (cls.students || []).filter(s => s.status === 'active');
            const questions = cls.sociometry.config.questions;

            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const curIdx = students.findIndex(s => s.id === this.activeStudentId);
                if (curIdx === -1) return;
                const nextIdx = e.key === 'ArrowDown' 
                    ? Math.min(students.length - 1, curIdx + 1) 
                    : Math.max(0, curIdx - 1);
                this.selectStudent(students[nextIdx].id);
            } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const qIdx = questions.findIndex(q => q.id === this.activeQuestionId);
                if (qIdx === -1) return;
                const nextQ = e.key === 'ArrowRight'
                    ? Math.min(questions.length - 1, qIdx + 1)
                    : Math.max(0, qIdx - 1);
                this.selectQuestion(questions[nextQ].id);
            }
        });
    },

    selectStudent(id) {
        this.activeStudentId = id;
        this.classmateFilter = '';
        const cls = AppClasses.getCurrentClass();
        if (cls && cls.sociometry && cls.sociometry.config.questions.length > 0) {
            this.activeQuestionId = cls.sociometry.config.questions.at(0).id;
        }
        this.render();
    },

    selectQuestion(qId) {
        this.activeQuestionId = qId;
        this.render();
    },

    filterClassmates(val) {
        this.classmateFilter = val;
        this.render();
        const inp = document.getElementById('soc-search-input');
        if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
    },

    setNoOneSelected() {
        const cls = AppClasses.getCurrentClass();
        const soc = this.ensureClassData(cls);
        if (!soc.choices[this.activeStudentId]) soc.choices[this.activeStudentId] = {};
        soc.choices[this.activeStudentId][this.activeQuestionId] = [];
        AppCore.triggerDataChange();
        this.render();
    },

    toggleChoice(targetId) {
        const cls = AppClasses.getCurrentClass();
        const soc = this.ensureClassData(cls);
        if (!soc.choices[this.activeStudentId]) soc.choices[this.activeStudentId] = {};
        if (!soc.choices[this.activeStudentId][this.activeQuestionId]) {
            soc.choices[this.activeStudentId][this.activeQuestionId] = [];
        }

        const list = soc.choices[this.activeStudentId][this.activeQuestionId];
        const idx = list.indexOf(targetId);
        if (idx === -1) list.push(targetId);
        else list.splice(idx, 1);

        AppCore.triggerDataChange();
        this.render();
    },

    toggleSummaryModal(show) {
        this.summaryModalOpen = show;
        this.render();
    },

    calculateStats(soc, students) {
        const cfg = soc.config;
        const t = cfg.thresholds;
        const byStudent = {};
        const byQuestion = {};

        cfg.questions.forEach(q => byQuestion[q.id] = {});
        students.forEach(s => {
            byStudent[s.id] = { posSum: 0, negSum: 0, statusLabel: '', badgeStyle: '' };
            cfg.questions.forEach(q => byQuestion[q.id][s.id] = 0);
        });

        students.forEach(chooser => {
            const cData = soc.choices[chooser.id] || {};
            cfg.questions.forEach(q => {
                const targets = cData[q.id] || [];
                targets.forEach(targetId => {
                    if (byStudent[targetId]) {
                        byQuestion[q.id][targetId]++;
                        if (q.type === 'positive') {
                            if (q.inSum) byStudent[targetId].posSum++;
                        } else {
                            byStudent[targetId].negSum++;
                        }
                    }
                });
            });
        });

        students.forEach(s => {
            const st = byStudent[s.id];
            if (st.negSum >= t.rejected && st.posSum === 0) {
                st.statusLabel = 'Отвергаемый';
                st.badgeStyle = 'background:#fee2e2; color:#991b1b;';
            } else if (st.negSum >= t.rejected) {
                st.statusLabel = 'Противоречивый (-)';
                st.badgeStyle = 'background:#ffedd5; color:#9a3412;';
            } else if (st.posSum >= t.explicitLeader) {
                st.statusLabel = 'Явный лидер';
                st.badgeStyle = 'background:#dcfce7; color:#166534; font-weight:700;';
            } else if (st.posSum >= t.popular) {
                st.statusLabel = 'Популярный';
                st.badgeStyle = 'background:#dbeafe; color:#1e40af;';
            } else if (st.posSum >= t.accepted) {
                st.statusLabel = 'Принимаемый';
                st.badgeStyle = 'background:#f1f5f9; color:#334155;';
            } else {
                st.statusLabel = 'Изолированный';
                st.badgeStyle = 'background:#fef3c7; color:#92400e;';
            }
        });

        return { byStudent, byQuestion };
    },
    renderSummaryModalContent(stats, students, cfg) {
        const box = document.getElementById('soc-summary-content');
        let classLeaders = [...students].sort((a, b) => stats.byStudent[b.id].posSum - stats.byStudent[a.id].posSum);
        const firstLeader = classLeaders.at(0);
        const maxSum = firstLeader ? stats.byStudent[firstLeader.id].posSum : 0;
        const topLeaders = maxSum > 0 ? classLeaders.filter(s => stats.byStudent[s.id].posSum === maxSum) : [];
        const riskList = students.filter(s => ['Отвергаемый', 'Изолированный', 'Противоречивый (-)'].includes(stats.byStudent[s.id].statusLabel));

        let html = `
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:15px; margin-bottom:18px; background:var(--bg); padding:14px; border-radius:8px;">
                <div>
                    <b>🏆 Лидер класса (по сумме):</b><br>
                    ${topLeaders.length > 0 ? topLeaders.map(s => `${AppCore.formatStudentName(s.fio)} (${maxSum})`).join(', ') : '<span style="color:var(--muted)">Нет данных</span>'}
                    <div style="margin-top:10px;">
                        <b>📌 Лидеры по областям:</b>
                        <ul style="padding-left:18px; margin:5px 0; font-size:13px;">
                            ${cfg.questions.filter(q => q.type === 'positive').map(q => {
                                const qCounts = stats.byQuestion[q.id];
                                const leaders = students.filter(s => qCounts[s.id] >= cfg.thresholds.explicitLeader);
                                return `<li><b>${q.title.split('(').at(0).trim()}:</b> ${leaders.length > 0 ? leaders.map(s => `${AppCore.formatStudentName(s.fio)} (${qCounts[s.id]})`).join(', ') : '—'}</li>`;
                            }).join('')}
                        </ul>
                    </div>
                </div>
                <div>
                    <b>⚠️ Требуют внимания (риск):</b><br>
                    ${riskList.length > 0 ? riskList.map(s => `<div style="font-size:13px; margin-top:3px;">• ${AppCore.formatStudentName(s.fio)} — <i>${stats.byStudent[s.id].statusLabel}</i></div>`).join('') : '<span style="color:var(--muted)">Не выявлено</span>'}
                </div>
            </div>

            <table class="data-table">
                <thead>
                    <tr>
                        <th width="45">№</th>
                        <th>Ученик</th>
                        <th>Выборов (+)</th>
                        <th>Отвержений (-)</th>
                        <th>Итоговый статус</th>
                    </tr>
                </thead>
                <tbody>
                    ${students.map((st, idx) => {
                        const s = stats.byStudent[st.id];
                        return `
                            <tr>
                                <td>${idx + 1}</td>
                                <td>${st.fio}</td>
                                <td><b>${s.posSum}</b></td>
                                <td>${s.negSum > 0 ? `<span style="color:var(--danger); font-weight:600;">${s.negSum}</span>` : '0'}</td>
                                <td><span class="note-tag" style="${s.badgeStyle}">${s.statusLabel}</span></td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        `;
        box.innerHTML = html;
    },

    toggleRulesPanel() {
        this.rulesPanelOpen = !this.rulesPanelOpen;
        this.render();
    },

    updateQuestion(idx, field, val) {
        const cls = AppClasses.getCurrentClass();
        cls.sociometry.config.questions[idx][field] = val;
        AppCore.triggerDataChange();
        this.render();
    },

    addQuestion() {
        const cls = AppClasses.getCurrentClass();
        const nextNum = cls.sociometry.config.questions.length + 1;
        cls.sociometry.config.questions.push({
            id: 'q_' + Date.now(),
            title: `${nextNum}. Новый критерий`,
            type: 'positive',
            inSum: true
        });
        AppCore.triggerDataChange();
        this.render();
    },

    removeQuestion(idx) {
        const cls = AppClasses.getCurrentClass();
        if (cls.sociometry.config.questions.length <= 1) return alert("Должен остаться хотя бы 1 вопрос.");
        cls.sociometry.config.questions.splice(idx, 1);
        AppCore.triggerDataChange();
        this.render();
    },

    updateThreshold(key, val) {
        const cls = AppClasses.getCurrentClass();
        cls.sociometry.config.thresholds[key] = Math.max(1, Number(val));
        AppCore.triggerDataChange();
        this.render();
    }
};



