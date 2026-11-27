const AppStorage = {
    dirHandle: null,
    fileName: 'sociograf_data.json',
    dbName: 'SociografFolderDB',

    // Сохраняем ссылку на папку в локальную базу браузера (IndexedDB)
    saveHandleToDB(handle) {
        return new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 1);
            req.onupgradeneeded = () => req.result.createObjectStore('handles');
            req.onsuccess = () => {
                const tx = req.result.transaction('handles', 'readwrite');
                tx.objectStore('handles').put(handle, 'workDir');
                tx.oncomplete = () => resolve();
            };
            req.onerror = () => resolve();
        });
    },

    // Достаём сохранённую папку при запуске приложения
    loadHandleFromDB() {
        return new Promise((resolve) => {
            const req = indexedDB.open(this.dbName, 1);
            req.onupgradeneeded = () => req.result.createObjectStore('handles');
            req.onsuccess = () => {
                const tx = req.result.transaction('handles', 'readonly');
                const getReq = tx.objectStore('handles').get('workDir');
                getReq.onsuccess = () => resolve(getReq.result || null);
                getReq.onerror = () => resolve(null);
            };
            req.onerror = () => resolve(null);
        });
    },

    // Проверка при открытии страницы: была ли ранее выбрана рабочая папка
    async checkSavedFolder() {
        if (!('showDirectoryPicker' in window)) return;
        const saved = await this.loadHandleFromDB();
        if (!saved) return;

        const statusBox = document.getElementById('folder-status-box');
        if (!statusBox) return;

        const perm = await saved.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
            this.dirHandle = saved;
            await this.loadFromFolder();
            this.updateFolderUI(true);
        } else {
            statusBox.innerHTML = `
                <div style="margin-bottom:8px;">Найдена сохранённая папка: <b>${saved.name}</b></div>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-success" onclick="AppStorage.reconnectSavedFolder()">🔄 Продолжить работу в папке «${saved.name}»</button>
                    <button class="btn btn-outline" onclick="AppStorage.selectWorkFolder()">📁 Выбрать другую папку</button>
                </div>
            `;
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
            alert("Не удалось восстановить доступ к папке. Выберите её заново.");
        }
    },

    async selectWorkFolder() {
        if (!('showDirectoryPicker' in window)) {
            alert("Ваш браузер не поддерживает прямой доступ к папкам. Используйте Chrome, Яндекс.Браузер или Edge. Данные сохраняются в память браузера.");
            return;
        }
        try {
            this.dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
            await this.saveHandleToDB(this.dirHandle);
            await this.loadFromFolder();
            this.updateFolderUI(true);
        } catch (err) {
            console.log("Выбор папки отменён:", err);
        }
    },

    updateFolderUI(connected) {
        const box = document.getElementById('folder-status-box');
        if (!box) return;
        if (connected && this.dirHandle) {
            box.style.borderColor = 'var(--success)';
            box.innerHTML = `
                <div style="color:var(--success); font-weight:600; margin-bottom:8px;">✅ Подключена рабочая папка: ${this.dirHandle.name}</div>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.selectWorkFolder()">📁 Сменить папку</button>
                    <button class="btn btn-outline" style="font-size:12px; padding:5px 10px;" onclick="AppStorage.importJsonFile()">📥 Восстановить из файла (.json)</button>
                </div>
            `;
        }
    },

        setupAutosave(mode) {
        if (this.autosaveTimer) clearInterval(this.autosaveTimer);
        const mins = Number(mode);
        if (!isNaN(mins) && mins > 0) {
            this.autosaveTimer = setInterval(() => {
                if (this.dirHandle) this.saveToFolder();
            }, mins * 60 * 1000);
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
                    if (typeof AppCore.saveLocal === 'function') AppCore.saveLocal();
                    if (typeof AppCore.renderProfilesScreen === 'function') AppCore.renderProfilesScreen();
                    else if (typeof AppCore.renderProfiles === 'function') AppCore.renderProfiles();
                    if (AppCore.currentProfileId && typeof AppCore.renderDashboard === 'function') {
                        AppCore.renderDashboard();
                    }
                }
            } else {
                await this.saveToFolder();
            }
        } catch (err) {
            console.error("Ошибка чтения файла из папки:", err);
        }
    },

    async saveToFolder() {
        if (!this.dirHandle) return;
        const ind = document.getElementById('autosave-indicator');
        if (ind) { ind.textContent = 'Сохранение...'; ind.style.color = 'var(--muted)'; }

        try {
            const fileHandle = await this.dirHandle.getFileHandle(this.fileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(JSON.stringify(AppCore.data, null, 2));
            await writable.close();
            if (ind) {
                const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
                ind.textContent = `Сохранено в папку (${now})`;
                ind.style.color = 'var(--success)';
            }
        } catch (err) {
            console.error("Ошибка записи в папку:", err);
            if (ind) { ind.textContent = 'Ошибка записи!'; ind.style.color = 'var(--danger)'; }
        }
    },

    async manualSave() {
        if (typeof AppCore.saveLocal === 'function') AppCore.saveLocal();
        if (this.dirHandle) {
            await this.saveToFolder();
            alert("Данные успешно сохранены в рабочую папку!");
        } else {
            alert("Данные сохранены в память браузера. Чтобы сохранить в файл, подключите рабочую папку.");
        }
    },

    async createBackup() {
        if (!this.dirHandle) return alert("Сначала подключите рабочую папку на стартовом экране!");
        try {
            const backupDir = await this.dirHandle.getDirectoryHandle('Резерв', { create: true });
            const dateStr = new Date().toISOString().slice(0, 10);
            const backupFile = await backupDir.getFileHandle(`backup_${dateStr}.json`, { create: true });
            const writable = await backupFile.createWritable();
            await writable.write(JSON.stringify(AppCore.data, null, 2));
            await writable.close();
            alert(`Резервная копия создана: Резерв/backup_${dateStr}.json`);
        } catch (err) {
            alert("Не удалось создать резервную копию: " + err.message);
        }
    }
    ,
    importJsonFile() {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.json';
        inp.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    if (parsed && Array.isArray(parsed.profiles)) {
                        AppCore.data = parsed;
                        AppCore.triggerDataChange();
                        AppCore.renderProfiles();
                        alert("База успешно восстановлена! Найдено профилей: " + parsed.profiles.length);
                    } else {
                        alert("В этом файле не найдена структура профилей.");
                    }
                } catch (err) {
                    alert("Ошибка чтения файла: " + err.message);
                }
            };
            reader.readAsText(file);
        };
        inp.click();
    }
};

