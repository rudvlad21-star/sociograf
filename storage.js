const AppStorage = {
    dirHandle: null,
    fileName: 'sociograf_data.json',
    dbName: 'SociografFolderDB',
    yaTokenKey: 'sociograf_yandex_token_v1',
    yaBaseFolder: 'disk:/Социограф/',
    yaApiBase: ['https:/', 'cloud-api.yandex.net', 'v1', 'disk', 'resources'].join('/'),
    knownModified: {},

    isOfflineMode() {
        return Boolean(window.SOCIOGRAF_OFFLINE_ONLY);
    },

    updateSaveBadge(text, color = 'var(--success)') {
        document.querySelectorAll('.global-save-badge, #autosave-indicator').forEach(el => {
            el.textContent = text;
            el.style.color = color;
        });
    },

    getYaToken() {
        return localStorage.getItem(this.yaTokenKey) || '';
    },

    setYaToken(token) {
        const clean = (token || '').trim();
        if (clean) localStorage.setItem(this.yaTokenKey, clean);
        else localStorage.removeItem(this.yaTokenKey);
    },

    // Умное слияние двух массивов классов без потери чужих результатов
    mergeClassesArrays(localList, remoteList) {
        const map = new Map();
        (remoteList || []).forEach(c => {
            const key = String(c.name || '').replace(/\s+/g, '').toUpperCase();
            map.set(key, JSON.parse(JSON.stringify(c)));
        });

        (localList || []).forEach(loc => {
            const key = String(loc.name || '').replace(/\s+/g, '').toUpperCase();
            if (!map.has(key)) {
                map.set(key, JSON.parse(JSON.stringify(loc)));
                return;
            }
            const target = map.get(key);
            // Сливаем учеников
            (loc.students || []).forEach(st => {
                const existingSt = target.students.find(x => x.fio.toLowerCase() === st.fio.toLowerCase());
                if (!existingSt) {
                    target.students.push(JSON.parse(JSON.stringify(st)));
                } else {
                    if (st.note) existingSt.note = st.note;
                    if (st.status) existingSt.status = st.status;
                    if (Array.isArray(st.archiveResults) && st.archiveResults.length > (existingSt.archiveResults?.length || 0)) {
                        existingSt.archiveResults = JSON.parse(JSON.stringify(st.archiveResults));
                    }
                }
            });
            // Сливаем назначенные методики
            const mSet = new Set([...(target.selectedMethods || []), ...(loc.selectedMethods || []), ...(target.assignedMethods || []), ...(loc.assignedMethods || [])]);
            target.selectedMethods = [...mSet];
            target.assignedMethods = [...mSet];

            // Сливаем результаты диагностик по каждой методике и ученику
            if (loc.methodResults) {
                if (!target.methodResults) target.methodResults = {};
                Object.entries(loc.methodResults).forEach(([mId, resMap]) => {
                    target.methodResults[mId] = { ...(target.methodResults[mId] || {}), ...resMap };
                });
            }

            // Сливаем социометрию
            if (loc.sociometry) {
                if (!target.sociometry) target.sociometry = JSON.parse(JSON.stringify(loc.sociometry));
                else {
                    target.sociometry.choices = { ...(target.sociometry.choices || {}), ...(loc.sociometry.choices || {}) };
                    target.sociometry.manualCounts = { ...(target.sociometry.manualCounts || {}), ...(loc.sociometry.manualCounts || {}) };
                }
            }
        });

        return [...map.values()];
    },

    async connectYandexDisk() {
        if (this.isOfflineMode()) return;
        const current = this.getYaToken();
        const token = prompt("Вставьте OAuth-токен Яндекс.Диска (начинается с y0_...):", current);
        if (token === null) return;
        this.setYaToken(token);
        if (this.getYaToken()) {
            await this.syncAllFromYandex(true);
        } else {
            this.updateCloudUI(false);
        }
    },

    async syncAllFromYandex(showAlert = false) {
        if (this.isOfflineMode()) return;
        const token = this.getYaToken();
        if (!token) return;

        try {
            await fetch(`${this.yaApiBase}?path=${encodeURIComponent('disk:/Социограф')}`, {
                method: 'PUT',
                headers: { Authorization: `OAuth ${token}` }
            }).catch(() => {});

            const listUrl = `${this.yaApiBase}?path=${encodeURIComponent(this.yaBaseFolder)}&limit=100`;
            const res = await fetch(listUrl, { headers: { Authorization: `OAuth ${token}` } });
            if (!res.ok) throw new Error("Неверный токен или нет доступа к Яндекс.Диску");

            const meta = await res.json();
            const items = (meta._embedded && meta._embedded.items) || [];
            const profileFiles = items.filter(it => it.type === 'file' && it.name.startsWith('profile_') && it.name.endsWith('.json'));

            const loadedProfiles = [];
            for (const f of profileFiles) {
                const dlRes = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(f.path)}`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (!dlRes.ok) continue;
                const dlData = await dlRes.json();
                const fileRes = await fetch(dlData.href);
                if (!fileRes.ok) continue;
                const profObj = await fileRes.json();
                if (profObj && profObj.id) {
                    loadedProfiles.push(profObj);
                    this.knownModified[profObj.id] = f.modified;
                }
            }

            if (loadedProfiles.length > 0) {
                AppCore.data.profiles = loadedProfiles;
            }

            // Загружаем общую базу классов школы (shared_classes.json)
            const sharedMeta = items.find(it => it.type === 'file' && it.name === 'shared_classes.json');
            if (sharedMeta) {
                const dlRes = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(sharedMeta.path)}`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (dlRes.ok) {
                    const dlData = await dlRes.json();
                    const sRes = await fetch(dlData.href);
                    if (sRes.ok) {
                        const remoteClasses = await sRes.json();
                        if (Array.isArray(remoteClasses)) {
                            AppCore.data.sharedClasses = this.mergeClassesArrays(AppCore.getSharedClasses(), remoteClasses);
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
            if (showAlert) alert(`Яндекс.Диск синхронизирован! Профилей: ${loadedProfiles.length}, классов в общей базе: ${AppCore.getSharedClasses().length}`);
        } catch (err) {
            console.error("Ошибка синхронизации Яндекс.Диска:", err);
            this.updateCloudUI(false);
            if (showAlert) alert("Ошибка подключения к Яндекс.Диску: " + err.message);
        }
    },
    async syncSmartToYandex(profObj) {
        if (this.isOfflineMode()) return;
        const token = this.getYaToken();
        if (!token) return;

        this.updateSaveBadge('☁️ Синхронизация...', 'var(--muted)');

        try {
            if (profObj && profObj.id) {
                const pPath = `${this.yaBaseFolder}profile_${profObj.id}.json`;
                const upP = await fetch(`${this.yaApiBase}/upload?path=${encodeURIComponent(pPath)}&overwrite=true`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (upP.ok) {
                    const { href } = await upP.json();
                    await fetch(href, { method: 'PUT', body: JSON.stringify(profObj, null, 2) });
                }
            }

            const sPath = `${this.yaBaseFolder}shared_classes.json`;
            let mergedClasses = AppCore.getSharedClasses();
            const dlCheck = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(sPath)}`, {
                headers: { Authorization: `OAuth ${token}` }
            });
            if (dlCheck.ok) {
                const { href } = await dlCheck.json();
                const remRes = await fetch(href);
                if (remRes.ok) {
                    const remList = await remRes.json();
                    if (Array.isArray(remList)) {
                        mergedClasses = this.mergeClassesArrays(mergedClasses, remList);
                        AppCore.data.sharedClasses = mergedClasses;
                        AppCore.saveLocal();
                    }
                }
            }

            const upS = await fetch(`${this.yaApiBase}/upload?path=${encodeURIComponent(sPath)}&overwrite=true`, {
                headers: { Authorization: `OAuth ${token}` }
            });
            if (upS.ok) {
                const { href } = await upS.json();
                await fetch(href, { method: 'PUT', body: JSON.stringify(mergedClasses, null, 2) });
            }

            const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
            this.updateSaveBadge(`☁️ В облако (${now})`, 'var(--success)');
        } catch (err) {
            console.error("Ошибка записи в Яндекс.Диск:", err);
            this.updateSaveBadge('⚠️ Ошибка облака', 'var(--danger)');
        }
    },

    async deleteProfileFromYandex(profId) {
        if (this.isOfflineMode()) return;
        const token = this.getYaToken();
        if (!token || !profId) return;
        const filePath = `${this.yaBaseFolder}profile_${profId}.json`;
        await fetch(`${this.yaApiBase}?path=${encodeURIComponent(filePath)}&permanently=true`, {
            method: 'DELETE',
            headers: { Authorization: `OAuth ${token}` }
        }).catch(() => {});
    },

    startHourlySnapshotLoop() {
        this.createHourlySnapshot(false);
        if (this.snapshotTimer) clearInterval(this.snapshotTimer);
        this.snapshotTimer = setInterval(() => this.createHourlySnapshot(false), 3600 * 1000);
    },

    async createHourlySnapshot(forceNow = false) {
        if (!AppCore.data.profiles.length && !AppCore.getSharedClasses().length) return;
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const dateKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}`;
        const snapId = forceNow ? `${dateKey}_${pad(now.getMinutes())}` : dateKey;

        const snapshotObj = {
            id: snapId,
            ts: now.getTime(),
            label: `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
            classesCount: AppCore.getSharedClasses().length,
            payload: JSON.stringify(AppCore.data)
        };

        await new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 2);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
                if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
            };
            req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('snapshots')) return resolve();
                const tx = db.transaction('snapshots', 'readwrite');
                const store = tx.objectStore('snapshots');
                store.put(snapshotObj);

                const sevenDaysAgo = Date.now() - 7 * 24 * 3600 * 1000;
                const allReq = store.getAll();
                allReq.onsuccess = () => {
                    (allReq.result || []).forEach(item => {
                        if (item.ts < sevenDaysAgo) store.delete(item.id);
                    });
                };
                tx.oncomplete = () => resolve();
            };
            req.onerror = () => resolve();
        });

        if (this.dirHandle) {
            try {
                const resDir = await this.dirHandle.getDirectoryHandle('Резерв', { create: true });
                const dayName = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'].at(now.getDay());
                const ringFileName = `auto_${dayName}_${pad(now.getHours())}h.json`;
                const fHandle = await resDir.getFileHandle(ringFileName, { create: true });
                const wr = await fHandle.createWritable();
                await wr.write(JSON.stringify(AppCore.data, null, 2));
                await wr.close();
            } catch (e) {}
        }
    },
    openSnapshotsModal() {
        const req = indexedDB.open(this.dbName, 2);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
            if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
        };
        req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('snapshots', 'readonly');
            const getAll = tx.objectStore('snapshots').getAll();
            getAll.onsuccess = () => {
                const list = (getAll.result || []).sort((a, b) => b.ts - a.ts);
                document.querySelectorAll('#modal-snapshots').forEach(el => el.remove());
                const modal = document.createElement('div');
                modal.id = 'modal-snapshots';
                modal.className = 'modal open';
                modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
                document.body.appendChild(modal);

                modal.innerHTML = `
                    <div class="modal-content" style="width:540px; max-width:95vw; padding:18px;">
                        <div class="modal-header" style="margin-bottom:10px;">
                            <h3>⏪ Почасовые резервные копии (за последние 7 дней)</h3>
                            <button class="close-btn" onclick="document.getElementById('modal-snapshots').remove()">✖</button>
                        </div>
                        <p style="font-size:12.5px; color:var(--muted); margin-top:0;">Система автоматически сохраняет снимок базы каждый час и хранит историю за 7 дней (плюс кольцевые файлы в папке <b>Резерв</b>).</p>
                        <div style="display:flex; flex-direction:column; gap:6px; max-height:360px; overflow-y:auto;">
                            ${list.length === 0 ? '<div style="padding:12px; color:var(--muted);">Снимков пока нет. Нажмите кнопку ниже, чтобы создать первый прямо сейчас.</div>' : list.map(s => `
                                <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border:1px solid var(--border); border-radius:6px; background:var(--bg); font-size:13px;">
                                    <div><b>🕒 ${s.label}</b> &nbsp;<span style="color:var(--muted);">(классов: ${s.classesCount})</span></div>
                                    <button class="btn btn-outline" style="padding:4px 10px; font-size:12px;" onclick="AppStorage.restoreSnapshot('${s.id}')">Восстановить</button>
                                </div>
                            `).join('')}
                        </div>
                        <div style="margin-top:12px; display:flex; justify-content:flex-end;">
                            <button class="btn btn-success" onclick="AppStorage.createHourlySnapshot(true).then(() => AppStorage.openSnapshotsModal())">+ Создать снимок прямо сейчас</button>
                        </div>
                    </div>`;
            };
        };
    },

    restoreSnapshot(snapId) {
        if (!confirm("Восстановить базу из выбранного резервного снимка? Текущее состояние предварительно сохранится как отдельный снимок.")) return;
        this.createHourlySnapshot(true).then(() => {
            const req = indexedDB.open(this.dbName, 2);
            req.onsuccess = () => {
                const tx = req.result.transaction('snapshots', 'readonly');
                const getReq = tx.objectStore('snapshots').get(snapId);
                getReq.onsuccess = () => {
                    const snap = getReq.result;
                    if (!snap || !snap.payload) return;
                    const parsed = JSON.parse(snap.payload);
                    AppCore.data = parsed;
                    AppCore.migrateSharedClasses();
                    AppCore.applySettings();
                    AppCore.saveLocal();
                    AppCore.renderProfiles();
                    if (AppCore.currentProfileId) AppCore.renderDashboard();
                    document.getElementById('modal-snapshots')?.remove();
                    alert(`База успешно восстановлена на момент ${snap.label}!`);
                };
            };
        });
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
        if (!token) return;
        const prof = AppCore.getCurrentProfile();

        try {
            if (prof) {
                const pPath = `${this.yaBaseFolder}presence_${prof.id}.json`;
                const upRes = await fetch(`${this.yaApiBase}/upload?path=${encodeURIComponent(pPath)}&overwrite=true`, {
                    headers: { Authorization: `OAuth ${token}` }
                });
                if (upRes.ok) {
                    const { href } = await upRes.json();
                    await fetch(href, {
                        method: 'PUT',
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
            const pFiles = items.filter(it => it.type === 'file' && it.name.startsWith('presence_'));

            const onlineNames = [];
            const now = Date.now();
            for (const pf of pFiles) {
                const modTime = new Date(pf.modified).getTime();
                if (now - modTime < 120000) {
                    const dl = await fetch(`${this.yaApiBase}/download?path=${encodeURIComponent(pf.path)}`, {
                        headers: { Authorization: `OAuth ${token}` }
                    });
                    if (dl.ok) {
                        const { href } = await dl.json();
                        const dRes = await fetch(href);
                        if (dRes.ok) {
                            const info = await dRes.json();
                            if (info.name) onlineNames.push(AppCore.formatStudentName(info.name));
                        }
                    }
                }
            }

            const badge = document.getElementById('online-colleagues-badge');
            if (badge) {
                badge.style.display = onlineNames.length > 0 ? 'inline-block' : 'none';
                badge.textContent = `🟢 В сети: ${onlineNames.join(', ')}`;
            }
        } catch (e) {}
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
