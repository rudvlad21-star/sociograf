const AppReports = {
    docType: 'class_report',
    selectedStudentId: null,
    onlyRiskFilter: false,

    docStyle: {
        fontFamily: "'Times New Roman', 'Liberation Serif', 'DejaVu Serif', serif",
        fontSize: 14,
        textIndent: 1.25,
        lineHeight: 1.5,
        marginTop: 20,
        marginBottom: 20,
        marginLeft: 30,
        marginRight: 15
    },

    sections: {
        headerMeta: true,
        sociometry: true,
        methods: true,
        conclusions: true,
        summaryTable: false,
        signature: true
    },

    formatGostSignature(fio) {
        if (!fio) return '________________';
        const parts = fio.trim().split(/\s+/);
        if (parts.length >= 3) return `${parts[1][0]}.${parts[2][0]}. ${parts[0]}`;
        if (parts.length === 2) return `${parts[1][0]}. ${parts[0]}`;
        return fio;
    },

    render() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const container = document.getElementById('tab-reports');
        const students = (cls.students || []).filter(s => s.status === 'active');

        if (students.length === 0) {
            container.innerHTML = '<p style="color:var(--muted); padding:20px;">Сначала добавьте учеников во вкладке «1. Список класса».</p>';
            return;
        }

        if (!this.selectedStudentId || !students.some(s => s.id === this.selectedStudentId)) {
            this.selectedStudentId = students.at(0).id;
        }

        const st = this.docStyle;
        const sec = this.sections;

        container.innerHTML = `
            <div class="toolbar-row" style="justify-content:space-between; margin-bottom:10px;">
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <button class="btn ${this.docType === 'class_report' ? 'btn-primary' : 'btn-outline'}" onclick="AppReports.setDocType('class_report')">📄 Справка по классу</button>
                    <button class="btn ${this.docType === 'student_char' ? 'btn-primary' : 'btn-outline'}" onclick="AppReports.setDocType('student_char')">📝 Характеристика на ученика</button>
                    <button class="btn ${this.docType === 'summary_table' ? 'btn-primary' : 'btn-outline'}" onclick="AppReports.setDocType('summary_table')">📊 Сводная ведомость</button>
                    ${this.docType === 'student_char' ? `
                        <select onchange="AppReports.selectStudent(this.value)" style="max-width:240px;">
                            ${students.map((s, i) => `<option value="${s.id}" ${s.id === this.selectedStudentId ? 'selected' : ''}>${i + 1}. ${s.fio}</option>`).join('')}
                        </select>
                    ` : ''}
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn btn-primary" onclick="AppReports.exportToWord()">📘 Word (.doc)</button>
                    <button class="btn btn-success" onclick="AppReports.exportToExcel()">📗 Excel (.xls)</button>
                    <button class="btn btn-outline" onclick="AppReports.printDocSheet()">🖨️ Печать</button>
                </div>
            </div>

            <div style="display:flex; gap:8px; align-items:center; background:var(--card); border:1px solid var(--border); padding:6px 12px; border-radius:8px; margin-bottom:12px; flex-wrap:wrap;">
                <span style="font-size:12px; color:var(--muted);">Выделите текст на листе:</span>
                <button class="btn btn-outline" style="padding:3px 10px; font-weight:bold;" onmousedown="event.preventDefault(); document.execCommand('bold')" title="Жирный">Ж</button>
                <button class="btn btn-outline" style="padding:3px 10px; font-style:italic;" onmousedown="event.preventDefault(); document.execCommand('italic')" title="Курсив">К</button>
                <button class="btn btn-outline" style="padding:3px 10px; text-decoration:underline;" onmousedown="event.preventDefault(); document.execCommand('underline')" title="Подчёркнутый">Ч</button>
                <button class="btn btn-outline" style="padding:3px 10px; font-size:12px;" onmousedown="event.preventDefault(); document.execCommand('removeFormat')" title="Очистить форматирование">Очистить стиль</button>
                <span id="doc-pages-badge" class="badge" style="margin-left:auto; background:var(--success);">Объём: 1 стр. А4</span>
            </div>
            <div style="display:grid; grid-template-columns: 280px 1fr; gap:15px; align-items:start;">
                <div style="background:var(--card); border:1px solid var(--border); padding:12px; border-radius:8px; font-size:13px; display:flex; flex-direction:column; gap:10px; box-sizing:border-box; overflow:hidden;">
                    ${this.docType !== 'summary_table' ? `
                        <div style="border-bottom:1px solid var(--border); padding-bottom:8px;">
                            <b style="display:block; margin-bottom:6px;">Разделы в документе (Вкл/Выкл):</b>
                            <label class="toggle-row"><input type="checkbox" ${sec.headerMeta ? 'checked' : ''} onchange="AppReports.toggleSection('headerMeta', this.checked)"> Дата и численность</label>
                            <label class="toggle-row"><input type="checkbox" ${sec.sociometry ? 'checked' : ''} onchange="AppReports.toggleSection('sociometry', this.checked)"> Данные социометрии</label>
                            <label class="toggle-row"><input type="checkbox" ${sec.methods ? 'checked' : ''} onchange="AppReports.toggleSection('methods', this.checked)"> Данные методик</label>
                            <label class="toggle-row"><input type="checkbox" ${sec.conclusions ? 'checked' : ''} onchange="AppReports.toggleSection('conclusions', this.checked)"> Выводы и рекомендации</label>
                            ${this.docType === 'class_report' ? `<label class="toggle-row"><input type="checkbox" ${sec.summaryTable ? 'checked' : ''} onchange="AppReports.toggleSection('summaryTable', this.checked)"> Сводная таблица класса</label>` : ''}
                            <label class="toggle-row"><input type="checkbox" ${sec.signature ? 'checked' : ''} onchange="AppReports.toggleSection('signature', this.checked)"> Подпись специалиста</label>
                        </div>
                    ` : `
                        <div style="border-bottom:1px solid var(--border); padding-bottom:8px;">
                            <label style="cursor:pointer; font-weight:600;">
                                <input type="checkbox" ${this.onlyRiskFilter ? 'checked' : ''} onchange="AppReports.onlyRiskFilter = this.checked; AppReports.refreshLiveSheet();">
                                ⚠️ Только группа риска
                            </label>
                        </div>
                    `}

                    <b>Оформление (ГОСТ по умолчанию):</b>
                    <label>Шрифт:
                        <select style="width:100%; box-sizing:border-box;" onchange="AppReports.updateDocStyle('fontFamily', this.value)">
                            <option value="'Times New Roman', 'Liberation Serif', 'DejaVu Serif', serif" ${st.fontFamily.includes('serif') && !st.fontFamily.includes('sans') ? 'selected' : ''}>Times New Roman (ГОСТ)</option>
                            <option value="Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif" ${st.fontFamily.includes('sans-serif') ? 'selected' : ''}>Arial / Sans</option>
                            <option value="'Courier New', 'DejaVu Sans Mono', monospace" ${st.fontFamily.includes('monospace') ? 'selected' : ''}>Моноширинный</option>
                        </select>
                    </label>

                    <div style="display:flex; flex-direction:column; gap:2px;">
                        <div style="display:flex; justify-content:space-between;">
                            <span>Кегль:</span>
                            <b id="lbl-doc-fs" style="display:inline-block; width:55px; text-align:right;">${st.fontSize} пт</b>
                        </div>
                        <input type="range" min="10" max="18" step="0.5" value="${st.fontSize}" style="width:100%; box-sizing:border-box;"
                               oninput="document.getElementById('lbl-doc-fs').textContent=this.value+' пт'; AppReports.updateDocStyle('fontSize', Number(this.value))">
                    </div>

                    <div style="display:flex; flex-direction:column; gap:2px;">
                        <div style="display:flex; justify-content:space-between;">
                            <span>Красная строка:</span>
                            <b id="lbl-doc-ind" style="display:inline-block; width:55px; text-align:right;">${st.textIndent} см</b>
                        </div>
                        <input type="range" min="0" max="2.5" step="0.25" value="${st.textIndent}" style="width:100%; box-sizing:border-box;"
                               oninput="document.getElementById('lbl-doc-ind').textContent=this.value+' см'; AppReports.updateDocStyle('textIndent', Number(this.value))">
                    </div>

                    <div style="display:flex; flex-direction:column; gap:2px;">
                        <div style="display:flex; justify-content:space-between;">
                            <span>Интервал:</span>
                            <b id="lbl-doc-lh" style="display:inline-block; width:55px; text-align:right;">${st.lineHeight}</b>
                        </div>
                        <input type="range" min="1.0" max="2.0" step="0.1" value="${st.lineHeight}" style="width:100%; box-sizing:border-box;"
                               oninput="document.getElementById('lbl-doc-lh').textContent=this.value; AppReports.updateDocStyle('lineHeight', Number(this.value))">
                    </div>

                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; border-top:1px solid var(--border); padding-top:8px;">
                        <label style="min-width:0; display:flex; flex-direction:column; gap:2px;">Лево (мм):
                            <input type="number" value="${st.marginLeft}" style="width:100%; box-sizing:border-box; min-width:0;" onchange="AppReports.updateDocStyle('marginLeft', Number(this.value))">
                        </label>
                        <label style="min-width:0; display:flex; flex-direction:column; gap:2px;">Право (мм):
                            <input type="number" value="${st.marginRight}" style="width:100%; box-sizing:border-box; min-width:0;" onchange="AppReports.updateDocStyle('marginRight', Number(this.value))">
                        </label>
                        <label style="min-width:0; display:flex; flex-direction:column; gap:2px;">Верх (мм):
                            <input type="number" value="${st.marginTop}" style="width:100%; box-sizing:border-box; min-width:0;" onchange="AppReports.updateDocStyle('marginTop', Number(this.value))">
                        </label>
                        <label style="min-width:0; display:flex; flex-direction:column; gap:2px;">Низ (мм):
                            <input type="number" value="${st.marginBottom}" style="width:100%; box-sizing:border-box; min-width:0;" onchange="AppReports.updateDocStyle('marginBottom', Number(this.value))">
                        </label>
                    </div>
                </div>

                <div style="background:#cbd5e1; padding:20px; border-radius:8px; overflow-x:auto; display:flex; justify-content:center;">
                    <div id="printable-doc-a4" contenteditable="true" style="width:210mm; min-height:297mm; background:#ffffff; color:#000000; box-shadow:0 4px 15px rgba(0,0,0,0.2); box-sizing:border-box; outline:none;">
                        ${this.buildDocumentHTML(cls, students)}
                    </div>
                </div>
            </div>
        `;

        this.applyDocStylesToSheet();
    },
    setDocType(t) { this.docType = t; this.render(); },
    selectStudent(id) { this.selectedStudentId = id; this.refreshLiveSheet(); },
    toggleSection(key, val) { this.sections[key] = val; this.refreshLiveSheet(); },

    refreshLiveSheet() {
        const cls = AppClasses.getCurrentClass();
        const sheet = document.getElementById('printable-doc-a4');
        if (!cls || !sheet) return;
        const students = (cls.students || []).filter(s => s.status === 'active');
        sheet.innerHTML = this.buildDocumentHTML(cls, students);
        this.applyDocStylesToSheet();
    },

    buildDocumentHTML(cls, students) {
        const prof = AppCore.getCurrentProfile();
        const sigName = this.formatGostSignature(prof ? prof.name : '');
        const todayStr = new Date().toLocaleDateString('ru-RU');
        const sec = this.sections;

        const soc = AppSociometry.ensureClassData(cls);
        const socStats = AppSociometry.calculateStats(soc, students);
        const hasSocData = Object.keys(soc.choices || {}).length > 0;

        const lib = AppMethods.getLibrary();
        const assigned = (cls.assignedMethods || []).map(id => lib.find(m => m.id === id)).filter(Boolean);

        const sigBlock = sec.signature ? `
            <table style="width:100%; border:none; border-collapse:collapse; margin-top:24pt;">
                <tr>
                    <td style="border:none; width:45%; text-align:left;">Педагог-психолог</td>
                    <td style="border:none; width:25%; text-align:center;">_________________</td>
                    <td style="border:none; width:30%; text-align:right;">${sigName}</td>
                </tr>
            </table>` : '';

        if (this.docType === 'summary_table') {
            return this.buildSummaryTableHTML(cls, students, socStats, assigned);
        }

        if (this.docType === 'student_char') {
            const st = students.find(s => s.id === this.selectedStudentId) || students.at(0);
            const sStat = socStats.byStudent[st.id];
            let diagParagraphs = [];

            if (sec.sociometry && hasSocData && sStat && (sStat.posSum > 0 || sStat.negSum > 0)) {
                diagParagraphs.push(`По результатам социометрического исследования в классном коллективе обучающийся имеет статус «${sStat.statusLabel}» (положительных выборов: ${sStat.posSum}, отрицательных: ${sStat.negSum}).`);
            }

            let hasAnyRisk = ['Отвергаемый', 'Изолированный', 'Противоречивый (-)'].includes(sStat?.statusLabel);

            if (sec.methods) {
                assigned.forEach(m => {
                    const ev = AppResultsInput.evaluateStudent(cls, m, st.id);
                    if (ev.answeredCount > 0) {
                        diagParagraphs.push(`По методике «${m.title}» набранный балл составляет ${ev.rawScore} — ${ev.levelObj.label.toLowerCase()}.`);
                        if (ev.levelObj.risk) hasAnyRisk = true;
                    }
                });
            }

            if (st.psyComment && st.psyComment.trim()) {
                diagParagraphs.push(`Дополнительные наблюдения педагога-психолога: ${st.psyComment.trim()}`);
            }

            const recommendation = hasAnyRisk
                ? 'Рекомендуется включение обучающегося в программу психолого-педагогического сопровождения, проведение индивидуальных развивающих/коррекционных занятий и консультативная работа с родителями (законными представителями) и классным руководителем.'
                : 'Психологический статус и уровень адаптации соответствуют возрастной норме. Рекомендуется дальнейшее сопровождение в рамках плановой профилактической работы с классом.';

            return `
                <div style="text-align:center; font-weight:bold; text-transform:uppercase; margin-bottom:14pt;">
                    Психолого-педагогическая характеристика
                </div>
                ${sec.headerMeta ? `
                    <p class="doc-no-indent" style="margin:0 0 4pt 0;">Обучающийся: ${st.fio}</p>
                    <p class="doc-no-indent" style="margin:0 0 4pt 0;">Класс: ${cls.name} ${st.note ? `(${st.note})` : ''}</p>
                    <p class="doc-no-indent" style="margin:0 0 12pt 0;">Дата составления: ${todayStr} г.</p>
                ` : ''}
                <p class="doc-para" style="text-align:justify; margin:0 0 8pt 0;">
                    ${diagParagraphs.length > 0 ? diagParagraphs.join(' ') : 'По результатам наблюдения в период обучения обучающийся успешно осваивает образовательную программу, нарушений поведения не зафиксировано.'}
                </p>
                ${sec.conclusions ? `
                    <p class="doc-para" style="text-align:justify; margin:0 0 18pt 0;">
                        Выводы и рекомендации: ${recommendation}
                    </p>
                ` : ''}
                ${sigBlock}
            `;
        }

        let bodySections = '';
        let secNum = 1;

        if (sec.sociometry && hasSocData) {
            const statusCounts = {};
            students.forEach(s => {
                const lbl = socStats.byStudent[s.id].statusLabel;
                statusCounts[lbl] = (statusCounts[lbl] || 0) + 1;
            });
            const socLines = Object.entries(statusCounts).map(([lbl, cnt]) => {
                const pct = Math.round((cnt / students.length) * 100);
                return `<li>${lbl}: ${cnt} чел. (${pct}%)</li>`;
            }).join('');
            bodySections += `<p class="doc-no-indent" style="margin:6pt 0 2pt 0;">${secNum++}. Результаты социометрического исследования:</p><ul style="margin:0 0 10pt 0;">${socLines}</ul>`;
        }

        if (sec.methods) {
            const methodsHtml = assigned.map(m => {
                const levelCounts = {};
                let testedCount = 0;
                students.forEach(s => {
                    const ev = AppResultsInput.evaluateStudent(cls, m, s.id);
                    if (ev.answeredCount > 0) {
                        testedCount++;
                        levelCounts[ev.levelObj.label] = (levelCounts[ev.levelObj.label] || 0) + 1;
                    }
                });
                if (testedCount === 0) return '';
                const items = Object.entries(levelCounts).map(([lbl, cnt]) => {
                    const pct = Math.round((cnt / testedCount) * 100);
                    return `<li>${lbl}: ${cnt} чел. (${pct}%)</li>`;
                }).join('');
                return `<p class="doc-no-indent" style="margin:6pt 0 2pt 0;">Методика «${m.title}» (обследовано ${testedCount} из ${students.length} чел.):</p><ul style="margin:0 0 8pt 0;">${items}</ul>`;
            }).join('');

            if (methodsHtml) {
                bodySections += `<p class="doc-no-indent" style="margin:6pt 0 2pt 0;">${secNum++}. Результаты групповой психодиагностики:</p>${methodsHtml}`;
            }
        }

        if (sec.conclusions) {
            bodySections += `<p class="doc-para" style="text-align:justify; margin:10pt 0 16pt 0;">
                ${secNum++}. Общие выводы и рекомендации: С обучающимися, требующими дополнительного внимания, запланированы индивидуальные развивающие занятия и консультации родителей (законных представителей). Классному руководителю рекомендовано использовать приёмы сплочения детского коллектива и включать изолированных учеников в совместную групповую деятельность.
            </p>`;
        }

        if (sec.summaryTable) {
            bodySections += `<div style="margin-top:14pt;">${this.buildSummaryTableHTML(cls, students, socStats, assigned)}</div>`;
        }

        return `
            <div style="text-align:center; font-weight:bold; text-transform:uppercase; margin-bottom:4pt;">
                Аналитическая справка
            </div>
            <div style="text-align:center; margin-bottom:12pt;">
                по результатам психолого-педагогической диагностики обучающихся ${cls.name} класса
            </div>
            ${sec.headerMeta ? `<p class="doc-no-indent" style="margin:0 0 10pt 0;">Дата проведения: ${todayStr} г. &nbsp;&nbsp;|&nbsp;&nbsp; Всего в классе: ${students.length} чел.</p>` : ''}
            ${bodySections}
            ${sigBlock}
        `;
    },
    buildSummaryTableHTML(cls, students, socStats, assigned) {
        const rows = students.map((st, idx) => {
            const sStat = socStats.byStudent[st.id];
            const socRisk = ['Отвергаемый', 'Изолированный', 'Противоречивый (-)'].includes(sStat.statusLabel);
            let methodRisk = false;
            const mCells = assigned.map(m => {
                const ev = AppResultsInput.evaluateStudent(cls, m, st.id);
                if (ev.levelObj.risk) methodRisk = true;
                return ev.answeredCount === 0
                    ? `<td style="border:1px solid #000; padding:3pt 5pt; text-align:center;">—</td>`
                    : `<td style="border:1px solid #000; padding:3pt 5pt;">${ev.rawScore} б. (${ev.levelObj.label})</td>`;
            }).join('');

            const hasRisk = socRisk || methodRisk || Boolean(st.note);
            if (this.onlyRiskFilter && !hasRisk) return '';

            return `
                <tr>
                    <td style="border:1px solid #000; padding:3pt 5pt; text-align:center;">${idx + 1}</td>
                    <td style="border:1px solid #000; padding:3pt 5pt;">${st.fio}${st.note ? ` (${st.note})` : ''}</td>
                    <td style="border:1px solid #000; padding:3pt 5pt;">${sStat.statusLabel} (+${sStat.posSum}/-${sStat.negSum})</td>
                    ${mCells}
                </tr>`;
        }).join('');

        return `
            <div style="text-align:center; font-weight:bold; margin-bottom:8pt;">
                Сводная диагностическая ведомость (${cls.name} класс)
            </div>
            <table style="width:100%; border-collapse:collapse;">
                <thead>
                    <tr>
                        <th style="border:1px solid #000; padding:4pt; width:35pt;">№</th>
                        <th style="border:1px solid #000; padding:4pt; text-align:left;">ФИО обучающегося</th>
                        <th style="border:1px solid #000; padding:4pt; text-align:left;">Социометрический статус</th>
                        ${assigned.map(m => `<th style="border:1px solid #000; padding:4pt; text-align:left;">${m.title.split('(').at(0).trim()}</th>`).join('')}
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>`;
    },

    updateDocStyle(key, val) {
        this.docStyle[key] = val;
        this.applyDocStylesToSheet();
    },

    applyDocStylesToSheet() {
        const sheet = document.getElementById('printable-doc-a4');
        if (!sheet) return;
        const st = this.docStyle;
        sheet.style.setProperty('font-family', st.fontFamily, 'important');
        sheet.style.setProperty('font-size', st.fontSize + 'pt', 'important');
        sheet.style.setProperty('line-height', String(st.lineHeight), 'important');
        sheet.style.padding = `${st.marginTop}mm ${st.marginRight}mm ${st.marginBottom}mm ${st.marginLeft}mm`;

        // Визуальная разметка границ страниц А4 (каждые 297 мм)
        sheet.style.backgroundImage = 'repeating-linear-gradient(to bottom, #ffffff 0mm, #ffffff 296.2mm, #94a3b8 296.2mm, #94a3b8 297mm)';

        sheet.querySelectorAll('p, div, li, td, th, span').forEach(el => {
            el.style.setProperty('font-family', st.fontFamily, 'important');
            el.style.setProperty('font-size', st.fontSize + 'pt', 'important');
            el.style.setProperty('line-height', String(st.lineHeight), 'important');
        });

        sheet.querySelectorAll('.doc-para').forEach(p => {
            p.style.textIndent = st.textIndent + 'cm';
        });

        // Расчёт количества страниц А4
        const pageHeightPx = 1122;
        const pagesCount = Math.max(1, Math.ceil((sheet.scrollHeight - 10) / pageHeightPx));
        const badge = document.getElementById('doc-pages-badge');
        if (badge) {
            badge.textContent = `Объём: ${pagesCount} стр. А4`;
            badge.style.background = pagesCount === 1 ? 'var(--success)' : 'var(--warning)';
        }
    },

    exportToWord() {
        const sheet = document.getElementById('printable-doc-a4');
        if (!sheet) return;
        const cls = AppClasses.getCurrentClass();
        const st = this.docStyle;
        const htmlContent = `
            <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://w3.org'>
            <head><meta charset='utf-8'><title>Отчет_${cls.name}</title>
            <style>
                @page { size: A4; margin: ${st.marginTop}mm ${st.marginRight}mm ${st.marginBottom}mm ${st.marginLeft}mm; }
                body { font-family: ${st.fontFamily}; font-size: ${st.fontSize}pt; line-height: ${st.lineHeight}; color: #000; }
                p.doc-para { text-indent: ${st.textIndent}cm; text-align: justify; margin: 6pt 0; }
                table { width: 100%; border-collapse: collapse; }
                th, td { border: 1px solid #000; padding: 4pt 6pt; }
            </style></head><body>${sheet.innerHTML}</body></html>`;

        const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Документ_${cls.name}.doc`;
        a.click();
        URL.revokeObjectURL(url);
    },

    exportToExcel() {
        const sheet = document.getElementById('printable-doc-a4');
        if (!sheet) return;
        const cls = AppClasses.getCurrentClass();
        const htmlContent = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://w3.org">
            <head><meta charset="utf-8"></head><body>${sheet.innerHTML}</body></html>`;

        const blob = new Blob(['\ufeff', htmlContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Отчет_${cls.name}.xls`;
        a.click();
        URL.revokeObjectURL(url);
    },

    printDocSheet() {
        const sheet = document.getElementById('printable-doc-a4');
        if (!sheet) return;
        const cls = AppClasses.getCurrentClass();
        const st = this.docStyle;
        const win = window.open('', '_blank');
        win.document.write(`
            <html><head><title>Печать_${cls.name}</title>
            <style>
                @page { size: A4; margin: ${st.marginTop}mm ${st.marginRight}mm ${st.marginBottom}mm ${st.marginLeft}mm; }
                body { font-family: ${st.fontFamily}; font-size: ${st.fontSize}pt; line-height: ${st.lineHeight}; color: #000; margin: 0; }
                .doc-para { text-indent: ${st.textIndent}cm; text-align: justify; }
                table { width: 100%; border-collapse: collapse; }
                th, td { border: 1px solid #000; padding: 4px 6px; }
            </style>
            </head><body>${sheet.innerHTML}</body></html>
        `);
        win.document.close();
        win.focus();
        setTimeout(() => { win.print(); win.close(); }, 300);
    }
};



