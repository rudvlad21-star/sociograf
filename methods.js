const AppMethods = {
    gradeFilter: 'all',
    editingMethodId: null,
    designerMethodId: null,

    getLibrary() {
        const prof = AppCore.getCurrentProfile();
        if (!prof) return [];
        if (!prof.methodsLibrary) {
            prof.methodsLibrary = JSON.parse(JSON.stringify(DEFAULT_METHODS_DB));
            AppCore.triggerDataChange();
        }
        return prof.methodsLibrary;
    },

    render() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        if (!cls.assignedMethods) cls.assignedMethods = [];

        const lib = this.getLibrary();
        const container = document.getElementById('tab-methods');
        const filteredLib = this.gradeFilter === 'all' ? lib : lib.filter(m => m.grades.includes(this.gradeFilter));

        container.innerHTML = `
            <div class="toolbar-row" style="justify-content:space-between;">
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <b>Фильтр по параллелям:</b>
                    <button class="btn ${this.gradeFilter === 'all' ? 'btn-primary' : 'btn-outline'}" onclick="AppMethods.setGradeFilter('all')">Все (${lib.length})</button>
                    <button class="btn ${this.gradeFilter === '1–4' ? 'btn-primary' : 'btn-outline'}" onclick="AppMethods.setGradeFilter('1–4')">1–4 кл.</button>
                    <button class="btn ${this.gradeFilter === '5–9' ? 'btn-primary' : 'btn-outline'}" onclick="AppMethods.setGradeFilter('5–9')">5–9 кл.</button>
                    <button class="btn ${this.gradeFilter === '10–11' ? 'btn-primary' : 'btn-outline'}" onclick="AppMethods.setGradeFilter('10–11')">10–11 кл.</button>
                </div>
                <button class="btn btn-success" onclick="AppMethods.createCustomMethod()">+ Создать свою методику</button>
            </div>

            <div class="demo-box" style="margin-top:0; margin-bottom:20px; border-color:var(--primary);">
                <h4 style="margin-top:0; color:var(--primary);">📌 Методики, выбранные для класса ${cls.name} (${cls.assignedMethods.length}):</h4>
                ${cls.assignedMethods.length === 0 
                    ? '<p style="color:var(--muted); margin:0;">Пока ни одна методика не выбрана. Отметьте нужные методики в каталоге ниже.</p>'
                    : `<div style="display:flex; flex-direction:column; gap:8px;">
                        ${cls.assignedMethods.map(mId => {
                            const m = lib.find(item => item.id === mId);
                            if (!m) return '';
                            return `
                                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:var(--bg); padding:10px 14px; border-radius:8px; border:1px solid var(--border);">
                                    <div><b>${m.title}</b> <span class="note-tag">${m.layout === '2-per-page' ? '2 на лист А4' : '1 на лист А4'}</span></div>
                                    <div style="display:flex; gap:6px;">
                                        <button class="btn btn-primary" style="padding:5px 10px; font-size:13px;" onclick="AppMethods.openDesigner('${m.id}')">🖨️ Конструктор бланка и печать</button>
                                        <button class="btn btn-outline" style="padding:5px 10px; font-size:13px;" onclick="AppMethods.openEditor('${m.id}')">⚙️ Шкалы / Скан</button>
                                        <button class="btn btn-outline" style="padding:5px 10px; font-size:13px; color:var(--danger);" onclick="AppMethods.toggleAssign('${m.id}')">Убрать</button>
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>`
                }
            </div>

            <h4>Каталог методик:</h4>
            <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap:12px;">
                ${filteredLib.map(m => {
                    const isAssigned = cls.assignedMethods.includes(m.id);
                    return `
                        <div class="class-card" style="cursor:default; display:flex; flex-direction:column; justify-content:space-between; border-color:${isAssigned ? 'var(--success)' : 'var(--border)'};">
                            <div>
                                <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:6px;">
                                    <span class="note-tag">${m.grades}</span>
                                    <span style="font-size:12px; color:var(--muted);">${m.layout === '2-per-page' ? '📄 2 на лист' : '📄 1 на лист'}</span>
                                </div>
                                <h4 style="margin:4px 0 8px 0; font-size:15px;">${m.title}</h4>
                            </div>
                            <div style="display:flex; gap:6px;">
                                <button class="btn ${isAssigned ? 'btn-success' : 'btn-primary'}" style="flex:1; font-size:13px;" onclick="AppMethods.toggleAssign('${m.id}')">
                                    ${isAssigned ? '✔ Назначено классу' : '+ Раздать классу'}
                                </button>
                                <button class="btn btn-outline" style="padding:6px 10px;" onclick="AppMethods.openEditor('${m.id}')">⚙️</button>
                                <button class="btn btn-outline" style="padding:6px 10px;" onclick="AppMethods.openDesigner('${m.id}')">🖨️</button>
                            </div>
                        </div>`;
                }).join('')}
            </div>
        `;
    },
    setGradeFilter(f) { this.gradeFilter = f; this.render(); },

    toggleAssign(methodId) {
        const cls = AppClasses.getCurrentClass();
        const idx = cls.assignedMethods.indexOf(methodId);
        if (idx === -1) cls.assignedMethods.push(methodId);
        else cls.assignedMethods.splice(idx, 1);
        AppCore.triggerDataChange();
        this.render();
    },

    createCustomMethod() {
        const title = prompt("Введите название новой методики:");
        if (!title || !title.trim()) return;
        const prof = AppCore.getCurrentProfile();
        const newM = {
            id: 'custom_' + Date.now(),
            title: title.trim(),
            grades: '1–11 классы',
            layout: '2-per-page',
            type: 'questions',
            instruction: 'Ответь на вопросы, поставив крестик в нужном квадратике.',
            questions: [{ q: '1. Пример вопроса', opts: [{ t: 'Да', s: 1 }, { t: 'Нет', s: 0 }] }],
            levels: [{ min: 1, max: 10, label: 'Высокий уровень', risk: false }, { min: 0, max: 0, label: 'Низкий уровень', risk: true }]
        };
        prof.methodsLibrary.unshift(newM);
        AppCore.triggerDataChange();
        this.render();
        this.openEditor(newM.id);
    },

    openEditor(methodId) {
        this.editingMethodId = methodId;
        const m = this.getLibrary().find(item => item.id === methodId);
        if (!m) return;

        let modal = document.getElementById('modal-method-editor');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-method-editor';
            modal.className = 'modal open';
            document.body.appendChild(modal);
        }

        modal.innerHTML = `
            <div class="modal-content" style="width:740px; max-width:96vw; max-height:90vh; overflow-y:auto;">
                <div class="modal-header">
                    <h3>Настройка методики и шкал</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-method-editor').remove()">✖</button>
                </div>
                <div class="settings-section">
                    <label>Название: <input type="text" value="${m.title}" onchange="AppMethods.updateMethodField('title', this.value)" style="width:70%;"></label>
                    <label>Формат печати:
                        <select onchange="AppMethods.updateMethodField('layout', this.value)">
                            <option value="2-per-page" ${m.layout === '2-per-page' ? 'selected' : ''}>2 экземпляра на 1 лист А4</option>
                            <option value="1-per-page" ${m.layout === '1-per-page' ? 'selected' : ''}>1 экземпляр на лист А4</option>
                        </select>
                    </label>
                    <label>Инструкция: <textarea rows="2" onchange="AppMethods.updateMethodField('instruction', this.value)">${m.instruction}</textarea></label>
                </div>
                <div class="settings-section">
                    <h4>Свой рисунок / скан (JPEG, PNG для проективных методик)</h4>
                    <div style="display:flex; gap:10px; align-items:center;">
                        <input type="file" accept="image/*" onchange="AppMethods.uploadScanImage(event)">
                        ${m.scanImage ? `<button class="btn btn-outline" style="color:var(--danger);" onclick="AppMethods.removeScanImage()">Удалить картинку</button>` : ''}
                    </div>
                    ${m.scanImage ? `<img src="${m.scanImage}" style="max-height:150px; border:1px solid var(--border); margin-top:8px; object-fit:contain;">` : ''}
                </div>
                <div class="settings-section">
                    <h4>Шкалы интерпретации баллов</h4>
                    ${m.levels.map((lvl, idx) => `
                        <div style="display:flex; gap:6px; align-items:center; margin-bottom:4px;">
                            <span>От</span><input type="number" value="${lvl.min}" onchange="AppMethods.updateLevel(${idx}, 'min', Number(this.value))" style="width:55px;">
                            <span>до</span><input type="number" value="${lvl.max}" onchange="AppMethods.updateLevel(${idx}, 'max', Number(this.value))" style="width:55px;">
                            <input type="text" value="${lvl.label}" onchange="AppMethods.updateLevel(${idx}, 'label', this.value)" style="flex:1;">
                            <label style="font-size:12px;"><input type="checkbox" ${lvl.risk ? 'checked' : ''} onchange="AppMethods.updateLevel(${idx}, 'risk', this.checked)"> Риск</label>
                            <button class="delete-prof-btn" style="position:static;" onclick="AppMethods.removeLevel(${idx})">✖</button>
                        </div>`).join('')}
                    <button class="btn btn-outline" onclick="AppMethods.addLevel()" style="align-self:flex-start;">+ Добавить диапазон</button>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-primary" onclick="document.getElementById('modal-method-editor').remove(); AppMethods.render();">Готово</button>
                </div>
            </div>`;
    },

    updateMethodField(f, v) { const m = this.getLibrary().find(i => i.id === this.editingMethodId); if (m) { m[f] = v; AppCore.triggerDataChange(); } },
    uploadScanImage(e) {
        const file = e.target.files.at(0); if (!file) return;
        const r = new FileReader();
        r.onload = (ev) => { const m = this.getLibrary().find(i => i.id === this.editingMethodId); if (m) { m.scanImage = ev.target.result; AppCore.triggerDataChange(); this.openEditor(m.id); } };
        r.readAsDataURL(file);
    },
    removeScanImage() { const m = this.getLibrary().find(i => i.id === this.editingMethodId); if (m) { m.scanImage = ''; AppCore.triggerDataChange(); this.openEditor(m.id); } },
    updateLevel(idx, f, v) { const m = this.getLibrary().find(i => i.id === this.editingMethodId); if (m) { m.levels[idx][f] = v; AppCore.triggerDataChange(); } },
    addLevel() { const m = this.getLibrary().find(i => i.id === this.editingMethodId); if (m) { m.levels.push({ min: 0, max: 5, label: 'Новый уровень', risk: false }); AppCore.triggerDataChange(); this.openEditor(m.id); } },
    removeLevel(idx) { const m = this.getLibrary().find(i => i.id === this.editingMethodId); if (m && m.levels.length > 1) { m.levels.splice(idx, 1); AppCore.triggerDataChange(); this.openEditor(m.id); } },
    openDesigner(methodId) {
        this.designerMethodId = methodId;
        const m = this.getLibrary().find(item => item.id === methodId);
        if (!m) return;

        if (!m.blankBlocks) m.blankBlocks = this.buildDefaultBlocks(m);
        if (!m.blankStyle) {
            m.blankStyle = { fontFamily: 'sans-serif', fontSize: 11, borderWidth: 1.5, showNameField: true, showDateField: true };
        }
        if (!m.blankStyle.borderWidth) m.blankStyle.borderWidth = 1.5;

        let modal = document.getElementById('modal-blank-designer');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-blank-designer';
            modal.className = 'modal open';
            document.body.appendChild(modal);
        }

        const st = m.blankStyle;
        modal.innerHTML = `
            <div class="modal-content" style="width:1200px; max-width:98vw; height:94vh; display:flex; flex-direction:column; padding:14px;">
                <div class="modal-header" style="margin-bottom:8px;">
                    <h3>Конструктор бланка: ${m.title}</h3>
                    <div style="display:flex; gap:8px;">
                        <button class="btn btn-outline" onclick="AppMethods.resetBlankBlocks()">↺ Сбросить к шаблону</button>
                        <button class="btn btn-success" onclick="AppMethods.printBlank()">🖨️ Печать бланка (А4)</button>
                        <button class="close-btn" onclick="document.getElementById('modal-blank-designer').remove(); AppMethods.render();" style="margin-left:10px;">✖</button>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: 280px 1fr; gap:15px; flex:1; overflow:hidden;">
                    <div style="background:var(--bg); padding:12px; border-radius:8px; overflow-y:auto; font-size:13px; display:flex; flex-direction:column; gap:10px;">
                        <label>Компоновка на листе А4:
                            <select onchange="AppMethods.updateBlankLayout(this.value)">
                                <option value="2-per-page" ${m.layout === '2-per-page' ? 'selected' : ''}>2 экземпляра на лист (авто-дубль)</option>
                                <option value="1-per-page" ${m.layout === '1-per-page' ? 'selected' : ''}>1 экземпляр на целый лист</option>
                            </select>
                        </label>

                        <label>Шрифт текста:
                            <select onchange="AppMethods.updateBlankStyle('fontFamily', this.value)">
                                <option value="sans-serif" ${st.fontFamily === 'sans-serif' ? 'selected' : ''}>Рубленый (без засечек)</option>
                                <option value="serif" ${st.fontFamily === 'serif' ? 'selected' : ''}>Классический (с засечками)</option>
                                <option value="monospace" ${st.fontFamily === 'monospace' ? 'selected' : ''}>Печатный (моноширинный)</option>
                                <option value="cursive" ${st.fontFamily === 'cursive' ? 'selected' : ''}>Рукописный / школьный</option>
                            </select>
                        </label>

                        <label>Размер шрифта (кегль): <b><span id="lbl-blank-fs">${st.fontSize}</span> pt</b>
                            <input type="range" min="8" max="18" step="0.5" value="${st.fontSize}" oninput="document.getElementById('lbl-blank-fs').textContent=this.value; AppMethods.updateBlankStyle('fontSize', Number(this.value))">
                        </label>

                        <label>Толщина границ (рамок): <b><span id="lbl-blank-bw">${st.borderWidth}</span> px</b>
                            <input type="range" min="0.5" max="4" step="0.5" value="${st.borderWidth}" oninput="document.getElementById('lbl-blank-bw').textContent=this.value; AppMethods.updateBlankStyle('borderWidth', Number(this.value))">
                        </label>

                        <div style="border-top:1px solid var(--border); padding-top:8px; display:flex; flex-direction:column; gap:6px;">
                            <b>Поля в шапке бланка:</b>
                            <label><input type="checkbox" ${st.showNameField ? 'checked' : ''} onchange="AppMethods.updateBlankStyle('showNameField', this.checked)"> Строка «ФИО, класс»</label>
                            <label><input type="checkbox" ${st.showDateField ? 'checked' : ''} onchange="AppMethods.updateBlankStyle('showDateField', this.checked)"> Строка «Дата»</label>
                        </div>

                        <button class="btn btn-outline" style="width:100%;" onclick="AppMethods.addTextBlock()">+ Добавить текстовый блок</button>
                    </div>

                    <div id="blank-preview-area" style="background:#cbd5e1; padding:20px; border-radius:8px; overflow-y:auto; display:flex; justify-content:center;">
                        ${this.renderSheetHTML(m)}
                    </div>
                </div>
            </div>`;
    },

    buildDefaultBlocks(m) {
        const blocks = [
            { id: 'b_title', kind: 'title', text: m.title },
            { id: 'b_inst', kind: 'instruction', text: m.instruction }
        ];
        if (m.scanImage) {
            blocks.push({ id: 'b_img', kind: 'image' });
        }
        if (m.type.startsWith('grid_')) {
            blocks.push({ id: 'b_grid', kind: 'answer_grid', count: m.questions.length });
        } else {
            blocks.push({ id: 'b_qlist', kind: 'questions_table' });
        }
        return blocks;
    },
    renderSheetHTML(m) {
        const st = m.blankStyle;
        const isTwo = m.layout === '2-per-page';
        const bw = st.borderWidth || 1.5;

        const renderCopy = (isMirrorCopy) => {
            let headerHtml = '';
            if (st.showNameField || st.showDateField) {
                headerHtml = `<div style="display:flex; justify-content:space-between; border-bottom:${bw}px solid #000; padding-bottom:3px; margin-bottom:6px; font-size:${st.fontSize}pt; font-family:${st.fontFamily}; width:100%;">
                    ${st.showNameField ? '<span>ФИО: _________________________ Класс: ____</span>' : '<span></span>'}
                    ${st.showDateField ? '<span>Дата: «___» ______ 202__ г.</span>' : ''}
                </div>`;
            }

            const blocksHtml = m.blankBlocks.map((b, idx) => {
                const controls = !isMirrorCopy ? `
                    <div class="no-print" style="position:absolute; right:2px; top:2px; background:#f1f5f9; border:1px solid #94a3b8; border-radius:4px; padding:1px 4px; display:flex; gap:3px; font-size:11px; z-index:5;">
                        <button onclick="AppMethods.moveBlock(${idx}, -1)" style="border:none; background:none; cursor:pointer;">↑</button>
                        <button onclick="AppMethods.moveBlock(${idx}, 1)" style="border:none; background:none; cursor:pointer;">↓</button>
                        <button onclick="AppMethods.deleteBlock(${idx})" style="border:none; background:none; color:red; cursor:pointer;">✖</button>
                    </div>` : '';

                let inner = '';
                if (b.kind === 'title') {
                    inner = `<div ${!isMirrorCopy ? `contenteditable="true" onclick="this.focus()" onblur="AppMethods.editBlockText(${idx}, this.innerText)"` : ''} style="cursor:text; font-weight:bold; text-align:center; font-size:${st.fontSize + 1.5}pt; font-family:${st.fontFamily}; margin-bottom:4px;">${b.text}</div>`;
                } else if (b.kind === 'instruction' || b.kind === 'custom_text') {
                    inner = `<div ${!isMirrorCopy ? `contenteditable="true" onclick="this.focus()" onblur="AppMethods.editBlockText(${idx}, this.innerText)"` : ''} style="cursor:text; min-height:18px; padding:2px 4px; font-style:${b.kind === 'instruction' ? 'italic' : 'normal'}; margin-bottom:6px; font-size:${st.fontSize - 0.5}pt; font-family:${st.fontFamily};">${b.text}</div>`;
                } else if (b.kind === 'image') {
                    inner = m.scanImage
                        ? `<div style="text-align:center; margin:4px 0;"><img src="${m.scanImage}" style="max-height:${isTwo ? '125px' : '250px'}; max-width:100%; border:${bw}px solid #000;"></div>`
                        : `<div style="text-align:center; padding:12px; border:${bw}px dashed #666; font-size:9pt; font-family:${st.fontFamily};">Место для рисунка (загрузите свой JPEG/PNG через кнопку ⚙️)</div>`;
                } else if (b.kind === 'answer_grid') {
                    let cells = '';
                    for (let i = 1; i <= b.count; i++) {
                        cells += `<div style="border:${bw}px solid #000; padding:2px; text-align:center; font-size:${Math.max(8, st.fontSize - 2)}pt; font-family:${st.fontFamily};">
                            <div style="background:#e5e7eb; font-weight:bold; border-bottom:${bw}px solid #000;">${i}</div>
                            <div style="padding-top:2px;">☐ Да &nbsp; ☐ Нет</div>
                        </div>`;
                    }
                    inner = `<div style="display:grid; grid-template-columns: repeat(8, 1fr); gap:3px; margin-top:4px; width:100%;">${cells}</div>`;
                } else if (b.kind === 'questions_table') {
                    const maxOptLen = Math.max(...m.questions.map(q => q.opts.map(o => o.t).join('').length));
                    const qWidth = maxOptLen <= 14 ? '72%' : '54%';
                    const aWidth = maxOptLen <= 14 ? '28%' : '46%';

                    inner = `<table style="width:100%; table-layout:fixed; border-collapse:collapse; font-size:${st.fontSize}pt; font-family:${st.fontFamily}; border:${bw}px solid #000;">
                        ${m.questions.map((q, qIdx) => `
                            <tr style="background:${qIdx % 2 === 1 ? '#f1f5f9' : '#ffffff'}; border-bottom:${bw}px solid #000;">
                                <td style="border-right:${bw}px solid #000; padding:4px 6px; width:${qWidth}; word-wrap:break-word; vertical-align:middle; font-family:${st.fontFamily};">${q.q}</td>
                                <td style="padding:4px 6px; width:${aWidth}; vertical-align:middle; font-family:${st.fontFamily};">
                                    <div style="display:flex; flex-direction:${maxOptLen > 24 ? 'column' : 'row'}; flex-wrap:wrap; gap:4px; justify-content:space-around;">
                                        ${q.opts.map(o => `
                                            <span style="display:inline-flex; align-items:center; gap:5px; border:${bw}px solid #000; border-radius:4px; padding:2px 6px; background:#fff; font-weight:600; font-family:${st.fontFamily};">
                                                <span style="display:inline-block; width:11px; height:11px; border:${bw}px solid #000; background:#fff; flex-shrink:0;"></span> ${o.t}
                                            </span>
                                        `).join('')}
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </table>`;
                }

                return `<div style="position:relative; width:100%; box-sizing:border-box; ${!isMirrorCopy ? 'border:1px dashed transparent;' : ''}" onmouseover="if(!${isMirrorCopy}) this.style.borderColor='#3b82f6'" onmouseout="this.style.borderColor='transparent'">${controls}${inner}</div>`;
            }).join('');

            return `
                <div style="width:100%; box-sizing:border-box; font-family:${st.fontFamily}; font-size:${st.fontSize}pt; color:#000000; ${isTwo ? 'height:134mm; overflow:hidden;' : 'min-height:270mm;'}">
                    ${headerHtml}
                    ${blocksHtml}
                </div>
            `;
        };

        return `
            <div id="printable-a4-sheet" style="width:210mm; min-height:297mm; background:#ffffff; padding:8mm 10mm; box-shadow:0 4px 15px rgba(0,0,0,0.2); box-sizing:border-box; overflow:hidden;">
                ${renderCopy(false)}
                ${isTwo ? `<div style="border-top:${bw}px dashed #000; margin:5mm 0; text-align:center; font-size:8.5pt; color:#555;">✂ линия отреза</div>${renderCopy(true)}` : ''}
            </div>`;
    },

    refreshPreview() {
        const m = this.getLibrary().find(item => item.id === this.designerMethodId);
        const area = document.getElementById('blank-preview-area');
        if (m && area) area.innerHTML = this.renderSheetHTML(m);
    },
    updateBlankLayout(val) { const m = this.getLibrary().find(i => i.id === this.designerMethodId); if (m) { m.layout = val; AppCore.triggerDataChange(); this.refreshPreview(); } },
    updateBlankStyle(key, val) { const m = this.getLibrary().find(i => i.id === this.designerMethodId); if (m) { m.blankStyle[key] = val; AppCore.triggerDataChange(); this.refreshPreview(); } },
    editBlockText(idx, txt) { const m = this.getLibrary().find(i => i.id === this.designerMethodId); if (m && m.blankBlocks[idx]) { m.blankBlocks[idx].text = txt; AppCore.triggerDataChange(); if (m.layout === '2-per-page') this.refreshPreview(); } },
    moveBlock(idx, dir) { const m = this.getLibrary().find(i => i.id === this.designerMethodId); const t = idx + dir; if (!m || t < 0 || t >= m.blankBlocks.length) return; [m.blankBlocks[idx], m.blankBlocks[t]] = [m.blankBlocks[t], m.blankBlocks[idx]]; AppCore.triggerDataChange(); this.refreshPreview(); },
    deleteBlock(idx) { const m = this.getLibrary().find(i => i.id === this.designerMethodId); if (m) { m.blankBlocks.splice(idx, 1); AppCore.triggerDataChange(); this.refreshPreview(); } },
    addTextBlock() { const m = this.getLibrary().find(i => i.id === this.designerMethodId); if (m) { m.blankBlocks.push({ id: 'b_' + Date.now(), kind: 'custom_text', text: 'Новый блок (нажмите для правки)' }); AppCore.triggerDataChange(); this.refreshPreview(); } },
    resetBlankBlocks() { const m = this.getLibrary().find(i => i.id === this.designerMethodId); if (m) { m.blankBlocks = this.buildDefaultBlocks(m); AppCore.triggerDataChange(); this.refreshPreview(); } },
    printBlank() {
        const sheet = document.getElementById('printable-a4-sheet'); if (!sheet) return;
        const win = window.open('', '_blank');
        win.document.write(`<html><head><title>Печать бланка</title><style>@page { size: A4; margin: 0; } body { margin: 0; } .no-print { display: none !important; }</style></head><body>${sheet.outerHTML}</body></html>`);
        win.document.close(); win.focus(); setTimeout(() => { win.print(); win.close(); }, 300);
    }
};

