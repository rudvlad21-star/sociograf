const AppCore = {
    data: { profiles: [] },
    currentProfileId: null,
    localKey: 'sociograf_local_backup_v1',

    init() {
        this.loadLocal();
        this.renderProfiles();
        if (typeof AppStorage !== 'undefined' && AppStorage.checkSavedFolder) {
            AppStorage.checkSavedFolder();
        }
    },

    loadLocal() {
        try {
            const raw = localStorage.getItem(this.localKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.profiles)) {
                    this.data = parsed;
                }
            }
        } catch (e) {
            console.error("Ошибка чтения локальной памяти:", e);
        }
    },

    saveLocal() {
        try {
            localStorage.setItem(this.localKey, JSON.stringify(this.data));
        } catch (e) {
            console.error("Ошибка записи в локальную память:", e);
        }
    },

    triggerDataChange() {
        this.saveLocal();
        if (typeof AppStorage !== 'undefined' && AppStorage.dirHandle) {
            AppStorage.saveToFolder();
        }
    },

    getCurrentProfile() {
        return this.data.profiles.find(p => p.id === this.currentProfileId) || null;
    },

    // Форматирование ФИО по настройке профиля (Фамилия И.О. или полное)
    formatStudentName(fio) {
        if (!fio) return '';
        const prof = this.getCurrentProfile();
        const mode = (prof && prof.settings && prof.settings.nameFormat) || 'short';
        if (mode === 'full') return fio;
        const parts = fio.trim().split(/\s+/);
        if (parts.length >= 3) return `${parts[0]} ${parts[1][0]}.${parts[2][0]}.`;
        if (parts.length === 2) return `${parts[0]} ${parts[1][0]}.`;
        return fio;
    },
    renderProfiles() {
        const grid = document.getElementById('profiles-list') || document.getElementById('profiles-grid');
        if (!grid) return;
        if (this.data.profiles.length === 0) {
            grid.innerHTML = '<p style="color:var(--muted); grid-column: 1/-1;">Профилей пока нет. Создайте свой профиль ниже или подключите рабочую папку с базой.</p>';
            return;
        }

        grid.innerHTML = this.data.profiles.map(p => `
            <div class="profile-card" onclick="AppCore.selectProfile('${p.id}')">
                <button class="delete-prof-btn" onclick="event.stopPropagation(); AppCore.deleteProfile('${p.id}')" title="Удалить профиль">✖</button>
                <h3>${p.name}</h3>
                <p>${p.role || 'Педагог-психолог'}</p>
                <div style="margin-top:8px; font-size:12px; color:var(--primary); font-weight:600;">
                    Классов: ${(p.classes || []).length}
                </div>
            </div>
        `).join('');
    },

    createProfile() {
        const nameInp = document.getElementById('new-profile-name');
        const roleInp = document.getElementById('new-profile-role');
        const name = (nameInp.value || '').trim();
        if (!name) return alert("Введите ФИО психолога!");

        const newProf = {
            id: 'prof_' + Date.now(),
            name: name,
            role: (roleInp.value || '').trim() || 'Педагог-психолог',
            settings: { theme: 'light', fontSize: 16, nameFormat: 'short', autosave: '1' },
            classes: [],
            cabinetEvents: []
        };

        this.data.profiles.push(newProf);
        nameInp.value = '';
        roleInp.value = '';
        this.triggerDataChange();
        this.renderProfiles();
    },

    deleteProfile(id) {
        if (!confirm("Удалить профиль и все его классы? Это действие необратимо.")) return;
        this.data.profiles = this.data.profiles.filter(p => p.id !== id);
        this.triggerDataChange();
        this.renderProfiles();
    },

    selectProfile(id) {
        this.currentProfileId = id;
        const prof = this.getCurrentProfile();
        if (!prof) return;

        document.getElementById('screen-profiles').classList.remove('active');
        document.getElementById('screen-dashboard').classList.add('active');
        document.getElementById('current-profile-badge').textContent = `${prof.name} (${prof.role})`;

        this.applySettings(prof.settings || {});
        if (typeof AppStorage !== 'undefined' && AppStorage.setupAutosave) {
            AppStorage.setupAutosave((prof.settings && prof.settings.autosave) || '1');
        }
        this.renderDashboard();
    },

    logoutProfile() {
        this.currentProfileId = null;
        document.getElementById('screen-dashboard').classList.remove('active');
        document.getElementById('screen-profiles').classList.add('active');
        this.renderProfiles();
    },
    renderDashboard() {
        const prof = this.getCurrentProfile();
        const grid = document.getElementById('classes-grid');
        if (!prof || !grid) return;

        if (!prof.classes || prof.classes.length === 0) {
            grid.innerHTML = '<p style="color:var(--muted); grid-column: 1/-1;">Классов пока нет. Нажмите «+ Создать класс», чтобы начать работу.</p>';
            return;
        }

        grid.innerHTML = prof.classes.map(cls => {
            const activeCount = (cls.students || []).filter(s => s.status === 'active').length;
            return `
                <div class="class-card" onclick="AppClasses.openClass('${cls.id}')">
                    <button class="delete-prof-btn" onclick="event.stopPropagation(); AppCore.deleteClass('${cls.id}')" title="Удалить класс">✖</button>
                    <h3>${cls.name}</h3>
                    <p style="color:var(--muted); margin:4px 0;">Учеников: <b>${activeCount}</b></p>
                    <div style="margin-top:8px; font-size:12px; color:var(--primary);">Нажмите, чтобы открыть →</div>
                </div>
            `;
        }).join('');
    },

    promptNewClass() {
        const name = prompt("Введите название класса (например: 1 «А», 2 «Б» или 5 «В»):");
        if (!name || !name.trim()) return;
        const prof = this.getCurrentProfile();
        if (!prof) return;

        const newClass = {
            id: 'cls_' + Date.now(),
            name: name.trim(),
            students: [],
            assignedMethods: [],
            methodResults: {},
            sociometry: { criteria: ['С кем бы ты хотел сидеть за одной партой?', 'Кого бы ты позвал на день рождения?'], maxChoices: 3, allowNegative: true, choices: {} }
        };

        prof.classes.push(newClass);
        this.triggerDataChange();
        this.renderDashboard();
    },

    deleteClass(clsId) {
        if (!confirm("Удалить этот класс и все его результаты?")) return;
        const prof = this.getCurrentProfile();
        if (!prof) return;
        prof.classes = prof.classes.filter(c => c.id !== clsId);
        this.triggerDataChange();
        this.renderDashboard();
    },

    toggleSettingsModal(show) {
        const modal = document.getElementById('modal-settings');
        if (!modal) return;
        if (show) {
            const prof = this.getCurrentProfile();
            const st = (prof && prof.settings) || {};
            document.getElementById('set-theme').value = st.theme || 'light';
            document.getElementById('set-font-size').value = st.fontSize || 16;
            document.getElementById('lbl-font-size').textContent = (st.fontSize || 16) + 'px';
            document.getElementById('set-name-format').value = st.nameFormat || 'short';
            document.getElementById('set-autosave').value = st.autosave || '1';
            modal.classList.add('open');
        } else {
            modal.classList.remove('open');
        }
    },

    updateSetting(key, val) {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        if (!prof.settings) prof.settings = {};
        prof.settings[key] = val;
        this.applySettings(prof.settings);
        if (key === 'autosave' && typeof AppStorage !== 'undefined' && AppStorage.setupAutosave) {
            AppStorage.setupAutosave(val);
        }
        this.triggerDataChange();
    },

    applySettings(st) {
        document.documentElement.setAttribute('data-theme', st.theme || 'light');
        document.documentElement.style.setProperty('--base-font', (st.fontSize || 16) + 'px');
    },

    handleGlobalSearch(query) {
        const box = document.getElementById('global-search-results');
        if (!box) return;
        const q = (query || '').trim().toLowerCase();
        if (q.length < 2) {
            box.style.display = 'none';
            return;
        }

        const prof = this.getCurrentProfile();
        const classes = (prof && prof.classes) || [];
        const matches = [];

        classes.forEach(cls => {
            (cls.students || []).forEach(st => {
                if (st.fio && st.fio.toLowerCase().includes(q)) {
                    matches.push({ cls, st });
                }
            });
        });

        box.style.display = 'block';
        if (matches.length === 0) {
            box.innerHTML = '<div style="padding:10px; color:var(--muted); font-size:13px;">Ученик не найден</div>';
            return;
        }

        box.innerHTML = matches.map(m => `
            <div style="padding:8px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:13px;">
                <div>
                    <b>${m.st.fio}</b>
                    <div style="font-size:12px; color:var(--primary); font-weight:600;">Класс: ${m.cls.name} ${m.st.status === 'archived' ? '(архив)' : ''}</div>
                </div>
                <div style="display:flex; gap:4px; flex-shrink:0;">
                    <button class="btn btn-outline" style="padding:4px 7px; font-size:11px;" title="Открыть класс"
                            onclick="document.getElementById('global-search-results').style.display='none'; AppClasses.openClass('${m.cls.id}');">📂</button>
                    <button class="btn btn-outline" style="padding:4px 7px; font-size:11px;" title="Записать на консультацию"
                            onclick="document.getElementById('global-search-results').style.display='none'; AppCabinet.open(); AppCabinet.createNewEvent('individual'); AppCabinet.changeEventClass(AppCabinet.activeEventId, '${m.cls.id}'); AppCabinet.changeEventStudent(AppCabinet.activeEventId, '${m.st.id}');">📅</button>
                    <button class="btn btn-outline" style="padding:4px 7px; font-size:11px;" title="Открыть характеристику по ГОСТ"
                            onclick="document.getElementById('global-search-results').style.display='none'; AppClasses.openClass('${m.cls.id}'); AppClasses.switchTab('tab-reports'); AppReports.setDocType('student_char'); AppReports.selectStudent('${m.st.id}');">📝</button>
                </div>
            </div>
        `).join('');
    }
};

document.addEventListener('click', (e) => {
    const box = document.getElementById('global-search-results');
    const inp = document.getElementById('global-student-search');
    if (box && inp && !box.contains(e.target) && e.target !== inp) {
        box.style.display = 'none';
    }
});

window.onload = () => AppCore.init();

AppCore.addProfile = function() {
    this.createProfile();
};




