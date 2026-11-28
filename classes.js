const AppClasses = {
    currentClassId: null,
    editingStudentId: null,

    getCurrentClass() {
        return AppCore.getSharedClasses().find(c => c.id === this.currentClassId) || null;
    },

    openClass(clsId) {
        this.currentClassId = clsId;
        const cls = this.getCurrentClass();
        if (!cls) return;

        document.getElementById('screen-dashboard').classList.remove('active');
        document.getElementById('screen-class').classList.add('active');
        document.getElementById('class-title-header').textContent = `Класс ${cls.name}`;

        this.switchTab('tab-students');
    },

    backToDashboard() {
        this.currentClassId = null;
        document.getElementById('screen-class').classList.remove('active');
        document.getElementById('screen-dashboard').classList.add('active');
        AppCore.renderDashboard();
    },

    renameCurrentClass() {
        const cls = this.getCurrentClass();
        if (!cls) return;
        const newName = prompt("Введите новое название класса:", cls.name);
        if (!newName || !newName.trim()) return;
        cls.name = newName.trim().toUpperCase();
        document.getElementById('class-title-header').textContent = `Класс ${cls.name}`;
        AppCore.triggerDataChange();
    },

    switchTab(tabId) {
        document.querySelectorAll('.class-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
        });
        document.querySelectorAll('.class-tab-pane').forEach(pane => {
            pane.classList.toggle('active', pane.id === tabId);
        });

        if (tabId === 'tab-students') this.renderStudentsTable();
        if (tabId === 'tab-sociometry' && typeof AppSociometry !== 'undefined') AppSociometry.render();
        if (tabId === 'tab-methods' && typeof AppMethods !== 'undefined') AppMethods.render();
        if (tabId === 'tab-input' && typeof AppResultsInput !== 'undefined') AppResultsInput.render();
        if (tabId === 'tab-reports' && typeof AppReports !== 'undefined') AppReports.render();
    },

    guessGender(fio) {
        const parts = (fio || '').trim().split(/\s+/);
        const firstName = (parts.at(1) || '').toLowerCase();
        const patronymic = (parts.at(2) || '').toLowerCase();
        const fam = (parts.at(0) || '').toLowerCase();

        if (patronymic.endsWith('вна') || patronymic.endsWith('чна')) return 'Ж';
        if (patronymic.endsWith('вич') || patronymic.endsWith('мич')) return 'М';

        const femaleExceptions = ['любовь', 'нель', 'нинель', 'руфь', 'эсфирь', 'юдифь'];
        if (femaleExceptions.includes(firstName)) return 'Ж';

        const maleNamesEndA = ['никита', 'илья', 'данила', 'даниил', 'кузьма', 'лука', 'савва', 'фома', 'лев'];
        if (maleNamesEndA.includes(firstName)) return 'М';

        if (firstName.endsWith('а') || firstName.endsWith('я')) return 'Ж';
        if (fam.endsWith('ова') || fam.endsWith('ева') || fam.endsWith('ина') || fam.endsWith('ая')) return 'Ж';
        return 'М';
    },

    renderStudentsTable() {
        const cls = this.getCurrentClass();
        const tbody = document.getElementById('students-tbody');
        if (!cls || !tbody) return;

        const showArchived = document.getElementById('toggle-archived')?.checked || false;
        const list = (cls.students || []).filter(s => showArchived ? true : s.status === 'active');

        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--muted); padding:20px;">Список пуст. Добавьте учеников вручную или импортируйте из Excel.</td></tr>';
            return;
        }

        tbody.innerHTML = list.map((st, idx) => {
            const isOut = st.status !== 'active';
            const archCount = (st.archiveResults || []).length;
            return `
                <tr onclick="AppClasses.openStudentCard('${st.id}')" style="${isOut ? 'opacity:0.55;' : ''}">
                    <td>${idx + 1}</td>
                    <td>
                        <span class="student-link">${st.fio}</span>
                        ${isOut ? '<span class="badge" style="background:#fee2e2; color:#991b1b; margin-left:6px;">Выбыл</span>' : ''}
                        ${archCount > 0 ? `<span class="badge" style="margin-left:6px;" title="Есть записи диагностики за прошлые учебные годы">📚 Архив: ${archCount}</span>` : ''}
                    </td>
                    <td style="text-align:center;" onclick="event.stopPropagation(); AppClasses.toggleGender('${st.id}')">
                        <button class="gender-badge ${st.gender === 'Ж' ? 'female' : 'male'}" title="Нажмите, чтобы сменить пол">${st.gender || 'М'}</button>
                    </td>
                    <td>${st.note ? `<span class="note-tag">${st.note}</span>` : '<span style="color:var(--muted); font-size:12px;">—</span>'}</td>
                    <td style="text-align:center;" onclick="event.stopPropagation();">
                        <button class="close-btn" style="font-size:13px;" onclick="AppClasses.toggleArchiveStudent('${st.id}')" title="${isOut ? 'Вернуть в класс' : 'Перевести в выбывшие'}">
                            ${isOut ? '↩️' : '✖'}
                        </button>
                    </td>
                </tr>`;
        }).join('');
    },
    addStudentManual() {
        const inp = document.getElementById('manual-student-fio');
        const fio = (inp?.value || '').trim();
        if (!fio) return;
        const cls = this.getCurrentClass();
        if (!cls) return;
        if (!cls.students) cls.students = [];

        cls.students.push({
            id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            fio: fio,
            gender: this.guessGender(fio),
            note: '',
            status: 'active',
            history: '',
            archiveResults: []
        });

        inp.value = '';
        AppCore.triggerDataChange();
        this.renderStudentsTable();
    },

    toggleGender(stId) {
        const cls = this.getCurrentClass();
        const st = (cls?.students || []).find(s => s.id === stId);
        if (!st) return;
        st.gender = st.gender === 'Ж' ? 'М' : 'Ж';
        AppCore.triggerDataChange();
        this.renderStudentsTable();
    },

    toggleArchiveStudent(stId) {
        const cls = this.getCurrentClass();
        const st = (cls?.students || []).find(s => s.id === stId);
        if (!st) return;
        st.status = st.status === 'active' ? 'archived' : 'active';
        AppCore.triggerDataChange();
        this.renderStudentsTable();
    },

    parseAndAddRows(rows) {
        const cls = this.getCurrentClass();
        if (!cls) return 0;
        if (!cls.students) cls.students = [];

        const skipWords = ['фио', 'ф.и.о', 'ученик', 'обучающийся', 'фамилия', 'список', '№', 'n/n', 'итого'];
        let added = 0;

        rows.forEach(row => {
            const cells = Array.isArray(row) ? row.map(c => String(c || '').trim()).filter(Boolean) : [String(row || '').trim()];
            if (cells.length === 0) return;

            let fio = '';
            let explicitGender = '';

            for (const cell of cells) {
                const low = cell.toLowerCase();
                if (low === 'м' || low === 'муж' || low === 'мужской') { explicitGender = 'М'; continue; }
                if (low === 'ж' || low === 'жен' || low === 'женский') { explicitGender = 'Ж'; continue; }
                if (/^\d+[\.\)]?$/.test(cell)) continue;
                if (!fio && cell.length >= 4 && /[а-яёa-z]/i.test(cell)) {
                    fio = cell.replace(/^\d+[\.\)\s]+/, '').trim();
                }
            }

            if (!fio || skipWords.some(w => fio.toLowerCase() === w || fio.toLowerCase().startsWith(w + ' '))) return;
            if (cls.students.some(s => s.fio.toLowerCase() === fio.toLowerCase())) return;

            cls.students.push({
                id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                fio: fio,
                gender: explicitGender || this.guessGender(fio),
                note: '',
                status: 'active',
                history: '',
                archiveResults: []
            });
            added++;
        });

        if (added > 0) {
            AppCore.triggerDataChange();
            this.renderStudentsTable();
        }
        return added;
    },

    importFromPaste() {
        const area = document.getElementById('paste-students-area');
        const raw = (area?.value || '').trim();
        if (!raw) return alert("Вставьте список учеников в текстовое поле!");
        const rows = raw.split(/\r?\n/).map(line => line.split(/\t|;/));
        const count = this.parseAndAddRows(rows);
        area.value = '';
        document.getElementById('modal-import')?.classList.remove('open');
        alert(`Добавлено новых учеников: ${count}`);
    },

    handleExcelOrCsvUpload(event) {
        const file = Array.from(event.target.files || []).at(0);
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                let rows = [];
                if (typeof XLSX !== 'undefined') {
                    const wb = XLSX.read(e.target.result, { type: 'array' });
                    const sheet = wb.Sheets[wb.SheetNames.at(0)];
                    rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
                } else {
                    const text = new TextDecoder('utf-8').decode(e.target.result);
                    rows = text.split(/\r?\n/).map(l => l.split(/;|,|\t/));
                }
                const count = this.parseAndAddRows(rows);
                event.target.value = '';
                document.getElementById('modal-import')?.classList.remove('open');
                alert(`Импорт завершён! Добавлено новых учеников: ${count}`);
            } catch (err) {
                alert("Не удалось прочитать файл Excel/CSV: " + err.message);
            }
        };
        reader.readAsArrayBuffer(file);
    },

    openStudentCard(stId) {
        const cls = this.getCurrentClass();
        const st = (cls?.students || []).find(s => s.id === stId);
        if (!st) return;

        this.editingStudentId = stId;
        if (!Array.isArray(st.archiveResults)) st.archiveResults = [];

        document.getElementById('card-student-fio').value = st.fio || '';
        document.getElementById('card-student-gender').value = st.gender || 'М';
        document.getElementById('card-student-note').value = st.note || '';
        document.getElementById('card-student-history').value = Array.isArray(st.history) ? st.history.join('\n') : (st.history || '');

        const datalist = document.getElementById('arch-methods-datalist');
        if (datalist && typeof AppMethods !== 'undefined') {
            datalist.innerHTML = AppMethods.getAllMethods().map(m => `<option value="${m.title.replace(/"/g, '&quot;')}">`).join('');
        }

        this.renderArchiveList(st);
        document.getElementById('student-drawer')?.classList.add('open');
    },

    renderArchiveList(st) {
        const box = document.getElementById('card-student-archive-list');
        if (!box) return;
        const list = st.archiveResults || [];
        if (list.length === 0) {
            box.innerHTML = '<div style="font-size:12px; color:var(--muted);">Архивных записей за прошлые учебные годы пока нет.</div>';
            return;
        }
        box.innerHTML = list.map((item, idx) => `
            <div style="background:var(--card); border:1px solid var(--border); border-radius:6px; padding:6px 10px; display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12.5px;">
                <div>
                    <span class="badge" style="font-size:11px; margin-right:6px;">[Архив ${item.year}]</span>
                    <b>${item.methodTitle}:</b> ${item.resultText}
                    ${item.isRisk ? '<span style="color:var(--danger); font-weight:700; margin-left:6px;">⚠️ Риск</span>' : ''}
                </div>
                <button class="close-btn" style="font-size:12px; padding:2px 6px;" onclick="AppClasses.removeArchiveEntry(${idx})" title="Удалить запись">✖</button>
            </div>`).join('');
    },

    addArchiveEntry() {
        const cls = this.getCurrentClass();
        const st = (cls?.students || []).find(s => s.id === this.editingStudentId);
        if (!st) return;

        const year = (document.getElementById('arch-year')?.value || '').trim() || '2024/2025';
        const methodTitle = (document.getElementById('arch-method')?.value || '').trim();
        const resultText = (document.getElementById('arch-result')?.value || '').trim();
        const isRisk = Boolean(document.getElementById('arch-risk')?.checked);

        if (!methodTitle || !resultText) {
            alert("Укажите название методики и полученный балл или интерпретацию!");
            return;
        }

        if (!Array.isArray(st.archiveResults)) st.archiveResults = [];
        st.archiveResults.push({
            id: 'arch_' + Date.now(),
            year: year,
            methodTitle: methodTitle,
            resultText: resultText,
            isRisk: isRisk
        });

        document.getElementById('arch-method').value = '';
        document.getElementById('arch-result').value = '';
        document.getElementById('arch-risk').checked = false;

        this.renderArchiveList(st);
        AppCore.triggerDataChange();
    },

    removeArchiveEntry(idx) {
        const cls = this.getCurrentClass();
        const st = (cls?.students || []).find(s => s.id === this.editingStudentId);
        if (!st || !Array.isArray(st.archiveResults)) return;
        st.archiveResults.splice(idx, 1);
        this.renderArchiveList(st);
        AppCore.triggerDataChange();
    },

    closeStudentCard() {
        this.editingStudentId = null;
        document.getElementById('student-drawer')?.classList.remove('open');
        this.renderStudentsTable();
    },

    saveStudentCard() {
        const cls = this.getCurrentClass();
        const st = (cls?.students || []).find(s => s.id === this.editingStudentId);
        if (!st) return;

        const newFio = (document.getElementById('card-student-fio')?.value || '').trim();
        if (newFio) st.fio = newFio;
        st.gender = document.getElementById('card-student-gender')?.value || 'М';
        st.note = (document.getElementById('card-student-note')?.value || '').trim();
        st.history = (document.getElementById('card-student-history')?.value || '').trim();

        AppCore.triggerDataChange();
        this.closeStudentCard();
    },
    async importFromJournalsFolder() {
        const sharedClasses = AppCore.getSharedClasses();

        if (!('showDirectoryPicker' in window)) {
            alert("Ваш браузер не поддерживает прямой выбор папки. Используйте импорт файла внутри класса.");
            return;
        }

        try {
            const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
            let totalClasses = 0;
            let totalStudents = 0;

            for await (const entry of dirHandle.values()) {
                if (entry.kind !== 'file') continue;
                if (!/\.(xlsx|xls|csv)$/i.test(entry.name)) continue;

                const file = await entry.getFile();
                const buf = await file.arrayBuffer();
                let sheetsData = [];

                if (typeof XLSX !== 'undefined') {
                    const wb = XLSX.read(buf, { type: 'array' });
                    wb.SheetNames.forEach(sName => {
                        sheetsData.push({
                            sheetName: sName,
                            rows: XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1 })
                        });
                    });
                } else {
                    const text = new TextDecoder('utf-8').decode(buf);
                    sheetsData.push({
                        sheetName: entry.name.replace(/\.(xlsx|xls|csv)$/i, ''),
                        rows: text.split(/\r?\n/).map(l => l.split(/;|,|\t/))
                    });
                }

                for (const sh of sheetsData) {
                    const rows = sh.rows || [];
                    if (rows.length === 0) continue;

                    let className = '';
                    const firstRowText = (rows.at(0) || []).map(c => String(c || '').trim()).filter(Boolean).join(' ');
                    const headerMatch = firstRowText.match(/\b(\d{1,2}\s*[А-ЯЁа-яёA-Za-z])\s*:/);
                    if (headerMatch) {
                        className = headerMatch.at(1).replace(/\s+/g, '').toUpperCase();
                    } else {
                        const fileMatch = (sh.sheetName || entry.name).match(/(\d{1,2}\s*[А-ЯЁа-яёA-Za-z])/);
                        className = fileMatch
                            ? fileMatch.at(1).replace(/\s+/g, '').toUpperCase()
                            : entry.name.replace(/\.(xlsx|xls|csv)$/i, '').trim();
                    }

                    const extractedFios = [];
                    rows.forEach(r => {
                        if (!Array.isArray(r) || r.length < 2) return;
                        const col0 = String(r.at(0) ?? '').trim();
                        const col1 = String(r.at(1) ?? '').trim();

                        if (/^\d{1,2}[\.\)]?$/.test(col0) && col1.length >= 4 && /[а-яёa-z]{2,}/i.test(col1)) {
                            const cleanFio = col1.replace(/\s+/g, ' ').trim();
                            if (!/^(фио|ф\.и\.о|ученик|список|итого)/i.test(cleanFio)) {
                                extractedFios.push(cleanFio);
                            }
                        }
                    });

                    if (extractedFios.length === 0) continue;

                    let cls = sharedClasses.find(c => c.name.replace(/\s+/g, '').toUpperCase() === className);
                    if (!cls) {
                        cls = {
                            id: 'cls_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                            name: className,
                            students: [],
                            selectedMethods: [],
                            assignedMethods: [],
                            methodResults: {}
                        };
                        sharedClasses.push(cls);
                        totalClasses++;
                    }
                    if (!cls.students) cls.students = [];

                    extractedFios.forEach(fio => {
                        if (!cls.students.some(s => s.fio.toLowerCase() === fio.toLowerCase())) {
                            cls.students.push({
                                id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                                fio: fio,
                                gender: this.guessGender(fio),
                                note: '',
                                status: 'active',
                                history: '',
                                archiveResults: []
                            });
                            totalStudents++;
                        }
                    });
                }
            }

            if (totalClasses > 0 || totalStudents > 0) {
                AppCore.triggerDataChange();
                AppCore.renderDashboard();
                alert(`Готово! Обработано новых классов: ${totalClasses}, добавлено учеников: ${totalStudents}.`);
            } else {
                alert("В выбранной папке не найдено новых учеников или подходящих файлов журналов.");
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                alert("Ошибка при чтении папки журналов: " + err.message);
            }
        }
    },
    async promoteAllClassesToNextYear() {
        const sharedClasses = AppCore.getSharedClasses();
        if (sharedClasses.length === 0) {
            return alert("В общей базе школы пока нет классов для перевода.");
        }

        const prevHint = AppCore.data.lastPromotedYear
            ? `\n⚠️ Внимание: ранее уже выполнялся перевод для учебного года «${AppCore.data.lastPromotedYear}».`
            : '';

        const finishedYear = prompt(
            `ШАГ 1 из 3. Укажите завершённый учебный год, под которым текущие результаты тестов и социометрии запишутся в «📚 Архив» каждого ученика:${prevHint}`,
            "2026/2027"
        );
        if (!finishedYear || !finishedYear.trim()) return;
        const cleanFinishedYear = finishedYear.trim();

        const nextYear = prompt(
            "ШАГ 2 из 3. Укажите название НОВОГО учебного года, в который переводятся классы:",
            "2027/2028"
        );
        if (!nextYear || !nextYear.trim()) return;
        const cleanNextYear = nextYear.trim();

        const confirmPhrase = prompt(
            `ШАГ 3 из 3. ПОДТВЕРЖДЕНИЕ ПЕРЕВОДА НА НОВЫЙ УЧЕБНЫЙ ГОД (${cleanNextYear})\n\n` +
            `• Все текущие результаты за «${cleanFinishedYear}» сохранятся в «📚 Архив» в карте каждого ребёнка.\n` +
            `• Личные настройки и методики всех специалистов останутся нетронутыми.\n` +
            `• Все классы переведутся на ступень выше (1А → 2А, ..., 11 классы → Выпуск ${cleanFinishedYear}).\n` +
            `• Перед переводом автоматически создастся резервный снимок базы.\n\n` +
            `Чтобы подтвердить перевод, введите слово: ПЕРЕВЕСТИ`
        );

        if (!confirmPhrase || confirmPhrase.trim().toUpperCase() !== 'ПЕРЕВЕСТИ') {
            return alert("Перевод отменён. Никакие данные не изменены.");
        }

        if (typeof AppStorage !== 'undefined' && AppStorage.createHourlySnapshot) {
            await AppStorage.createHourlySnapshot(true);
        }

        const allMethods = typeof AppMethods !== 'undefined' ? AppMethods.getAllMethods() : [];
        let archivedRecords = 0;

        sharedClasses.forEach(cls => {
            const activeStudents = (cls.students || []).filter(s => s.status === 'active');
            const socioStats = (typeof AppSociometry !== 'undefined') ? AppSociometry.calculateStats(cls) : {};

            activeStudents.forEach(st => {
                if (!Array.isArray(st.archiveResults)) st.archiveResults = [];

                const mIds = cls.selectedMethods || cls.assignedMethods || [];
                mIds.forEach(mId => {
                    const raw = cls.methodResults?.[mId]?.[st.id];
                    if (!raw) return;
                    const m = allMethods.find(x => x.id === mId);
                    const evalRes = (m && typeof AppReports !== 'undefined') ? AppReports.evalStudentMethod(m, raw, cls.name) : null;
                    if (evalRes) {
                        st.archiveResults.push({
                            id: 'arch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                            year: `${cleanFinishedYear} (${cls.name})`,
                            methodTitle: m.title,
                            resultText: `${evalRes.label} (${evalRes.score} б.)`,
                            isRisk: Boolean(evalRes.risk)
                        });
                        archivedRecords++;
                    }
                });

                const sObj = socioStats[st.id];
                if (sObj && (sObj.posTotal > 0 || sObj.negTotal > 0)) {
                    st.archiveResults.push({
                        id: 'arch_soc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                        year: `${cleanFinishedYear} (${cls.name})`,
                        methodTitle: 'Социометрия',
                        resultText: `${sObj.statusLabel} (+:${sObj.posTotal}, −:${sObj.negTotal})`,
                        isRisk: sObj.statusLabel === 'Отвергаемый'
                    });
                    archivedRecords++;
                }
            });

            cls.methodResults = {};
            if (cls.sociometry) {
                cls.sociometry.choices = {};
                cls.sociometry.manualCounts = {};
            }

            const match = String(cls.name || '').match(/^(\d{1,2})(.*)$/);
            if (match) {
                const grade = parseInt(match.at(1), 10);
                const letter = match.at(2) || '';
                if (grade >= 11) {
                    cls.name = `Выпуск ${cleanFinishedYear} (${grade}${letter})`;
                    (cls.students || []).forEach(s => { s.status = 'archived'; });
                } else {
                    cls.name = `${grade + 1}${letter}`;
                }
            }
        });

        AppCore.data.lastPromotedYear = `${cleanFinishedYear} -> ${cleanNextYear}`;
        AppCore.triggerDataChange();
        AppCore.renderDashboard();
        alert(`Перевод на ${cleanNextYear} учебный год успешно выполнен!\nВ архив (${cleanFinishedYear}) записано результатов: ${archivedRecords}.\nРезервная копия перед переводом сохранена.`);
    }
};
