const AppReports = {
    reportMode: 'class', // 'class' | 'constructor' | 'student' | 'school'
    selectedStudentId: null,

    // Состояние Универсального конструктора справок
    builder: {
        scope: 'current',      // 'current' | 'custom' | 'parallel_1_4' | 'parallel_5_9' | 'parallel_10_11' | 'school'
        customClassIds: [],
        format: 'named',       // 'named' (фамильный) | 'anonymous' (обезличенный)
        selectedMethodIds: null,
        includeSocio: true,
        showHeader: true,
        showTable: true,
        showRiskBlock: true,
        showRecs: true,
        showSign: true,
        customTitle: 'Аналитическая справка по результатам психолого-педагогической диагностики'
    },

    render() {
        const cls = AppClasses.getCurrentClass();
        const container = document.getElementById('tab-reports');
        if (!cls || !container) return;

        const students = (cls.students || []).filter(s => s.status === 'active');
        if (students.length > 0 && (!this.selectedStudentId || !students.some(s => s.id === this.selectedStudentId))) {
            this.selectedStudentId = students.at(0).id;
        }

        container.innerHTML = ` ${AppCore.renderHint('tab_reports', 'В <b>«Универсальном конструкторе справки»</b> можно собрать аналитику сразу по параллели или всей школе. В окне предпросмотра А4 любой текст можно править прямо перед печатью.')}
            <div class="toolbar-row" style="justify-content:space-between; margin-bottom:14px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn ${this.reportMode === 'class' ? 'btn-primary' : 'btn-outline'}" onclick="AppReports.setMode('class')">📊 Сводка по классу</button>
                    <button class="btn ${this.reportMode === 'constructor' ? 'btn-primary' : 'btn-outline'}" onclick="AppReports.setMode('constructor')">🎛️ Универсальный конструктор справки</button>
                    <button class="btn ${this.reportMode === 'student' ? 'btn-primary' : 'btn-outline'}" onclick="AppReports.setMode('student')">👤 Характеристика ученика (+ Архив)</button>
                    <button class="btn ${this.reportMode === 'school' ? 'btn-primary' : 'btn-outline'}" onclick="AppReports.setMode('school')">🏫 Сводка по всей школе</button>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn btn-success" onclick="AppReports.exportCurrentToWord()">📄 Скачать Word (.doc)</button>
                    <button class="btn btn-outline" onclick="AppReports.exportClassToExcel()">📗 Таблица Excel (.xlsx)</button>
                </div>
            </div>

            ${this.reportMode === 'constructor' ? this.renderConstructorControls(cls) : ''}

            <div id="report-document-body" class="card" style="padding:18px; cursor:default; line-height:1.5;">
                ${this.renderReportBody(cls, students)}
            </div>
        `;
    },

    setMode(m) {
        this.reportMode = m;
        this.render();
    },

    getAgeGroupForStudent(clsName) {
        const num = parseInt(String(clsName || '').match(/^(\d{1,2})/)?.at(1) || '5', 10);
        return num <= 6 ? '10-12' : '13-16';
    },

    evalStudentMethod(m, rawRes, clsName) {
        if (!rawRes) return null;
        if (rawRes.mode === 'quick') {
            const lvl = (m.levels || []).at(rawRes.levelIndex);
            return {
                score: lvl ? lvl.min : 0,
                label: lvl ? lvl.label : 'Результат внесён',
                risk: Boolean(lvl?.risk),
                recommendation: lvl?.recommendation || '',
                subscalesText: ''
            };
        }

        const ans = rawRes.answers || rawRes;
        const qs = m.questions || [];
        const opts = m.options || [];
        const maxOptScore = opts.length > 0 ? Math.max(...opts.map(o => Number(o.score) || 0)) : 1;
        const minOptScore = opts.length > 0 ? Math.min(...opts.map(o => Number(o.score) || 0)) : 0;

        let total = 0;
        let answeredCount = 0;
        const itemScores = {};

        qs.forEach((q, idx) => {
            const qNum = idx + 1;
            const chosenIdx = ans[idx];
            if (chosenIdx === undefined || chosenIdx === null) return;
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

        if (answeredCount === 0) return null;

        let subscalesText = '';
        if (Array.isArray(m.subscales) && m.subscales.length > 0) {
            const subParts = m.subscales.map(sub => {
                let sSum = 0;
                if (sub.nums) {
                    sub.nums.split(/\s+/).forEach(n => { sSum += (itemScores[Number(n)] || 0); });
                } else if (sub.numsA || sub.numsB) {
                    (sub.numsA || '').split(/\s+/).filter(Boolean).forEach(n => { if (ans[Number(n) - 1] === 0) sSum++; });
                    (sub.numsB || '').split(/\s+/).filter(Boolean).forEach(n => { if (ans[Number(n) - 1] === 1) sSum++; });
                }
                return `${sub.name}: ${sSum} б.`;
            });
            subscalesText = subParts.join('; ');
        }

        if (m.hasAgeNorms && m.stenTable) {
            const ageKey = this.getAgeGroupForStudent(clsName);
            const table = m.stenTable[ageKey] || [];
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

            return { score: total, label: stenLabel, risk: isRisk, recommendation: rec, subscalesText };
        }

        const matchedLevel = (m.levels || []).find(l => total >= l.min && total <= l.max) || (m.levels || []).at(0);
        return {
            score: total,
            label: matchedLevel ? matchedLevel.label : `${total} б.`,
            risk: Boolean(matchedLevel?.risk),
            recommendation: matchedLevel?.recommendation || '',
            subscalesText
        };
    },
    renderReportBody(cls, students) {
        if (this.reportMode === 'constructor') return this.renderConstructorDocument(cls);
        if (this.reportMode === 'student') return this.renderStudentCardReport(cls, students);
        if (this.reportMode === 'school') return this.renderSchoolSummaryReport();
        return this.renderClassSummaryReport(cls, students);
    },

    getTargetClassesForBuilder(currentCls) {
        const allClasses = [...AppCore.getSharedClasses()].sort((a, b) =>
            String(a.name).localeCompare(String(b.name), 'ru', { numeric: true })
        );
        const sc = this.builder.scope;
        if (sc === 'current') return currentCls ? [currentCls] : [];
        if (sc === 'custom') return allClasses.filter(c => this.builder.customClassIds.includes(c.id));
        if (sc === 'parallel_1_4') return allClasses.filter(c => { const g = parseInt(String(c.name).match(/^(\d{1,2})/)?.at(1) || '0', 10); return g >= 1 && g <= 4; });
        if (sc === 'parallel_5_9') return allClasses.filter(c => { const g = parseInt(String(c.name).match(/^(\d{1,2})/)?.at(1) || '0', 10); return g >= 5 && g <= 9; });
        if (sc === 'parallel_10_11') return allClasses.filter(c => { const g = parseInt(String(c.name).match(/^(\d{1,2})/)?.at(1) || '0', 10); return g >= 10 && g <= 11; });
        return allClasses;
    },

    renderConstructorControls(currentCls) {
        const b = this.builder;
        const allClasses = [...AppCore.getSharedClasses()].sort((a, b) =>
            String(a.name).localeCompare(String(b.name), 'ru', { numeric: true })
        );
        const targetClasses = this.getTargetClassesForBuilder(currentCls);

        const availableMethodIds = new Set();
        targetClasses.forEach(c => {
            (c.selectedMethods || c.assignedMethods || []).forEach(id => availableMethodIds.add(id));
            Object.keys(c.methodResults || {}).forEach(id => availableMethodIds.add(id));
        });
        const allLib = AppMethods.getAllMethods();
        const availableMethods = allLib.filter(m => availableMethodIds.has(m.id));

        if (!Array.isArray(b.selectedMethodIds)) {
            b.selectedMethodIds = availableMethods.map(m => m.id);
        }

        return `
            <div class="card no-print" style="padding:14px; margin-bottom:14px; background:var(--bg); cursor:default; display:flex; flex-direction:column; gap:10px; font-size:13px;">
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap:10px;">
                    <label><b>1. Охват справки:</b>
                        <select style="width:100%; margin-top:4px;" onchange="AppReports.builder.scope=this.value; AppReports.builder.selectedMethodIds=null; AppReports.render();">
                            <option value="current" ${b.scope === 'current' ? 'selected' : ''}>Текущий класс (${currentCls?.name || ''})</option>
                            <option value="custom" ${b.scope === 'custom' ? 'selected' : ''}>Несколько выбранных классов...</option>
                            <option value="parallel_1_4" ${b.scope === 'parallel_1_4' ? 'selected' : ''}>Начальная школа (1–4 классы)</option>
                            <option value="parallel_5_9" ${b.scope === 'parallel_5_9' ? 'selected' : ''}>Основная школа (5–9 классы)</option>
                            <option value="parallel_10_11" ${b.scope === 'parallel_10_11' ? 'selected' : ''}>Старшая школа (10–11 классы)</option>
                            <option value="school" ${b.scope === 'school' ? 'selected' : ''}>Вся школа (все классы)</option>
                        </select>
                    </label>

                    <label><b>2. Формат отображения данных:</b>
                        <select style="width:100%; margin-top:4px;" onchange="AppReports.builder.format=this.value; AppReports.render();">
                            <option value="named" ${b.format === 'named' ? 'selected' : ''}>👤 Фамильный (со списками учеников)</option>
                            <option value="anonymous" ${b.format === 'anonymous' ? 'selected' : ''}>📊 Обезличенный (только числа и % без ФИО)</option>
                        </select>
                    </label>

                    <label><b>3. Заголовок документа:</b>
                        <input type="text" value="${b.customTitle.replace(/"/g, '&quot;')}" style="width:100%; margin-top:4px;" onchange="AppReports.builder.customTitle=this.value; AppReports.render();">
                    </label>
                </div>

                ${b.scope === 'custom' ? `
                    <div style="background:var(--card); padding:8px; border-radius:6px; border:1px solid var(--border);">
                        <b>Отметьте нужные классы:</b>
                        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
                            ${allClasses.map(c => {
                                const checked = b.customClassIds.includes(c.id);
                                return `<label style="padding:3px 8px; border:1px solid var(--border); border-radius:4px; cursor:pointer; background:${checked ? 'var(--primary)' : 'var(--bg)'}; color:${checked ? '#fff' : 'var(--text)'};">
                                    <input type="checkbox" style="display:none;" ${checked ? 'checked' : ''} onchange="AppReports.toggleCustomClass('${c.id}')"> ${c.name}
                                </label>`;
                            }).join('')}
                        </div>
                    </div>` : ''}

                <div style="background:var(--card); padding:8px; border-radius:6px; border:1px solid var(--border); display:flex; flex-direction:column; gap:6px;">
                    <b>4. Методики, включаемые в справку:</b>
                    <div style="display:flex; gap:10px; flex-wrap:wrap;">
                        ${availableMethods.map(m => `
                            <label style="cursor:pointer;">
                                <input type="checkbox" ${b.selectedMethodIds.includes(m.id) ? 'checked' : ''} onchange="AppReports.toggleBuilderMethod('${m.id}')"> ${m.title.split('(').at(0).trim()}
                            </label>`).join('') || '<span style="color:var(--muted);">В выбранных классах пока нет назначенных методик</span>'}
                        <label style="cursor:pointer;">
                            <input type="checkbox" ${b.includeSocio ? 'checked' : ''} onchange="AppReports.builder.includeSocio=this.checked; AppReports.render();"> 🕸️ Социометрия
                        </label>
                    </div>
                </div>

                <div style="display:flex; gap:14px; flex-wrap:wrap; align-items:center;">
                    <b>5. Разделы справки:</b>
                    <label style="cursor:pointer;"><input type="checkbox" ${b.showHeader ? 'checked' : ''} onchange="AppReports.builder.showHeader=this.checked; AppReports.render();"> Вводная часть и дата</label>
                    <label style="cursor:pointer;"><input type="checkbox" ${b.showTable ? 'checked' : ''} onchange="AppReports.builder.showTable=this.checked; AppReports.render();"> Таблица (числа и %)</label>
                    <label style="cursor:pointer;"><input type="checkbox" ${b.showRiskBlock ? 'checked' : ''} onchange="AppReports.builder.showRiskBlock=this.checked; AppReports.render();"> Вывод по группе риска</label>
                    <label style="cursor:pointer;"><input type="checkbox" ${b.showRecs ? 'checked' : ''} onchange="AppReports.builder.showRecs=this.checked; AppReports.render();"> Рекомендации</label>
                    <label style="cursor:pointer;"><input type="checkbox" ${b.showSign ? 'checked' : ''} onchange="AppReports.builder.showSign=this.checked; AppReports.render();"> Подпись специалиста</label>
                </div>
            </div>`;
    },

    toggleCustomClass(clsId) {
        const idx = this.builder.customClassIds.indexOf(clsId);
        if (idx === -1) this.builder.customClassIds.push(clsId);
        else this.builder.customClassIds.splice(idx, 1);
        this.builder.selectedMethodIds = null;
        this.render();
    },

    toggleBuilderMethod(mId) {
        if (!Array.isArray(this.builder.selectedMethodIds)) this.builder.selectedMethodIds = [];
        const idx = this.builder.selectedMethodIds.indexOf(mId);
        if (idx === -1) this.builder.selectedMethodIds.push(mId);
        else this.builder.selectedMethodIds.splice(idx, 1);
        this.render();
    },
    renderConstructorDocument(currentCls) {
        const b = this.builder;
        const targetClasses = this.getTargetClassesForBuilder(currentCls);
        if (targetClasses.length === 0) return '<p style="color:var(--muted);">Выберите хотя бы один класс для формирования справки.</p>';

        const allLib = AppMethods.getAllMethods();
        const chosenMethods = allLib.filter(m => (b.selectedMethodIds || []).includes(m.id));
        const isNamed = b.format === 'named';
        const today = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
        const profName = AppCore.getCurrentProfile()?.name || 'Педагог-психолог';

        let totalStudents = 0, totalBoys = 0, totalGirls = 0;
        targetClasses.forEach(c => {
            const act = (c.students || []).filter(s => s.status === 'active');
            totalStudents += act.length;
            totalBoys += act.filter(s => s.gender === 'М').length;
            totalGirls += act.filter(s => s.gender === 'Ж').length;
        });

        const scopeNames = targetClasses.map(c => c.name).join(', ');
        let html = `<h2 style="text-align:center; margin-top:0;">${b.customTitle}</h2>`;

        if (b.showHeader) {
            html += `<p><b>Дата проведения:</b> ${today} г.<br>
                     <b>Обследованные классы:</b> ${scopeNames} (всего обучающихся: <b>${totalStudents}</b>, из них мальчиков — <b>${totalBoys}</b>, девочек — <b>${totalGirls}</b>).</p>`;
        }

        const autoRecs = new Set();

        chosenMethods.forEach((m, mIdx) => {
            html += `<h4 style="margin-bottom:6px; margin-top:14px;">${mIdx + 1}. ${m.title}</h4>`;

            if (b.showTable) {
                if (targetClasses.length === 1) {
                    const cls = targetClasses.at(0);
                    const act = (cls.students || []).filter(s => s.status === 'active');
                    let tested = 0;
                    const buckets = (m.levels || []).map(l => ({ label: l.label, risk: l.risk, rec: l.recommendation, count: 0, names: [] }));
                    act.forEach(st => {
                        const res = this.evalStudentMethod(m, cls.methodResults?.[m.id]?.[st.id], cls.name);
                        if (!res) return;
                        tested++;
                        const bk = buckets.find(x => x.label === res.label) || buckets.at(0);
                        if (bk) {
                            bk.count++;
                            bk.names.push(AppCore.formatStudentName(st.fio));
                            if (bk.count > 0 && bk.rec) autoRecs.add(bk.rec);
                        }
                    });
                    html += `<table class="data-table" style="font-size:13px; margin-bottom:8px;">
                        <thead><tr><th>Уровень / показатель</th><th style="width:90px; text-align:center;">Кол-во</th><th style="width:90px; text-align:center;">%</th>${isNamed ? '<th>Обучающиеся</th>' : ''}</tr></thead>
                        <tbody>${buckets.map(bk => {
                            const pct = tested > 0 ? Math.round(bk.count * 100 / tested) : 0;
                            return `<tr><td>${bk.label}</td><td style="text-align:center;"><b>${bk.count}</b></td><td style="text-align:center;">${pct}%</td>${isNamed ? `<td style="font-size:12px;">${bk.names.join(', ') || '—'}</td>` : ''}</tr>`;
                        }).join('')}</tbody></table>`;
                } else {
                    const lvls = m.levels || [];
                    html += `<table class="data-table" style="font-size:12.5px; margin-bottom:8px;">
                        <thead><tr><th>Класс</th><th style="text-align:center;">Обслед.</th>${lvls.map(l => `<th style="text-align:center;">${l.label}</th>`).join('')}</tr></thead>
                        <tbody>${targetClasses.map(cls => {
                            const act = (cls.students || []).filter(s => s.status === 'active');
                            let tested = 0;
                            const counts = lvls.map(() => ({ n: 0, names: [] }));
                            act.forEach(st => {
                                const res = this.evalStudentMethod(m, cls.methodResults?.[m.id]?.[st.id], cls.name);
                                if (!res) return;
                                tested++;
                                const lIdx = lvls.findIndex(x => x.label === res.label);
                                if (lIdx !== -1) {
                                    counts[lIdx].n++;
                                    counts[lIdx].names.push(AppCore.formatStudentName(st.fio));
                                    if (lvls[lIdx].recommendation) autoRecs.add(lvls[lIdx].recommendation);
                                }
                            });
                            return `<tr><td><b>${cls.name}</b></td><td style="text-align:center;">${tested}</td>${counts.map(c => {
                                const pct = tested > 0 ? Math.round(c.n * 100 / tested) : 0;
                                return `<td style="text-align:center;"><b>${c.n}</b> (${pct}%)${isNamed && c.names.length ? `<div style="font-size:11px; color:#475569;">${c.names.join(', ')}</div>` : ''}</td>`;
                            }).join('')}</tr>`;
                        }).join('')}</tbody></table>`;
                }
            }
        });

        if (b.includeSocio && typeof AppSociometry !== 'undefined') {
            html += `<h4 style="margin-bottom:6px; margin-top:14px;">Результаты социометрического обследования</h4>`;
            html += `<table class="data-table" style="font-size:12.5px; margin-bottom:8px;">
                <thead><tr><th>Класс</th><th style="text-align:center;">Лидеры</th><th style="text-align:center;">Популярные</th><th style="text-align:center;">Принимаемые</th><th style="text-align:center;">Изолированные</th><th style="text-align:center;">Отвергаемые</th></tr></thead>
                <tbody>${targetClasses.map(cls => {
                    const act = (cls.students || []).filter(s => s.status === 'active');
                    const stats = AppSociometry.calculateStats(cls);
                    const groups = { lead: [], pop: [], acc: [], iso: [], rej: [] };
                    act.forEach(s => {
                        const st = stats[s.id];
                        if (!st) return;
                        const nm = AppCore.formatStudentName(s.fio);
                        if (st.statusLabel.startsWith('Лидер')) groups.lead.push(nm);
                        else if (st.statusLabel === 'Популярный') groups.pop.push(nm);
                        else if (st.statusLabel === 'Принимаемый') groups.acc.push(nm);
                        else if (st.statusLabel === 'Отвергаемый') groups.rej.push(nm);
                        else groups.iso.push(nm);
                    });
                    const fmtCell = arr => `<b>${arr.length}</b>${isNamed && arr.length ? `<div style="font-size:11px;">${arr.join(', ')}</div>` : ''}`;
                    return `<tr><td><b>${cls.name}</b></td><td style="text-align:center;">${fmtCell(groups.lead)}</td><td style="text-align:center;">${fmtCell(groups.pop)}</td><td style="text-align:center;">${fmtCell(groups.acc)}</td><td style="text-align:center;">${fmtCell(groups.iso)}</td><td style="text-align:center;">${fmtCell(groups.rej)}</td></tr>`;
                }).join('')}</tbody></table>`;
        }

        if (b.showRiskBlock) {
            const riskSummary = [];
            targetClasses.forEach(cls => {
                const act = (cls.students || []).filter(s => s.status === 'active');
                const rNames = [];
                act.forEach(st => {
                    const hasR = chosenMethods.some(m => this.evalStudentMethod(m, cls.methodResults?.[m.id]?.[st.id], cls.name)?.risk);
                    if (hasR) rNames.push(AppCore.formatStudentName(st.fio));
                });
                if (rNames.length > 0) {
                    riskSummary.push(`<b>${cls.name}:</b> ${rNames.length} чел.${isNamed ? ` (${rNames.join(', ')})` : ''}`);
                }
            });
            html += `<p><b>Вывод по группе повышенного внимания:</b> ${riskSummary.length > 0 ? riskSummary.join('; ') : 'обучающихся с критическими показателями риска не выявлено'}.</p>`;
        }

        if (b.showRecs && autoRecs.size > 0) {
            html += `<h4>Рекомендации по результатам диагностики:</h4><ol>${[...autoRecs].map(r => `<li>${r}</li>`).join('')}</ol>`;
        }

        if (b.showSign) {
            html += `<p style="margin-top:18px;">Педагог-психолог: _________________________________ / ${profName} /</p>`;
        }

        return html;
    },
    renderClassSummaryReport(cls, students) {
        const allMethods = AppMethods.getAllMethods();
        const assignedIds = cls.selectedMethods || cls.assignedMethods || [];
        const methods = allMethods.filter(m => assignedIds.includes(m.id));
        const boys = students.filter(s => s.gender === 'М').length;
        const girls = students.filter(s => s.gender === 'Ж').length;

        if (methods.length === 0) {
            return `<p style="color:var(--muted);">Для класса <b>${cls.name}</b> пока не выбраны методики. Отметьте их во вкладке «3. Методики и бланки».</p>`;
        }

        return `
            <h2 style="text-align:center; margin-top:0;">Аналитическая справка по результатам психодиагностики обучающихся ${cls.name} класса</h2>
            <p>В диагностическом обследовании приняли участие <b>${students.length}</b> обучающихся ${cls.name} класса (мальчиков — <b>${boys}</b>, девочек — <b>${girls}</b>).</p>
            ${methods.map((m, idx) => {
                const counts = (m.levels || []).map(l => ({ label: l.label, risk: l.risk, rec: l.recommendation, count: 0, names: [] }));
                let testedCount = 0;

                students.forEach(st => {
                    const raw = cls.methodResults?.[m.id]?.[st.id];
                    const res = this.evalStudentMethod(m, raw, cls.name);
                    if (!res) return;
                    testedCount++;
                    const bucket = counts.find(c => c.label === res.label) || counts.at(0);
                    if (bucket) {
                        bucket.count++;
                        bucket.names.push(AppCore.formatStudentName(st.fio));
                    }
                });

                return `
                    <div style="margin-top:16px; border-top:1px solid var(--border); padding-top:10px;">
                        <h4>${idx + 1}. ${m.title} (обследовано: ${testedCount} чел.)</h4>
                        <table class="data-table" style="font-size:13px; margin-bottom:8px;">
                            <thead><tr><th>Уровень / показатель</th><th style="width:90px; text-align:center;">Кол-во</th><th style="width:90px; text-align:center;">%</th><th>Обучающиеся</th></tr></thead>
                            <tbody>
                                ${counts.map(c => {
                                    const pct = testedCount > 0 ? Math.round((c.count / testedCount) * 100) : 0;
                                    return `<tr style="${c.risk && c.count > 0 ? 'background:rgba(220,38,38,0.06);' : ''}">
                                        <td><b>${c.label}</b> ${c.risk ? '⚠️' : ''}</td>
                                        <td style="text-align:center;">${c.count}</td>
                                        <td style="text-align:center;">${pct}%</td>
                                        <td style="font-size:12px;">${c.names.join(', ') || '—'}</td>
                                    </tr>`;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>`;
            }).join('')}
        `;
    },

    renderStudentCardReport(cls, students) {
        if (students.length === 0) return '<p>В классе нет учеников.</p>';
        const st = students.find(s => s.id === this.selectedStudentId) || students.at(0);
        const allMethods = AppMethods.getAllMethods();
        const assignedIds = cls.selectedMethods || cls.assignedMethods || [];
        const profName = AppCore.getCurrentProfile()?.name || 'Педагог-психолог';
        const today = new Date().toLocaleDateString('ru-RU');

        const currentResults = [];
        const recommendations = [];

        allMethods.filter(m => assignedIds.includes(m.id)).forEach(m => {
            const raw = cls.methodResults?.[m.id]?.[st.id];
            const res = this.evalStudentMethod(m, raw, cls.name);
            if (!res) return;
            currentResults.push({ title: m.title, res });
            if (res.recommendation && !recommendations.includes(res.recommendation)) {
                recommendations.push(res.recommendation);
            }
        });

        let socioText = 'Социометрическое обследование в текущем периоде не проводилось.';
        if (typeof AppSociometry !== 'undefined') {
            const stats = AppSociometry.calculateStats(cls);
            const sObj = stats[st.id];
            if (sObj && (sObj.posTotal > 0 || sObj.negTotal > 0)) {
                socioText = `Социометрический статус в классном коллективе: <b>${sObj.statusLabel}</b> (положительных выборов: ${sObj.posTotal}, отрицательных: ${sObj.negTotal}${sObj.reasonsList.length ? '; примечание: ' + sObj.reasonsList.join(', ') : ''}).`;
            }
        }

        const archList = Array.isArray(st.archiveResults) ? st.archiveResults : [];

        return `
            <div class="no-print" style="margin-bottom:14px; padding:10px; background:var(--bg); border-radius:8px; border:1px solid var(--border); display:flex; align-items:center; gap:10px;">
                <b>Выберите обучающегося для характеристики:</b>
                <select onchange="AppReports.selectedStudentId=this.value; AppReports.render();" style="padding:5px 10px; font-size:13.5px;">
                    ${students.map(s => `<option value="${s.id}" ${s.id === st.id ? 'selected' : ''}>${s.fio}</option>`).join('')}
                </select>
            </div>

            <h2 style="text-align:center; margin-top:0;">Психолого-педагогическая характеристика обучающегося</h2>
            <p><b>Фамилия, имя:</b> ${st.fio}<br>
            <b>Класс:</b> ${cls.name}<br>
            <b>Дата составления:</b> ${today} г.</p>

            <h4>1. Актуальные результаты психологической диагностики:</h4>
            ${currentResults.length > 0 ? `
                <ul>
                    ${currentResults.map(item => `
                        <li><b>${item.title}:</b> ${item.res.label} (${item.res.score} б.)${item.res.risk ? ' — <i>требуется повышенное внимание</i>' : ''}.
                        ${item.res.subscalesText ? `<br><span style="font-size:12.5px; color:#475569;">Показатели по шкалам: ${item.res.subscalesText}.</span>` : ''}</li>
                    `).join('')}
                </ul>
            ` : '<p>Диагностические методики в текущем учебном году ещё не внесены.</p>'}

            <h4>2. Положение в классном коллективе (по данным социометрии):</h4>
            <p>${socioText}</p>

            ${archList.length > 0 ? `
                <h4>3. Динамика развития (данные за прошлые учебные годы):</h4>
                <ul>
                    ${archList.map(a => `<li><b>[${a.year}] ${a.methodTitle}:</b> ${a.resultText}${a.isRisk ? ' (наблюдался в группе риска)' : ''}.</li>`).join('')}
                </ul>
            ` : ''}

            ${st.note ? `<p><b>Педагогические наблюдения:</b> ${st.note}</p>` : ''}

            <h4>Рекомендации по психолого-педагогическому сопровождению:</h4>
            ${recommendations.length > 0 ? `
                <ol>${recommendations.map(r => `<li>${r}</li>`).join('')}</ol>
            ` : '<p>Рекомендуется продолжить сопровождение в рамках возрастной нормы и поддержание благоприятного эмоционального климата.</p>'}

            <p style="margin-top:18px;">Педагог-психолог: _________________________________ / ${profName} /</p>
        `;
    },
    renderSchoolSummaryReport() {
        const classes = [...AppCore.getSharedClasses()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru', { numeric: true }));
        const allMethods = AppMethods.getAllMethods();

        let totalStudents = 0;
        let totalRiskStudents = 0;

        const rowsHtml = classes.map(cls => {
            const active = (cls.students || []).filter(s => s.status === 'active');
            totalStudents += active.length;
            const riskNames = [];

            active.forEach(st => {
                let hasRisk = false;
                (cls.selectedMethods || cls.assignedMethods || []).forEach(mId => {
                    const m = allMethods.find(x => x.id === mId);
                    const res = m ? this.evalStudentMethod(m, cls.methodResults?.[mId]?.[st.id], cls.name) : null;
                    if (res && res.risk) hasRisk = true;
                });
                if (hasRisk) {
                    totalRiskStudents++;
                    riskNames.push(AppCore.formatStudentName(st.fio));
                }
            });

            return `
                <tr>
                    <td><b>${cls.name}</b></td>
                    <td style="text-align:center;">${active.length}</td>
                    <td style="text-align:center;">${(cls.selectedMethods || []).length}</td>
                    <td style="text-align:center; font-weight:700; color:${riskNames.length > 0 ? '#dc2626' : 'inherit'};">${riskNames.length}</td>
                    <td style="font-size:12px;">${riskNames.join(', ') || '—'}</td>
                </tr>`;
        }).join('');

        return `
            <h2 style="text-align:center; margin-top:0;">Сводный мониторинг психодиагностики по образовательному учреждению</h2>
            <p>Всего классов в работе: <b>${classes.length}</b> &nbsp;|&nbsp; Всего обучающихся: <b>${totalStudents}</b> &nbsp;|&nbsp; Выявлено обучающихся группы повышенного внимания: <b>${totalRiskStudents}</b></p>
            <table class="data-table" style="font-size:13px;">
                <thead><tr><th>Класс</th><th style="text-align:center;">Учеников</th><th style="text-align:center;">Методик</th><th style="text-align:center;">Группа риска</th><th>Список обучающихся (повышенное внимание)</th></tr></thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        `;
    },

    exportCurrentToWord() {
        const bodyEl = document.getElementById('report-document-body');
        if (!bodyEl) return;
        const clone = bodyEl.cloneNode(true);
        clone.querySelectorAll('.no-print').forEach(el => el.remove());

        const cls = AppClasses.getCurrentClass();
        const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://w3.org">
<head><meta charset="utf-8"><title>Справка</title>
<style>
    @page { size: A4 portrait; margin: 15mm; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 13pt; line-height: 1.4; color: #000; }
    table { border-collapse: collapse; width: 100%; margin: 10pt 0; table-layout: fixed; word-wrap: break-word; }
    th, td { border: 1px solid #000; padding: 4pt 6pt; text-align: left; font-size: 11pt; }
    th { background-color: #f1f5f9; }
</style></head>
<body>${clone.innerHTML}</body></html>`;
        const blob = new Blob(['\ufeff', html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Справка_${cls?.name || 'школа'}_${new Date().toISOString().slice(0, 10)}.doc`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
    },

    exportClassToExcel() {
        if (typeof XLSX === 'undefined') return alert("Библиотека Excel не подключена.");
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const students = (cls.students || []).filter(s => s.status === 'active');
        const allMethods = AppMethods.getAllMethods();
        const methods = allMethods.filter(m => (cls.selectedMethods || cls.assignedMethods || []).includes(m.id));

        const header = ['№', 'ФИО', 'Пол', ...methods.map(m => m.title)];
        const rows = [header];

        students.forEach((st, idx) => {
            const row = [idx + 1, st.fio, st.gender || ''];
            methods.forEach(m => {
                const res = this.evalStudentMethod(m, cls.methodResults?.[m.id]?.[st.id], cls.name);
                row.push(res ? `${res.label} (${res.score} б.)` : '');
            });
            rows.push(row);
        });

        const ws = XLSX.utils.aoa_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, cls.name);
        XLSX.writeFile(wb, `Диагностика_${cls.name}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    }
};



