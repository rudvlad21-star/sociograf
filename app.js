const AppCore = {
    STORAGE_KEY: 'sociograf_school_db_v1',
    currentProfileId: null,
    classScopeFilter: 'my',
    data: {
        profiles: [],
        sharedClasses: [],
        settings: {
            theme: 'light',
            fontSize: '16px',
            nameFormat: 'full',
            autosaveMode: 'manual',
            showHints: true
        }
    },

    init() {
        this.loadLocal();
        this.migrateSharedClasses();
        this.applySettings();
        this.renderProfiles();
        if (typeof AppStorage !== 'undefined') {
            AppStorage.checkSavedFolder();
            AppStorage.setupAutosave(this.data.settings.autosaveMode);
            AppStorage.startHourlySnapshotLoop();
        }
    },

    loadLocal() {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.profiles)) {
                this.data = {
                    profiles: parsed.profiles,
                    sharedClasses: Array.isArray(parsed.sharedClasses) ? parsed.sharedClasses : [],
                    settings: { ...this.data.settings, ...(parsed.settings || {}) }
                };
            }
        } catch (e) {
            console.error(e);
        }
    },

    saveLocal() {
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data));
        } catch (e) {
            console.error(e);
        }
    },

    triggerDataChange() {
        this.saveLocal();
        const prof = this.getCurrentProfile();
        if (typeof AppStorage !== 'undefined') {
            if (!AppStorage.isOfflineMode() && (AppStorage.getGhToken() || AppStorage.getYaToken())) {
                AppStorage.syncSmartToCloud(prof);
            } else if (AppStorage.dirHandle) {
                AppStorage.saveToFolder();
            }
        }
    },
    migrateSharedClasses() {
        if (!Array.isArray(this.data.sharedClasses)) this.data.sharedClasses = [];
        // Миграция общих классов и инициализация массивов профиля
    },

    getSharedClasses() {
        return Array.isArray(this.data.sharedClasses) ? this.data.sharedClasses : (this.data.sharedClasses = []);
    },

    getCurrentProfile() {
        return this.data.profiles.find(p => p.id === this.currentProfileId) || null;
    },

    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
        const target = document.getElementById(screenId);
        if (target) target.classList.add('active');
    },
    renderProfiles() {
        const box = document.getElementById('profiles-list');
        if (!box) return;
        box.innerHTML = '';
        if (this.data.profiles.length === 0) {
            const empty = document.createElement('p');
            empty.style.color = 'var(--muted)';
            empty.textContent = 'Специалисты ещё не добавлены. Заполните форму ниже.';
            box.appendChild(empty);
            return;
        }
        this.data.profiles.forEach(p => {
            const card = document.createElement('div');
            card.className = 'profile-card';
            card.onclick = () => this.openProfile(p.id);

            const h3 = document.createElement('h3');
            h3.style.margin = '0 0 6px 0';
            h3.style.color = 'var(--primary)';
            h3.textContent = p.name;

            const role = document.createElement('div');
            role.style.fontSize = '13px';
            role.style.color = 'var(--muted)';
            role.textContent = p.role || 'Педагог-психолог';

            card.append(h3, role);
            box.appendChild(card);
        });
    },

    createProfile() {
        const nInp = document.getElementById('new-profile-name');
        const rInp = document.getElementById('new-profile-role');
        const name = (nInp ? nInp.value : '').trim() || (prompt('Введите ФИО психолога:') || '').trim();
        if (!name) return;
        const role = (rInp ? rInp.value : '').trim() || 'Педагог-психолог';

        this.data.profiles.push({
            id: 'prof_' + Date.now(),
            name: name,
            role: role,
            pinnedClassIds: [],
            tasks: [],
            consultations: []
        });
        if (nInp) nInp.value = '';
        if (rInp) rInp.value = '';
        this.triggerDataChange();
        this.renderProfiles();
    },

    openProfile(profileId) {
        this.currentProfileId = profileId;
        const prof = this.getCurrentProfile();
        if (!prof) return;
        const badge = document.getElementById('current-profile-badge');
        if (badge) badge.textContent = prof.name;
        this.showScreen('screen-dashboard');
        this.renderDashboard();
        if (typeof AppStorage !== 'undefined' && !AppStorage.isOfflineMode() && AppStorage.getGhToken()) {
            AppStorage.updatePresence();
        }
    },

    logoutProfile() {
        this.currentProfileId = null;
        this.showScreen('screen-profiles');
        this.renderProfiles();
    },
    getFilteredClasses() {
        const all = [...this.getSharedClasses()];
        const par = document.getElementById('filter-class-parallel')?.value || 'all';
        const ord = document.getElementById('sort-class-order')?.value || 'asc';

        const filtered = all.filter(c => {
            const g = parseInt(String(c.name || '').match(/^(\d{1,2})/)?.[1] || '0', 10);
            if (par === 'primary') return g >= 1 && g <= 4;
            if (par === 'middle') return g >= 5 && g <= 9;
            if (par === 'high') return g >= 10 && g <= 11;
            if (/^\d{1,2}$/.test(par)) return g === Number(par);
            return true;
        });

        filtered.sort((a, b) => {
            if (ord === 'desc') return String(b.name).localeCompare(String(a.name), 'ru', { numeric: true });
            if (ord === 'count_desc') {
                const ca = (a.students || []).filter(s => s.status === 'active').length;
                const cb = (b.students || []).filter(s => s.status === 'active').length;
                return cb - ca;
            }
            return String(a.name).localeCompare(String(b.name), 'ru', { numeric: true });
        });
        return filtered;
    },

    promptNewClass() {
        const raw = prompt('Введите название нового класса (например: 5А или 1Б):');
        if (!raw || !raw.trim()) return;
        const cleanName = raw.trim().toUpperCase();
        const shared = this.getSharedClasses();
        if (shared.some(c => c.name.toUpperCase() === cleanName)) {
            return alert('Такой класс уже существует в базе школы!');
        }
        shared.push({
            id: 'cls_' + Date.now(),
            name: cleanName,
            students: [],
            selectedMethods: [],
            assignedMethods: [],
            methodResults: {}
        });
        this.triggerDataChange();
        this.renderDashboard();
    },
    renderDashboard() {
        const grid = document.getElementById('classes-grid');
        if (!grid) return;
        const list = this.getFilteredClasses();
        grid.innerHTML = '';

        if (list.length === 0) {
            const empty = document.createElement('p');
            empty.style.color = 'var(--muted)';
            empty.style.gridColumn = '1 / -1';
            empty.textContent = 'Классы не найдены. Нажмите «+ Создать класс» или «📂 Загрузить из папки Журналы_классов».';
            grid.appendChild(empty);
            return;
        }

        list.forEach(cls => {
            const active = (cls.students || []).filter(s => s.status === 'active');
            const mCount = (cls.selectedMethods || cls.assignedMethods || []).length;

            const card = document.createElement('div');
            card.className = 'class-card';
            card.onclick = () => AppClasses.openClass(cls.id);

            const top = document.createElement('div');
            top.style.display = 'flex';
            top.style.justifyContent = 'space-between';
            top.style.alignItems = 'center';
            top.style.marginBottom = '8px';

            const h3 = document.createElement('h3');
            h3.style.margin = '0';
            h3.style.color = 'var(--primary)';
            h3.textContent = cls.name;

            const badge = document.createElement('span');
            badge.className = 'badge';
            badge.textContent = active.length + ' уч.';

            const sub = document.createElement('div');
            sub.style.fontSize = '13px';
            sub.style.color = 'var(--muted)';
            sub.textContent = 'Методик назначено: ' + mCount;

            top.append(h3, badge);
            card.append(top, sub);
            grid.appendChild(card);
        });
    },
    handleGlobalSearch(query) {
        const box = document.getElementById('global-search-results');
        if (!box) return;
        const q = (query || '').trim().toLowerCase();
        if (q.length < 2) {
            box.style.display = 'none';
            box.innerHTML = '';
            return;
        }
        const matches = [];
        this.getSharedClasses().forEach(cls => {
            (cls.students || []).forEach(st => {
                if (st.fio && st.fio.toLowerCase().includes(q)) {
                    matches.push({ clsId: cls.id, clsName: cls.name, st });
                }
            });
        });
        box.style.display = 'block';
        box.innerHTML = '';
        if (matches.length === 0) {
            const none = document.createElement('div');
            none.style.padding = '8px';
            none.style.color = 'var(--muted)';
            none.textContent = 'Ученик не найден.';
            box.appendChild(none);
            return;
        }
        matches.slice(0, 20).forEach(m => {
            const row = document.createElement('div');
            row.style.cssText = 'padding:7px 10px; border-bottom:1px solid var(--border); cursor:pointer; display:flex; justify-content:space-between;';
            row.textContent = m.st.fio + ' (' + m.clsName + ')';
            row.onclick = () => {
                box.style.display = 'none';
                AppClasses.openClass(m.clsId);
                AppClasses.switchTab('tab-students');
                setTimeout(() => AppClasses.openStudentCard(m.st.id), 40);
            };
            box.appendChild(row);
        });
    },

    formatStudentName(fio) {
        if (!fio) return '';
        if (this.data.settings.nameFormat === 'initials') {
            const p = fio.trim().split(/\s+/);
            if (p.length >= 2) {
                return p[0] + ' ' + p[1].charAt(0) + '.' + (p[2] ? p[2].charAt(0) + '.' : '');
            }
        }
        return fio;
    },

    renderHint(hintId, text) {
        if (!this.data.settings.showHints) return '';
        return '<div style="background:rgba(37,99,235,0.08); border:1px solid rgba(37,99,235,0.22); border-radius:8px; padding:8px 12px; margin-bottom:12px; font-size:13px;">💡 ' + text + '</div>';
    },
    applySettings() {
        const s = this.data.settings;
        document.body.classList.remove('dark-theme', 'cream-theme', 'pink-theme', 'gray-theme', 'mint-theme');
        if (s.theme && s.theme !== 'light') {
            document.body.classList.add(s.theme);
        }
        document.documentElement.style.setProperty('--base-font', s.fontSize || '16px');
    },

    toggleSettingsModal(open) {
        document.querySelectorAll('#modal-settings').forEach(el => el.remove());
        if (!open) return;
        const s = this.data.settings;
        const modal = document.createElement('div');
        modal.id = 'modal-settings';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        const box = document.createElement('div');
        box.className = 'modal-content';
        box.style.cssText = 'width:480px; max-width:95vw; padding:18px; display:flex; flex-direction:column; gap:12px;';

        const title = document.createElement('h3');
        title.style.margin = '0';
        title.textContent = '⚙ Настройки интерфейса и резервных копий';

        const makeRow = (labelTxt, el) => {
            const lbl = document.createElement('label');
            lbl.style.cssText = 'display:flex; flex-direction:column; gap:4px; font-size:13.5px;';
            lbl.textContent = labelTxt;
            lbl.appendChild(el);
            return lbl;
        };

        const selTheme = document.createElement('select');
        [['light', 'Светлая'], ['dark-theme', 'Тёмная'], ['cream-theme', 'Пергаментная'], ['pink-theme', 'Пудровая'], ['gray-theme', 'Серая'], ['mint-theme', 'Мятная']].forEach(([v, t]) => {
            const opt = new Option(t, v, false, s.theme === v);
            selTheme.appendChild(opt);
        });
        selTheme.onchange = () => { s.theme = selTheme.value; this.applySettings(); this.triggerDataChange(); };

        const selFont = document.createElement('select');
        [['14px', 'Мелкий (14px)'], ['16px', 'Стандартный (16px)'], ['18px', 'Крупный (18px)']].forEach(([v, t]) => {
            selFont.appendChild(new Option(t, v, false, s.fontSize === v));
        });
        selFont.onchange = () => { s.fontSize = selFont.value; this.applySettings(); this.triggerDataChange(); };

        const selName = document.createElement('select');
        [['full', 'Полное ФИО'], ['initials', 'Фамилия И.О.']].forEach(([v, t]) => {
            selName.appendChild(new Option(t, v, false, s.nameFormat === v));
        });
        selName.onchange = () => { s.nameFormat = selName.value; this.triggerDataChange(); if (this.currentProfileId) this.renderDashboard(); };

        const selAuto = document.createElement('select');
        [['manual', 'Вручную / при изменении'], ['1', 'Каждую 1 минуту'], ['5', 'Каждые 5 минут']].forEach(([v, t]) => {
            selAuto.appendChild(new Option(t, v, false, String(s.autosaveMode) === v));
        });
        selAuto.onchange = () => { s.autosaveMode = selAuto.value; this.triggerDataChange(); if (typeof AppStorage !== 'undefined') AppStorage.setupAutosave(s.autosaveMode); };

        const btnSnap = document.createElement('button');
        btnSnap.className = 'btn btn-outline';
        btnSnap.textContent = '⏪ Почасовые резервные копии';
        btnSnap.onclick = () => { modal.remove(); if (typeof AppStorage !== 'undefined') AppStorage.openSnapshotsModal(); };

        const btnClose = document.createElement('button');
        btnClose.className = 'btn btn-primary';
        btnClose.textContent = 'Готово';
        btnClose.onclick = () => modal.remove();

        box.append(title, makeRow('Тема оформления:', selTheme), makeRow('Размер шрифта:', selFont), makeRow('Формат имён:', selName), makeRow('Автосохранение:', selAuto), btnSnap, btnClose);
        modal.appendChild(box);
        document.body.appendChild(modal);
    }
};

window.addEventListener('DOMContentLoaded', () => {
    AppCore.init();
});
