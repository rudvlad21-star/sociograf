const AppSociometry = {
    activeStudentId: null,
    viewMode: 'input', // 'input' | 'matrix' | 'settings'
    reasonPresets: ['матерится', 'мешает на уроке/перемене', 'обзывается', 'толкает', 'дерётся', 'обижается'],

    getDefaultConfig() {
        return {
            questions: [
                { id: 'q1', text: 'Кто добросовестнее всех относится к учёбе в твоём классе?', roleName: 'Учебный', type: 'pos' },
                { id: 'q2', text: 'Кто может быть старостой в классе? (умеет организовать трудные дела)', roleName: 'Деловой', type: 'pos' },
                { id: 'q3', text: 'Кто самый умелый в классе? (любит и умеет мастерить)', roleName: 'Мастеровой', type: 'pos' },
                { id: 'q4', text: 'С кем тебе интереснее всего общаться в классе?', roleName: 'Общения', type: 'pos' },
                { id: 'q5', text: 'С кем из класса тебе не хочется общаться?', roleName: 'Отвергаемый', type: 'neg' }
            ],
            printLinesCount: 2,
            thresholds: {
                leaderMin: 5,
                popularMin: 3,
                acceptedMin: 1,
                rejectedMin: 3
            },
            choices: {},
            manualCounts: {}
        };
    },

    ensureConfig(cls) {
        if (!cls.sociometry || !Array.isArray(cls.sociometry.questions)) {
            const oldChoices = cls.sociometry?.choices || {};
            cls.sociometry = this.getDefaultConfig();
            cls.sociometry.choices = oldChoices;
        }
        if (!cls.sociometry.thresholds) {
            cls.sociometry.thresholds = this.getDefaultConfig().thresholds;
        }
        return cls.sociometry;
    },

    calculateStats(cls) {
        const cfg = this.ensureConfig(cls);
        const students = (cls.students || []).filter(s => s.status === 'active');
        const stats = {};

        students.forEach(s => {
            stats[s.id] = {
                student: s,
                byRole: {},
                posTotal: 0,
                negTotal: 0,
                maxPosRole: { name: '—', count: 0 },
                reasonsList: [],
                statusTag: (cfg.choices[s.id]?.statusTag || cfg.manualCounts?.[s.id]?.note || ''),
                statusLabel: 'Изолированный',
                statusColor: '#64748b'
            };
            cfg.questions.forEach(q => { stats[s.id].byRole[q.id] = 0; });
        });

        Object.entries(cfg.choices || {}).forEach(([fromId, data]) => {
            if (!stats[fromId]) return;
            cfg.questions.forEach(q => {
                const picked = Array.isArray(data[q.id]) ? data[q.id] : [];
                picked.forEach(toId => {
                    if (!stats[toId]) return;
                    stats[toId].byRole[q.id] = (stats[toId].byRole[q.id] || 0) + 1;
                    if (q.type === 'neg' && data.reasons && data.reasons[toId]) {
                        const rText = data.reasons[toId].trim();
                        if (rText && !stats[toId].reasonsList.includes(rText)) {
                            stats[toId].reasonsList.push(rText);
                        }
                    }
                });
            });
        });

        Object.entries(cfg.manualCounts || {}).forEach(([stId, row]) => {
            if (!stats[stId]) return;
            cfg.questions.forEach(q => {
                if (typeof row[q.id] === 'number' && row[q.id] > 0) {
                    stats[stId].byRole[q.id] = row[q.id];
                }
            });
        });

        const th = cfg.thresholds;
        Object.values(stats).forEach(stObj => {
            let maxPos = 0;
            let maxRoleName = '—';
            cfg.questions.forEach(q => {
                const val = stObj.byRole[q.id] || 0;
                if (q.type === 'neg') {
                    stObj.negTotal += val;
                } else {
                    stObj.posTotal += val;
                    if (val > maxPos) {
                        maxPos = val;
                        maxRoleName = q.roleName;
                    }
                }
            });
            stObj.maxPosRole = { name: maxRoleName, count: maxPos };

            if (stObj.negTotal >= th.rejectedMin && maxPos < th.leaderMin) {
                stObj.statusLabel = 'Отвергаемый';
                stObj.statusColor = '#dc2626';
            } else if (maxPos >= th.leaderMin) {
                stObj.statusLabel = `Лидер (${maxRoleName})`;
                stObj.statusColor = '#16a34a';
            } else if (maxPos >= th.popularMin) {
                stObj.statusLabel = 'Популярный';
                stObj.statusColor = '#2563eb';
            } else if (maxPos >= th.acceptedMin) {
                stObj.statusLabel = 'Принимаемый';
                stObj.statusColor = '#0d9488';
            } else {
                stObj.statusLabel = 'Изолированный';
                stObj.statusColor = '#d97706';
            }
        });

        return stats;
    },
    render() {
        const cls = AppClasses.getCurrentClass();
        const container = document.getElementById('tab-sociometry');
        if (!cls || !container) return;

        const cfg = this.ensureConfig(cls);
        const students = (cls.students || []).filter(s => s.status === 'active');

        if (students.length === 0) {
            container.innerHTML = '<p style="color:var(--muted); padding:20px;">Сначала добавьте учеников во вкладке «1. Список класса».</p>';
            return;
        }
        if (!this.activeStudentId || !students.some(s => s.id === this.activeStudentId)) {
            this.activeStudentId = students.at(0).id;
        }

        const stats = this.calculateStats(cls);

        container.innerHTML = `
            <div class="toolbar-row" style="justify-content:space-between; margin-bottom:12px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn ${this.viewMode === 'input' ? 'btn-primary' : 'btn-outline'}" onclick="AppSociometry.setMode('input')">✍️ Ввод анкет учеников</button>
                    <button class="btn ${this.viewMode === 'matrix' ? 'btn-primary' : 'btn-outline'}" onclick="AppSociometry.setMode('matrix')">📊 Сводная таблица и лидеры</button>
                    <button class="btn ${this.viewMode === 'settings' ? 'btn-primary' : 'btn-outline'}" onclick="AppSociometry.setMode('settings')">⚙️ Настройка вопросов и порогов</button>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn btn-outline" onclick="AppSociometry.printBlankTwoPerPage()">🖨️ Бланк (2 на А4)</button>
                    <button class="btn btn-outline" onclick="AppSociometry.importFromExcelFolder(false)">📂 Импорт Excel</button>
                    <button class="btn btn-outline" onclick="AppSociometry.importFromExcelFolder(true)" title="Загрузить старые Excel-таблицы социометрий за прошлые учебные годы в архив детей">📚 Архив (прошлые годы)</button>
                    <button class="btn btn-primary" onclick="if(typeof AppSociogram!=='undefined') AppSociogram.open()">🎯 Социограмма</button>
                    <button class="btn btn-outline" onclick="AppSociometry.printMatrixReport(false)">🖨️ Печать сводки</button>
                    <button class="btn btn-success" onclick="AppSociometry.printMatrixReport(true)">📄 В Word</button>
                </div>
            </div>

            ${this.viewMode === 'input' ? this.renderInputMode(cls, cfg, students) : ''}
            ${this.viewMode === 'matrix' ? this.renderMatrixMode(cls, cfg, students, stats) : ''}
            ${this.viewMode === 'settings' ? this.renderSettingsMode(cls, cfg) : ''}
        `;
    },

    setMode(m) {
        this.viewMode = m;
        this.render();
    },
    renderInputMode(cls, cfg, students) {
        const activeSt = students.find(s => s.id === this.activeStudentId) || students.at(0);
        const stData = cfg.choices[activeSt.id] || { reasons: {}, none: {}, statusTag: '' };

        return `
            <div class="card" style="padding:12px; margin-bottom:12px; cursor:default;">
                <div style="font-weight:600; margin-bottom:8px; font-size:13.5px;">Выберите ученика (зелёным отмечены заполненные анкеты):</div>
                <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap:6px;">
                    ${students.map((s, idx) => {
                        const d = cfg.choices[s.id];
                        const isFilled = d && (cfg.questions.some(q => (d[q.id]?.length > 0) || d.none?.[q.id]) || d.statusTag === 'Н');
                        const isSel = s.id === activeSt.id;
                        let bg = 'var(--bg)', color = 'var(--text)', border = 'var(--border)';
                        if (isSel) { bg = 'var(--primary)'; color = '#fff'; border = 'var(--primary)'; }
                        else if (isFilled) { bg = '#dcfce7'; color = '#166534'; border = '#86efac'; }
                        return `
                            <button onclick="AppSociometry.selectStudent('${s.id}')"
                                    style="padding:6px 10px; border:2px solid ${border}; border-radius:6px; cursor:pointer; font-size:13px; text-align:left; background:${bg}; color:${color}; font-weight:${isSel || isFilled ? '600' : '400'};">
                                ${idx + 1}. ${AppCore.formatStudentName(s.fio)} ${d?.statusTag === 'Н' ? '(Н)' : ''}
                            </button>`;
                    }).join('')}
                </div>
            </div>

            <div class="card" style="padding:14px; cursor:default;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px; border-bottom:1px solid var(--border); padding-bottom:8px;">
                    <div>
                        <span style="color:var(--muted); font-size:13px;">Анкета ученика:</span>
                        <b style="font-size:16px; color:var(--primary); margin-left:6px;">${activeSt.fio}</b>
                    </div>
                    <label style="font-size:13px;">Отметка:
                        <select onchange="AppSociometry.setStudentTag('${activeSt.id}', this.value)" style="padding:4px 8px; font-size:13px;">
                            <option value="" ${!stData.statusTag ? 'selected' : ''}>Был на опросе</option>
                            <option value="Н" ${stData.statusTag === 'Н' ? 'selected' : ''}>Н — отсутствовал</option>
                            <option value="+" ${stData.statusTag === '+' ? 'selected' : ''}>+ — положительная динамика</option>
                        </select>
                    </label>
                </div>

                ${cfg.questions.map((q, qIdx) => {
                    const picked = Array.isArray(stData[q.id]) ? stData[q.id] : [];
                    const isNone = Boolean(stData.none?.[q.id]);
                    const isNeg = q.type === 'neg';

                    return `
                        <div style="margin-bottom:12px; padding:10px; border-radius:8px; background:var(--bg); border:1px solid ${isNeg ? 'rgba(220,38,38,0.35)' : 'var(--border)'};">
                            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                                <div>
                                    <b>${qIdx + 1}. ${q.text}</b>
                                    <span class="badge" style="margin-left:6px; ${isNeg ? 'background:#fee2e2; color:#991b1b;' : ''}">${q.roleName}</span>
                                </div>
                                <button class="btn ${isNone ? 'btn-primary' : 'btn-outline'}" style="padding:4px 10px; font-size:12px;"
                                        onclick="AppSociometry.toggleNoneChoice('${activeSt.id}', '${q.id}')">
                                    ${isNone ? '✔ Никого не выбрал' : 'Никого не выбрал'}
                                </button>
                            </div>

                            ${!isNone ? `
                                <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:${isNeg && picked.length > 0 ? '8px' : '0'};">
                                    ${students.filter(s => s.id !== activeSt.id).map(target => {
                                        const isChosen = picked.includes(target.id);
                                        return `
                                            <button onclick="AppSociometry.toggleChoice('${activeSt.id}', '${q.id}', '${target.id}')"
                                                    style="padding:4px 9px; border-radius:5px; border:1px solid ${isChosen ? (isNeg ? '#dc2626' : 'var(--primary)') : 'var(--border)'}; cursor:pointer; font-size:12.5px; background:${isChosen ? (isNeg ? '#dc2626' : 'var(--primary)') : 'var(--card)'}; color:${isChosen ? '#fff' : 'var(--text)'}; font-weight:${isChosen ? '600' : '400'};">
                                                ${isChosen ? '✔ ' : ''}${AppCore.formatStudentName(target.fio)}
                                            </button>`;
                                    }).join('')}
                                </div>
                            ` : ''}

                            ${isNeg && picked.length > 0 ? `
                                <div style="border-top:1px dashed var(--border); padding-top:8px; display:flex; flex-direction:column; gap:6px;">
                                    ${picked.map(tId => {
                                        const tSt = students.find(x => x.id === tId);
                                        const curReason = (stData.reasons && stData.reasons[tId]) || '';
                                        return `
                                            <div style="display:flex; flex-direction:column; gap:4px; background:var(--card); padding:6px 8px; border-radius:6px; border:1px solid var(--border);">
                                                <div style="font-size:12.5px;">Причина отвержения для <b>${tSt ? AppCore.formatStudentName(tSt.fio) : ''}</b>:</div>
                                                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                                                    ${this.reasonPresets.map(tag => `
                                                        <button type="button" onclick="AppSociometry.appendReasonTag('${activeSt.id}', '${tId}', '${tag}')"
                                                                style="padding:2px 7px; font-size:11.5px; border-radius:4px; border:1px solid var(--border); background:var(--bg); color:var(--text); cursor:pointer;">
                                                            + ${tag}
                                                        </button>`).join('')}
                                                </div>
                                                <input type="text" value="${curReason.replace(/"/g, '&quot;')}" placeholder="Или впишите свою причину из скобок..."
                                                       onchange="AppSociometry.setReasonText('${activeSt.id}', '${tId}', this.value)"
                                                       style="font-size:12.5px; padding:4px 8px; width:100%;">
                                            </div>`;
                                    }).join('')}
                                </div>
                            ` : ''}
                        </div>`;
                }).join('')}
            </div>`;
    },
    renderMatrixMode(cls, cfg, students, stats) {
        const list = students.map(s => stats[s.id]);
        const roleLeaders = cfg.questions.filter(q => q.type !== 'neg').map(q => {
            let maxVal = 0;
            list.forEach(item => { if ((item.byRole[q.id] || 0) > maxVal) maxVal = item.byRole[q.id]; });
            const names = maxVal >= cfg.thresholds.leaderMin
                ? list.filter(item => (item.byRole[q.id] || 0) === maxVal).map(item => `${AppCore.formatStudentName(item.student.fio)} (${maxVal})`)
                : [];
            return { role: q.roleName, names };
        });

        let overallMax = 0;
        list.forEach(item => { if (item.posTotal > overallMax) overallMax = item.posTotal; });
        const classLeaders = overallMax >= cfg.thresholds.leaderMin
            ? list.filter(item => item.posTotal === overallMax).map(item => `${AppCore.formatStudentName(item.student.fio)} (${overallMax} б. суммарно, макс: ${item.maxPosRole.name})`)
            : [];

        return `
            <div class="card" style="padding:12px; margin-bottom:12px; cursor:default;">
                <div style="margin-bottom:8px; padding:8px; border-radius:6px; background:rgba(22,163,74,0.1); border:1px solid rgba(22,163,74,0.3); font-size:13.5px;">
                    👑 <b>Общий лидер класса:</b> ${classLeaders.length > 0 ? classLeaders.join(', ') : 'Не выявлен'}
                </div>
                <h4 style="margin:0 0 8px 0;">🏆 Лидеры по каждому критерию (от ${cfg.thresholds.leaderMin} выборов):</h4>
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap:8px; font-size:13px;">
                    ${roleLeaders.map(rl => `
                        <div style="background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border);">
                            <div style="color:var(--muted); font-size:12px;">${rl.role} лидер:</div>
                            <b>${rl.names.length > 0 ? rl.names.join(', ') : 'Не выявлен'}</b>
                        </div>`).join('')}
                </div>
            </div>

            <div class="card" style="padding:12px; overflow-x:auto; cursor:default;">
                <table class="data-table" style="font-size:13px;">
                    <thead>
                        <tr>
                            <th style="width:36px;">№</th>
                            <th>Ф.И. ученика</th>
                            ${cfg.questions.map(q => `<th style="text-align:center;">${q.roleName}</th>`).join('')}
                            <th>Статус</th>
                            <th>Примечание / Причины</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.map((item, idx) => {
                            const noteParts = [];
                            if (item.statusTag) noteParts.push(item.statusTag);
                            if (item.reasonsList.length > 0) noteParts.push(item.reasonsList.join('; '));
                            return `
                                <tr>
                                    <td>${idx + 1}</td>
                                    <td><b>${item.student.fio}</b></td>
                                    ${cfg.questions.map(q => {
                                        const val = item.byRole[q.id] || 0;
                                        return `<td style="text-align:center; font-weight:${val > 0 ? '700' : '400'}; color:${q.type === 'neg' && val > 0 ? '#dc2626' : 'inherit'};">${val || ''}</td>`;
                                    }).join('')}
                                    <td><span class="badge" style="background:${item.statusColor}; color:#fff;">${item.statusLabel}</span></td>
                                    <td style="font-size:12px; color:var(--muted);">${noteParts.join(' | ') || '—'}</td>
                                </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>`;
    },

    renderSettingsMode(cls, cfg) {
        const th = cfg.thresholds;
        return `
            <div class="card" style="padding:14px; cursor:default; display:flex; flex-direction:column; gap:12px; font-size:13.5px;">
                <h4 style="margin:0;">⚙️ Настройка вопросов, ролей и порогов статусов</h4>
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap:8px; background:var(--bg); padding:10px; border-radius:8px; border:1px solid var(--border);">
                    <label>Лидер (от выборов):<input type="number" min="1" value="${th.leaderMin}" style="width:100%; margin-top:3px;" onchange="AppSociometry.updateThreshold('leaderMin', Number(this.value))"></label>
                    <label>Популярный (от):<input type="number" min="1" value="${th.popularMin}" style="width:100%; margin-top:3px;" onchange="AppSociometry.updateThreshold('popularMin', Number(this.value))"></label>
                    <label>Принимаемый (от):<input type="number" min="1" value="${th.acceptedMin}" style="width:100%; margin-top:3px;" onchange="AppSociometry.updateThreshold('acceptedMin', Number(this.value))"></label>
                    <label>Отвергаемый (от −):<input type="number" min="1" value="${th.rejectedMin}" style="width:100%; margin-top:3px;" onchange="AppSociometry.updateThreshold('rejectedMin', Number(this.value))"></label>
                    <label>Строк на бланке:<input type="number" min="1" max="6" value="${cfg.printLinesCount || 2}" style="width:100%; margin-top:3px;" onchange="AppSociometry.updatePrintLines(Number(this.value))"></label>
                </div>

                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${cfg.questions.map((q, idx) => `
                        <div style="display:grid; grid-template-columns: 1fr 140px 130px 36px; gap:6px; align-items:center; background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border);">
                            <input type="text" value="${q.text.replace(/"/g, '&quot;')}" onchange="AppSociometry.updateQuestion(${idx}, 'text', this.value)" placeholder="Текст вопроса...">
                            <input type="text" value="${q.roleName.replace(/"/g, '&quot;')}" onchange="AppSociometry.updateQuestion(${idx}, 'roleName', this.value)" placeholder="Критерий">
                            <select onchange="AppSociometry.updateQuestion(${idx}, 'type', this.value)">
                                <option value="pos" ${q.type === 'pos' ? 'selected' : ''}>Положительный (+)</option>
                                <option value="neg" ${q.type === 'neg' ? 'selected' : ''}>Отвержение (−)</option>
                            </select>
                            <button class="close-btn" onclick="AppSociometry.removeQuestion(${idx})" title="Удалить вопрос">✖</button>
                        </div>`).join('')}
                    <button class="btn btn-outline" style="align-self:flex-start;" onclick="AppSociometry.addQuestion()">+ Добавить вопрос</button>
                </div>
            </div>`;
    },

    selectStudent(stId) { this.activeStudentId = stId; this.render(); },

    setStudentTag(stId, tag) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        if (!cfg.choices[stId]) cfg.choices[stId] = { reasons: {}, none: {}, statusTag: '' };
        cfg.choices[stId].statusTag = tag;
        AppCore.triggerDataChange();
        this.render();
    },

    toggleChoice(fromId, qId, toId) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        if (!cfg.choices[fromId]) cfg.choices[fromId] = { reasons: {}, none: {}, statusTag: '' };
        const stData = cfg.choices[fromId];
        if (!stData.none) stData.none = {};
        stData.none[qId] = false;
        if (!Array.isArray(stData[qId])) stData[qId] = [];
        const idx = stData[qId].indexOf(toId);
        if (idx === -1) stData[qId].push(toId);
        else stData[qId].splice(idx, 1);
        AppCore.triggerDataChange();
        this.render();
    },

    toggleNoneChoice(fromId, qId) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        if (!cfg.choices[fromId]) cfg.choices[fromId] = { reasons: {}, none: {}, statusTag: '' };
        const stData = cfg.choices[fromId];
        if (!stData.none) stData.none = {};
        stData.none[qId] = !stData.none[qId];
        if (stData.none[qId]) stData[qId] = [];
        AppCore.triggerDataChange();
        this.render();
    },

    appendReasonTag(fromId, targetId, tag) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        if (!cfg.choices[fromId].reasons) cfg.choices[fromId].reasons = {};
        const cur = cfg.choices[fromId].reasons[targetId] || '';
        cfg.choices[fromId].reasons[targetId] = cur ? `${cur}, ${tag}` : tag;
        AppCore.triggerDataChange();
        this.render();
    },
    setReasonText(fromId, targetId, val) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        if (!cfg.choices[fromId].reasons) cfg.choices[fromId].reasons = {};
        cfg.choices[fromId].reasons[targetId] = val.trim();
        AppCore.triggerDataChange();
    },

    updateThreshold(key, val) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        cfg.thresholds[key] = val;
        AppCore.triggerDataChange();
    },

    updatePrintLines(val) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        cfg.printLinesCount = val;
        AppCore.triggerDataChange();
    },

    updateQuestion(idx, field, val) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        cfg.questions[idx][field] = val;
        AppCore.triggerDataChange();
    },

    addQuestion() {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        cfg.questions.push({ id: 'q_' + Date.now(), text: 'Новый вопрос социометрии?', roleName: 'Роль', type: 'pos' });
        AppCore.triggerDataChange();
        this.render();
    },

    removeQuestion(idx) {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        if (cfg.questions.length <= 1) return;
        cfg.questions.splice(idx, 1);
        AppCore.triggerDataChange();
        this.render();
    },

    printBlankTwoPerPage() {
        const cls = AppClasses.getCurrentClass();
        const cfg = this.ensureConfig(cls);
        const linesCount = cfg.printLinesCount || 2;
        const cardHtml = `
            <div style="padding:4px 0;">
                <div style="display:flex; justify-content:space-between; border-bottom:1px solid #000; padding-bottom:3px; margin-bottom:6px; font-size:12px;">
                    <span>Фамилия, имя ___________________________</span>
                    <span>Класс <b>${cls.name}</b></span>
                    <span>Дата ____________ 202__ г.</span>
                </div>
                ${cfg.questions.map((q, idx) => `
                    <div style="margin-bottom:5px; font-size:12.5px;">
                        <div><b>${idx + 1}. ${q.text}</b> ${q.type === 'neg' ? '<span style="font-size:11px;">(в скобках укажи причину)</span>' : ''}</div>
                        ${Array.from({ length: linesCount }, (_, li) => `<div style="margin-top:3px;">${li + 1}. _________________________________________________________________</div>`).join('')}
                    </div>`).join('')}
            </div>`;

        const win = window.open('', '_blank');
        win.document.write(`
            <!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Бланк социометрии ${cls.name}</title>
            <style>@page { size: A4 portrait; margin: 10mm; } body { font-family: 'Times New Roman', serif; margin: 0; }</style></head>
            <body>${cardHtml}<div style="border-bottom:1.5px dashed #444; text-align:center; font-size:10px; margin:8px 0;">✂ линия разреза</div>${cardHtml}</body></html>`);
        win.document.close();
        setTimeout(() => { win.focus(); win.print(); }, 300);
    },

    async importFromExcelFolder(forceArchive = false) {
        const sharedClasses = AppCore.getSharedClasses();
        if (!('showDirectoryPicker' in window)) return alert("Выберите папку с Excel-таблицами социометрий (поддерживается в Chrome/Edge).");
        try {
            const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
            let importedFiles = 0;

            for await (const entry of dirHandle.values()) {
                if (entry.kind !== 'file' || !/\.(xlsx|xls|csv)$/i.test(entry.name)) continue;
                const file = await entry.getFile();
                const buf = await file.arrayBuffer();
                if (typeof XLSX === 'undefined') continue;
                const wb = XLSX.read(buf, { type: 'array' });
                const firstSheet = wb.Sheets[wb.SheetNames.at(0)];
                const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
                if (!rows || rows.length === 0) continue;

                const row0 = rows.at(0) || [];
                const headerStr = row0.filter(Boolean).join(' ') || entry.name;
                const clsMatch = headerStr.match(/(\d{1,2})\s*[«"']?\s*([А-ЯЁA-Z])\s*[»"']?/i);
                const clsName = clsMatch ? `${clsMatch.at(1)}${clsMatch.at(2)}`.toUpperCase() : entry.name.replace(/\.(xlsx|xls|csv)$/i, '').trim();
                const dateMatch = headerStr.match(/(\d{2})\.(\d{2})\.(\d{4})/);
                let schoolYear = '2026/2027';
                if (dateMatch) {
                    const m = parseInt(dateMatch.at(2), 10);
                    const y = parseInt(dateMatch.at(3), 10);
                    schoolYear = m >= 9 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
                } else if (forceArchive) {
                    schoolYear = '2024/2025';
                }

                let cls = sharedClasses.find(c => c.name.replace(/\s+/g, '').toUpperCase() === clsName);
                if (!cls) {
                    cls = { id: 'cls_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), name: clsName, students: [], selectedMethods: [], assignedMethods: [], methodResults: {} };
                    sharedClasses.push(cls);
                }
                const cfg = this.ensureConfig(cls);
                if (!cfg.manualCounts) cfg.manualCounts = {};

                rows.forEach(r => {
                    if (!Array.isArray(r) || r.length < 3) return;
                    const num = String(r.at(0) ?? '').trim();
                    const fio = String(r.at(1) ?? '').trim();
                    if (!/^\d{1,2}$/.test(num) || fio.length < 4) return;

                    let st = cls.students.find(s => s.fio.toLowerCase().startsWith(fio.toLowerCase().split(' ').at(0)));
                    if (!st) {
                        st = { id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), fio, gender: AppClasses.guessGender(fio), note: '', status: 'active', history: '', archiveResults: [] };
                        cls.students.push(st);
                    }
                    const q1 = Number(r.at(2)) || 0;
                    const q2 = Number(r.at(3)) || 0;
                    const q3 = Number(r.at(4)) || 0;
                    const q4 = Number(r.at(5)) || 0;
                    const q5 = Number(r.at(6)) || 0;
                    const note = String(r.at(7) || '').trim();

                    if (!forceArchive) {
                        cfg.manualCounts[st.id] = { q1, q2, q3, q4, q5, note };
                    }

                    if (forceArchive || schoolYear !== '2026/2027') {
                        if (!Array.isArray(st.archiveResults)) st.archiveResults = [];
                        st.archiveResults.push({
                            id: 'arch_soc_' + Date.now() + Math.random(),
                            year: schoolYear,
                            methodTitle: 'Социометрия',
                            resultText: `Уч:${q1}, Дел:${q2}, Маст:${q3}, Общ:${q4}, Отв:${q5}`,
                            isRisk: q5 >= cfg.thresholds.rejectedMin
                        });
                    }
                });
                importedFiles++;
            }
            AppCore.triggerDataChange();
            AppCore.renderDashboard();
            this.render();
            alert(`${forceArchive ? 'В архив прошлых лет' : 'В текущую базу'} импортировано файлов социометрии: ${importedFiles}`);
        } catch (e) {
            if (e.name !== 'AbortError') alert("Ошибка импорта социометрии: " + e.message);
        }
    },
    printMatrixReport(asWord = false) {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const cfg = this.ensureConfig(cls);
        const students = (cls.students || []).filter(s => s.status === 'active');
        const stats = this.calculateStats(cls);
        const list = students.map(s => stats[s.id]);

        const roleLeaders = cfg.questions.filter(q => q.type !== 'neg').map(q => {
            let maxVal = 0;
            list.forEach(item => { if ((item.byRole[q.id] || 0) > maxVal) maxVal = item.byRole[q.id]; });
            const names = maxVal >= cfg.thresholds.leaderMin
                ? list.filter(item => (item.byRole[q.id] || 0) === maxVal).map(item => `${AppCore.formatStudentName(item.student.fio)} (${maxVal})`)
                : [];
            return { role: q.roleName, names };
        });

        let overallMax = 0;
        list.forEach(item => { if (item.posTotal > overallMax) overallMax = item.posTotal; });
        const classLeaders = overallMax >= cfg.thresholds.leaderMin
            ? list.filter(item => item.posTotal === overallMax).map(item => `${AppCore.formatStudentName(item.student.fio)} (${overallMax} б. суммарно, макс: ${item.maxPosRole.name})`)
            : [];

        const profName = AppCore.getCurrentProfile()?.name || 'Педагог-психолог';
        const today = new Date().toLocaleDateString('ru-RU');

        const reportHtml = `
            <h2 style="text-align:center; margin:0 0 4px 0; font-size:14pt;">Сводная ведомость социометрического исследования (${cls.name} класс)</h2>
            <p style="text-align:center; margin:0 0 10px 0; font-size:10.5pt;">Дата: ${today} г. | Обследовано обучающихся: ${students.length} чел.</p>
            <p style="border:1px solid #000; padding:6px 10px; background:#f8fafc; font-size:10.5pt; margin:0 0 8px 0;">
                <b>Общий лидер класса:</b> ${classLeaders.length > 0 ? classLeaders.join(', ') : 'Не выявлен'}
            </p>
            <p style="margin:0 0 4px 0; font-size:10.5pt;"><b>Лидеры по критериям (от ${cfg.thresholds.leaderMin} выборов):</b></p>
            <table border="1" cellspacing="0" cellpadding="4" style="width:100%; border-collapse:collapse; margin-bottom:10px; font-size:10pt; table-layout:fixed; word-wrap:break-word;">
                <tr>
                    ${roleLeaders.map(rl => `<th style="background:#f1f5f9;">${rl.role} лидер</th>`).join('')}
                </tr>
                <tr>
                    ${roleLeaders.map(rl => `<td align="center"><b>${rl.names.length > 0 ? rl.names.join(', ') : 'Не выявлен'}</b></td>`).join('')}
                </tr>
            </table>
            <table border="1" cellspacing="0" cellpadding="3" style="width:100%; border-collapse:collapse; font-size:9.5pt; table-layout:fixed; word-wrap:break-word;">
                <thead>
                    <tr style="background:#f1f5f9;">
                        <th style="width:26px; text-align:center;">№</th>
                        <th style="width:24%;">Ф.И. ученика</th>
                        ${cfg.questions.map(q => `<th style="text-align:center;">${q.roleName}</th>`).join('')}
                        <th style="width:17%; text-align:center;">Статус</th>
                        <th style="width:23%;">Примечание / Причины</th>
                    </tr>
                </thead>
                <tbody>
                    ${list.map((item, idx) => {
                        const noteParts = [];
                        if (item.statusTag) noteParts.push(item.statusTag);
                        if (item.reasonsList.length > 0) noteParts.push(item.reasonsList.join('; '));
                        return `
                            <tr>
                                <td align="center">${idx + 1}</td>
                                <td><b>${item.student.fio}</b></td>
                                ${cfg.questions.map(q => `<td align="center">${item.byRole[q.id] || ''}</td>`).join('')}
                                <td align="center"><b>${item.statusLabel}</b></td>
                                <td style="font-size:8.5pt;">${noteParts.join(' | ') || '—'}</td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>
            <p style="margin-top:16px; font-size:11pt;">Педагог-психолог: _____________________ / ${profName} /</p>
        `;

        if (asWord) {
            const fullDoc = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://w3.org">
<head>
<meta charset="utf-8">
<title>Социометрия ${cls.name}</title>
<style>
    @page { size: A4 portrait; margin: 10mm; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; color: #000000; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; word-wrap: break-word; }
    th, td { border: 1px solid #000000; padding: 4pt; }
</style>
</head>
<body>${reportHtml}</body>
</html>`;
            const blob = new Blob(['\ufeff', fullDoc], { type: 'text/html;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Социометрия_${cls.name}_${new Date().toISOString().slice(0, 10)}.doc`;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
                a.remove();
                URL.revokeObjectURL(url);
            }, 2000);
        } else {
            const win = window.open('', '_blank');
            win.document.write(`
                <!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Социометрия ${cls.name}</title>
                <style>
                    @page { size: A4 portrait; margin: 10mm; }
                    body { font-family: 'Times New Roman', serif; color: #000; margin: 0; }
                    table { width: 100%; border-collapse: collapse; table-layout: fixed; word-wrap: break-word; }
                </style></head>
                <body>${reportHtml}</body></html>`);
            win.document.close();
            setTimeout(() => { win.focus(); win.print(); }, 300);
        }
    }
};



