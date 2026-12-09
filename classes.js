const AppClasses = {
    currentClassId: null,
    editingStudentId: null,
    seatingState: null,
    seatingSwapIndex: null,

    getCurrentClass() {
        return AppCore.getSharedClasses().find(c => c.id === this.currentClassId) || null;
    },

    getDiagStatusBadge(diagStatus) {
        if (diagStatus === 'absent') return '<span class="badge" style="background:#fef3c7; color:#92400e; margin-left:4px;">⏳ Не пришёл</span>';
        if (diagStatus === 'refusal') return '<span class="badge" style="background:#fee2e2; color:#991b1b; margin-left:4px;">🚫 Отказ</span>';
        if (diagStatus === 'home') return '<span class="badge" style="background:#e0e7ff; color:#3730a3; margin-left:4px;">🏠 Надомное</span>';
        return '';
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
                const tabPane = document.getElementById('tab-students');
        if (tabPane) {
            let hintSlot = document.getElementById('hint-tab-students');
            if (!hintSlot) {
                hintSlot = document.createElement('div');
                hintSlot.id = 'hint-tab-students';
                tabPane.insertBefore(hintSlot, tabPane.firstChild);
            }
            hintSlot.innerHTML = AppCore.renderHint('tab_students', 'Нажмите на <b>ФИО ученика</b>, чтобы открыть карту, архив прошлых лет, статус участия и сформировать <b>«📋 Памятку для беседы»</b>. Кнопка <b>«🪑 Конструктор рассадки»</b> посадит класс на сплочение.');
        }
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
            const diagBadge = this.getDiagStatusBadge(st.diagStatus);
            const noteHtml = st.note ? `<span class="note-tag">${st.note}</span>` : '';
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
                    <td>${(noteHtml || diagBadge) ? `${noteHtml}${diagBadge}` : '<span style="color:var(--muted); font-size:12px;">—</span>'}</td>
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
            diagStatus: '',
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
                diagStatus: '',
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
        const diagSel = document.getElementById('card-student-diag-status');
        if (diagSel) diagSel.value = st.diagStatus || '';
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
        st.diagStatus = document.getElementById('card-student-diag-status')?.value || '';
        st.history = (document.getElementById('card-student-history')?.value || '').trim();

        AppCore.triggerDataChange();
        this.closeStudentCard();
    },

    openStudentMemo() {
        const cls = this.getCurrentClass();
        const st = (cls?.students || []).find(s => s.id === this.editingStudentId);
        if (!cls || !st || typeof AppPrintPreview === 'undefined') return;

        const fio = (document.getElementById('card-student-fio')?.value || st.fio).trim();
        const note = (document.getElementById('card-student-note')?.value || st.note || '').trim();
        const diagVal = document.getElementById('card-student-diag-status')?.value || st.diagStatus || '';
        const history = (document.getElementById('card-student-history')?.value || st.history || '').trim();
        const diagNames = { absent: 'Не пришёл (донесёт)', refusal: 'Отказ от диагностики', home: 'Надомное обучение' };

        const allMethods = typeof AppMethods !== 'undefined' ? AppMethods.getAllMethods() : [];
        const assignedIds = cls.selectedMethods || cls.assignedMethods || [];
        const diagLines = [];
        assignedIds.forEach(mId => {
            const m = allMethods.find(x => x.id === mId);
            const raw = cls.methodResults?.[mId]?.[st.id];
            if (!m || !raw || typeof AppReports === 'undefined') return;
            const res = AppReports.evalStudentMethod(m, raw, cls.name);
            if (res) {
                diagLines.push(`<li><b>${m.title}:</b> ${res.label} (${res.score} б.)${res.risk ? ' — <b>⚠️ Группа риска</b>' : ''}${res.subscalesText ? `<br><span style="font-size:10.5pt;">Шкалы: ${res.subscalesText}</span>` : ''}</li>`);
            }
        });

        let socioHtml = '<p>Данные социометрии в текущем учебном году отсутствуют.</p>';
        if (typeof AppSociometry !== 'undefined') {
            const stats = AppSociometry.calculateStats(cls);
            const sObj = stats[st.id];
            if (sObj && (sObj.posTotal > 0 || sObj.negTotal > 0)) {
                socioHtml = `<p><b>Статус в классе:</b> ${sObj.statusLabel} (+: ${sObj.posTotal}, −: ${sObj.negTotal}).${sObj.reasonsList.length ? `<br><b>Причины отвержения в анкетах:</b> ${sObj.reasonsList.join('; ')}.` : ''}</p>`;
            }
        }

        const archList = Array.isArray(st.archiveResults) ? st.archiveResults : [];
        const html = `
            <h2 style="text-align:center; margin:0 0 6px 0;">ПАМЯТКА ПЕДАГОГА-ПСИХОЛОГА ДЛЯ ИНДИВИДУАЛЬНОЙ БЕСЕДЫ</h2>
            <p><b>Обучающийся:</b> ${fio} &nbsp;|&nbsp; <b>Класс:</b> ${cls.name} &nbsp;|&nbsp; <b>Дата:</b> ${new Date().toLocaleDateString('ru-RU')} г.</p>
            ${note ? `<p><b>Особая пометка:</b> ${note}</p>` : ''}
            ${diagVal ? `<p><b>Участие в диагностике:</b> ${diagNames[diagVal] || diagVal}</p>` : ''}
            <h4>1. Актуальные результаты диагностики (${cls.name}):</h4>
            ${diagLines.length ? `<ul>${diagLines.join('')}</ul>` : '<p>Актуальные тесты ещё не заполнены.</p>'}
            <h4>2. Социометрический статус в коллективе:</h4>
            ${socioHtml}
            ${archList.length ? `<h4>3. Архив диагностики за прошлые годы:</h4><ul>${archList.map(a => `<li><b>[${a.year}] ${a.methodTitle}:</b> ${a.resultText}${a.isRisk ? ' (⚠️ Риск)' : ''}</li>`).join('')}</ul>` : ''}
            <h4>4. Рабочие заметки и динамика наблюдений:</h4>
            <p>${history ? history.replace(/\n/g, '<br>') : 'Заметок пока нет.'}</p>
        `;

        AppPrintPreview.open({
            title: `Памятка для беседы — ${fio}`,
            fileName: `Памятка_${fio.split(' ')[0]}_${cls.name}`,
            html: html,
            orientation: 'portrait'
        });
    },
    seatingMixGender: true,

    openSeatingModal() {
        const cls = this.getCurrentClass();
        if (!cls) return;
        const active = (cls.students || []).filter(s => s.status === 'active');
        if (active.length === 0) return alert("В классе пока нет учеников для рассадки.");

        const desksPerRow = Math.max(4, Math.ceil(active.length / 6));
        if (!Array.isArray(cls.seatingPlan) || cls.seatingPlan.length !== desksPerRow * 6) {
            this.autoGenerateSeating(false);
        }
        this.seatingSwapIndex = null;
        this.renderSeatingModal();
    },

    getDeskNote(cls, idA, idB, soc, stats) {
        if (!idA && !idB) return '';
        const reasons = [];
        if ((idA && soc.choices?.[idA]?.frontDesk) || (idB && soc.choices?.[idB]?.frontDesk)) {
            reasons.push('👓 1–2 парта (зрение)');
        }

        if (idA && idB) {
            const posQs = (soc.questions || []).filter(q => q.type !== 'neg').map(q => q.id);
            const negQs = (soc.questions || []).filter(q => q.type === 'neg').map(q => q.id);
            const cA = soc.choices?.[idA] || {};
            const cB = soc.choices?.[idB] || {};
            const hasNeg = negQs.some(qId => (cA[qId] || []).includes(idB) || (cB[qId] || []).includes(idA));

            if (hasNeg) {
                reasons.push('⚠️ антипатия (лучше рассадить)');
            } else {
                const aToB = posQs.some(qId => (cA[qId] || []).includes(idB));
                const bToA = posQs.some(qId => (cB[qId] || []).includes(idA));
                const stA = stats[idA]?.statusLabel || '';
                const stB = stats[idB]?.statusLabel || '';
                const isStarA = stA.startsWith('Лидер') || stA === 'Популярный';
                const isStarB = stB.startsWith('Лидер') || stB === 'Популярный';
                const isPeriphA = stA === 'Изолированный' || stA === 'Отвергаемый';
                const isPeriphB = stB === 'Изолированный' || stB === 'Отвергаемый';

                if ((isPeriphA && isStarB && aToB) || (isPeriphB && isStarA && bToA)) {
                    reasons.push('🌟 запрос на принятие (тянется к лидеру)');
                } else if ((isPeriphA && isStarB) || (isPeriphB && isStarA)) {
                    reasons.push('🌱 наставничество (лидер + периферия)');
                } else if (aToB && bToA) {
                    reasons.push('💬 взаимные друзья (следить за тишиной)');
                } else if (aToB || bToA) {
                    reasons.push('👍 односторонняя симпатия (без болтовни)');
                }
            }
        }
        return reasons.join(' • ');
    },

    autoGenerateSeating(rerender = true) {
        const cls = this.getCurrentClass();
        if (!cls) return;
        const active = (cls.students || []).filter(s => s.status === 'active');
        const desksPerRow = Math.max(4, Math.ceil(active.length / 6));
        const totalSlots = desksPerRow * 6;
        const mixGender = this.seatingMixGender;

        const soc = (typeof AppSociometry !== 'undefined') ? AppSociometry.ensureConfig(cls) : { choices: {}, questions: [] };
        const stats = (typeof AppSociometry !== 'undefined') ? AppSociometry.calculateStats(cls) : {};
        const posQs = (soc.questions || []).filter(q => q.type !== 'neg').map(q => q.id);
        const negQs = (soc.questions || []).filter(q => q.type === 'neg').map(q => q.id);

        const isFrontDesk = (id) => Boolean(soc.choices?.[id]?.frontDesk);
        const hasNeg = (a, b) => negQs.some(q => (soc.choices?.[a]?.[q] || []).includes(b) || (soc.choices?.[b]?.[q] || []).includes(a));
        const likes = (a, b) => posQs.some(q => (soc.choices?.[a]?.[q] || []).includes(b));
        const isStar = (id) => {
            const lbl = stats[id]?.statusLabel || '';
            return lbl.startsWith('Лидер') || lbl === 'Популярный';
        };
        const isPeriph = (id) => {
            const lbl = stats[id]?.statusLabel || '';
            return lbl === 'Изолированный' || lbl === 'Отвергаемый';
        };

        const scorePair = (stA, stB) => {
            if (hasNeg(stA.id, stB.id)) return -1000;
            let pts = 0;
            const aLikesB = likes(stA.id, stB.id);
            const bLikesA = likes(stB.id, stA.id);
            if ((isPeriph(stA.id) && isStar(stB.id) && aLikesB) || (isPeriph(stB.id) && isStar(stA.id) && bLikesA)) pts += 120;
            else if ((isPeriph(stA.id) && isStar(stB.id)) || (isPeriph(stB.id) && isStar(stA.id))) pts += 85;
            else if ((isPeriph(stA.id) && !isPeriph(stB.id)) || (isPeriph(stB.id) && !isPeriph(stA.id))) pts += 50;

            if (aLikesB && bLikesA) pts -= 45;
            else if (aLikesB || bLikesA) pts += 35;

            if (isFrontDesk(stA.id) && isFrontDesk(stB.id)) pts += 30;
            if (mixGender && stA.gender !== stB.gender) pts += 15;
            return pts;
        };

        const pool = [...active].sort((a, b) => {
            const pDiff = (isPeriph(b.id) ? 1 : 0) - (isPeriph(a.id) ? 1 : 0);
            if (pDiff !== 0) return pDiff;
            return (isFrontDesk(b.id) ? 1 : 0) - (isFrontDesk(a.id) ? 1 : 0);
        });

        const used = new Set();
        const pairs = [];
        pool.forEach(st => {
            if (used.has(st.id)) return;
            used.add(st.id);
            const cands = pool.filter(o => !used.has(o.id) && !hasNeg(st.id, o.id));
            cands.sort((a, b) => scorePair(st, b) - scorePair(st, a));
            const partner = cands.at(0) || pool.find(o => !used.has(o.id)) || null;
            if (partner) used.add(partner.id);
            pairs.push([st.id, partner ? partner.id : null]);
        });

        pairs.sort((pA, pB) => {
            const fA = (pA[0] && isFrontDesk(pA[0])) || (pA[1] && isFrontDesk(pA[1])) ? 1 : 0;
            const fB = (pB[0] && isFrontDesk(pB[0])) || (pB[1] && isFrontDesk(pB[1])) ? 1 : 0;
            return fB - fA;
        });

        const slots = new Array(totalSlots).fill(null);
        let pIdx = 0;
        for (let desk = 0; desk < desksPerRow; desk++) {
            for (let row = 0; row < 3; row++) {
                if (pIdx >= pairs.length) break;
                const base = (row * desksPerRow + desk) * 2;
                slots[base] = pairs[pIdx][0];
                slots[base + 1] = pairs[pIdx][1];
                pIdx++;
            }
        }

        cls.seatingPlan = slots;
        AppCore.triggerDataChange();
        if (rerender) this.renderSeatingModal();
    },
    clickSeatSlot(slotIdx) {
        const cls = this.getCurrentClass();
        if (!cls || !Array.isArray(cls.seatingPlan)) return;
        if (this.seatingSwapIndex === null) {
            this.seatingSwapIndex = slotIdx;
        } else {
            const prev = this.seatingSwapIndex;
            const tmp = cls.seatingPlan[prev];
            cls.seatingPlan[prev] = cls.seatingPlan[slotIdx];
            cls.seatingPlan[slotIdx] = tmp;
            this.seatingSwapIndex = null;
            AppCore.triggerDataChange();
        }
        this.renderSeatingModal();
    },

    renderSeatingModal() {
        const cls = this.getCurrentClass();
        if (!cls) return;
        const active = (cls.students || []).filter(s => s.status === 'active');
        const stMap = new Map(active.map(s => [s.id, s]));
        const soc = (typeof AppSociometry !== 'undefined') ? AppSociometry.ensureConfig(cls) : { choices: {} };
        const stats = (typeof AppSociometry !== 'undefined') ? AppSociometry.calculateStats(cls) : {};
        const slots = cls.seatingPlan || [];
        const desksPerRow = Math.max(4, Math.floor(slots.length / 6));

        document.querySelectorAll('#modal-seating').forEach(el => el.remove());
        const modal = document.createElement('div');
        modal.id = 'modal-seating';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        const renderSeatBtn = (slotIdx) => {
            const stId = slots[slotIdx];
            const st = stId ? stMap.get(stId) : null;
            const isSel = this.seatingSwapIndex === slotIdx;
            const isFd = st && soc.choices?.[st.id]?.frontDesk;
            return `
                <button onclick="AppClasses.clickSeatSlot(${slotIdx})"
                        style="flex:1; padding:6px 5px; border-radius:6px; border:2px solid ${isSel ? 'var(--primary)' : 'var(--border)'}; background:${isSel ? 'rgba(37,99,235,0.12)' : 'var(--card)'}; color:var(--text); font-size:12px; cursor:pointer; text-align:center; min-height:36px;">
                    ${st ? `<b>${AppCore.formatStudentName(st.fio)}</b>${isFd ? ' 👓' : ''}` : '<span style="color:var(--muted);">— пусто —</span>'}
                </button>`;
        };

        let rowsHtml = '';
        for (let row = 0; row < 3; row++) {
            let desksHtml = '';
            for (let desk = 0; desk < desksPerRow; desk++) {
                const base = (row * desksPerRow + desk) * 2;
                const noteTxt = this.getDeskNote(cls, slots[base], slots[base + 1], soc, stats);
                desksHtml += `
                    <div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:6px; display:flex; flex-direction:column; gap:4px;">
                        <div style="font-size:11px; color:var(--muted); text-align:center;">Парта ${desk + 1}</div>
                        <div style="display:flex; gap:4px;">${renderSeatBtn(base)}${renderSeatBtn(base + 1)}</div>
                        ${noteTxt ? `<div style="font-size:10.5px; color:var(--primary); text-align:center; line-height:1.25;">${noteTxt}</div>` : ''}
                    </div>`;
            }
            rowsHtml += `<div><div style="font-weight:700; text-align:center; margin-bottom:6px; font-size:13px;">Ряд ${row + 1}</div><div style="display:flex; flex-direction:column; gap:6px;">${desksHtml}</div></div>`;
        }

        modal.innerHTML = `
            <div class="modal-content" style="width:1080px; max-width:97vw; padding:18px;">
                <div class="modal-header" style="margin-bottom:10px;">
                    <h3>🪑 Конструктор рассадки за парты (${cls.name} класс)</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-seating').remove()">✖</button>
                </div>
                <div class="toolbar-row" style="justify-content:space-between; margin-bottom:12px; background:var(--bg); padding:8px 12px; border-radius:8px;">
                    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <button class="btn btn-primary" style="padding:5px 12px; font-size:13px;" onclick="AppClasses.autoGenerateSeating(true)">✨ Авторассадка на сплочение</button>
                        <label style="font-size:13px; cursor:pointer;"><input type="checkbox" ${this.seatingMixGender ? 'checked' : ''} onchange="AppClasses.seatingMixGender=this.checked; AppClasses.autoGenerateSeating(true);"> Чередовать М и Ж</label>
                    </div>
                    <button class="btn btn-success" style="padding:5px 12px; font-size:13px;" onclick="AppClasses.printSeatingA4()">📝 Предпросмотр / Печать схемы А4</button>
                </div>
                <div style="text-align:center; background:var(--primary); color:#fff; padding:5px; border-radius:6px; font-weight:700; font-size:13px; margin-bottom:12px;">ШКОЛЬНАЯ ДОСКА И СТОЛ УЧИТЕЛЯ</div>
                <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:14px;">${rowsHtml}</div>
                <div style="font-size:12px; color:var(--muted); margin-top:10px;">💡 Алгоритм соединяет изолированных/отвергаемых ребят с лидерами, к которым они тянутся, разводит взаимных друзей от болтовни на уроке и учитывает 1–2 парту. Клик по двум ученикам меняет их местами.</div>
            </div>`;
        document.body.appendChild(modal);
    },

    printSeatingA4() {
        const cls = this.getCurrentClass();
        if (!cls || typeof AppPrintPreview === 'undefined') return;
        const active = (cls.students || []).filter(s => s.status === 'active');
        const stMap = new Map(active.map(s => [s.id, s]));
        const soc = (typeof AppSociometry !== 'undefined') ? AppSociometry.ensureConfig(cls) : { choices: {} };
        const stats = (typeof AppSociometry !== 'undefined') ? AppSociometry.calculateStats(cls) : {};
        const slots = cls.seatingPlan || [];
        const desksPerRow = Math.max(4, Math.floor(slots.length / 6));

        let bodyRows = '';
        const notesList = [];
        for (let desk = 0; desk < desksPerRow; desk++) {
            let cells = `<td align="center"><b>${desk + 1}</b></td>`;
            for (let row = 0; row < 3; row++) {
                const base = (row * desksPerRow + desk) * 2;
                const s1 = slots[base] ? stMap.get(slots[base]) : null;
                const s2 = slots[base + 1] ? stMap.get(slots[base + 1]) : null;
                const note = this.getDeskNote(cls, slots[base], slots[base + 1], soc, stats);
                if (note && (s1 || s2)) {
                    const names = [s1 ? AppCore.formatStudentName(s1.fio) : '', s2 ? AppCore.formatStudentName(s2.fio) : ''].filter(Boolean).join(' + ');
                    notesList.push(`<li><b>Ряд ${row + 1}, парта ${desk + 1} (${names}):</b> ${note}</li>`);
                }
                cells += `<td align="center">${s1 ? AppCore.formatStudentName(s1.fio) : '—'}</td><td align="center">${s2 ? AppCore.formatStudentName(s2.fio) : '—'}</td>`;
            }
            bodyRows += `<tr>${cells}</tr>`;
        }

        const html = `
            <h2 style="text-align:center; margin:0 0 6px 0;">Схема рассадки обучающихся ${cls.name} класса (на сплочение коллектива)</h2>
            <p style="text-align:center; margin:0 0 8px 0; font-size:10.5pt;">Дата составления: ${new Date().toLocaleDateString('ru-RU')} г.</p>
            <div style="border:2px solid #000; text-align:center; font-weight:bold; padding:5px; margin-bottom:8px; background:#f1f5f9;">ШКОЛЬНАЯ ДОСКА И РАБОЧЕЕ МЕСТО УЧИТЕЛЯ</div>
            <table>
                <thead>
                    <tr>
                        <th style="width:55px; text-align:center;">Парта</th>
                        <th colspan="2" style="text-align:center;">1 ряд (у окна)</th>
                        <th colspan="2" style="text-align:center;">2 ряд (средний)</th>
                        <th colspan="2" style="text-align:center;">3 ряд (у стены)</th>
                    </tr>
                </thead>
                <tbody>${bodyRows}</tbody>
            </table>
            ${notesList.length ? `<h4 style="margin:10px 0 4px 0;">Психолого-педагогическая записка для классного руководителя:</h4><ul style="margin:0; font-size:10pt;">${notesList.join('')}</ul>` : ''}
        `;

        AppPrintPreview.open({
            title: `Схема рассадки на сплочение — ${cls.name} класс`,
            fileName: `Рассадка_${cls.name}`,
            html: html,
            orientation: 'landscape'
        });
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
                                diagStatus: '',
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
