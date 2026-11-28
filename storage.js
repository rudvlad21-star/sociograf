const AppStorage = {
    dirHandle: null,
    fileName: 'sociograf_data.json',
    dbName: 'SociografFS_DB',
    yaApiBase: 'https://yandex.net',
    yaBaseFolder: 'disk:/Социограф/',
    autosaveTimer: null,
    snapshotTimer: null,
    presenceTimer: null,

    isOfflineMode() {
        return Boolean(window.SOCIOGRAF_OFFLINE_ONLY);
    },

    getYaToken() {
        if (this.isOfflineMode()) return '';
        return localStorage.getItem('sociograf_ya_token') || '';
    },

    setYaToken(token) {
        if (this.isOfflineMode()) return;
        const clean = (token || '').trim();
        if (clean) localStorage.setItem('sociograf_ya_token', clean);
        else localStorage.removeItem('sociograf_ya_token');
    },

    updateSaveBadge(text, colorVar) {
        const badge = document.getElementById('save-status-badge');
        if (!badge) return;
        badge.textContent = text;
        if (colorVar) badge.style.color = colorVar;
    },

    async connectYandexDisk() {
        if (this.isOfflineMode()) {
            alert("Вы работаете в автономной офлайн-версии. Облако Яндекс.Диска здесь отключено для работы без интернета.");
            return;
        }
        const current = this.getYaToken();
        const entered = prompt(
            "Подключение к общему облаку Яндекс.Диска:\n\n" +
            "Вставьте ваш OAuth-токен (начинается с y0_...):",
            current
        );
        if (entered === null) return;
        const clean = entered.trim();
        if (!clean) {
            this.setYaToken('');
            this.updateCloudUI(false);
            return;
        }
        this.setYaToken(clean);
        await this.syncAllFromYandex(true);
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
                    if (ls.note && !rs.note) rs.note = ls.note;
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

            if (lc.sociometry && Object.keys(lc.sociometry.choices || {}).length > 0) {
                if (!rc.sociometry) rc.sociometry = lc.sociometry;
                else {
                    Object.assign(rc.sociometry.choices, lc.sociometry.choices);
                    Object.assign(rc.sociometry.manualCounts || {}, lc.sociometry.manualCounts || {});
                }
            }
        });

        return Array.from(map.values());
    },
    async syncAllFromYandex(showAlert = false) {
        if (this.isOfflineMode()) return;
        const token = this.getYaToken();
        if (!token) {
            this.updateCloudUI(false);
            return;
        }

        try {
            this.updateSaveBadge('⏳ Синхронизация с Яндекс.Диском...', 'var(--primary)');

            await fetch(`${this.yaApiBase}?path=${encodeURIComponent('disk:/Социограф')}`, {
                method: 'PUT',
                headers: { Authorization: `OAuth ${token}` }
            }).catch(() => {});

            const listUrl = `${this.yaApiBase}?path=${encodeURIComponent(this.yaBaseFolder)}&limit=100`;
            const listRes = await fetch(listUrl, { headers: { Authorization: `OAuth ${token}` } });
            if (!listRes.ok) {
                throw new Error('Неверный токен или нет доступа к Яндекс.Диску');
            }

            const meta = await listRes.json();
            const items = (meta._embedded && meta._embedded.items) || [];

            const sharedItem = items.find(it => it.type === 'file' && it.name === 'shared_classes.json');
            if (sharedItem) {
                const dl = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(sharedItem.path)}`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (dl.ok) {
                    const { href } = await dl.json();
                    const sRes = await fetch(href, { referrerPolicy: 'no-referrer' });
                    if (sRes.ok) {
                        const remoteClasses = await sRes.json();
                        if (Array.isArray(remoteClasses)) {
                            AppCore.data.sharedClasses = this.mergeClassesArrays(AppCore.getSharedClasses(), remoteClasses);
                        }
                    }
                }
            }

            const profileFiles = items.filter(it => it.type === 'file' && it.name.startsWith('profile_') && it.name.endsWith('.json'));
            for (const pf of profileFiles) {
                const dl = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(pf.path)}`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (dl.ok) {
                    const { href } = await dl.json();
                    const pRes = await fetch(href, { referrerPolicy: 'no-referrer' });
                    if (pRes.ok) {
                        const remProf = await pRes.json();
                        if (remProf && remProf.id) {
                            const idx = AppCore.data.profiles.findIndex(p => p.id === remProf.id);
                            if (idx === -1) {
                                AppCore.data.profiles.push(remProf);
                            } else {
                                const locProf = AppCore.data.profiles[idx];
                                if ((remProf.updatedAt || 0) >= (locProf.updatedAt || 0)) {
                                    AppCore.data.profiles[idx] = remProf;
                                }
                            }
                        }
                    }
                }
            }

            AppCore.migrateSharedClasses();
            AppCore.applySettings();
            AppCore.saveLocal();
            AppCore.renderProfiles();
            if (AppCore.currentProfileId) AppCore.renderDashboard();

            const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            this.updateSaveBadge(`☁️ Из облака (${now})`, 'var(--success)');
            this.updateCloudUI(true);
            this.startPresenceLoop();

            if (showAlert) alert('Яндекс.Диск успешно подключён! Общая школьная база классов и профили синхронизированы.');
        } catch (err) {
            console.error('Ошибка синхронизации Яндекс.Диска:', err);
            this.updateSaveBadge('⚠️ Ошибка облака', 'var(--danger)');
            this.updateCloudUI(false);
            if (showAlert) alert('Ошибка подключения к Яндекс.Диску: ' + err.message);
        }
    },

    async syncSmartToYandex(targetProfile = null) {
        if (this.isOfflineMode()) return;
        const token = this.getYaToken();
        if (!token) return;

        try {
            const prof = targetProfile || AppCore.getCurrentProfile();
            const sharedPath = `${this.yaBaseFolder}shared_classes.json`;

            const dl = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(sharedPath)}`, {
                headers: { Authorization: `OAuth ${token}` }
            });
            if (dl.ok) {
                const { href } = await dl.json();
                const remRes = await fetch(href, { referrerPolicy: 'no-referrer' });
                if (remRes.ok) {
                    const remClasses = await remRes.json();
                    if (Array.isArray(remClasses)) {
                        AppCore.data.sharedClasses = this.mergeClassesArrays(AppCore.getSharedClasses(), remClasses);
                    }
                }
            }

            const upShared = await fetch(`${this.yaApiBase}/upload?path=${encodeURIComponent(sharedPath)}&overwrite=true`, {
                headers: { Authorization: `OAuth ${token}` }
            });
            if (upShared.ok) {
                const { href } = await upShared.json();
                await fetch(href, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(AppCore.getSharedClasses(), null, 2)
                });
            }

            if (prof) {
                prof.updatedAt = Date.now();
                const profCopy = JSON.parse(JSON.stringify(prof));
                delete profCopy.classes;
                const profPath = `${this.yaBaseFolder}profile_${prof.id}.json`;
                const upProf = await fetch(`${this.yaApiBase}/upload?path=${encodeURIComponent(profPath)}&overwrite=true`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (upProf.ok) {
                    const { href } = await upProf.json();
                    await fetch(href, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(profCopy, null, 2)
                    });
                }
            }

            const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            this.updateSaveBadge(`☁️ В облако (${now})`, 'var(--success)');
        } catch (err) {
            this.updateSaveBadge('⚠️ Нет связи с облаком', 'var(--danger)');
        }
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
                const store = tx.objectStore('snapshots');
                store.put(record);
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
        if (!this.isOfflineMode() && this.getYaToken()) {
            await this.syncSmartToYandex(AppCore.getCurrentProfile());
        }
        document.getElementById('modal-snapshots')?.remove();
        alert(`База успешно восстановлена на ${found.label}!`);
    },

    startPresenceLoop() {
        if (this.isOfflineMode()) return;
        if (this.presenceTimer) clearInterval(this.presenceTimer);
        this.updatePresence();
        this.presenceTimer = setInterval(() => this.updatePresence(), 45000);
    },

    async updatePresence() {
        if (this.isOfflineMode()) return;
        const token = this.getYaToken();
        const prof = AppCore.getCurrentProfile();
        const badge = document.getElementById('online-peers-badge');
        if (!token || !badge) return;

        try {
            if (prof) {
                const pPath = `${this.yaBaseFolder}presence_${prof.id}.json`;
                const up = await fetch(`${this.yaApiBase}/upload?path=${encodeURIComponent(pPath)}&overwrite=true`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (up.ok) {
                    const { href } = await up.json();
                    await fetch(href, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: prof.id, name: prof.name, ts: Date.now() })
                    });
                }
            }

            const listRes = await fetch(`${this.yaApiBase}?path=${encodeURIComponent(this.yaBaseFolder)}&limit=50`, {
                headers: { Authorization: `OAuth ${token}` }
            });
            if (!listRes.ok) return;
            const meta = await listRes.json();
            const items = (meta._embedded && meta._embedded.items) || [];
            const presFiles = items.filter(it => it.name.startsWith('presence_') && it.name.endsWith('.json'));

            const activeNames = [];
            const now = Date.now();
            for (const pf of presFiles) {
                const dl = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(pf.path)}`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (dl.ok) {
                    const { href } = await dl.json();
                    const dRes = await fetch(href, { referrerPolicy: 'no-referrer' });
                    if (dRes.ok) {
                        const info = await dRes.json();
                        if (info && info.name && (now - (info.ts || 0) < 120000)) {
                            activeNames.push(info.name.split(' ').slice(0, 2).join(' '));
                        }
                    }
                }
            }

            if (activeNames.length > 0) {
                badge.style.display = 'inline-block';
                badge.textContent = `🟢 В сети: ${activeNames.join(', ')}`;
            } else {
                badge.style.display = 'none';
            }
        } catch (err) {}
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

        const hasToken = Boolean(this.getYaToken());
        if (connected && hasToken) {
            box.style.borderColor = 'var(--success)';
            box.innerHTML = `
                <div style="color:var(--success); font-weight:600; margin-bottom:8px;">☁️ Яндекс.Диск подключён (пофайловая синхронизация)</div>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.syncAllFromYandex(true)">🔄 Обновить из облака</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.connectYandexDisk()">🔑 Сменить токен</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.importJsonFile()">📥 Импорт (.json)</button>
                </div>`;
        } else {
            box.innerHTML = `
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-primary" onclick="AppStorage.connectYandexDisk()">☁️ Подключить Яндекс.Диск (по токену)</button>
                    <button class="btn btn-outline" onclick="AppStorage.selectWorkFolder()">📁 Выбрать папку на ПК</button>
                    <button class="btn btn-outline" onclick="AppStorage.importJsonFile()">📥 Восстановить из (.json)</button>
                </div>`;
        }
    },

    setupAutosave(mode) {
        if (this.autosaveTimer) clearInterval(this.autosaveTimer);
        const mins = Number(mode);
        if (!isNaN(mins) && mins > 0) {
            this.autosaveTimer = setInterval(() => {
                const prof = AppCore.getCurrentProfile();
                if (!this.isOfflineMode() && this.getYaToken()) this.syncSmartToYandex(prof);
                else if (this.dirHandle) this.saveToFolder();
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
        if (!this.isOfflineMode() && this.getYaToken()) {
            await this.syncAllFromYandex(false);
            return;
        }
        this.updateCloudUI(false);

        if (!('showDirectoryPicker' in window)) return;
        const saved = await this.loadHandleFromDB();
        if (!saved) return;

        const box = document.getElementById('folder-status-box');
        if (!box) return;

        const perm = await saved.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
            this.dirHandle = saved;
            await this.loadFromFolder();
            this.updateFolderUI(true);
        } else {
            box.innerHTML = `
                <div style="margin-bottom:8px;">Найдена локальная папка: <b>${saved.name}</b></div>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    ${!this.isOfflineMode() ? `<button class="btn btn-primary" onclick="AppStorage.connectYandexDisk()">☁️ Подключить Яндекс.Диск</button>` : ''}
                    <button class="btn btn-success" onclick="AppStorage.reconnectSavedFolder()">🔄 Открыть папку «${saved.name}»</button>
                </div>`;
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
                this.updateFolderUI(true);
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
            this.updateFolderUI(true);
        } catch (err) {}
    },

    updateFolderUI(connected) {
        const box = document.getElementById('folder-status-box');
        if (!box) return;
        if (connected && this.dirHandle) {
            box.style.borderColor = 'var(--success)';
            box.innerHTML = `
                <div style="color:var(--success); font-weight:600; margin-bottom:8px;">✅ Подключена папка ПК: ${this.dirHandle.name}</div>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    ${!this.isOfflineMode() ? `<button class="btn btn-primary" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.connectYandexDisk()">☁️ Подключить Яндекс.Диск</button>` : ''}
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.selectWorkFolder()">📁 Сменить папку</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.importJsonFile()">📥 Импорт (.json)</button>
                </div>`;
        }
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
        if (!this.isOfflineMode() && this.getYaToken()) {
            await this.syncSmartToYandex(prof);
        } else if (this.dirHandle) {
            await this.saveToFolder();
        } else {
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
                        if (!this.isOfflineMode() && this.getYaToken()) {
                            for (const p of parsed.profiles) {
                                await this.syncSmartToYandex(p);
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

    async importArchiveFolderAll() {
        if (!('showDirectoryPicker' in window)) {
            return alert("Выберите папку «Архив_прошлых_лет» с Excel-таблицами прошлых лет (поддерживается в Chrome/Edge).");
        }
        try {
            const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
            let filesCount = 0;
            let recordsCount = 0;
            const sharedClasses = AppCore.getSharedClasses();

            for await (const entry of dirHandle.values()) {
                if (entry.kind !== 'file' || !/\.(xlsx|xls|csv)$/i.test(entry.name)) continue;
                const file = await entry.getFile();
                const buf = await file.arrayBuffer();
                if (typeof XLSX === 'undefined') continue;

                const wb = XLSX.read(buf, { type: 'array' });
                const firstSheet = wb.Sheets[wb.SheetNames.at(0)];
                const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
                if (!rows || rows.length === 0) continue;

                const row0 = rows.at(0) || [];
                const headerStr = row0.filter(Boolean).join(' ') || entry.name;
                const clsMatch = headerStr.match(/(\d{1,2})\s*[«"']?\s*([А-ЯЁA-Z])\s*[»"']?/i);
                const clsName = clsMatch ? `${clsMatch.at(1)}${clsMatch.at(2)}`.toUpperCase() : entry.name.replace(/\.(xlsx|xls|csv)$/i, '').trim();

                const yearMatch = (entry.name + ' ' + headerStr).match(/(20\d{2})\s*[\/\-_]\s*(20\d{2})/);
                const schoolYear = yearMatch ? `${yearMatch.at(1)}/${yearMatch.at(2)}` : '2024/2025';

                let cls = sharedClasses.find(c => c.name.replace(/\s+/g, '').toUpperCase() === clsName);
                if (!cls) continue;

                const headers = (rows.at(1) || rows.at(0) || []).map(h => String(h || '').trim());

                rows.forEach((r, rIdx) => {
                    if (rIdx === 0 || !Array.isArray(r) || r.length < 3) return;
                    const fio = String(r.at(1) ?? r.at(0) ?? '').trim();
                    if (fio.length < 4 || /^\d+$/.test(fio)) return;

                    const st = cls.students.find(s => s.fio.toLowerCase().startsWith(fio.toLowerCase().split(' ').at(0)));
                    if (!st) return;
                    if (!Array.isArray(st.archiveResults)) st.archiveResults = [];

                    if (r.length >= 7 && !isNaN(Number(r.at(2))) && !isNaN(Number(r.at(6)))) {
                        st.archiveResults.push({
                            id: 'arch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                            year: schoolYear,
                            methodTitle: 'Социометрия',
                            resultText: `Уч:${r.at(2) || 0}, Дел:${r.at(3) || 0}, Маст:${r.at(4) || 0}, Общ:${r.at(5) || 0}, Отв:${r.at(6) || 0}`,
                            isRisk: Number(r.at(6) || 0) >= 3
                        });
                        recordsCount++;
                    } else {
                        for (let c = 2; c < r.length; c++) {
                            const valStr = String(r.at(c) || '').trim();
                            if (!valStr) continue;
                            const mTitle = headers.at(c) || `Методика №${c - 1}`;
                            st.archiveResults.push({
                                id: 'arch_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                                year: schoolYear,
                                methodTitle: mTitle,
                                resultText: valStr,
                                isRisk: /риск|низк|высок.*тревож|отверг|дезадапт/i.test(valStr)
                            });
                            recordsCount++;
                        }
                    }
                });
                filesCount++;
            }

            AppCore.triggerDataChange();
            alert(`Архив загружен! Обработано файлов: ${filesCount}, добавлено архивных записей в карты детей: ${recordsCount}.`);
        } catch (err) {
            if (err.name !== 'AbortError') alert("Ошибка загрузки архива: " + err.message);
        }
    }
};
