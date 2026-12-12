const AppStorage = {
    dirHandle: null,
    fileName: 'sociograf_data.json',
    dbName: 'SociografFS_DB',
    yaApiBase: atob('aHR0cHM6Ly9jbG91ZC1hcGku') + 'yandex.net/v1/disk/resources',
    yaBaseFolder: 'disk:/Социограф/',
    ghApiBase: atob('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9naXN0cw=='),
    autosaveTimer: null,
    cloudSyncTimer: null,
    snapshotTimer: null,
    presenceTimer: null,

    isOfflineMode() {
        return Boolean(window.SOCIOGRAF_OFFLINE_ONLY);
    },

    getGhToken() {
        return this.isOfflineMode() ? '' : (localStorage.getItem('sociograf_gh_token') || '');
    },

    setGhToken(t) {
        if (this.isOfflineMode()) return;
        const clean = (t || '').trim();
        if (clean) localStorage.setItem('sociograf_gh_token', clean);
        else localStorage.removeItem('sociograf_gh_token');
    },

    getGhGistId() {
        return this.isOfflineMode() ? '' : (localStorage.getItem('sociograf_gh_gist_id') || '');
    },

    setGhGistId(id) {
        if (this.isOfflineMode()) return;
        const clean = (id || '').trim();
        if (clean) localStorage.setItem('sociograf_gh_gist_id', clean);
        else localStorage.removeItem('sociograf_gh_gist_id');
    },

    getYaToken() {
        return this.isOfflineMode() ? '' : (localStorage.getItem('sociograf_ya_token') || '');
    },

    setYaToken(token) {
        if (this.isOfflineMode()) return;
        const clean = (token || '').trim();
        if (clean) localStorage.setItem('sociograf_ya_token', clean);
        else localStorage.removeItem('sociograf_ya_token');
    },

    updateSaveBadge(text, colorVar) {
        const targets = [
            ...document.querySelectorAll('.global-save-badge'),
            document.getElementById('save-status-badge'),
            document.getElementById('autosave-indicator')
        ].filter(Boolean);

        targets.forEach(badge => {
            badge.textContent = text;
            if (colorVar) badge.style.color = colorVar;
        });
    },
    async connectGitHubCloud() {
        if (this.isOfflineMode()) return;
        const curToken = this.getGhToken();
        const enteredToken = prompt(
            "ШАГ 1. Вставьте токен GitHub с правом 'gist' (начинается с ghp_...):",
            curToken
        );
        if (enteredToken === null) return;
        const cleanToken = enteredToken.trim();
        if (!cleanToken) {
            this.setGhToken('');
            this.setGhGistId('');
            this.updateCloudUI(false);
            return;
        }
        this.setGhToken(cleanToken);

        const curGist = this.getGhGistId();
        const enteredGist = prompt(
            "ШАГ 2. Если подключаетесь к уже созданной базе школы — вставьте ID Gist.\n" +
            "Если создаёте новую базу впервые — просто оставьте пустым и нажмите ОК:",
            curGist
        );
        if (enteredGist !== null && enteredGist.trim()) {
            this.setGhGistId(enteredGist.trim());
        }

        await this.syncAllFromCloud(true);
    },

    async connectYandexDisk() {
        if (this.isOfflineMode()) return;
        const current = this.getYaToken();
        const entered = prompt(
            "Подключение зеркала резервных копий на Яндекс.Диске:\n" +
            "Вставьте OAuth-токен Яндекса (начинается с y0_...):",
            current
        );
        if (entered === null) return;
        const clean = entered.trim();
        this.setYaToken(clean);
        if (clean) {
            await this.mirrorToYandex(AppCore.getCurrentProfile());
            alert("Зеркало резервных копий на Яндекс.Диске подключено!");
        }
        this.updateCloudUI(Boolean(this.getGhToken() || this.getYaToken()));
    },

    getSchoolMetaPayload() {
        return {
            riskManual: Array.isArray(AppCore.data.riskManual) ? AppCore.data.riskManual : [],
            riskExcludedAuto: Array.isArray(AppCore.data.riskExcludedAuto) ? AppCore.data.riskExcludedAuto : [],
            lastPromotedYear: AppCore.data.lastPromotedYear || '',
            updatedAt: Date.now()
        };
    },

    applySchoolMetaPayload(meta) {
        if (!meta || typeof meta !== 'object') return;
        if (Array.isArray(meta.riskManual)) {
            const setM = new Set([...(AppCore.data.riskManual || []), ...meta.riskManual]);
            AppCore.data.riskManual = Array.from(setM);
        }
        if (Array.isArray(meta.riskExcludedAuto)) {
            const setE = new Set([...(AppCore.data.riskExcludedAuto || []), ...meta.riskExcludedAuto]);
            AppCore.data.riskExcludedAuto = Array.from(setE);
        }
        if (meta.lastPromotedYear && (!AppCore.data.lastPromotedYear || meta.lastPromotedYear > AppCore.data.lastPromotedYear)) {
            AppCore.data.lastPromotedYear = meta.lastPromotedYear;
        }
    },

    mergeClassesArrays(localArr, remoteArr) {
        const map = new Map();
        (remoteArr || []).forEach(rc => map.set(rc.id, JSON.parse(JSON.stringify(rc))));

        (localArr || []).forEach(lc => {
            if (!map.has(lc.id)) {
                map.set(lc.id, JSON.parse(JSON.stringify(lc)));
                return;
            }
            const rc = map.get(lc.id);
            const stMap = new Map();
            (rc.students || []).forEach(s => stMap.set(s.id, s));
            (lc.students || []).forEach(ls => {
                if (!stMap.has(ls.id)) stMap.set(ls.id, ls);
                else {
                    const rs = stMap.get(ls.id);
                    const locTs = Number(ls.updatedAt) || 0;
                    const remTs = Number(rs.updatedAt) || 0;
                    if (locTs >= remTs) {
                        if (ls.fio) rs.fio = ls.fio;
                        if (ls.gender !== undefined) rs.gender = ls.gender;
                        if (ls.note !== undefined) rs.note = ls.note;
                        if (ls.status !== undefined) rs.status = ls.status;
                        if (ls.diagStatus !== undefined) rs.diagStatus = ls.diagStatus;
                        if (locTs > 0) rs.updatedAt = locTs;
                    } else if (ls.diagStatus && !rs.diagStatus) {
                        rs.diagStatus = ls.diagStatus;
                    }
                    if (Array.isArray(ls.history) && ls.history.length > (rs.history || []).length) {
                        rs.history = ls.history;
                    }
                    if (Array.isArray(ls.archiveResults) && ls.archiveResults.length > (rs.archiveResults || []).length) {
                        rs.archiveResults = ls.archiveResults;
                    }
                }
            });
            rc.students = Array.from(stMap.values());

            const mSet = new Set([...(rc.selectedMethods || []), ...(lc.selectedMethods || [])]);
            rc.selectedMethods = Array.from(mSet);
            rc.assignedMethods = [...rc.selectedMethods];

            if (!rc.methodResults) rc.methodResults = {};
            Object.keys(lc.methodResults || {}).forEach(mId => {
                if (!rc.methodResults[mId]) rc.methodResults[mId] = {};
                Object.assign(rc.methodResults[mId], lc.methodResults[mId]);
            });

            if (lc.sociometry) {
                if (!rc.sociometry) {
                    rc.sociometry = JSON.parse(JSON.stringify(lc.sociometry));
                } else {
                    if (Array.isArray(lc.sociometry.questions) && lc.sociometry.questions.length > 0) {
                        rc.sociometry.questions = JSON.parse(JSON.stringify(lc.sociometry.questions));
                    }
                    if (lc.sociometry.thresholds) {
                        rc.sociometry.thresholds = { ...(rc.sociometry.thresholds || {}), ...lc.sociometry.thresholds };
                    }
                    if (lc.sociometry.printLinesCount) {
                        rc.sociometry.printLinesCount = lc.sociometry.printLinesCount;
                    }
                    if (lc.sociometry.choices) {
                        if (!rc.sociometry.choices) rc.sociometry.choices = {};
                        Object.assign(rc.sociometry.choices, lc.sociometry.choices);
                    }
                    if (lc.sociometry.manualCounts) {
                        if (!rc.sociometry.manualCounts) rc.sociometry.manualCounts = {};
                        Object.assign(rc.sociometry.manualCounts, lc.sociometry.manualCounts);
                    }
                }
            }
        });

        return Array.from(map.values());
    },

    async findOrCreateGist(token) {
        let gistId = this.getGhGistId();
        const headers = {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json'
        };

        if (gistId) {
            const check = await fetch(`${this.ghApiBase}/${gistId}`, { headers });
            if (check.ok) return await check.json();
        }

        const listRes = await fetch(`${this.ghApiBase}?per_page=50`, { headers });
        if (!listRes.ok) throw new Error('Неверный токен GitHub или нет права gist');
        const list = await listRes.json();
        const existing = list.find(g => g.description === 'Sociograf_School_Cloud_DB' && g.files && g.files['shared_classes.json']);
        if (existing) {
            this.setGhGistId(existing.id);
            const fullRes = await fetch(`${this.ghApiBase}/${existing.id}`, { headers });
            if (fullRes.ok) return await fullRes.json();
        }

        const createRes = await fetch(this.ghApiBase, {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                description: 'Sociograf_School_Cloud_DB',
                public: false,
                files: {
                    'shared_classes.json': { content: JSON.stringify(AppCore.getSharedClasses(), null, 2) },
                    'school_meta.json': { content: JSON.stringify(this.getSchoolMetaPayload(), null, 2) }
                }
            })
        });
        if (!createRes.ok) throw new Error('Не удалось создать закрытую базу Gist');
        const created = await createRes.json();
        this.setGhGistId(created.id);
        return created;
    },

    async pullFromYandex() {
        const token = this.getYaToken();
        if (!token || this.isOfflineMode()) return false;
        try {
            const dlRes = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(this.yaBaseFolder + 'shared_classes.json')}`, {
                headers: { Authorization: `OAuth ${token}` }
            });
            if (!dlRes.ok) return false;
            const { href } = await dlRes.json();
            const fileRes = await fetch(href);
            if (!fileRes.ok) return false;
            const remClasses = await fileRes.json();
            if (Array.isArray(remClasses)) {
                AppCore.data.sharedClasses = this.mergeClassesArrays(AppCore.getSharedClasses(), remClasses);
            }
            const metaRes = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(this.yaBaseFolder + 'school_meta.json')}`, {
                headers: { Authorization: `OAuth ${token}` }
            });
            if (metaRes.ok) {
                const mLink = await metaRes.json();
                const mFile = await fetch(mLink.href);
                if (mFile.ok) this.applySchoolMetaPayload(await mFile.json());
            }
            return true;
        } catch (e) {}
        return false;
    },

    async deleteProfileFromYandex(profileId) {
        const token = this.getYaToken();
        if (!token || !profileId || this.isOfflineMode()) return;
        try {
            const fullPath = `${this.yaBaseFolder}profile_${profileId}.json`;
            await fetch(`${this.yaApiBase}?path=${encodeURIComponent(fullPath)}&permanently=true`, {
                method: 'DELETE',
                headers: { Authorization: `OAuth ${token}` }
            });
        } catch (e) {}
    },


    async syncAllFromCloud(showAlert = false) {
        if (this.isOfflineMode()) return;
        const ghToken = this.getGhToken();
        const yaToken = this.getYaToken();
        if (!ghToken && !yaToken) {
            this.updateCloudUI(false);
            return;
        }

        let ghOk = false;
        let yaOk = false;
        let gistId = this.getGhGistId();

        this.updateSaveBadge('⏳ Синхронизация с облаком...', 'var(--primary)');

        if (ghToken) {
            try {
                const gist = await this.findOrCreateGist(ghToken);
                gistId = gist.id;
                const files = gist.files || {};

                if (files['shared_classes.json'] && files['shared_classes.json'].content) {
                    const remoteClasses = JSON.parse(files['shared_classes.json'].content);
                    if (Array.isArray(remoteClasses)) {
                        AppCore.data.sharedClasses = this.mergeClassesArrays(AppCore.getSharedClasses(), remoteClasses);
                    }
                }
                if (files['school_meta.json'] && files['school_meta.json'].content) {
                    this.applySchoolMetaPayload(JSON.parse(files['school_meta.json'].content));
                }

                Object.keys(files).forEach(fname => {
                    if (fname.startsWith('profile_') && fname.endsWith('.json') && files[fname].content) {
                        try {
                            const remProf = JSON.parse(files[fname].content);
                            if (remProf && remProf.id) {
                                const idx = AppCore.data.profiles.findIndex(p => p.id === remProf.id);
                                if (idx === -1) AppCore.data.profiles.push(remProf);
                                else if ((remProf.updatedAt || 0) >= (AppCore.data.profiles[idx].updatedAt || 0)) {
                                    AppCore.data.profiles[idx] = remProf;
                                }
                            }
                        } catch (e) {}
                    }
                });
                ghOk = true;
            } catch (err) {
                console.warn('GitHub GET недоступен, проверяем Яндекс.Диск:', err);
            }
        }

        if (yaToken) {
            yaOk = await this.pullFromYandex();
        }

        AppCore.migrateSharedClasses();
        AppCore.applySettings();
        AppCore.saveLocal();
        AppCore.renderProfiles();
        if (AppCore.currentProfileId) AppCore.renderDashboard();

        const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const sources = [];
        if (ghOk) sources.push('☁️ GitHub');
        if (yaOk) sources.push('🟡 Яндекс');
        if (this.dirHandle) sources.push('📁 ПК');

        if (sources.length > 0) {
            this.updateSaveBadge(`${sources.join(' + ')} (${now})`, 'var(--success)');
            this.updateCloudUI(true);
            if (ghOk) this.startPresenceLoop();
            if (showAlert) {
                alert(`Синхронизация выполнена (${sources.join(' + ')})!${gistId ? `\nID базы школы (Gist ID): ${gistId}` : ''}`);
            }
        } else {
            this.updateSaveBadge('⚠️ Облако недоступно (работа локально)', 'var(--warning)');
            this.updateCloudUI(false);
        }
    },

    queueSmartSync(targetProfile = null) {
        if (this.isOfflineMode()) return;
        if (!this.getGhToken() && !this.getYaToken()) return;
        if (this.cloudSyncTimer) clearTimeout(this.cloudSyncTimer);
        this.cloudSyncTimer = setTimeout(() => {
            this.syncSmartToCloud(targetProfile);
        }, 1500);
    },

    async syncSmartToCloud(targetProfile = null) {
        if (this.isOfflineMode()) return;
        const ghToken = this.getGhToken();
        const yaToken = this.getYaToken();
        const prof = targetProfile || AppCore.getCurrentProfile();
        let ghSaved = false;
        let yaSaved = false;

        if (ghToken) {
            try {
                const gist = await this.findOrCreateGist(ghToken);
                const files = gist.files || {};

                if (files['shared_classes.json'] && files['shared_classes.json'].content) {
                    const remClasses = JSON.parse(files['shared_classes.json'].content);
                    if (Array.isArray(remClasses)) {
                        AppCore.data.sharedClasses = this.mergeClassesArrays(AppCore.getSharedClasses(), remClasses);
                    }
                }
                if (files['school_meta.json'] && files['school_meta.json'].content) {
                    this.applySchoolMetaPayload(JSON.parse(files['school_meta.json'].content));
                }

                const patchFiles = {
                    'shared_classes.json': { content: JSON.stringify(AppCore.getSharedClasses(), null, 2) },
                    'school_meta.json': { content: JSON.stringify(this.getSchoolMetaPayload(), null, 2) }
                };

                if (prof) {
                    prof.updatedAt = Date.now();
                    const profCopy = JSON.parse(JSON.stringify(prof));
                    delete profCopy.classes;
                    patchFiles[`profile_${prof.id}.json`] = {
                        content: JSON.stringify(profCopy, null, 2)
                    };
                }

                const res = await fetch(`${this.ghApiBase}/${gist.id}`, {
                    method: 'PATCH',
                    headers: {
                        Authorization: `Bearer ${ghToken}`,
                        Accept: 'application/vnd.github+json',
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ files: patchFiles })
                });

                if (res.ok) ghSaved = true;
            } catch (err) {
                console.warn('Запись в GitHub заблокирована сетью/прокси, сохраняем в Яндекс.Диск:', err);
            }
        }

        if (yaToken) {
            yaSaved = await this.mirrorToYandex(prof);
        }

        const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const targets = [];
        if (ghSaved) targets.push('☁️ GitHub');
        if (yaSaved) targets.push('🟡 Яндекс');
        if (this.dirHandle) targets.push('📁 ПК');

        if (targets.length > 0) {
            this.updateSaveBadge(`${targets.join(' + ')} (${now})`, 'var(--success)');
        } else if (ghToken || yaToken) {
            this.updateSaveBadge('⚠️ Облако недоступно (сохранено в браузере)', 'var(--warning)');
        }
    },

    async mirrorToYandex(targetProfile = null) {
        const token = this.getYaToken();
        if (!token || this.isOfflineMode()) return false;
        try {
            await fetch(`${this.yaApiBase}?path=${encodeURIComponent('disk:/Социограф')}`, {
                method: 'PUT',
                headers: { Authorization: `OAuth ${token}` }
            }).catch(() => {});

            await this.pullFromYandex();

            const uploadOne = async (filename, objData) => {
                const fullPath = `${this.yaBaseFolder}${filename}`;
                const up = await fetch(`${this.yaApiBase}/upload?path=${encodeURIComponent(fullPath)}&overwrite=true`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (!up.ok) return false;
                const { href } = await up.json();
                const putRes = await fetch(href, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(objData, null, 2)
                });
                return putRes.ok;
            };

            const okClasses = await uploadOne('shared_classes.json', AppCore.getSharedClasses());
            await uploadOne('school_meta.json', this.getSchoolMetaPayload());
            const prof = targetProfile || AppCore.getCurrentProfile();
            if (prof) {
                const profCopy = JSON.parse(JSON.stringify(prof));
                delete profCopy.classes;
                await uploadOne(`profile_${prof.id}.json`, profCopy);
            }
            return okClasses;
        } catch (err) {
            return false;
        }
    },

    startPresenceLoop() {
        if (this.isOfflineMode() || !this.getGhToken()) return;
        if (this.presenceTimer) clearInterval(this.presenceTimer);
        this.updatePresence();
        this.presenceTimer = setInterval(() => this.updatePresence(), 45000);
    },

    async updatePresence() {
        const ghToken = this.getGhToken();
        const prof = AppCore.getCurrentProfile();
        const badge = document.getElementById('online-colleagues-badge') || document.getElementById('online-peers-badge');
        if (!ghToken || !badge) return;

        try {
            const gist = await this.findOrCreateGist(ghToken);
            const files = gist.files || {};
            let presMap = {};
            if (files['presence.json'] && files['presence.json'].content) {
                try { presMap = JSON.parse(files['presence.json'].content) || {}; } catch (e) {}
            }
            if (prof) {
                presMap[prof.id] = { name: prof.name, ts: Date.now() };
                await fetch(`${this.ghApiBase}/${gist.id}`, {
                    method: 'PATCH',
                    headers: {
                        Authorization: `Bearer ${ghToken}`,
                        Accept: 'application/vnd.github+json',
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        files: { 'presence.json': { content: JSON.stringify(presMap) } }
                    })
                }).catch(() => {});
            }
            const now = Date.now();
            const activeNames = Object.values(presMap)
                .filter(p => p && p.name && (now - (p.ts || 0) < 120000))
                .map(p => p.name.split(' ').slice(0, 2).join(' '));

            if (activeNames.length > 0) {
                badge.style.display = 'inline-block';
                badge.textContent = `🟢 В сети: ${activeNames.join(', ')}`;
            } else {
                badge.style.display = 'none';
            }
        } catch (err) {}
    },

    startHourlySnapshotLoop() {
        if (this.snapshotTimer) clearInterval(this.snapshotTimer);
        setTimeout(() => this.createHourlySnapshot(false), 15000);
        this.snapshotTimer = setInterval(() => this.createHourlySnapshot(false), 60 * 60 * 1000);
    },

    async createHourlySnapshot(force = false) {
        try {
            const now = Date.now();
            const lastSnap = Number(localStorage.getItem('sociograf_last_snap_ts') || '0');
            if (!force && now - lastSnap < 55 * 60 * 1000) return;

            const db = await this.openSnapshotsDB();
            if (!db) return;

            const d = new Date(now);
            const label = d.toLocaleDateString('ru-RU') + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            const record = {
                id: 'snap_' + now,
                timestamp: now,
                label: label,
                classesCount: AppCore.getSharedClasses().length,
                data: JSON.parse(JSON.stringify(AppCore.data))
            };

            await new Promise((resolve) => {
                const tx = db.transaction('snapshots', 'readwrite');
                tx.objectStore('snapshots').put(record);
                tx.oncomplete = () => resolve();
                tx.onerror = () => resolve();
            });

            localStorage.setItem('sociograf_last_snap_ts', String(now));

            const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
            const allSnaps = await this.getAllSnapshots();
            const oldOnes = allSnaps.filter(s => now - s.timestamp > sevenDaysMs);
            if (oldOnes.length > 0) {
                const txDel = db.transaction('snapshots', 'readwrite');
                const stDel = txDel.objectStore('snapshots');
                oldOnes.forEach(o => stDel.delete(o.id));
            }
        } catch (err) {}
    },

    openSnapshotsDB() {
        return new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 2);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
                if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        });
    },

    async getAllSnapshots() {
        const db = await this.openSnapshotsDB();
        if (!db) return [];
        return new Promise((resolve) => {
            const tx = db.transaction('snapshots', 'readonly');
            const req = tx.objectStore('snapshots').getAll();
            req.onsuccess = () => {
                const arr = req.result || [];
                arr.sort((a, b) => b.timestamp - a.timestamp);
                resolve(arr);
            };
            req.onerror = () => resolve([]);
        });
    },

    async openSnapshotsModal() {
        await this.createHourlySnapshot(true);
        const list = await this.getAllSnapshots();
        document.querySelectorAll('#modal-snapshots').forEach(el => el.remove());

        const modal = document.createElement('div');
        modal.id = 'modal-snapshots';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        modal.innerHTML = `
            <div class="modal-content" style="width:620px; max-width:95vw; max-height:85vh; overflow-y:auto; padding:18px;">
                <div class="modal-header" style="margin-bottom:12px;">
                    <h3>⏪ Почасовые резервные копии (за последние 7 дней)</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-snapshots').remove()">✖</button>
                </div>
                <p style="font-size:13px; color:var(--muted); margin-top:0;">
                    Система автоматически сохраняет снимок базы каждый час (до 168 точек за 7 дней). Вы можете откатиться на любой час:
                </p>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${list.length === 0 ? '<div style="color:var(--muted);">Резервных снимков пока нет.</div>' : list.map(s => `
                        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border:1px solid var(--border); border-radius:6px; background:var(--bg); font-size:13px;">
                            <div>
                                <b>🕒 ${s.label}</b> &nbsp;
                                <span class="badge">Классов в базе: ${s.classesCount || 0}</span>
                            </div>
                            <button class="btn btn-outline" style="padding:4px 10px; font-size:12px;" onclick="AppStorage.restoreSnapshot('${s.id}')">↩️ Откатиться сюда</button>
                        </div>
                    `).join('')}
                </div>
            </div>`;
        document.body.appendChild(modal);
    },

    async restoreSnapshot(snapId) {
        const list = await this.getAllSnapshots();
        const found = list.find(x => x.id === snapId);
        if (!found || !found.data) return;
        if (!confirm(`Восстановить базу на момент ${found.label}?\nТекущее состояние будет заменено выбранной резервной копией.`)) return;

        AppCore.data = JSON.parse(JSON.stringify(found.data));
        AppCore.migrateSharedClasses();
        AppCore.applySettings();
        AppCore.saveLocal();
        AppCore.renderProfiles();
        if (AppCore.currentProfileId) AppCore.renderDashboard();
        if (!this.isOfflineMode() && (this.getGhToken() || this.getYaToken())) {
            await this.syncSmartToCloud(AppCore.getCurrentProfile());
        }
        if (this.dirHandle) await this.saveToFolder();
        document.getElementById('modal-snapshots')?.remove();
        alert(`База успешно восстановлена на ${found.label}!`);
    },

    updateCloudUI(connected) {
        const box = document.getElementById('folder-status-box');
        if (!box) return;

        if (this.isOfflineMode()) {
            box.innerHTML = `
                <div style="font-size:12px; color:var(--muted); margin-bottom:6px;">💻 Локальный офлайн-режим (без интернета и облака)</div>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-primary" onclick="AppStorage.selectWorkFolder()">📁 Выбрать папку на ПК</button>
                    <button class="btn btn-outline" onclick="AppStorage.importJsonFile()">📥 Импорт файла (.json)</button>
                </div>`;
            return;
        }

        const hasGh = Boolean(this.getGhToken());
        const hasYa = Boolean(this.getYaToken());
        const gistId = this.getGhGistId();

        if (connected && (hasGh || hasYa)) {
            box.style.borderColor = 'var(--success)';
            const titleParts = [];
            if (hasGh) titleParts.push('☁️ Облако GitHub Gist');
            if (hasYa) titleParts.push('🟡 Зеркало Яндекс.Диск');
            box.innerHTML = `
                <div style="color:var(--success); font-weight:600; margin-bottom:4px;">${titleParts.join(' + ')} подключено</div>
                ${gistId ? `<div style="font-size:11.5px; color:var(--muted); margin-bottom:8px;">ID базы школы (Gist ID): <code style="user-select:all;">${gistId}</code></div>` : ''}
                <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppStorage.syncAllFromCloud(true)">🔄 Обновить из облака</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppStorage.connectGitHubCloud()">🔑 Настроить GitHub</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppStorage.connectYandexDisk()">🟡 ${hasYa ? 'Яндекс.Диск (ОК)' : '+ Зеркало Яндекс'}</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppStorage.selectWorkFolder()">📁 ${this.dirHandle ? 'Папка: ' + this.dirHandle.name : '+ Папка на ПК'}</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 9px;" onclick="AppStorage.importJsonFile()">📥 Импорт (.json)</button>
                </div>`;
        } else {
            box.innerHTML = `
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-primary" onclick="AppStorage.connectGitHubCloud()">☁️ Подключить облако GitHub</button>
                    <button class="btn btn-outline" onclick="AppStorage.connectYandexDisk()">🟡 ${hasYa ? 'Яндекс.Диск (ОК)' : '+ Зеркало Яндекс.Диск'}</button>
                    <button class="btn btn-outline" onclick="AppStorage.selectWorkFolder()">📁 Выбрать папку на ПК</button>
                    <button class="btn btn-outline" onclick="AppStorage.importJsonFile()">📥 Восстановить из (.json)</button>
                </div>`;
        }
    },

    setupAutosave(mode) {
        if (this.autosaveTimer) clearInterval(this.autosaveTimer);
        const mins = Number(mode);
        if (!isNaN(mins) && mins > 0) {
            this.autosaveTimer = setInterval(async () => {
                const prof = AppCore.getCurrentProfile();
                if (!this.isOfflineMode() && (this.getGhToken() || this.getYaToken())) {
                    await this.syncSmartToCloud(prof);
                }
                if (this.dirHandle) {
                    await this.saveToFolder();
                }
            }, mins * 60 * 1000);
        }
    },

    saveHandleToDB(handle) {
        return new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 2);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
                if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
            };
            req.onsuccess = () => {
                const tx = req.result.transaction('handles', 'readwrite');
                tx.objectStore('handles').put(handle, 'workDir');
                tx.oncomplete = () => resolve();
            };
            req.onerror = () => resolve();
        });
    },

    loadHandleFromDB() {
        return new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 2);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
                if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
            };
            req.onsuccess = () => {
                const tx = req.result.transaction('handles', 'readonly');
                const getReq = tx.objectStore('handles').get('workDir');
                getReq.onsuccess = () => resolve(getReq.result || null);
                getReq.onerror = () => resolve(null);
            };
            req.onerror = () => resolve(null);
        });
    },
    async checkSavedFolder() {
        if ('showDirectoryPicker' in window) {
            const saved = await this.loadHandleFromDB();
            if (saved) {
                const perm = await saved.queryPermission({ mode: 'readwrite' });
                if (perm === 'granted') {
                    this.dirHandle = saved;
                    await this.loadFromFolder();
                }
            }
        }

        if (!this.isOfflineMode() && (this.getGhToken() || this.getYaToken())) {
            await this.syncAllFromCloud(false);
            return;
        }

        this.updateCloudUI(false);

        if ('showDirectoryPicker' in window) {
            const saved = await this.loadHandleFromDB();
            const box = document.getElementById('folder-status-box');
            if (saved && !this.dirHandle && box) {
                box.innerHTML += `
                    <div style="margin-top:8px; font-size:12.5px;">
                        Найдена локальная папка ПК: <b>${saved.name}</b> &nbsp;
                        <button class="btn btn-success" style="padding:3px 8px; font-size:12px;" onclick="AppStorage.reconnectSavedFolder()">🔄 Подключить папку</button>
                    </div>`;
            }
        }
    },

    async reconnectSavedFolder() {
        const saved = await this.loadHandleFromDB();
        if (!saved) return this.selectWorkFolder();
        try {
            const perm = await saved.requestPermission({ mode: 'readwrite' });
            if (perm === 'granted') {
                this.dirHandle = saved;
                await this.loadFromFolder();
                this.updateCloudUI(Boolean((this.getGhToken() || this.getYaToken()) && !this.isOfflineMode()));
            }
        } catch (err) {
            alert("Не удалось восстановить доступ к папке.");
        }
    },

    async selectWorkFolder() {
        if (!('showDirectoryPicker' in window)) {
            alert("Ваш браузер не поддерживает прямой доступ к папкам. Используйте сохранение в файл (.json).");
            return;
        }
        try {
            this.dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
            await this.saveHandleToDB(this.dirHandle);
            await this.loadFromFolder();
            this.updateCloudUI(Boolean((this.getGhToken() || this.getYaToken()) && !this.isOfflineMode()));
        } catch (err) {}
    },

    async loadFromFolder() {
        if (!this.dirHandle) return;
        try {
            const fileHandle = await this.dirHandle.getFileHandle(this.fileName, { create: true });
            const file = await fileHandle.getFile();
            const text = await file.text();
            if (text && text.trim()) {
                const parsed = JSON.parse(text);
                if (parsed && Array.isArray(parsed.profiles)) {
                    AppCore.data = parsed;
                    AppCore.migrateSharedClasses();
                    AppCore.applySettings();
                    AppCore.saveLocal();
                    AppCore.renderProfiles();
                    if (AppCore.currentProfileId) AppCore.renderDashboard();
                }
            } else {
                await this.saveToFolder();
            }
            const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            this.updateSaveBadge(`📁 Из папки ПК (${now})`, 'var(--success)');
        } catch (err) {}
    },

    async saveToFolder() {
        if (!this.dirHandle) return;
        try {
            const fileHandle = await this.dirHandle.getFileHandle(this.fileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(JSON.stringify(AppCore.data, null, 2));
            await writable.close();
            const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            this.updateSaveBadge(`📁 В папку ПК (${now})`, 'var(--success)');
        } catch (err) {}
    },

    async manualSave() {
        AppCore.saveLocal();
        const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const prof = AppCore.getCurrentProfile();

        if (this.dirHandle) {
            await this.saveToFolder();
        }
        if (!this.isOfflineMode() && (this.getGhToken() || this.getYaToken())) {
            await this.syncSmartToCloud(prof);
        } else if (!this.dirHandle) {
            this.updateSaveBadge(`💻 В память браузера (${now})`, 'var(--muted)');
        }
    },

    async createBackup() {
        const blob = new Blob([JSON.stringify(AppCore.data, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sociograf_backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    importJsonFile() {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.json';
        inp.onchange = (e) => {
            const file = Array.from(e.target.files).pop();
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (ev) => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    if (parsed && Array.isArray(parsed.profiles)) {
                        await this.createHourlySnapshot(true);
                        AppCore.data = parsed;
                        AppCore.migrateSharedClasses();
                        AppCore.applySettings();
                        AppCore.saveLocal();
                        AppCore.renderProfiles();
                        if (this.dirHandle) await this.saveToFolder();
                        if (!this.isOfflineMode() && (this.getGhToken() || this.getYaToken())) {
                            for (const p of parsed.profiles) {
                                await this.syncSmartToCloud(p);
                            }
                        }
                        alert("База восстановлена! Профилей: " + parsed.profiles.length);
                    }
                } catch (err) {
                    alert("Ошибка чтения файла: " + err.message);
                }
            };
            reader.readAsText(file);
        };
        inp.click();
    },

    pendingArchiveItems: [],

    async importArchiveFolderAll() {
        if (!('showDirectoryPicker' in window)) {
            return alert("Выберите папку с Excel-таблицами прошлых лет (поддерживается в Chrome / Edge / Яндекс.Браузере).");
        }
        if (typeof XLSX === 'undefined') {
            return alert("Библиотека Excel (XLSX) не загружена.");
        }
        try {
            const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
            const sharedClasses = AppCore.getSharedClasses();
            const items = [];
            let filesCount = 0;

            for await (const entry of dirHandle.values()) {
                if (entry.kind !== 'file' || !/\.(xlsx|xls|csv)$/i.test(entry.name)) continue;
                const file = await entry.getFile();
                const buf = await file.arrayBuffer();
                const wb = XLSX.read(buf, { type: 'array' });
                filesCount++;

                wb.SheetNames.forEach(sheetName => {
                    const sheet = wb.Sheets[sheetName];
                    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
                    if (!rows || rows.length < 2) return;

                    const row0 = rows.at(0) || [];
                    const headerStr = row0.filter(Boolean).join(' ') || `${entry.name} ${sheetName}`;
                    const clsMatch = (`${sheetName} ${headerStr} ${entry.name}`).match(/(\d{1,2})\s*[«"']?\s*([А-ЯЁA-Z])\s*[»"']?/i);
                    const clsName = clsMatch ? `${clsMatch.at(1)}${clsMatch.at(2)}`.toUpperCase() : '';

                    const yearMatch = (`${entry.name} ${sheetName} ${headerStr}`).match(/(20\d{2})\s*[\/\-_]\s*(20\d{2})/);
                    const schoolYear = yearMatch ? `${yearMatch.at(1)}/${yearMatch.at(2)}` : '2024/2025';

                    const cls = clsName ? sharedClasses.find(c => c.name.replace(/\s+/g, '').toUpperCase() === clsName) : null;
                    const headers = (rows.at(1) || rows.at(0) || []).map(h => String(h || '').trim());

                    rows.forEach((r, rIdx) => {
                        if (rIdx === 0 || !Array.isArray(r) || r.length < 3) return;
                        const rawFio = String(r.at(1) ?? r.at(0) ?? '').trim();
                        if (rawFio.length < 4 || /^\d+$/.test(rawFio) || /фио|фамилия|итого|всего/i.test(rawFio)) return;

                        const fam = rawFio.toLowerCase().split(/\s+/).at(0);
                        let matchedCls = cls;
                        let matchedSt = cls ? (cls.students || []).find(s => s.fio.toLowerCase().startsWith(fam)) : null;

                        if (!matchedSt) {
                            for (const c of sharedClasses) {
                                const found = (c.students || []).find(s => s.fio.toLowerCase() === rawFio.toLowerCase());
                                if (found) { matchedCls = c; matchedSt = found; break; }
                            }
                        }

                        if (r.length >= 7 && !isNaN(Number(r.at(2))) && !isNaN(Number(r.at(6)))) {
                            items.push({
                                checked: Boolean(matchedSt),
                                fileName: `${entry.name} (${sheetName})`,
                                clsId: matchedCls ? matchedCls.id : '',
                                clsName: matchedCls ? matchedCls.name : (clsName || 'Не определён'),
                                studentId: matchedSt ? matchedSt.id : '',
                                fio: matchedSt ? matchedSt.fio : rawFio,
                                matched: Boolean(matchedSt),
                                year: schoolYear,
                                methodTitle: 'Социометрия',
                                resultText: `Уч:${r.at(2) || 0}, Дел:${r.at(3) || 0}, Маст:${r.at(4) || 0}, Общ:${r.at(5) || 0}, Отв:${r.at(6) || 0}`,
                                isRisk: Number(r.at(6) || 0) >= 3
                            });
                        } else {
                            for (let c = 2; c < r.length; c++) {
                                const valStr = String(r.at(c) || '').trim();
                                if (!valStr) continue;
                                const mTitle = headers.at(c) || sheetName || `Методика №${c - 1}`;
                                items.push({
                                    checked: Boolean(matchedSt),
                                    fileName: `${entry.name} (${sheetName})`,
                                    clsId: matchedCls ? matchedCls.id : '',
                                    clsName: matchedCls ? matchedCls.name : (clsName || 'Не определён'),
                                    studentId: matchedSt ? matchedSt.id : '',
                                    fio: matchedSt ? matchedSt.fio : rawFio,
                                    matched: Boolean(matchedSt),
                                    year: schoolYear,
                                    methodTitle: mTitle,
                                    resultText: valStr,
                                    isRisk: /риск|низк|высок.*тревож|отверг|дезадапт/i.test(valStr)
                                });
                            }
                        }
                    });
                });
            }

            if (items.length === 0) {
                return alert(`В выбранной папке (файлов: ${filesCount}) не найдено таблиц с результатами для импорта.`);
            }

            this.pendingArchiveItems = items;
            this.renderArchivePreviewModal(filesCount);
        } catch (err) {
            if (err.name !== 'AbortError') alert("Ошибка чтения папки архива: " + err.message);
        }
    },
    renderArchivePreviewModal(filesCount) {
        document.querySelectorAll('#modal-archive-preview').forEach(el => el.remove());
        const items = this.pendingArchiveItems || [];
        const matchedCount = items.filter(x => x.matched).length;
        const unmatchedCount = items.length - matchedCount;
        const selectedCount = items.filter(x => x.checked && x.matched).length;
        const uniqueMethods = [...new Set(items.map(x => x.methodTitle))];
        const firstYear = items.at(0)?.year || '2024/2025';

        const modal = document.createElement('div');
        modal.id = 'modal-archive-preview';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

        modal.innerHTML = `
            <div class="modal-content" style="width:1120px; max-width:97vw; max-height:92vh; display:flex; flex-direction:column; padding:18px;">
                <div class="modal-header" style="margin-bottom:10px;">
                    <h3>📚 Проверка и предпросмотр импорта в архив прошлых лет</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-archive-preview').remove()">✖</button>
                </div>
                <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:10px 12px; margin-bottom:10px; font-size:13px;">
                    <span>📄 Файлов: <b>${filesCount}</b></span>
                    <span class="badge" style="background:var(--success); color:#fff;">✅ Найдено в базе: ${matchedCount}</span>
                    ${unmatchedCount ? `<span class="badge" style="background:#f59e0b; color:#fff;">⚠️ Не найдено по ФИО: ${unmatchedCount}</span>` : ''}
                    <div style="margin-left:auto; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                        <label style="display:flex; align-items:center; gap:5px;"><b>Учебный год для всех:</b>
                            <input type="text" id="arch-bulk-year" value="${firstYear}" style="width:95px; padding:4px 7px; font-size:12.5px;">
                        </label>
                        <button class="btn btn-outline" style="padding:4px 10px; font-size:12px;" onclick="AppStorage.applyBulkArchiveYear()">Применить год</button>
                    </div>
                </div>
                ${uniqueMethods.length ? `<div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:8px 12px; margin-bottom:10px; font-size:12.5px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;"><b>Распознанные методики:</b>${uniqueMethods.map((mTitle, mIdx) => `<div style="display:inline-flex; gap:4px; align-items:center; background:var(--card); border:1px solid var(--border); border-radius:6px; padding:3px 6px;"><input type="text" id="arch-rename-m-${mIdx}" value="${mTitle.replace(/"/g, '&quot;')}" style="width:170px; font-size:12px; padding:3px 6px;"><button class="btn btn-outline" style="padding:2px 7px; font-size:11px;" onclick="AppStorage.renameBulkArchiveMethod(${mIdx}, '${mTitle.replace(/'/g, "\\'")}')">ОК</button></div>`).join('')}</div>` : ''}
                <div style="overflow-y:auto; flex:1; border:1px solid var(--border); border-radius:8px;">
                    <table class="data-table" style="margin-top:0; font-size:12.5px;">
                        <thead><tr><th style="width:34px; text-align:center;">✔</th><th style="width:15%;">Файл / Лист</th><th style="width:65px;">Класс</th><th style="width:20%;">ФИО ученика</th><th style="width:85px;">Год</th><th style="width:18%;">Методика</th><th>Распознанный результат</th><th style="width:55px; text-align:center;">Риск</th></tr></thead>
                        <tbody>${items.map((it, idx) => `<tr style="cursor:default; ${!it.matched ? 'background:rgba(245,158,11,0.09);' : ''}"><td align="center"><input type="checkbox" ${it.checked ? 'checked' : ''} ${!it.matched ? 'disabled' : ''} onchange="AppStorage.pendingArchiveItems[${idx}].checked = this.checked; AppStorage.updateArchiveSelectedBtn();"></td><td style="font-size:11.5px; color:var(--muted);">${it.fileName}</td><td><b>${it.clsName}</b></td><td><b>${it.fio}</b>${it.matched ? '<div style="font-size:10.5px; color:var(--success);">✅ В базе школы</div>' : '<div style="font-size:10.5px; color:#b45309;">⚠️ Не найден в классе</div>'}</td><td><input type="text" value="${it.year}" onchange="AppStorage.pendingArchiveItems[${idx}].year = this.value.trim()" style="width:100%; font-size:12px; padding:3px 5px;"></td><td><input type="text" value="${it.methodTitle.replace(/"/g, '&quot;')}" onchange="AppStorage.pendingArchiveItems[${idx}].methodTitle = this.value.trim()" style="width:100%; font-size:12px; padding:3px 5px;"></td><td><input type="text" value="${it.resultText.replace(/"/g, '&quot;')}" onchange="AppStorage.pendingArchiveItems[${idx}].resultText = this.value.trim()" style="width:100%; font-size:12px; padding:3px 5px;"></td><td align="center"><input type="checkbox" ${it.isRisk ? 'checked' : ''} onchange="AppStorage.pendingArchiveItems[${idx}].isRisk = this.checked"></td></tr>`).join('')}</tbody>
                    </table>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; gap:10px; flex-wrap:wrap;">
                    <span style="font-size:12px; color:var(--muted);">💡 Строки «⚠️ Не найден в классе» не будут записаны.</span>
                    <div style="display:flex; gap:8px;">
                        <button class="btn btn-outline" onclick="document.getElementById('modal-archive-preview').remove()">Отмена</button>
                        <button id="btn-confirm-archive-import" class="btn btn-success" style="font-weight:600;" onclick="AppStorage.confirmArchiveImport()">✅ Записать в архив (${selectedCount} записей)</button>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(modal);
    },

    applyBulkArchiveYear() {
        const newYear = (document.getElementById('arch-bulk-year')?.value || '').trim();
        if (!newYear) return;
        (this.pendingArchiveItems || []).forEach(it => { it.year = newYear; });
        this.renderArchivePreviewModal(new Set((this.pendingArchiveItems || []).map(x => x.fileName)).size);
    },

    renameBulkArchiveMethod(mIdx, oldTitle) {
        const newTitle = (document.getElementById(`arch-rename-m-${mIdx}`)?.value || '').trim();
        if (!newTitle) return;
        (this.pendingArchiveItems || []).forEach(it => { if (it.methodTitle === oldTitle) it.methodTitle = newTitle; });
        this.renderArchivePreviewModal(new Set((this.pendingArchiveItems || []).map(x => x.fileName)).size);
    },

    updateArchiveSelectedBtn() {
        const btn = document.getElementById('btn-confirm-archive-import');
        if (!btn) return;
        const cnt = (this.pendingArchiveItems || []).filter(x => x.checked && x.matched).length;
        btn.textContent = `✅ Записать в архив (${cnt} записей)`;
    },

    confirmArchiveImport() {
        const toSave = (this.pendingArchiveItems || []).filter(x => x.checked && x.matched && x.clsId && x.studentId);
        if (toSave.length === 0) return alert("Нет отмеченных записей, сопоставленных с учениками в базе.");
        const sharedClasses = AppCore.getSharedClasses();
        let savedCount = 0;
        toSave.forEach(it => {
            const cls = sharedClasses.find(c => c.id === it.clsId);
            const st = cls ? (cls.students || []).find(s => s.id === it.studentId) : null;
            if (!st) return;
            if (!Array.isArray(st.archiveResults)) st.archiveResults = [];
            st.archiveResults.push({
                id: 'arch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                year: it.year || '2024/2025',
                methodTitle: it.methodTitle || 'Архивная диагностика',
                resultText: it.resultText || '',
                isRisk: Boolean(it.isRisk)
            });
            savedCount++;
        });
        this.pendingArchiveItems = [];
        document.getElementById('modal-archive-preview')?.remove();
        AppCore.triggerDataChange();
        alert(`Готово! В карты обучающихся успешно добавлено ${savedCount} архивных записей.`);
    }
};
