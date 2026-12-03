const AppCore = {
    STORAGE_KEY: 'sociograf_school_db_v1',
    currentProfileId: null,
    classScopeFilter: 'my', // 'my' (Мои классы) | 'all' (Вся школа)
    data: {
        profiles: [],
        sharedClasses: [],
        settings: {
            theme: 'light',
            fontSize: '15px',
            nameFormat: 'full',
            autosaveMode: 'manual'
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
            const candidateKeys = [
                this.STORAGE_KEY,
                'sociograf_data_v1',
                'sociograf_db_v1',
                'sociograf_v1',
                'sociograf_data'
            ];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.toLowerCase().includes('sociograf') && !k.includes('token') && !k.includes('gist') && !k.includes('snap') && !candidateKeys.includes(k)) {
                    candidateKeys.push(k);
                }
            }
            for (const key of candidateKeys) {
                const raw = localStorage.getItem(key);
                if (!raw) continue;
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
                    this.data = {
                        profiles: parsed.profiles,
                        sharedClasses: Array.isArray(parsed.sharedClasses) ? parsed.sharedClasses : [],
                        settings: { ...this.data.settings, ...(parsed.settings || {}) }
                    };
                    if (key !== this.STORAGE_KEY) {
                        this.saveLocal();
                    }
                    return;
                }
            }
        } catch (e) {
            console.error("Ошибка загрузки из localStorage:", e);
        }
    },

    migrateSharedClasses() {
        if (!Array.isArray(this.data.sharedClasses)) this.data.sharedClasses = [];
        const existingIds = new Set(this.data.sharedClasses.map(c => c.id));

        this.data.profiles.forEach(p => {
            if (Array.isArray(p.classes) && p.classes.length > 0) {
                p.classes.forEach(cls => {
                    if (!existingIds.has(cls.id)) {
                        this.data.sharedClasses.push(cls);
                        existingIds.add(cls.id);
                    }
                });
                delete p.classes;
            }
            if (!Array.isArray(p.pinnedClassIds)) p.pinnedClassIds = [];
            if (!Array.isArray(p.tasks)) p.tasks = [];
            if (!Array.isArray(p.consultations)) p.consultations = [];
        });
    },

    getSharedClasses() {
        if (!Array.isArray(this.data.sharedClasses)) this.data.sharedClasses = [];
        return this.data.sharedClasses;
    },

    saveLocal() {
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data));
        } catch (e) {
            console.error("Ошибка сохранения в localStorage:", e);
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

    getCurrentProfile() {
        return this.data.profiles.find(p => p.id === this.currentProfileId) || null;
    },

    getSpecialistClasses(prof = null) {
        const p = prof || this.getCurrentProfile();
        const all = this.getSharedClasses();
        if (!p || this.classScopeFilter === 'all') return all;
        const pinned = Array.isArray(p.pinnedClassIds) ? p.pinnedClassIds : [];
        if (pinned.length === 0) return all;
        return all.filter(c => pinned.includes(c.id));
    },

    togglePinClass(clsId, ev) {
        if (ev) ev.stopPropagation();
        const prof = this.getCurrentProfile();
        if (!prof) return;
        if (!Array.isArray(prof.pinnedClassIds)) prof.pinnedClassIds = [];
        const idx = prof.pinnedClassIds.indexOf(clsId);
        if (idx === -1) prof.pinnedClassIds.push(clsId);
        else prof.pinnedClassIds.splice(idx, 1);
        this.triggerDataChange();
        this.renderDashboard();
    },

    pinParallel(minGrade, maxGrade) {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        const all = this.getSharedClasses();
        const matchedIds = all.filter(c => {
            const g = parseInt(String(c.name).match(/^(\d{1,2})/)?.at(1) || '0', 10);
            return g >= minGrade && g <= maxGrade;
        }).map(c => c.id);
        prof.pinnedClassIds = matchedIds;
        this.classScopeFilter = 'my';
        this.triggerDataChange();
        this.renderDashboard();
    },

    setClassScope(scope) {
        this.classScopeFilter = scope;
        this.renderDashboard();
    },

    showView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        const target = document.getElementById(viewId);
        if (target) target.classList.add('active');
    },

    renderProfiles() {
        const container = document.getElementById('profiles-container');
        if (!container) return;

        if (this.data.profiles.length === 0) {
            container.innerHTML = `<p style="color:var(--muted); grid-column:1/-1;">Специалисты ещё не добавлены. Нажмите «+ Добавить профиль специалиста».</p>`;
            return;
        }

        container.innerHTML = this.data.profiles.map(p => {
            const pinnedCount = Array.isArray(p.pinnedClassIds) ? p.pinnedClassIds.length : 0;
            return `
            <div class="card" onclick="AppCore.openProfile('${p.id}')">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                    <h3 style="margin:0 0 6px 0; color:var(--primary);">${p.name}</h3>
                    <span class="badge">${pinnedCount > 0 ? `Закреплено: ${pinnedCount} кл.` : 'Все классы'}</span>
                </div>
                <div style="font-size:13px; color:var(--muted);">${p.role || 'Педагог-психолог'}</div>
            </div>`;
        }).join('');
    },

    openProfile(profileId) {
        this.currentProfileId = profileId;
        const prof = this.getCurrentProfile();
        if (!prof) return;
        this.classScopeFilter = (Array.isArray(prof.pinnedClassIds) && prof.pinnedClassIds.length > 0) ? 'my' : 'all';

        const nameEl = document.getElementById('header-profile-name');
        if (nameEl) nameEl.textContent = prof.name;

        const searchInp = document.getElementById('global-student-search');
        if (searchInp) searchInp.value = '';
        const searchRes = document.getElementById('global-search-results');
        if (searchRes) searchRes.style.display = 'none';

        this.showView('view-dashboard');
        this.renderDashboard();
        if (typeof AppStorage !== 'undefined' && !AppStorage.isOfflineMode() && AppStorage.getGhToken()) {
            AppStorage.updatePresence();
        }
    },

    logoutProfile() {
        this.currentProfileId = null;
        this.showView('view-profiles');
        this.renderProfiles();
    },
    renderDashboard() {
        const prof = this.getCurrentProfile();
        const grid = document.getElementById('classes-grid');
        if (!prof || !grid) return;

        const allClasses = [...this.getSharedClasses()].sort((a, b) =>
            String(a.name).localeCompare(String(b.name), 'ru', { numeric: true })
        );
        const pinnedIds = Array.isArray(prof.pinnedClassIds) ? prof.pinnedClassIds : [];
        const visibleClasses = this.classScopeFilter === 'my' && pinnedIds.length > 0
            ? allClasses.filter(c => pinnedIds.includes(c.id))
            : allClasses;

        let toolbarEl = document.getElementById('dashboard-scope-bar');
        if (!toolbarEl) {
            toolbarEl = document.createElement('div');
            toolbarEl.id = 'dashboard-scope-bar';
            grid.parentNode.insertBefore(toolbarEl, grid);
        }

        const pendingTasksCount = (prof.tasks || []).filter(t => !t.done).length;

        toolbarEl.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px; padding:8px 12px; background:var(--card); border:1px solid var(--border); border-radius:8px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    <button class="btn ${this.classScopeFilter === 'my' ? 'btn-primary' : 'btn-outline'}" onclick="AppCore.setClassScope('my')">👤 Мои классы</button>
                    <button class="btn ${this.classScopeFilter === 'all' ? 'btn-primary' : 'btn-outline'}" onclick="AppCore.setClassScope('all')">🏫 Вся школа</button>
                    <span style="color:var(--border);">|</span>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppCore.pinParallel(1, 4)" title="Закрепить за собой все 1–4 классы">⭐ 1–4 кл.</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppCore.pinParallel(5, 9)" title="Закрепить за собой все 5–9 классы">⭐ 5–9 кл.</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppCore.pinParallel(10, 11)" title="Закрепить за собой все 10–11 классы">⭐ 10–11 кл.</button>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn btn-outline" onclick="AppCore.openPulseModal()">📋 Пульт дня / Задачи ${pendingTasksCount > 0 ? `<span class="badge" style="background:var(--primary); color:#fff; margin-left:4px;">${pendingTasksCount}</span>` : ''}</button>
                    <button class="btn btn-outline" onclick="AppCore.openRiskPassportModal()">🛡️ Паспорт группы риска</button>
                    <button class="btn btn-outline" onclick="AppCore.openConsultationsModal()">📓 Журнал консультаций</button>
                </div>
            </div>
        `;

        if (visibleClasses.length === 0) {
            grid.innerHTML = `<p style="color:var(--muted); grid-column:1/-1;">Нет закреплённых классов. Переключитесь на «🏫 Вся школа» и отметьте нужные классы звёздочкой ☆ или добавьте новый класс.</p>`;
            return;
        }

        const allMethods = typeof AppMethods !== 'undefined' ? AppMethods.getAllMethods() : [];

        grid.innerHTML = visibleClasses.map(cls => {
            const activeStudents = (cls.students || []).filter(s => s.status === 'active');
            const diagStudents = activeStudents.filter(s => !s.excludedFromDiag);
            const excludedCount = activeStudents.length - diagStudents.length;
            const mIds = cls.selectedMethods || cls.assignedMethods || [];
            const isPinned = pinnedIds.includes(cls.id);

            const progressBadges = mIds.map(mId => {
                const m = allMethods.find(x => x.id === mId);
                if (!m) return '';
                const done = diagStudents.filter(s => typeof AppResultsInput !== 'undefined' && AppResultsInput.isStudentComplete(m, cls.methodResults?.[mId]?.[s.id])).length;
                const shortName = m.title.split('(').at(0).trim().split(' ').slice(0, 2).join(' ');
                return `<span class="badge" style="font-size:11px; background:${done === diagStudents.length && diagStudents.length > 0 ? '#dcfce7' : 'var(--bg)'}; color:${done === diagStudents.length && diagStudents.length > 0 ? '#166534' : 'var(--text)'};">${shortName}: ${done}/${diagStudents.length}</span>`;
            }).filter(Boolean).join(' ');

            return `
                <div class="card" onclick="AppClasses.openClass('${cls.id}')">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                        <h3 style="margin:0; font-size:19px; color:var(--primary);">${cls.name}</h3>
                        <div style="display:flex; gap:6px; align-items:center;">
                            <span class="badge">${activeStudents.length} уч.${excludedCount > 0 ? ` (${excludedCount} не уч.)` : ''}</span>
                            <button type="button" onclick="AppCore.togglePinClass('${cls.id}', event)" title="${isPinned ? 'Убрать из моих классов' : 'Закрепить в моих классах'}"
                                    style="background:none; border:none; cursor:pointer; font-size:18px; padding:0 2px; color:${isPinned ? '#eab308' : 'var(--muted)'};">
                                ${isPinned ? '⭐' : '☆'}
                            </button>
                        </div>
                    </div>
                    <div style="font-size:12.5px; color:var(--muted); margin-bottom:6px;">Методик назначено: <b>${mIds.length}</b></div>
                    ${progressBadges ? `<div style="display:flex; gap:4px; flex-wrap:wrap;">${progressBadges}</div>` : ''}
                </div>`;
        }).join('');
    },
    openPulseModal() {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        if (!Array.isArray(prof.tasks)) prof.tasks = [];

        const targetClasses = this.getSpecialistClasses(prof);
        const allMethods = typeof AppMethods !== 'undefined' ? AppMethods.getAllMethods() : [];
        const missingList = [];

        targetClasses.forEach(cls => {
            const diagStudents = (cls.students || []).filter(s => s.status === 'active' && !s.excludedFromDiag);
            const mIds = cls.selectedMethods || cls.assignedMethods || [];
            mIds.forEach(mId => {
                const m = allMethods.find(x => x.id === mId);
                if (!m) return;
                const undone = diagStudents.filter(s => typeof AppResultsInput !== 'undefined' && !AppResultsInput.isStudentComplete(m, cls.methodResults?.[mId]?.[s.id]));
                if (undone.length > 0 && undone.length < diagStudents.length) {
                    missingList.push({
                        clsId: cls.id,
                        clsName: cls.name,
                        methodTitle: m.title.split('(').at(0).trim(),
                        count: undone.length,
                        names: undone.slice(0, 5).map(s => this.formatStudentName(s.fio)).join(', ') + (undone.length > 5 ? '...' : '')
                    });
                }
            });
        });

        document.querySelectorAll('#modal-pulse').forEach(el => el.remove());
        const modal = document.createElement('div');
        modal.id = 'modal-pulse';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        modal.innerHTML = `
            <div class="modal-content" style="width:760px; max-width:96vw; max-height:88vh; overflow-y:auto; padding:18px;">
                <div class="modal-header" style="margin-bottom:12px;">
                    <h3>📋 Пульт дня и задачи кабинета</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-pulse').remove()">✖</button>
                </div>

                <div style="display:grid; grid-template-columns:1fr; gap:14px;">
                    <div style="background:var(--bg); padding:12px; border-radius:8px; border:1px solid var(--border);">
                        <h4 style="margin:0 0 8px 0;">🗓️ Запланированные занятия, встречи и задачи</h4>
                        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
                            <input type="text" id="pulse-task-text" placeholder="Например: Вторник — коррекционное занятие 5А / беседа с мамой..." style="flex:1; min-width:220px;">
                            <select id="pulse-task-type" style="width:160px;">
                                <option value="Занятие">Коррекц. занятие</option>
                                <option value="Консультация">Консультация</option>
                                <option value="Документы">Справки / отчёт</option>
                            </select>
                            <button class="btn btn-primary" onclick="AppCore.addPulseTask()">+ Добавить</button>
                        </div>

                        <div style="display:flex; flex-direction:column; gap:6px;">
                            ${prof.tasks.length === 0 ? '<div style="color:var(--muted); font-size:13px;">Список задач пуст.</div>' : prof.tasks.map((t, idx) => `
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 10px; background:var(--card); border:1px solid var(--border); border-radius:6px; opacity:${t.done ? '0.65' : '1'};">
                                    <div style="font-size:13px; text-decoration:${t.done ? 'line-through' : 'none'};">
                                        <span class="badge" style="margin-right:6px;">${t.type || 'Задача'}</span>
                                        <b>${t.text}</b>
                                        ${t.done ? `<span style="color:#16a34a; font-size:11.5px; margin-left:6px;">(проведено ${t.doneDate || ''})</span>` : ''}
                                    </div>
                                    <div style="display:flex; gap:5px;">
                                        ${!t.done ? `<button class="btn btn-success" style="padding:3px 9px; font-size:12px;" onclick="AppCore.completePulseTask(${idx})">✅ Завершено</button>` : ''}
                                        <button class="close-btn" onclick="AppCore.removePulseTask(${idx})" title="Удалить">✖</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>

                    <div style="background:var(--bg); padding:12px; border-radius:8px; border:1px solid var(--border);">
                        <h4 style="margin:0 0 8px 0;">⏳ Недозаполненные бланки (${this.classScopeFilter === 'my' ? 'Мои классы' : 'Вся школа'})</h4>
                        ${missingList.length === 0 ? '<div style="color:#16a34a; font-size:13px;">Все начатые методики в классах заполнены полностью!</div>' : `
                            <div style="display:flex; flex-direction:column; gap:6px; font-size:13px;">
                                ${missingList.map(item => `
                                    <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 10px; background:var(--card); border:1px solid var(--border); border-radius:6px;">
                                        <div>
                                            <b>${item.clsName}</b> — ${item.methodTitle}: осталось <b>${item.count} чел.</b>
                                            <div style="font-size:11.5px; color:var(--muted);">${item.names}</div>
                                        </div>
                                        <button class="btn btn-outline" style="padding:3px 8px; font-size:12px;" onclick="document.getElementById('modal-pulse').remove(); AppClasses.openClass('${item.clsId}'); AppClasses.switchSubTab('results');">Открыть ➔</button>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>
            </div>`;
        document.body.appendChild(modal);
    },

    addPulseTask() {
        const prof = this.getCurrentProfile();
        const text = (document.getElementById('pulse-task-text')?.value || '').trim();
        const type = document.getElementById('pulse-task-type')?.value || 'Занятие';
        if (!prof || !text) return;
        if (!Array.isArray(prof.tasks)) prof.tasks = [];
        prof.tasks.unshift({ id: 'tsk_' + Date.now(), text, type, done: false, createdAt: new Date().toLocaleDateString('ru-RU') });
        this.triggerDataChange();
        this.renderDashboard();
        this.openPulseModal();
    },

    completePulseTask(idx) {
        const prof = this.getCurrentProfile();
        if (!prof || !prof.tasks?.[idx]) return;
        const t = prof.tasks[idx];
        t.done = true;
        t.doneDate = new Date().toLocaleDateString('ru-RU');
        if (!Array.isArray(prof.consultations)) prof.consultations = [];
        prof.consultations.unshift({
            id: 'cons_' + Date.now(),
            date: t.doneDate,
            category: t.type === 'Занятие' ? 'Коррекционное занятие' : 'Консультация',
            who: 'По плану кабинета',
            topic: t.text
        });
        this.triggerDataChange();
        this.renderDashboard();
        this.openPulseModal();
    },

    removePulseTask(idx) {
        const prof = this.getCurrentProfile();
        if (!prof || !prof.tasks) return;
        prof.tasks.splice(idx, 1);
        this.triggerDataChange();
        this.renderDashboard();
        this.openPulseModal();
    },
    openRiskPassportModal() {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        const targetClasses = [...this.getSpecialistClasses(prof)].sort((a, b) =>
            String(a.name).localeCompare(String(b.name), 'ru', { numeric: true })
        );
        const allMethods = typeof AppMethods !== 'undefined' ? AppMethods.getAllMethods() : [];
        const riskRows = [];

        targetClasses.forEach(cls => {
            const active = (cls.students || []).filter(s => s.status === 'active' && !s.excludedFromDiag);
            const socioStats = typeof AppSociometry !== 'undefined' ? AppSociometry.calculateStats(cls) : {};

            active.forEach(st => {
                const factors = [];
                (cls.selectedMethods || cls.assignedMethods || []).forEach(mId => {
                    const m = allMethods.find(x => x.id === mId);
                    if (!m || typeof AppReports === 'undefined') return;
                    const res = AppReports.evalStudentMethod(m, cls.methodResults?.[mId]?.[st.id], cls.name);
                    if (res && res.risk) {
                        factors.push(`${m.title.split('(').at(0).trim()}: ${res.label}`);
                    }
                });

                const sObj = socioStats[st.id];
                if (sObj && sObj.statusLabel === 'Отвергаемый') {
                    factors.push(`Социометрия: Отвергаемый (${sObj.negTotal} −)`);
                }

                if (factors.length > 0) {
                    riskRows.push({
                        clsId: cls.id,
                        clsName: cls.name,
                        stId: st.id,
                        fio: st.fio,
                        factors,
                        count: factors.length,
                        note: st.note || ''
                    });
                }
            });
        });

        riskRows.sort((a, b) => b.count - a.count || a.clsName.localeCompare(b.clsName, 'ru', { numeric: true }));

        document.querySelectorAll('#modal-risk-passport').forEach(el => el.remove());
        const modal = document.createElement('div');
        modal.id = 'modal-risk-passport';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        const tableHtml = riskRows.length === 0
            ? '<p style="color:#16a34a;">Обучающихся с факторами повышенного риска в выбранных классах не выявлено.</p>'
            : `<table class="data-table" style="font-size:13px;">
                <thead><tr><th style="width:65px;">Класс</th><th>ФИО обучающегося</th><th>Выявленные факторы риска</th><th>Примечание / сопровождение</th></tr></thead>
                <tbody>
                    ${riskRows.map(r => `
                        <tr style="${r.count >= 2 ? 'background:rgba(220,38,38,0.08);' : ''}">
                            <td><b>${r.clsName}</b></td>
                            <td><b>${r.fio}</b> ${r.count >= 2 ? '<span class="badge" style="background:#dc2626; color:#fff;">2+ фактора</span>' : ''}</td>
                            <td>${r.factors.join('<br>')}</td>
                            <td>${r.note || '—'}</td>
                        </tr>`).join('')}
                </tbody>
               </table>`;

        modal.innerHTML = `
            <div class="modal-content" style="width:920px; max-width:96vw; max-height:88vh; overflow-y:auto; padding:18px;">
                <div class="modal-header" style="margin-bottom:12px;">
                    <h3>🛡️ Сводный паспорт группы риска (${this.classScopeFilter === 'my' ? 'Мои классы' : 'Вся школа'})</h3>
                    <div style="display:flex; gap:8px;">
                        <button class="btn btn-primary" onclick="AppCore.previewRiskPassport()">📝 Предпросмотр / Печать / Word</button>
                        <button class="close-btn" onclick="document.getElementById('modal-risk-passport').remove()">✖</button>
                    </div>
                </div>
                <div id="risk-passport-body">
                    <h2 style="text-align:center; margin-top:0;">Сводный реестр обучающихся группы повышенного психолого-педагогического внимания</h2>
                    <p>Всего выявлено: <b>${riskRows.length}</b> чел. (из них с совпадением 2 и более факторов риска: <b>${riskRows.filter(x => x.count >= 2).length}</b> чел.).</p>
                    ${tableHtml}
                </div>
            </div>`;
        document.body.appendChild(modal);
    },

    previewRiskPassport() {
        const body = document.getElementById('risk-passport-body');
        if (body && typeof AppPrintPreview !== 'undefined') {
            AppPrintPreview.open({
                title: 'Паспорт группы риска',
                fileName: 'Паспорт_группы_риска',
                html: body.innerHTML,
                orientation: 'portrait'
            });
        }
    },
    openConsultationsModal() {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        if (!Array.isArray(prof.consultations)) prof.consultations = [];
        const today = new Date().toLocaleDateString('ru-RU');
        const countByCat = (cat) => prof.consultations.filter(c => c.category === cat).length;

        document.querySelectorAll('#modal-consultations').forEach(el => el.remove());
        const modal = document.createElement('div');
        modal.id = 'modal-consultations';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        modal.innerHTML = `
            <div class="modal-content" style="width:860px; max-width:96vw; max-height:88vh; overflow-y:auto; padding:18px;">
                <div class="modal-header" style="margin-bottom:12px;">
                    <h3>📓 Журнал учёта консультаций и занятий (${prof.name})</h3>
                    <div style="display:flex; gap:8px;">
                        <button class="btn btn-primary" onclick="AppCore.previewConsultations()">📝 Предпросмотр / Печать / Word</button>
                        <button class="close-btn" onclick="document.getElementById('modal-consultations').remove()">✖</button>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap:8px; margin-bottom:12px;">
                    <div style="background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border); text-align:center;">
                        <div style="font-size:12px; color:var(--muted);">Всего записей</div>
                        <b style="font-size:18px;">${prof.consultations.length}</b>
                    </div>
                    <div style="background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border); text-align:center;">
                        <div style="font-size:12px; color:var(--muted);">Обучающиеся</div>
                        <b style="font-size:18px;">${countByCat('Обучающийся')}</b>
                    </div>
                    <div style="background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border); text-align:center;">
                        <div style="font-size:12px; color:var(--muted);">Родители</div>
                        <b style="font-size:18px;">${countByCat('Родитель')}</b>
                    </div>
                    <div style="background:var(--bg); padding:8px; border-radius:6px; border:1px solid var(--border); text-align:center;">
                        <div style="font-size:12px; color:var(--muted);">Педагоги / Занятия</div>
                        <b style="font-size:18px;">${countByCat('Педагог') + countByCat('Коррекционное занятие')}</b>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: 110px 175px 180px 1fr 110px; gap:6px; margin-bottom:12px;">
                    <input type="text" id="cons-date" value="${today}" placeholder="Дата">
                    <select id="cons-cat">
                        <option value="Обучающийся">Обучающийся</option>
                        <option value="Родитель">Родитель</option>
                        <option value="Педагог">Педагог</option>
                        <option value="Коррекционное занятие">Коррекц. занятие</option>
                    </select>
                    <input type="text" id="cons-who" placeholder="ФИО / класс">
                    <input type="text" id="cons-topic" placeholder="Тема обращения / итог">
                    <button class="btn btn-success" onclick="AppCore.addConsultation()">+ Записать</button>
                </div>

                <div id="consultations-report-body">
                    <table class="data-table" style="font-size:13px;">
                        <thead><tr><th style="width:95px;">Дата</th><th style="width:155px;">Категория</th><th style="width:170px;">Кто обратился / класс</th><th>Тема и результат</th><th class="no-print" style="width:40px;"></th></tr></thead>
                        <tbody>
                            ${prof.consultations.length === 0 ? '<tr><td colspan="5" style="text-align:center; color:var(--muted);">Записей пока нет.</td></tr>' : prof.consultations.map((c, idx) => `
                                <tr>
                                    <td>${c.date}</td>
                                    <td><b>${c.category}</b></td>
                                    <td>${c.who}</td>
                                    <td>${c.topic}</td>
                                    <td class="no-print" style="text-align:center;"><button class="close-btn" onclick="AppCore.removeConsultation(${idx})">✖</button></td>
                                </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div>`;
        document.body.appendChild(modal);
    },
    addConsultation() {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        const date = (document.getElementById('cons-date')?.value || '').trim();
        const category = document.getElementById('cons-cat')?.value || 'Обучающийся';
        const who = (document.getElementById('cons-who')?.value || '').trim();
        const topic = (document.getElementById('cons-topic')?.value || '').trim();
        if (!topic) return alert('Укажите тему консультации или занятия.');
        if (!Array.isArray(prof.consultations)) prof.consultations = [];
        prof.consultations.unshift({ id: 'cons_' + Date.now(), date, category, who, topic });
        this.triggerDataChange();
        this.openConsultationsModal();
    },

    removeConsultation(idx) {
        const prof = this.getCurrentProfile();
        if (!prof || !prof.consultations) return;
        prof.consultations.splice(idx, 1);
        this.triggerDataChange();
        this.openConsultationsModal();
    },

    previewConsultations() {
        const body = document.getElementById('consultations-report-body');
        const prof = this.getCurrentProfile();
        if (body && typeof AppPrintPreview !== 'undefined') {
            AppPrintPreview.open({
                title: 'Журнал учёта консультаций',
                fileName: `Журнал_консультаций_${prof?.name || 'психолог'}`,
                html: `<h2 style="text-align:center;">Журнал учёта консультативной и коррекционно-развивающей работы</h2><p>Специалист: <b>${prof?.name || ''}</b></p>` + body.innerHTML,
                orientation: 'portrait'
            });
        }
    },
    
    createProfile() { this.openAddProfileModal(); },
    createClass() { this.openAddClassModal(); },
    backToProfiles() { this.logoutProfile(); },
    openAddProfileModal() {
        const name = prompt("Введите ФИО педагога-психолога:");
        if (!name || !name.trim()) return;
        const role = prompt("Должность:", "Педагог-психолог") || "Педагог-психолог";

        const newProf = {
            id: 'prof_' + Date.now(),
            name: name.trim(),
            role: role.trim(),
            pinnedClassIds: [],
            tasks: [],
            consultations: []
        };
        this.data.profiles.push(newProf);
        this.triggerDataChange();
        this.renderProfiles();
    },

    createClass() { this.openAddClassModal(); },
    openAddClassModal() {
        const prof = this.getCurrentProfile();
        if (!prof) return;
        const name = prompt("Введите название класса (например: 5А или 1Б):");
        if (!name || !name.trim()) return;

        const cleanName = name.trim();
        const shared = this.getSharedClasses();
        let existing = shared.find(c => c.name.toLowerCase() === cleanName.toLowerCase());
        if (!existing) {
            existing = {
                id: 'cls_' + Date.now(),
                name: cleanName,
                students: [],
                selectedMethods: [],
                assignedMethods: [],
                methodResults: {}
            };
            shared.push(existing);
        }
        if (!Array.isArray(prof.pinnedClassIds)) prof.pinnedClassIds = [];
        if (!prof.pinnedClassIds.includes(existing.id)) {
            prof.pinnedClassIds.push(existing.id);
        }
        this.triggerDataChange();
        this.renderDashboard();
    },

    handleGlobalSearch(query) {
        const resBox = document.getElementById('global-search-results');
        if (!resBox) return;

        const q = (query || '').trim().toLowerCase();
        if (q.length < 2) {
            resBox.style.display = 'none';
            resBox.innerHTML = '';
            return;
        }

        const matches = [];
        this.getSharedClasses().forEach(cls => {
            (cls.students || []).forEach(st => {
                if (st.fio.toLowerCase().includes(q)) {
                    matches.push({ clsId: cls.id, clsName: cls.name, st });
                }
            });
        });

        resBox.style.display = 'block';
        if (matches.length === 0) {
            resBox.innerHTML = `<div style="padding:10px; color:var(--muted);">Ученик не найден.</div>`;
            return;
        }

        resBox.innerHTML = matches.slice(0, 25).map(m => {
            const flags = [];
            if (m.st.excludedFromDiag) flags.push('не уч.');
            if (m.st.frontDeskOnly) flags.push('👓 1-2 парта');
            return `
            <div style="padding:8px 12px; border-bottom:1px solid var(--border); cursor:pointer; display:flex; justify-content:space-between; align-items:center;"
                 onclick="AppCore.jumpToStudent('${m.clsId}', '${m.st.id}')">
                <span><b>${m.st.fio}</b> <span class="badge">${m.clsName}</span> ${flags.length ? `<span style="font-size:11px; color:var(--muted);">(${flags.join(', ')})</span>` : ''}</span>
                <span style="font-size:12px; color:var(--primary);">Открыть карточку ➔</span>
            </div>`;
        }).join('');
    },

    jumpToStudent(clsId, stId) {
        const resBox = document.getElementById('global-search-results');
        if (resBox) resBox.style.display = 'none';
        AppClasses.openClass(clsId);
        AppClasses.switchSubTab('students');
        setTimeout(() => AppClasses.openStudentCard(stId), 50);
    },

    formatStudentName(fio) {
        if (!fio) return '';
        if (this.data.settings.nameFormat === 'initials') {
            const parts = fio.trim().split(/\s+/);
            if (parts.length >= 2) {
                return `${parts.at(0)} ${parts.at(1).charAt(0)}.` + (parts.at(2) ? `${parts.at(2).charAt(0)}.` : '');
            }
        }
        return fio;
    },

    openSettingsModal() {
        const s = this.data.settings;
        const themeSel = document.getElementById('set-theme');
        const fontSel = document.getElementById('set-fontsize');
        const nameSel = document.getElementById('set-nameformat');
        const autoSel = document.getElementById('set-autosave');

        if (themeSel) themeSel.value = s.theme;
        if (fontSel) fontSel.value = s.fontSize;
        if (nameSel) nameSel.value = s.nameFormat;
        if (autoSel) autoSel.value = s.autosaveMode;

        const modal = document.getElementById('modal-settings');
        if (modal) modal.classList.add('open');
    },

    closeSettingsModal() {
        const modal = document.getElementById('modal-settings');
        if (modal) modal.classList.remove('open');
    },

    saveSettings() {
        const themeSel = document.getElementById('set-theme');
        const fontSel = document.getElementById('set-fontsize');
        const nameSel = document.getElementById('set-nameformat');
        const autoSel = document.getElementById('set-autosave');

        if (themeSel) this.data.settings.theme = themeSel.value;
        if (fontSel) this.data.settings.fontSize = fontSel.value;
        if (nameSel) this.data.settings.nameFormat = nameSel.value;
        if (autoSel) this.data.settings.autosaveMode = autoSel.value;

        this.applySettings();
        this.triggerDataChange();
        AppStorage.setupAutosave(this.data.settings.autosaveMode);
        this.closeSettingsModal();
        if (this.currentProfileId) this.renderDashboard();
    },

    applySettings() {
        const s = this.data.settings;
        document.body.setAttribute('data-theme', s.theme || 'light');
        document.documentElement.style.setProperty('--font-size', s.fontSize || '15px');
    }
};

window.addEventListener('DOMContentLoaded', () => {
    AppCore.init();
});
