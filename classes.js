const AppClasses = {
    currentClassId: null,
    selectedStudentId: null,

    openClass(classId) {
        this.currentClassId = classId;
        const cls = this.getCurrentClass();
        if (!cls) return;

        document.getElementById('screen-dashboard').classList.remove('active');
        document.getElementById('screen-class').classList.add('active');
        document.getElementById('class-title-header').textContent = `Класс: ${cls.name}`;

        this.switchTab('tab-students');
        this.renderStudentsTable();
    },

    renameCurrentClass() {
        const cls = this.getCurrentClass();
        if (!cls) return;
        const newName = prompt("Введите новое название класса:", cls.name);
        if (newName && newName.trim()) {
            cls.name = newName.trim();
            document.getElementById('class-title-header').textContent = `Класс: ${cls.name}`;
            AppCore.triggerDataChange();
        }
    },

    backToDashboard() {
        this.currentClassId = null;
        this.closeStudentCard();
        document.getElementById('screen-class').classList.remove('active');
        document.getElementById('screen-dashboard').classList.add('active');
        AppCore.renderDashboard();
    },

    getCurrentClass() {
        const prof = AppCore.getCurrentProfile();
        return prof ? prof.classes.find(c => c.id === this.currentClassId) : null;
    },

        switchTab(tabId) {
        document.querySelectorAll('.class-tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.class-tab-pane').forEach(p => p.classList.remove('active'));

        document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');
        document.getElementById(tabId).classList.add('active');

        if (tabId === 'tab-sociometry' && typeof AppSociometry !== 'undefined') {
            AppSociometry.render();
        }
        if (tabId === 'tab-methods' && typeof AppMethods !== 'undefined') {
            AppMethods.render();
        }
        if (tabId === 'tab-input' && typeof AppResultsInput !== 'undefined') {
            AppResultsInput.render();
        }
        if (tabId === 'tab-reports' && typeof AppReports !== 'undefined') {
            AppReports.render();
        }
    },

    importFromPaste() {
        const rawText = document.getElementById('paste-students-area').value;
        if (!rawText.trim()) return alert("Вставьте скопированный из Excel список в текстовое поле!");

        const lines = rawText.split(/\r?\n/);
        const importedNames = [];

        lines.forEach(line => {
            const cols = line.split('\t').map(c => c.trim()).filter(Boolean);
            if (cols.length === 0) return;

            let candidate = cols.find(c => isNaN(Number(c)) && c.length > 2 && !['н', 'б', 'у'].includes(c.toLowerCase()));
            if (candidate) {
                importedNames.push(candidate);
            }
        });

        if (importedNames.length === 0) {
            alert("Не удалось распознать фамилии. Выделите в Excel столбец с именами и нажмите Ctrl+C.");
            return;
        }

        this.smartMergeStudents(importedNames);
        document.getElementById('paste-students-area').value = '';
        document.getElementById('modal-import').classList.remove('open');
    },
    handleCsvUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target.result;
            const lines = text.split(/\r?\n/);
            const importedNames = [];

            lines.forEach(line => {
                const cols = line.split(';').map(c => c.replace(/^"|"$/g, '').trim());
                const num = Number(cols[0]);
                const rawFio = cols[1];
                if (!isNaN(num) && num > 0 && rawFio && rawFio.length > 2) {
                    importedNames.push(rawFio);
                }
            });

            if (importedNames.length === 0) {
                alert("Не найдены ученики. Убедитесь, что № в 1-м столбце, а Фамилия Имя во 2-м.");
                return;
            }
            this.smartMergeStudents(importedNames);
            event.target.value = '';
            document.getElementById('modal-import').classList.remove('open');
        };
        reader.readAsText(file, 'windows-1251');
    },

    smartMergeStudents(importedNames) {
        const cls = this.getCurrentClass();
        if (!cls.students) cls.students = [];

        let addedCount = 0;
        let archivedCount = 0;

        const existingMap = new Map(cls.students.map(s => [s.fio.toLowerCase(), s]));
        const newSet = new Set(importedNames.map(n => n.toLowerCase()));

        importedNames.forEach(fio => {
            const key = fio.toLowerCase();
            if (!existingMap.has(key)) {
                cls.students.push({
                    id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    fio: fio,
                    gender: this.guessGenderByName(fio),
                    note: '',
                    status: 'active',
                    tests: {},
                    history: []
                });
                addedCount++;
            } else {
                const st = existingMap.get(key);
                if (st.status === 'archived') {
                    st.status = 'active';
                }
            }
        });

        cls.students.forEach(st => {
            if (st.status === 'active' && !newSet.has(st.fio.toLowerCase())) {
                st.status = 'archived';
                archivedCount++;
            }
        });

        cls.studentsCount = cls.students.filter(s => s.status === 'active').length;
        AppCore.triggerDataChange();
        this.renderStudentsTable();

        alert(`Импорт завершён!\nДобавлено новых: ${addedCount}\nПеренесено в архив: ${archivedCount}\nВсего активных: ${cls.studentsCount}`);
    },

    guessGenderByName(fio) {
        const parts = fio.trim().split(/\s+/);
        const firstName = (parts[1] || parts[0] || '').toLowerCase().replace('.', '');
        
        const maleExceptions = ['никита', 'илья', 'данила', 'даниил', 'кузьма', 'лука', 'савва', 'фома'];
        if (maleExceptions.includes(firstName)) return 'М';

        const femaleExceptions = ['любовь', 'нинель', 'адель'];
        if (femaleExceptions.includes(firstName)) return 'Ж';
        if (firstName.endsWith('а') || firstName.endsWith('я')) return 'Ж';

        return 'М';
    },

    addStudentManual() {
        const input = document.getElementById('manual-student-fio');
        const fio = input.value.trim();
        if (!fio) return;

        const cls = this.getCurrentClass();
        if (!cls.students) cls.students = [];

        cls.students.push({
            id: 'st_' + Date.now(),
            fio: fio,
            gender: this.guessGenderByName(fio),
            note: '',
            status: 'active',
            tests: {},
            history: []
        });

        cls.studentsCount = cls.students.filter(s => s.status === 'active').length;
        input.value = '';
        AppCore.triggerDataChange();
        this.renderStudentsTable();
    },

    toggleGender(studentId, event) {
        event.stopPropagation();
        const cls = this.getCurrentClass();
        const st = cls.students.find(s => s.id === studentId);
        if (st) {
            st.gender = st.gender === 'М' ? 'Ж' : 'М';
            AppCore.triggerDataChange();
            this.renderStudentsTable();
        }
    },

    archiveStudent(studentId, event) {
        event.stopPropagation();
        if (!confirm("Исключить ученика из активного списка? (Его данные останутся в архиве)")) return;
        const cls = this.getCurrentClass();
        const st = cls.students.find(s => s.id === studentId);
        if (st) {
            st.status = 'archived';
            cls.studentsCount = cls.students.filter(s => s.status === 'active').length;
            AppCore.triggerDataChange();
            this.renderStudentsTable();
        }
    },

    renderStudentsTable() {
        const cls = this.getCurrentClass();
        const tbody = document.getElementById('students-tbody');
        const showArchived = document.getElementById('toggle-archived').checked;
        tbody.innerHTML = '';

        const list = (cls.students || []).filter(s => showArchived ? true : s.status === 'active');

        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--muted); padding:20px;">Список пуст. Загрузите список из Excel или добавьте ученика вручную.</td></tr>';
            return;
        }

        list.forEach((st, idx) => {
            const tr = document.createElement('tr');
            if (st.status === 'archived') tr.style.opacity = '0.5';
            tr.onclick = () => this.openStudentCard(st.id);

            const formattedName = AppCore.formatStudentName(st.fio);
            tr.innerHTML = `
                <td>${idx + 1}</td>
                <td><span class="student-link" data-full-fio="${st.fio}">${formattedName}</span></td>
                <td><button class="gender-badge ${st.gender === 'М' ? 'male' : 'female'}" onclick="AppClasses.toggleGender('${st.id}', event)">${st.gender}</button></td>
                <td>${st.note ? `<span class="note-tag">${st.note}</span>` : '<span style="color:var(--muted)">—</span>'}</td>
                <td><button class="delete-prof-btn" style="position:static" title="Исключить" onclick="AppClasses.archiveStudent('${st.id}', event)">✖</button></td>
            `;
            tbody.appendChild(tr);
        });
    },

    openStudentCard(studentId) {
        this.selectedStudentId = studentId;
        const cls = this.getCurrentClass();
        const st = cls.students.find(s => s.id === studentId);
        if (!st) return;

        document.getElementById('card-student-fio').value = st.fio;
        document.getElementById('card-student-gender').value = st.gender;
        document.getElementById('card-student-note').value = st.note || '';
        document.getElementById('card-student-history').value = st.psyComment || '';

        document.getElementById('student-drawer').classList.add('open');
    },

    closeStudentCard() {
        document.getElementById('student-drawer').classList.remove('open');
        this.selectedStudentId = null;
    },

    saveStudentCard() {
        const cls = this.getCurrentClass();
        const st = cls.students.find(s => s.id === this.selectedStudentId);
        if (!st) return;

        st.fio = document.getElementById('card-student-fio').value.trim();
        st.gender = document.getElementById('card-student-gender').value;
        st.note = document.getElementById('card-student-note').value.trim();
        st.psyComment = document.getElementById('card-student-history').value.trim();

        AppCore.triggerDataChange();
        this.renderStudentsTable();
        this.closeStudentCard();
    }
};

