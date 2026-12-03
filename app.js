const AppCore = {
    storageKey: 'sociograf_data_v2',
    currentProfileId: null,
    dashboardScope: 'all', // 'my' | 'all'
    data: {
        profiles: [],
        sharedClasses: [],
        lastPromotedYear: ''
    },

    getDefaultProfileSettings() {
        return {
            theme: 'light',
            fontScale: 100,
            autosaveMode: '5',
            nameOrder: 'fam_short_name',
            nameShortLen: 1,
            dismissedHints: []
        };
    },

    init() {
        this.loadLocal();
        this.migrateSharedClasses();
        this.applySettings();
        this.renderProfiles();
        if (typeof AppStorage !== 'undefined') {
            if (AppStorage.startHourlySnapshotLoop) AppStorage.startHourlySnapshotLoop();
            if (AppStorage.checkSavedFolder) AppStorage.checkSavedFolder();
        }
    },

    loadLocal() {
        try {
            const raw = localStorage.getItem(this.storageKey) || localStorage.getItem('sociograf_data_v1');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.profiles)) this.data.profiles = parsed.profiles;
                if (parsed && Array.isArray(parsed.sharedClasses)) this.data.sharedClasses = parsed.sharedClasses;
                if (parsed && parsed.lastPromotedYear) this.data.lastPromotedYear = parsed.lastPromotedYear;
            }
        } catch (e) {
            console.error("Ошибка чтения localStorage:", e);
        }
    },

    migrateSharedClasses() {
        if (!Array.isArray(this.data.sharedClasses)) this.data.sharedClasses = [];
        let changed = false;

        (this.data.profiles || []).forEach(prof => {
            if (!prof.settings || !prof.settings.fontScale) {
                prof.settings = { ...this.getDefaultProfileSettings(), ...(prof.settings || {}) };
            }
            if (!Array.isArray(prof.hiddenMethodIds)) prof.hiddenMethodIds = [];
            if (!Array.isArray(prof.customMethods)) prof.customMethods = [];
            if (!Array.isArray(prof.pinnedClassIds)) prof.pinnedClassIds = [];
            if (!prof.methodOverrides) prof.methodOverrides = {};

            if (Array.isArray(prof.classes) && prof.classes.length > 0) {
                prof.classes.forEach(oldCls => {
                    const normName = String(oldCls.name || '').replace(/\s+/g, '').toUpperCase();
                    let target = this.data.sharedClasses.find(c => String(c.name || '').replace(/\s+/g, '').toUpperCase() === normName);
                    if (!target) {
                        this.data.sharedClasses.push(JSON.parse(JSON.stringify(oldCls)));
                    } else {
                        (oldCls.students || []).forEach(st => {
                            if (!target.students.some(x => x.fio.toLowerCase() === st.fio.toLowerCase())) {
                                target.students.push(JSON.parse(JSON.stringify(st)));
                            }
                        });
                        if (oldCls.methodResults) {
                            if (!target.methodResults) target.methodResults = {};
                            Object.entries(oldCls.methodResults).forEach(([mId, resMap]) => {
                                target.methodResults[mId] = { ...(target.methodResults[mId] || {}), ...resMap };
                            });
                        }
                    }
                });
                prof.classes = [];
                changed = true;
            }
        });

        if (changed) this.saveLocal();
    },

    getSharedClasses() {
        if (!Array.isArray(this.data.sharedClasses)) this.data.sharedClasses = [];
        return this.data.sharedClasses;
    },
    saveLocal() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.data));
        } catch (e) {
            console.error("Ошибка записи localStorage:", e);
        }
    },

    triggerDataChange() {
        this.saveLocal();
        const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const prof = this.getCurrentProfile();
        const mode = prof?.settings?.autosaveMode || prof?.settings?.autosave || 'instant';

        if (typeof AppStorage !== 'undefined') {
            AppStorage.updateSaveBadge(`💾 В память браузера (${now})`, 'var(--muted)');
            if (mode === 'instant') {
                if (AppStorage.dirHandle) AppStorage.saveToFolder();
                if (!AppStorage.isOfflineMode() && (AppStorage.getGhToken() || AppStorage.getYaToken())) {
                    AppStorage.syncSmartToCloud(prof);
                }
            }
        }
    },

    getCurrentProfile() {
        return this.data.profiles.find(p => p.id === this.currentProfileId) || null;
    },

    getCurrentSettings() {
        const prof = this.getCurrentProfile();
        if (prof) {
            if (!prof.settings || !prof.settings.fontScale) {
                prof.settings = { ...this.getDefaultProfileSettings(), ...(prof.settings || {}) };
            }
            return prof.settings;
        }
        return this.getDefaultProfileSettings();
    },

    formatStudentName(fio) {
        const parts = (fio || '').trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return '';
        if (parts.length === 1) return parts.at(0);

        const s = this.getCurrentSettings();
        const order = s.nameOrder || 'fam_short_name';
        const len = Math.max(1, Math.min(10, Number(s.nameShortLen) || 1));

        const fam = parts.at(0);
        const name = parts.at(1);
        const cutWord = (word) => (word.length <= len ? word : word.slice(0, len) + '.');

        if (order === 'full') return parts.join(' ');
        if (order === 'fam_name') return `${fam} ${name}`;
        if (order === 'name_fam') return `${name} ${fam}`;
        if (order === 'name_short_fam') return `${name} ${cutWord(fam)}`;
        return `${fam} ${cutWord(name)}`;
    },

    renderProfiles() {
        const grid = document.getElementById('profiles-list');
        if (!grid) return;
        const sharedCount = this.getSharedClasses().length;

        if (this.data.profiles.length === 0) {
            grid.innerHTML = '<div style="grid-column:1/-1; color:var(--muted); padding:16px;">Профилей пока нет. Создайте свой профиль ниже или подключите облако / папку на ПК.</div>';
            return;
        }

        grid.innerHTML = this.data.profiles.map(p => `
            <div class="profile-card" onclick="AppCore.selectProfile('${p.id}')">
                <button class="delete-prof-btn" onclick="event.stopPropagation(); AppCore.deleteProfile('${p.id}')" title="Удалить профиль">✖</button>
                <div style="font-weight:700; font-size:17px; color:var(--primary); margin-bottom:4px;">${p.name}</div>
                <div style="font-size:13px; color:var(--muted); margin-bottom:10px;">${p.role || 'Педагог-психолог'}</div>
                <div style="font-size:12px; color:var(--text);">Общая база школы: <b>${sharedCount}</b> кл.</div>
            </div>
        `).join('');
    },

    createProfile() {
        const nameInp = document.getElementById('new-profile-name');
        const roleInp = document.getElementById('new-profile-role');
        const name = (nameInp?.value || '').trim();
        const role = (roleInp?.value || '').trim();

        if (!name) {
            alert("Введите ФИО педагога-психолога!");
            return;
        }

        const newProf = {
            id: 'prof_' + Date.now(),
            name: name,
            role: role || 'Педагог-психолог',
            settings: this.getDefaultProfileSettings(),
            customMethods: [],
            hiddenMethodIds: [],
            pinnedClassIds: [],
            methodOverrides: {},
            cabinetEvents: []
        };

        this.data.profiles.push(newProf);
        nameInp.value = '';
        roleInp.value = '';
        this.triggerDataChange();
        this.renderProfiles();
    },

    deleteProfile(profId) {
        if (!confirm("Удалить личный профиль специалиста? Общая база классов школы при этом сохранится.")) return;
        this.data.profiles = this.data.profiles.filter(p => p.id !== profId);
        this.saveLocal();
        if (typeof AppStorage !== 'undefined' && AppStorage.deleteProfileFromYandex) {
            AppStorage.deleteProfileFromYandex(profId);
        }
        this.renderProfiles();
    },

    selectProfile(profId) {
        this.currentProfileId = profId;
        const prof = this.getCurrentProfile();
        if (!prof) return;
        if (!Array.isArray(prof.pinnedClassIds)) prof.pinnedClassIds = [];
        this.dashboardScope = prof.pinnedClassIds.length > 0 ? 'my' : 'all';

        document.getElementById('screen-profiles').classList.remove('active');
        document.getElementById('screen-dashboard').classList.add('active');
        document.getElementById('current-profile-badge').textContent = prof.name;
        this.applySettings();
        this.renderDashboard();
    },

    logoutProfile() {
        this.currentProfileId = null;
        document.getElementById('screen-dashboard').classList.remove('active');
        document.getElementById('screen-class').classList.remove('active');
        document.getElementById('screen-profiles').classList.add('active');
        this.applySettings();
        this.renderProfiles();
    },
    promptNewClass() {
        const raw = prompt("Введите название нового класса (например: 1А, 5Б или 9В):");
        if (!raw || !raw.trim()) return;
        const cleanName = raw.trim().toUpperCase();
        const classes = this.getSharedClasses();

        if (classes.some(c => c.name.toUpperCase() === cleanName)) {
            alert(`Класс ${cleanName} уже существует в общей базе школы!`);
            return;
        }

        const newId = 'cls_' + Date.now();
        classes.push({
            id: newId,
            name: cleanName,
            students: [],
            selectedMethods: [],
            assignedMethods: [],
            methodResults: {}
        });

        const prof = this.getCurrentProfile();
        if (prof) {
            if (!Array.isArray(prof.pinnedClassIds)) prof.pinnedClassIds = [];
            prof.pinnedClassIds.push(newId);
        }

        this.triggerDataChange();
        this.renderDashboard();
    },

    deleteClass(clsId) {
        const cls = this.getSharedClasses().find(c => c.id === clsId);
        if (!cls) return;
        const check = prompt(`Внимание! Класс «${cls.name}» будет удалён из общей базы для всех специалистов.\nДля подтверждения введите название класса (${cls.name}):`);
        if (!check || check.trim().toUpperCase() !== cls.name.toUpperCase()) return;

        if (typeof AppStorage !== 'undefined' && AppStorage.createHourlySnapshot) {
            AppStorage.createHourlySnapshot(true);
        }
        this.data.sharedClasses = this.getSharedClasses().filter(c => c.id !== clsId);
        (this.data.profiles || []).forEach(p => {
            if (Array.isArray(p.pinnedClassIds)) p.pinnedClassIds = p.pinnedClassIds.filter(id => id !== clsId);
        });
        this.triggerDataChange();
        this.renderDashboard();
    },

    setDashboardScope(scope) {
        this.dashboardScope = scope;
        this.renderDashboard();
    },

    togglePinClass(clsId) {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        if (!Array.isArray(prof.pinnedClassIds)) prof.pinnedClassIds = [];
        const idx = prof.pinnedClassIds.indexOf(clsId);
        if (idx === -1) prof.pinnedClassIds.push(clsId);
        else prof.pinnedClassIds.splice(idx, 1);
        this.triggerDataChange();
        this.renderDashboard();
    },

    renderDashboard() {
        const grid = document.getElementById('classes-grid');
        if (!grid) return;

        const prof = this.getCurrentProfile();
        const pinnedIds = prof?.pinnedClassIds || [];
        const btnMy = document.getElementById('btn-scope-my');
        const btnAll = document.getElementById('btn-scope-all');
        if (btnMy && btnAll) {
            btnMy.className = `btn ${this.dashboardScope === 'my' ? 'btn-primary' : 'btn-outline'}`;
            btnAll.className = `btn ${this.dashboardScope === 'all' ? 'btn-primary' : 'btn-outline'}`;
        }

        const parallelFilter = document.getElementById('filter-class-parallel')?.value || 'all';
        const sortOrder = document.getElementById('sort-class-order')?.value || 'asc';

        let displayClasses = [...this.getSharedClasses()];
        if (this.dashboardScope === 'my') {
            displayClasses = displayClasses.filter(c => pinnedIds.includes(c.id));
        }

        if (parallelFilter !== 'all') {
            displayClasses = displayClasses.filter(c => {
                const numMatch = String(c.name || '').match(/^(\d{1,2})/);
                const grade = numMatch ? parseInt(numMatch.at(1), 10) : 0;
                if (parallelFilter === 'primary') return grade >= 1 && grade <= 4;
                if (parallelFilter === 'middle') return grade >= 5 && grade <= 9;
                if (parallelFilter === 'high') return grade >= 10 && grade <= 11;
                return grade === parseInt(parallelFilter, 10);
            });
        }

        displayClasses.sort((a, b) => {
            if (sortOrder === 'count_desc') {
                const countA = (a.students || []).filter(s => s.status === 'active').length;
                const countB = (b.students || []).filter(s => s.status === 'active').length;
                return countB - countA;
            }
            const cmp = String(a.name || '').localeCompare(String(b.name || ''), 'ru', { numeric: true, sensitivity: 'base' });
            return sortOrder === 'desc' ? -cmp : cmp;
        });

        if (displayClasses.length === 0) {
            if (this.dashboardScope === 'my') {
                grid.innerHTML = `<div style="grid-column:1/-1; color:var(--muted); padding:24px; text-align:center;">
                    В разделе «Мои классы» пока нет закреплённых классов.<br>
                    <button class="btn btn-primary" style="margin-top:10px;" onclick="AppCore.setDashboardScope('all')">🏫 Открыть всю школу и отметить свои классы звёздочкой ★</button>
                </div>`;
            } else {
                grid.innerHTML = '<div style="grid-column:1/-1; color:var(--muted); padding:20px; text-align:center;">Классов по выбранному фильтру пока нет. Создайте класс вручную или загрузите из папки Журналы_классов.</div>';
            }
            return;
        }

        grid.innerHTML = displayClasses.map(cls => {
            const activeCount = (cls.students || []).filter(s => s.status === 'active').length;
            const methodsCount = (cls.selectedMethods || cls.assignedMethods || []).length;
            const hasSocio = cls.sociometry && (Object.keys(cls.sociometry.choices || {}).length > 0 || Object.keys(cls.sociometry.manualCounts || {}).length > 0);
            const isPinned = pinnedIds.includes(cls.id);
            return `
                <div class="class-card" onclick="AppClasses.openClass('${cls.id}')">
                    <button class="delete-prof-btn" style="right:36px; font-size:16px; color:${isPinned ? '#eab308' : 'var(--muted)'};" onclick="event.stopPropagation(); AppCore.togglePinClass('${cls.id}')" title="${isPinned ? 'Убрать из Моих классов' : 'Закрепить в Мои классы'}">${isPinned ? '★' : '☆'}</button>
                    <button class="delete-prof-btn" onclick="event.stopPropagation(); AppCore.deleteClass('${cls.id}')" title="Удалить класс">✖</button>
                    <div style="font-size:22px; font-weight:700; color:var(--primary); margin-bottom:6px;">Класс ${cls.name}</div>
                    <div style="font-size:13.5px; margin-bottom:4px;">Учеников в списке: <b>${activeCount}</b></div>
                    <div style="font-size:12.5px; color:var(--muted);">
                        Методик: <b>${methodsCount}</b> &nbsp;|&nbsp; Социометрия: <b>${hasSocio ? 'проведена' : 'нет'}</b>
                    </div>
                </div>
            `;
        }).join('');
    },
    openRiskPassport() {
        if (typeof AppPrintPreview === 'undefined') return;
        const prof = this.getCurrentProfile();
        const pinnedIds = prof?.pinnedClassIds || [];
        const allClasses = [...this.getSharedClasses()].sort((a, b) =>
            String(a.name).localeCompare(String(b.name), 'ru', { numeric: true })
        );
        const scopeClasses = (this.dashboardScope === 'my' && pinnedIds.length > 0)
            ? allClasses.filter(c => pinnedIds.includes(c.id))
            : allClasses;

        const allMethods = typeof AppMethods !== 'undefined' ? AppMethods.getAllMethods() : [];
        const rows = [];

        scopeClasses.forEach(cls => {
            const active = (cls.students || []).filter(s => s.status === 'active');
            const socioStats = (typeof AppSociometry !== 'undefined') ? AppSociometry.calculateStats(cls) : {};

            active.forEach(st => {
                if (st.diagStatus === 'refusal' || st.diagStatus === 'home') return;
                const triggers = [];

                const mIds = cls.selectedMethods || cls.assignedMethods || [];
                mIds.forEach(mId => {
                    const m = allMethods.find(x => x.id === mId);
                    const raw = cls.methodResults?.[mId]?.[st.id];
                    if (!m || !raw || typeof AppReports === 'undefined') return;
                    const res = AppReports.evalStudentMethod(m, raw, cls.name);
                    if (res && res.risk) {
                        triggers.push(`${m.title.split('(').at(0).trim()}: ${res.label} (${res.score} б.)`);
                    }
                });

                const sObj = socioStats[st.id];
                if (sObj && sObj.statusLabel === 'Отвергаемый') {
                    const rNote = sObj.reasonsList.length ? ` (${sObj.reasonsList.join(', ')})` : '';
                    triggers.push(`Социометрия: Отвергаемый (−:${sObj.negTotal})${rNote}`);
                }

                if (triggers.length > 0) {
                    rows.push({
                        clsName: cls.name,
                        fio: st.fio,
                        note: st.note || '—',
                        triggers: triggers.join('; ')
                    });
                }
            });
        });

        const scopeTitle = (this.dashboardScope === 'my' && pinnedIds.length > 0) ? 'закреплённым классам' : 'образовательному учреждению';
        const profName = prof?.name || 'Педагог-психолог';
        const html = `
            <h2 style="text-align:center; margin:0 0 6px 0;">Паспорт группы повышенного психолого-педагогического внимания</h2>
            <p style="text-align:center; margin:0 0 10px 0; font-size:11pt;">Охват: по ${scopeTitle} | Дата: ${new Date().toLocaleDateString('ru-RU')} г. | Выявлено обучающихся: <b>${rows.length}</b> чел.</p>
            <table>
                <thead>
                    <tr>
                        <th style="width:36px; text-align:center;">№</th>
                        <th style="width:65px; text-align:center;">Класс</th>
                        <th style="width:26%;">ФИО обучающегося</th>
                        <th>Выявленные показатели риска (методики / социометрия)</th>
                        <th style="width:16%;">Пометка</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.length ? rows.map((r, i) => `
                        <tr>
                            <td align="center">${i + 1}</td>
                            <td align="center"><b>${r.clsName}</b></td>
                            <td><b>${r.fio}</b></td>
                            <td>${r.triggers}</td>
                            <td>${r.note}</td>
                        </tr>`).join('') : '<tr><td colspan="5" align="center">Обучающихся с показателями риска не выявлено.</td></tr>'}
                </tbody>
            </table>
            <p style="margin-top:16px; font-size:11pt;">Педагог-психолог: _____________________ / ${profName} /</p>
        `;

        AppPrintPreview.open({
            title: 'Паспорт группы риска',
            fileName: 'Паспорт_группы_риска',
            html: html,
            orientation: 'portrait'
        });
    },

    handleGlobalSearch(query) {
        const box = document.getElementById('global-search-results');
        if (!box) return;

        const q = (query || '').trim().toLowerCase();
        if (q.length < 2) {
            box.style.display = 'none';
            return;
        }

        const matches = [];
        this.getSharedClasses().forEach(cls => {
            (cls.students || []).forEach(st => {
                if ((st.fio || '').toLowerCase().includes(q)) {
                    matches.push({ clsId: cls.id, clsName: cls.name, student: st });
                }
            });
        });

        if (matches.length === 0) {
            box.innerHTML = '<div style="padding:8px; font-size:13px; color:var(--muted);">Ученики не найдены</div>';
        } else {
            box.innerHTML = matches.slice(0, 15).map(m => `
                <div onclick="AppCore.openStudentFromSearch('${m.clsId}', '${m.student.id}')"
                     style="padding:7px 10px; border-bottom:1px solid var(--border); cursor:pointer; display:flex; justify-content:space-between; align-items:center; font-size:13px;">
                    <span><b>${m.student.fio}</b></span>
                    <span class="badge">${m.clsName}</span>
                </div>
            `).join('');
        }
        box.style.display = 'block';
    },

    openStudentFromSearch(clsId, stId) {
        const box = document.getElementById('global-search-results');
        const inp = document.getElementById('global-student-search');
        if (box) box.style.display = 'none';
        if (inp) inp.value = '';
        AppClasses.openClass(clsId);
        setTimeout(() => AppClasses.openStudentCard(stId), 50);
    },

    renderHint(hintId, text) {
        const s = this.getCurrentSettings();
        const dismissed = s.dismissedHints || [];
        if (dismissed.includes(hintId)) return '';
        return `
            <div style="background:rgba(37,99,235,0.08); border:1px solid rgba(37,99,235,0.25); border-radius:8px; padding:8px 12px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:13px;">
                <span>💡 ${text}</span>
                <button class="close-btn" style="font-size:12px; padding:2px 6px;" onclick="AppCore.dismissHint('${hintId}')" title="Скрыть подсказку">✖</button>
            </div>`;
    },

    dismissHint(hintId) {
        const s = this.getCurrentSettings();
        if (!Array.isArray(s.dismissedHints)) s.dismissedHints = [];
        if (!s.dismissedHints.includes(hintId)) {
            s.dismissedHints.push(hintId);
            this.saveLocal();
        }
        if (typeof AppMethods !== 'undefined' && document.getElementById('tab-methods')?.classList.contains('active')) AppMethods.render();
        if (typeof AppSociometry !== 'undefined' && document.getElementById('tab-sociometry')?.classList.contains('active')) AppSociometry.render();
    },

    resetHints() {
        const s = this.getCurrentSettings();
        s.dismissedHints = [];
        this.saveLocal();
        alert("Все подсказки снова включены!");
    },
    applySettings() {
        const s = this.getCurrentSettings();
        document.body.classList.remove('dark-theme', 'soft-gray-theme', 'gray-theme', 'mint-theme', 'cream-theme', 'pink-theme');

        if (s.theme === 'dark') {
            document.body.classList.add('dark-theme');
            document.documentElement.style.setProperty('--bg', '#0f172a');
            document.documentElement.style.setProperty('--card', '#1e293b');
            document.documentElement.style.setProperty('--text', '#f8fafc');
            document.documentElement.style.setProperty('--muted', '#94a3b8');
            document.documentElement.style.setProperty('--border', '#334155');
        } else if (s.theme === 'soft_gray') {
            document.body.classList.add('soft-gray-theme');
            document.documentElement.style.setProperty('--bg', '#18181b');
            document.documentElement.style.setProperty('--card', '#27272a');
            document.documentElement.style.setProperty('--text', '#f4f4f5');
            document.documentElement.style.setProperty('--muted', '#a1a1aa');
            document.documentElement.style.setProperty('--border', '#3f3f46');
        } else if (s.theme === 'gray') {
            document.body.classList.add('gray-theme');
            document.documentElement.style.setProperty('--bg', '#eceef1');
            document.documentElement.style.setProperty('--card', '#f7f8fa');
            document.documentElement.style.setProperty('--text', '#272b30');
            document.documentElement.style.setProperty('--muted', '#5d646e');
            document.documentElement.style.setProperty('--border', '#d2d6dc');
        } else if (s.theme === 'mint') {
            document.body.classList.add('mint-theme');
            document.documentElement.style.setProperty('--bg', '#ecfdf5');
            document.documentElement.style.setProperty('--card', '#ffffff');
            document.documentElement.style.setProperty('--text', '#064e3b');
            document.documentElement.style.setProperty('--muted', '#047857');
            document.documentElement.style.setProperty('--border', '#a7f3d0');
        } else if (s.theme === 'cream') {
            document.body.classList.add('cream-theme');
            document.documentElement.style.setProperty('--bg', '#f5f2eb');
            document.documentElement.style.setProperty('--card', '#faf8f3');
            document.documentElement.style.setProperty('--text', '#36312a');
            document.documentElement.style.setProperty('--muted', '#6e675c');
            document.documentElement.style.setProperty('--border', '#dfd9ce');
        } else if (s.theme === 'pink') {
            document.body.classList.add('pink-theme');
            document.documentElement.style.setProperty('--bg', '#fdf5f7');
            document.documentElement.style.setProperty('--card', '#ffffff');
            document.documentElement.style.setProperty('--text', '#38262c');
            document.documentElement.style.setProperty('--muted', '#7a5c66');
            document.documentElement.style.setProperty('--border', '#edd5dd');
        } else {
            document.documentElement.style.setProperty('--bg', '#f8fafc');
            document.documentElement.style.setProperty('--card', '#ffffff');
            document.documentElement.style.setProperty('--text', '#0f172a');
            document.documentElement.style.setProperty('--muted', '#64748b');
            document.documentElement.style.setProperty('--border', '#e2e8f0');
        }

        const scale = Number(s.fontScale) || 100;
        document.documentElement.style.setProperty('--base-font', `${Math.round(16 * scale / 100)}px`);

        if (typeof AppStorage !== 'undefined' && AppStorage.setupAutosave) {
            AppStorage.setupAutosave(s.autosaveMode || '5');
        }
    },
    toggleSettingsModal(open) {
        document.querySelectorAll('#modal-settings').forEach(el => el.remove());
        if (!open) return;

        const prof = this.getCurrentProfile();
        const s = this.getCurrentSettings();
        const modal = document.createElement('div');
        modal.id = 'modal-settings';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
        document.body.appendChild(modal);

        const lenOptions = [1, 2, 3, 4, 5, 6].map(n => {
            const word = n === 1 ? 'буква' : (n <= 4 ? 'буквы' : 'букв');
            return `<option value="${n}" ${(Number(s.nameShortLen) || 1) === n ? 'selected' : ''}>${n} ${word}</option>`;
        }).join('');

        modal.innerHTML = `
            <div class="modal-content" style="width:520px; max-width:95vw; padding:18px;">
                <div class="modal-header" style="margin-bottom:14px;">
                    <h3>⚙️ Личные настройки ${prof ? `(${prof.name})` : ''}</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-settings').remove()">✖</button>
                </div>
                <div style="display:flex; flex-direction:column; gap:12px; font-size:14px;">
                    <label><b>Тема оформления (только для вашего профиля):</b>
                        <select style="width:100%; margin-top:4px;" onchange="AppCore.updateSetting('theme', this.value)">
                            <option value="light" ${s.theme === 'light' ? 'selected' : ''}>☀️ Светлая классическая</option>
                            <option value="gray" ${s.theme === 'gray' ? 'selected' : ''}>🌫️ Спокойная серая</option>
                            <option value="cream" ${s.theme === 'cream' ? 'selected' : ''}>📜 Мягкая пергаментная</option>
                            <option value="pink" ${s.theme === 'pink' ? 'selected' : ''}>🌸 Нежно-розовая</option>
                            <option value="mint" ${s.theme === 'mint' ? 'selected' : ''}>🌿 Мятная спокойная</option>
                            <option value="soft_gray" ${s.theme === 'soft_gray' ? 'selected' : ''}>🌑 Графитовая тёмная (мягкая)</option>
                            <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>🌙 Ночная глубокая тёмная</option>
                        </select>
                    </label>
                    <label><b>Масштаб текста:</b>
                        <select style="width:100%; margin-top:4px;" onchange="AppCore.updateSetting('fontScale', Number(this.value))">
                            <option value="90" ${s.fontScale === 90 ? 'selected' : ''}>Компактный (90%)</option>
                            <option value="100" ${(s.fontScale || 100) === 100 ? 'selected' : ''}>Стандартный (100%)</option>
                            <option value="110" ${s.fontScale === 110 ? 'selected' : ''}>Увеличенный (110%)</option>
                            <option value="120" ${s.fontScale === 120 ? 'selected' : ''}>Крупный (120%)</option>
                        </select>
                    </label>
                    <div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:10px;">
                        <b style="display:block; margin-bottom:6px;">Отображение имён учеников в списках и схемах:</b>
                        <div style="display:grid; grid-template-columns: 1fr 125px; gap:8px;">
                            <select onchange="AppCore.updateSetting('nameOrder', this.value)">
                                <option value="fam_short_name" ${(s.nameOrder || 'fam_short_name') === 'fam_short_name' ? 'selected' : ''}>Фамилия + сокр. Имя</option>
                                <option value="name_short_fam" ${s.nameOrder === 'name_short_fam' ? 'selected' : ''}>Имя + сокр. Фамилия</option>
                                <option value="fam_name" ${s.nameOrder === 'fam_name' ? 'selected' : ''}>Фамилия Имя (полностью)</option>
                                <option value="name_fam" ${s.nameOrder === 'name_fam' ? 'selected' : ''}>Имя Фамилия (полностью)</option>
                                <option value="full" ${s.nameOrder === 'full' ? 'selected' : ''}>ФИО полностью</option>
                            </select>
                            <select onchange="AppCore.updateSetting('nameShortLen', Number(this.value))" title="Количество букв при сокращении">
                                ${lenOptions}
                            </select>
                        </div>
                        <div id="name-format-preview" style="font-size:12px; color:var(--primary); margin-top:6px;">
                            Пример: <b>${this.formatStudentName('Иванов Александр Сергеевич')}</b>
                        </div>
                    </div>
                    <label><b>Режим автосохранения:</b>
                        <select style="width:100%; margin-top:4px;" onchange="AppCore.updateSetting('autosaveMode', this.value)">
                            <option value="instant" ${s.autosaveMode === 'instant' ? 'selected' : ''}>⚡ Мгновенно при каждом изменении</option>
                            <option value="1" ${s.autosaveMode === '1' ? 'selected' : ''}>⏱️ Каждую 1 минуту</option>
                            <option value="5" ${(s.autosaveMode || '5') === '5' ? 'selected' : ''}>⏱️ Каждые 5 минут</option>
                            <option value="manual" ${s.autosaveMode === 'manual' ? 'selected' : ''}>✋ Только вручную (по кнопке Сохранить)</option>
                        </select>
                    </label>
                    <div style="border-top:1px solid var(--border); padding-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn btn-primary" style="flex:1;" onclick="AppStorage.openSnapshotsModal()">⏪ Почасовые резервы (7 дней)</button>
                        <button class="btn btn-outline" onclick="AppStorage.createBackup()">💾 Скачать (.json)</button>
                        <button class="btn btn-outline" onclick="AppCore.resetHints()">💡 Подсказки</button>
                    </div>
                </div>
            </div>`;
    },

    updateSetting(key, val) {
        const s = this.getCurrentSettings();
        s[key] = val;
        this.saveLocal();
        this.applySettings();

        const prev = document.getElementById('name-format-preview');
        if (prev) {
            prev.innerHTML = `Пример: <b>${this.formatStudentName('Иванов Александр Сергеевич')}</b>`;
        }

        if ((key === 'nameOrder' || key === 'nameShortLen') && typeof AppClasses !== 'undefined' && AppClasses.currentClassId) {
            const activeTab = document.querySelector('.class-tab-pane.active');
            if (activeTab) AppClasses.switchTab(activeTab.id);
        }
    }
};

window.addEventListener('DOMContentLoaded', () => AppCore.init());
