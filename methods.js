const AppMethods = {
    printSheet: {
        front: [],
        back: [],
        fontFamily: "'Times New Roman', serif",
        fontSize: 13,
        lineHeight: 1.35,
        marginMm: 10,
        flipEdge: 'long'
    },
    showHiddenPanel: false,
    selectedItemKeys: [],
    directEditText: false,

    getAllMethods() {
        const prof = AppCore.getCurrentProfile();
        const hidden = prof?.hiddenMethodIds || [];
        const overrides = prof?.methodOverrides || {};
        const base = (typeof METHODS_LIBRARY !== 'undefined' ? METHODS_LIBRARY : [])
            .filter(m => !hidden.includes(m.id))
            .map(m => overrides[m.id] ? { ...m, ...overrides[m.id] } : m);
        const custom = (prof?.customMethods || []).filter(m => !hidden.includes(m.id));
        return [...base, ...custom];
    },

    getHiddenMethods() {
        const prof = AppCore.getCurrentProfile();
        const hidden = prof?.hiddenMethodIds || [];
        const allBase = [
            ...(typeof METHODS_LIBRARY !== 'undefined' ? METHODS_LIBRARY : []),
            ...(prof?.customMethods || [])
        ];
        return allBase.filter(m => hidden.includes(m.id));
    },

    getLibrary() {
        return this.getAllMethods();
    },

    openDesigner(id) {
        return this.openMethodEditor(id);
    },

    hideMethodForMe(mId) {
        const prof = AppCore.getCurrentProfile();
        if (!prof) return;
        if (!Array.isArray(prof.hiddenMethodIds)) prof.hiddenMethodIds = [];
        if (!prof.hiddenMethodIds.includes(mId)) {
            prof.hiddenMethodIds.push(mId);
            AppCore.triggerDataChange();
            this.render();
        }
    },

    unhideMethodForMe(mId) {
        const prof = AppCore.getCurrentProfile();
        if (!prof || !Array.isArray(prof.hiddenMethodIds)) return;
        prof.hiddenMethodIds = prof.hiddenMethodIds.filter(id => id !== mId);
        AppCore.triggerDataChange();
        this.render();
    },

    render() {
        const cls = AppClasses.getCurrentClass();
        const container = document.getElementById('tab-methods');
        if (!cls || !container) return;

        const all = this.getAllMethods();
        const hiddenList = this.getHiddenMethods();
        const selectedIds = cls.selectedMethods || cls.assignedMethods || [];
        const categories = [...new Set(all.map(m => m.category))];

        container.innerHTML = ` ${AppCore.renderHint('tab_methods', 'Отметьте несколько методик галочками и нажмите <b>«🖨️ Конструктор печати А4»</b>, чтобы разместить их на лицевой и оборотной сторонах листа (включая 2 бланка на А4).')}
            ${AppCore.renderHint('methods_hint', 'Назначьте методики классу, откройте визуальный редактор А4 (✏️) для настройки и живого предпросмотра листов или соберите двусторонний бланк.')}
            <div class="toolbar-row" style="justify-content:space-between; margin-bottom:14px;">
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button class="btn btn-primary" onclick="AppMethods.openPrintComposer()">🖨️ Конструктор двусторонней печати А4 (${this.printSheet.front.length + this.printSheet.back.length})</button>
                    <button class="btn btn-outline" onclick="AppMethods.openMethodEditor(null)">➕ Создать свою методику</button>
                    ${hiddenList.length > 0 ? `
                        <button class="btn btn-outline" onclick="AppMethods.showHiddenPanel = !AppMethods.showHiddenPanel; AppMethods.render();">
                            👁️ Скрытые у меня (${hiddenList.length})
                        </button>` : ''}
                </div>
                <span style="font-size:13px; color:var(--muted);">Выбрано для класса: <b>${selectedIds.length}</b></span>
            </div>

            ${this.showHiddenPanel && hiddenList.length > 0 ? `
                <div class="card" style="padding:12px; margin-bottom:14px; background:var(--bg); cursor:default;">
                    <div style="font-weight:600; margin-bottom:8px; font-size:13px;">Методики, скрытые только в вашем профиле (у коллег они видны):</div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        ${hiddenList.map(hm => `
                            <button class="btn btn-outline" style="font-size:12px; padding:4px 10px;" onclick="AppMethods.unhideMethodForMe('${hm.id}')">
                                ↩️ Вернуть: ${hm.title}
                            </button>`).join('')}
                    </div>
                </div>` : ''}

            ${categories.map(cat => {
                const items = all.filter(m => m.category === cat);
                return `
                    <div style="margin-bottom:18px;">
                        <h4 style="margin:0 0 8px 0; color:var(--primary); border-bottom:1px solid var(--border); padding-bottom:4px;">${cat}</h4>
                        <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap:10px;">
                            ${items.map(m => {
                                const isSel = selectedIds.includes(m.id);
                                return `
                                    <div class="card" style="padding:12px; border:2px solid ${isSel ? 'var(--primary)' : 'var(--border)'}; cursor:default; display:flex; flex-direction:column; justify-content:space-between;">
                                        <div>
                                            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                                                <b style="font-size:14px; line-height:1.3;">${m.title}</b>
                                                <span class="badge" style="font-size:11px; white-space:nowrap;">${m.age || ''}</span>
                                            </div>
                                            <div style="font-size:12px; color:var(--muted); margin-top:6px;">
                                                Вопросов: <b>${(m.questions || []).length}</b> &nbsp;|&nbsp; Шкал: <b>${(m.levels || []).length}</b>
                                            </div>
                                        </div>
                                        <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:10px; border-top:1px solid var(--border); padding-top:8px;">
                                            <button class="btn ${isSel ? 'btn-success' : 'btn-outline'}" style="padding:4px 8px; font-size:12px; flex:1;" onclick="AppMethods.toggleMethod('${m.id}')">
                                                ${isSel ? '✔ Назначена' : '+ Классу'}
                                            </button>
                                            <button class="btn btn-outline" style="padding:4px 7px; font-size:12px;" onclick="AppMethods.quickAddToPrint('${m.id}', 'front')" title="На лицевую сторону А4">🖨️ Лицо</button>
                                            <button class="btn btn-outline" style="padding:4px 7px; font-size:12px;" onclick="AppMethods.quickAddToPrint('${m.id}', 'back')" title="На оборотную сторону А4">🔄 Оборот</button>
                                            <button class="btn btn-outline" style="padding:4px 7px; font-size:12px;" onclick="AppMethods.openMethodEditor('${m.id}')" title="Визуальный редактор А4 и настройки">✏️</button>
                                            <button class="btn btn-outline" style="padding:4px 7px; font-size:12px; color:var(--muted);" onclick="AppMethods.hideMethodForMe('${m.id}')" title="Скрыть эту методику только в моём профиле">👁️‍🗨️</button>
                                        </div>
                                    </div>`;
                            }).join('')}
                        </div>
                    </div>`;
            }).join('')}
        `;
    },

    toggleMethod(mId) {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        if (!Array.isArray(cls.selectedMethods)) cls.selectedMethods = [];
        const idx = cls.selectedMethods.indexOf(mId);
        if (idx === -1) cls.selectedMethods.push(mId);
        else cls.selectedMethods.splice(idx, 1);
        cls.assignedMethods = [...cls.selectedMethods];
        AppCore.triggerDataChange();
        this.render();
    },

    quickAddToPrint(mId, side = 'front') {
        this.printSheet[side].push({
            uid: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            methodId: mId,
            showHeader: true,
            showInstr: true,
            cutAfter: this.printSheet[side].length === 0,
            mode: 'full'
        });
        this.render();
        this.openPrintComposer();
    },

    openPrintComposer() {
        document.querySelectorAll('#modal-print-composer').forEach(el => el.remove());
        const modal = document.createElement('div');
        modal.id = 'modal-print-composer';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
        document.body.appendChild(modal);
        this.renderPrintComposerModal();
    },
    renderPrintComposerModal() {
        const modal = document.getElementById('modal-print-composer');
        if (!modal) return;
        const all = this.getAllMethods();
        const s = this.printSheet;

        const renderSideList = (sideKey, sideTitle) => {
            const list = s[sideKey];
            return `
                <div style="border:1px solid var(--border); border-radius:8px; padding:10px; background:var(--bg);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px; flex-wrap:wrap;">
                        <b style="font-size:14px;">${sideTitle} (${list.length})</b>
                        <div style="display:flex; gap:6px;">
                            <select id="add-select-${sideKey}" style="padding:4px 8px; font-size:12px; max-width:240px;">
                                ${all.map(m => `<option value="${m.id}">${m.title}</option>`).join('')}
                            </select>
                            <button class="btn btn-primary" style="padding:4px 10px; font-size:12px;" onclick="AppMethods.addFromSelect('${sideKey}')">+ Добавить</button>
                        </div>
                    </div>
                    ${list.length === 0 ? '<div style="font-size:12px; color:var(--muted); padding:8px;">Пусто. Добавьте методику (можно дважды одну и ту же на пол-листа).</div>' : list.map((item, idx) => {
                        const m = all.find(x => x.id === item.methodId);
                        if (!m) return '';
                        const isLarge = (m.questions || []).length >= 25;
                        return `
                            <div style="background:var(--card); border:1px solid var(--border); border-radius:6px; padding:8px; margin-bottom:6px; font-size:12.5px;">
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
                                    <b>${idx + 1}. ${m.title}</b>
                                    <button class="close-btn" style="font-size:11px; padding:2px 6px;" onclick="AppMethods.removePrintItem('${sideKey}', ${idx})">✖</button>
                                </div>
                                <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
                                    <label style="cursor:pointer;"><input type="checkbox" ${item.showHeader ? 'checked' : ''} onchange="AppMethods.togglePrintProp('${sideKey}', ${idx}, 'showHeader', this.checked)"> Шапка ФИО/Дата</label>
                                    <label style="cursor:pointer;"><input type="checkbox" ${item.showInstr ? 'checked' : ''} onchange="AppMethods.togglePrintProp('${sideKey}', ${idx}, 'showInstr', this.checked)"> Инструкция</label>
                                    <label style="cursor:pointer;"><input type="checkbox" ${item.cutAfter ? 'checked' : ''} onchange="AppMethods.togglePrintProp('${sideKey}', ${idx}, 'cutAfter', this.checked)"> ✂ Линия разреза снизу</label>
                                    ${isLarge ? `
                                        <select style="padding:2px 6px; font-size:11.5px;" onchange="AppMethods.togglePrintProp('${sideKey}', ${idx}, 'mode', this.value)">
                                            <option value="full" ${item.mode === 'full' ? 'selected' : ''}>Вопросы + ответы рядом</option>
                                            <option value="answers_only" ${item.mode === 'answers_only' ? 'selected' : ''}>Только сетка ответов (1 лист)</option>
                                            <option value="questions_only" ${item.mode === 'questions_only' ? 'selected' : ''}>Только вопросы</option>
                                        </select>` : ''}
                                </div>
                            </div>`;
                    }).join('')}
                </div>`;
        };

        modal.innerHTML = `
            <div class="modal-content" style="width:760px; max-width:96vw; max-height:92vh; overflow-y:auto; padding:18px;">
                <div class="modal-header" style="margin-bottom:12px;">
                    <h3>🖨️ Конструктор двусторонней печати А4</h3>
                    <button class="close-btn" onclick="document.getElementById('modal-print-composer').remove()">✖</button>
                </div>
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-bottom:12px; font-size:12.5px; background:var(--bg); padding:10px; border-radius:8px; border:1px solid var(--border);">
                    <label>Шрифт:
                        <select style="width:100%; margin-top:3px;" onchange="AppMethods.printSheet.fontFamily=this.value">
                            <option value="'Times New Roman', serif" ${s.fontFamily.includes('Times') ? 'selected' : ''}>Times New Roman</option>
                            <option value="Arial, sans-serif" ${s.fontFamily.includes('Arial') ? 'selected' : ''}>Arial (без засечек)</option>
                        </select>
                    </label>
                    <label>Кегль (pt):
                        <input type="number" min="9" max="18" value="${s.fontSize}" style="width:100%; margin-top:3px;" onchange="AppMethods.printSheet.fontSize=Number(this.value)">
                    </label>
                    <label>Поля (мм):
                        <input type="number" min="5" max="25" value="${s.marginMm}" style="width:100%; margin-top:3px;" onchange="AppMethods.printSheet.marginMm=Number(this.value)">
                    </label>
                    <label>Переворот принтера:
                        <select style="width:100%; margin-top:3px;" onchange="AppMethods.printSheet.flipEdge=this.value">
                            <option value="long" ${s.flipEdge === 'long' ? 'selected' : ''}>По длинному краю (стандарт)</option>
                            <option value="short" ${s.flipEdge === 'short' ? 'selected' : ''}>По короткому краю (переворот 180°)</option>
                        </select>
                    </label>
                </div>
                <div style="display:flex; flex-direction:column; gap:12px; margin-bottom:14px;">
                    ${renderSideList('front', '📄 Лицевая сторона листа А4')}
                    ${renderSideList('back', '🔄 Оборотная сторона листа А4 (для двусторонней печати)')}
                </div>
                <div style="display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap;">
                    <button class="btn btn-outline" onclick="AppMethods.clearPrintSheet()">Очистить лист</button>
                    <button class="btn btn-success" onclick="AppMethods.executePrintSheet()">🖨️ Сформировать и распечатать А4</button>
                </div>
            </div>`;
    },

    addFromSelect(sideKey) {
        const sel = document.getElementById(`add-select-${sideKey}`);
        if (!sel) return;
        this.quickAddToPrint(sel.value, sideKey);
    },

    removePrintItem(sideKey, idx) {
        this.printSheet[sideKey].splice(idx, 1);
        this.render();
        this.renderPrintComposerModal();
    },

    togglePrintProp(sideKey, idx, prop, val) {
        this.printSheet[sideKey][idx][prop] = val;
        this.renderPrintComposerModal();
    },

    clearPrintSheet() {
        this.printSheet.front = [];
        this.printSheet.back = [];
        this.render();
        this.renderPrintComposerModal();
    },

    formatOptionBadge(text, styleKey) {
        if (styleKey === 'none') return `<span style="margin-right:6px;">${text}</span>`;
        if (styleKey === 'box') return `<span style="display:inline-block; border:1px solid #000; padding:0 5px; margin:1px 3px;">${text}</span>`;
        if (styleKey === 'oval') return `<span style="display:inline-block; border:1px solid #000; border-radius:999px; padding:0 7px; margin:1px 3px;">${text}</span>`;
        return `<span>( ${text} )</span>`;
    },
    renderMethodElementList(m, item) {
        const layout = m.customLayout || {};
        const ansPos = item.ansPos || layout.ansPos || 'auto';
        const ansStyle = item.ansStyle || layout.ansStyle || 'parens';
        const sepStyle = item.sepStyle || layout.sepStyle || 'dotted';
        const sepWidth = Number(item.sepWidth || layout.sepWidth || 1);
        const sepColor = item.sepColor || layout.sepColor || '#cccccc';
        const imgRotate = Number(item.imgRotate ?? layout.imgRotate ?? 0);
        const imgW = Number(item.imgW || layout.imgW || 0);
        const imgH = Number(item.imgH || layout.imgH || 0);
        const hiddenKeys = layout.hiddenKeys || [];

        const borderBottomCss = sepStyle === 'none' ? 'none' : `${sepWidth}px ${sepStyle} ${sepColor}`;

        const makeEl = (key, html, isTwoColItem = false) => {
            if (hiddenKeys.includes(key)) return null;
            const pos = layout.offsets?.[key] || { x: 0, y: 0 };
            const tr = (pos.x || pos.y) ? `transform: translate(${pos.x}px, ${pos.y}px);` : '';
            return {
                key,
                isTwoColItem,
                html: `<div class="a4-edit-item" data-item="${key}" style="position:relative; ${tr}">${html}</div>`
            };
        };

        const elements = [];

        if (item.showHeader) {
            const el = makeEl('header', `
                <div style="display:flex; justify-content:space-between; border-bottom:1px solid #000; padding-bottom:4px; margin-bottom:6px; font-size:0.95em;">
                    <span>Фамилия, имя ___________________________</span>
                    <span>Класс ______</span>
                    <span>Дата ____________ 202__ г.</span>
                </div>`);
            if (el) elements.push(el);
        }

        const titleEl = makeEl('title', `<div style="font-weight:bold; margin-bottom:3px;">${m.title}</div>`);
        if (titleEl) elements.push(titleEl);

        if (item.showInstr && m.instruction) {
            const instrEl = makeEl('instr', `<div style="font-style:italic; margin-bottom:6px; font-size:0.92em;">${m.instruction}</div>`);
            if (instrEl) elements.push(instrEl);
        }

        const qs = m.questions || [];

        if (m.blankType === 'image_sheet') {
            const wStyle = imgW > 0 ? `width:${imgW}px;` : 'max-width:95%;';
            const hStyle = imgH > 0 ? `height:${imgH}px;` : 'max-height:118mm;';
            const el = makeEl('img_body', `
                <div class="a4-img-wrap" style="display:inline-block; position:relative; margin:8px auto; text-align:center;">
                    <img src="${m.imageFile}" alt="${m.title}" style="${wStyle} ${hStyle} object-fit:fill; border:1px solid #ccc; transform:rotate(${imgRotate}deg); display:block;">
                    <div class="a4-img-resizer no-print" title="Потяните мышкой, чтобы растянуть картинку"
                         style="position:absolute; right:-5px; bottom:-5px; width:12px; height:12px; background:#2563eb; border:2px solid #fff; border-radius:2px; cursor:nwse-resize; z-index:10;"></div>
                </div>`);
            if (el) elements.push(el);
        } else if (m.blankType === 'graphic_lesenka') {
            const steps = Array.from({ length: 7 }, (_, i) => 7 - i);
            const el = makeEl('lesenka_body', `
                <div style="display:flex; justify-content:space-between; align-items:center; margin:6px 0; padding:6px 14px; border:1px solid #999;">
                    <div style="font-size:0.9em; max-width:35%;">↑ <b>7</b> — самые хорошие ребята<br><br>↓ <b>1</b> — самые плохие ребята</div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end;">
                        ${steps.map(st => `<div style="width:${st * 24 + 40}px; height:22px; border-top:2px solid #000; border-left:2px solid #000; padding-left:6px; font-weight:bold;">${st}</div>`).join('')}
                    </div>
                </div>`);
            if (el) elements.push(el);
        } else if (m.blankType === 'table_schulte') {
            const nums = (m.gridNums || '').split(/\s+/).filter(Boolean);
            const rows = Array.from({ length: 5 }, (_, i) => i);
            const el = makeEl('schulte_body', `
                <table style="width:260px; height:260px; margin:8px auto; border-collapse:collapse; text-align:center; font-size:20px; font-weight:bold;">
                    ${rows.map(r => `<tr>${rows.map(c => `<td style="border:2px solid #000; width:52px; height:52px;">${nums[r * 5 + c] || ''}</td>`).join('')}</tr>`).join('')}
                </table>`);
            if (el) elements.push(el);
        } else if (m.blankType === 'drawing_box') {
            const wStyle = imgW > 0 ? `width:${imgW}px;` : 'width:100%;';
            const hStyle = imgH > 0 ? `height:${imgH}px;` : 'height:115mm;';
            const el = makeEl('draw_body', `
                <div class="a4-img-wrap" style="position:relative; border:1.5px solid #000; ${wStyle} ${hStyle} margin:6px 0;">
                    <div class="a4-img-resizer no-print" title="Потяните мышкой, чтобы изменить размер рамки"
                         style="position:absolute; right:-5px; bottom:-5px; width:12px; height:12px; background:#2563eb; border:2px solid #fff; border-radius:2px; cursor:nwse-resize; z-index:10;"></div>
                </div>`);
            if (el) elements.push(el);
        } else if (item.mode === 'answers_only') {
            const opts = m.options || [];
            const gridHtml = `
                <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:4px; font-size:0.88em;">
                    ${qs.map((q, idx) => `
                        <div style="border:1px solid #999; padding:3px 5px; display:flex; justify-content:space-between;">
                            <b>${idx + 1}.</b>
                            <span>${opts.map(o => this.formatOptionBadge(o.label.split('—').at(0).trim(), ansStyle)).join(' ')}</span>
                        </div>`).join('')}
                </div>`;
            const el = makeEl('answers_grid', gridHtml);
            if (el) elements.push(el);
        } else {
            const useTwoCols = qs.length >= 25 && ansPos !== 'below_col' && item.mode !== 'questions_only';
            qs.forEach((q, idx) => {
                const qText = typeof q === 'string' ? q : q.text;
                if (item.mode === 'questions_only') {
                    const el = makeEl(`q_${idx}`, `<div style="margin-bottom:3px; border-bottom:${borderBottomCss}; padding-bottom:2px;">${qText}</div>`, false);
                    if (el) elements.push(el);
                    return;
                }
                const opts = (typeof q === 'object' && Array.isArray(q.opts))
                    ? q.opts.map(o => o.t)
                    : (m.options || []).map(o => o.label.split('(').at(0).trim());
                const totalOptsLen = opts.join(' ').length;
                const effectivePos = ansPos === 'auto' ? (totalOptsLen > 24 ? 'below_row' : 'right') : ansPos;

                let innerQ = '';
                if (effectivePos === 'below_col') {
                    innerQ = `
                        <div style="margin-bottom:4px; border-bottom:${borderBottomCss}; padding-bottom:3px;">
                            <div style="margin-bottom:2px;">${qText}</div>
                            <div style="padding-left:12px; font-weight:600; display:flex; flex-direction:column; gap:2px;">
                                ${opts.map(o => `<div>${this.formatOptionBadge(o, ansStyle)}</div>`).join('')}
                            </div>
                        </div>`;
                } else if (effectivePos === 'below_row') {
                    innerQ = `
                        <div style="margin-bottom:4px; border-bottom:${borderBottomCss}; padding-bottom:3px;">
                            <div style="margin-bottom:2px;">${qText}</div>
                            <div style="padding-left:8px; font-weight:600; display:flex; flex-wrap:wrap; gap:4px 10px;">
                                ${opts.map(o => `<span>${this.formatOptionBadge(o, ansStyle)}</span>`).join('')}
                            </div>
                        </div>`;
                } else {
                    innerQ = `
                        <div style="margin-bottom:3px; border-bottom:${borderBottomCss}; padding-bottom:2px; display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">
                            <span style="flex:1;">${qText}</span>
                            <span style="font-weight:600; text-align:right; white-space:nowrap;">${opts.map(o => this.formatOptionBadge(o, ansStyle)).join(' ')}</span>
                        </div>`;
                }
                const el = makeEl(`q_${idx}`, innerQ, useTwoCols);
                if (el) elements.push(el);
            });
        }

        if (m.footerNote) {
            const el = makeEl('footer', `<div style="margin-top:6px; white-space:pre-line; font-size:0.95em;">${m.footerNote}</div>`);
            if (el) elements.push(el);
        }

        (layout.freeNotes || []).forEach(fn => {
            const el = makeEl(fn.id, `<div style="padding:4px 6px; border:1px dashed #94a3b8; display:inline-block; min-width:120px;">${fn.text}</div>`);
            if (el) elements.push(el);
        });

        if (item.cutAfter) {
            const el = makeEl('cut', `<div style="border-bottom:1.5px dashed #444; text-align:center; font-size:10px; color:#555; margin:10px 0;">✂ линия разреза</div>`);
            if (el) elements.push(el);
        }

        return elements;
    },
    renderSingleMethodPrintBlock(m, item) {
        const layout = m.customLayout || {};
        const fontFamily = item.fontFamily || layout.fontFamily || "'Times New Roman', serif";
        const fontSize = Number(item.fontSize || layout.fontSize || 12);
        const lineHeight = Number(item.lineHeight || layout.lineHeight || 1.35);
        const els = this.renderMethodElementList(m, item);

        let html = `<div style="font-family:${fontFamily}; font-size:${fontSize}pt; line-height:${lineHeight}; color:#000;">`;
        let twoColBuffer = [];
        const flushTwoCol = () => {
            if (twoColBuffer.length > 0) {
                html += `<div style="display:grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; align-items:start;">${twoColBuffer.join('')}</div>`;
                twoColBuffer = [];
            }
        };
        els.forEach(e => {
            if (e.isTwoColItem) twoColBuffer.push(e.html);
            else { flushTwoCol(); html += e.html; }
        });
        flushTwoCol();
        html += `</div>`;
        return html;
    },

    executePrintSheet() {
        const s = this.printSheet;
        const all = this.getAllMethods();
        if (s.front.length === 0 && s.back.length === 0) return alert("Добавьте хотя бы одну методику на лист!");

        const renderSide = (items) => items.map(it => {
            const m = all.find(x => x.id === it.methodId);
            return m ? this.renderSingleMethodPrintBlock(m, it) : '';
        }).join('');

        const frontHtml = renderSide(s.front);
        const backHtml = s.back.length > 0 ? `<div style="page-break-before:always; ${s.flipEdge === 'short' ? 'transform:rotate(180deg);' : ''}">${renderSide(s.back)}</div>` : '';

        const win = window.open('', '_blank');
        win.document.write(`
            <!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Печать бланков А4</title>
            <style>
                @page { size: A4 portrait; margin: ${s.marginMm}mm; }
                body { font-family: ${s.fontFamily}; font-size: ${s.fontSize}pt; line-height: ${s.lineHeight}; color: #000; margin: 0; }
                .no-print { display: none !important; }
            </style></head>
            <body>${frontHtml}${backHtml}</body></html>`);
        win.document.close();
        setTimeout(() => { win.focus(); win.print(); }, 300);
    },

    openMethodEditor(mId) {
        document.querySelectorAll('#modal-method-editor').forEach(el => el.remove());
        const prof = AppCore.getCurrentProfile();
        if (!prof) return;
        const isNew = !mId;
        const orig = isNew ? {
            id: 'custom_' + Date.now(),
            title: 'Новая авторская методика',
            category: '5. Пользовательские методики',
            age: '1–11 классы',
            blankType: 'standard',
            instruction: 'Прочитай вопрос и выбери подходящий ответ.',
            options: [{ label: 'Да (1)', score: 1 }, { label: 'Нет (0)', score: 0 }],
            questions: ['1. Первый вопрос методики'],
            levels: [{ min: 0, max: 1, label: 'Норма', risk: false, recommendation: '' }],
            customLayout: {}
        } : JSON.parse(JSON.stringify(this.getAllMethods().find(x => x.id === mId)));

        orig.customLayout = {
            ansPos: 'auto', ansStyle: 'parens', sepStyle: 'dotted', sepWidth: 1, sepColor: '#cccccc',
            fontFamily: "'Times New Roman', serif", fontSize: 12, lineHeight: 1.35,
            imgRotate: 0, imgW: 0, imgH: 0, offsets: {}, hiddenKeys: [], freeNotes: [],
            ...(orig.customLayout || {})
        };

        this.editorDraft = orig;
        this.editorIsNew = isNew;
        this.selectedItemKeys = [];
        this.directEditText = false;

        const modal = document.createElement('div');
        modal.id = 'modal-method-editor';
        modal.className = 'modal open';
        modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
        document.body.appendChild(modal);

        const optsLines = (orig.options || []).map(o => `${o.label}|${o.score}`).join('\n');
        const qLines = (orig.questions || []).map(q => {
            if (typeof q === 'string') return q;
            if (Array.isArray(q.opts)) return `${q.text} || ${q.opts.map(o => `${o.t}=${o.s}`).join('; ')}`;
            return `${q.text}${q.inv ? ' [INV]' : ''}`;
        }).join('\n');
        const lLines = (orig.levels || []).map(l => `${l.min}|${l.max}|${l.label}|${l.risk ? 'RISK' : 'OK'}|${l.recommendation || ''}`).join('\n');
        const cl = orig.customLayout;
        modal.innerHTML = `
            <div class="modal-content" style="width:1320px; max-width:98vw; height:95vh; display:flex; flex-direction:column; padding:12px;">
                <div class="modal-header" style="margin-bottom:8px;">
                    <h3>✏️ Конструктор методики и интерактивный лист А4</h3>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn btn-outline" id="btn-toggle-direct-edit" onclick="AppMethods.toggleDirectTextEdit()">✍️ Правка на листе: ВЫКЛ</button>
                        <button class="btn btn-outline" onclick="AppMethods.addFreeTextNote()">+ Надпись</button>
                        <button class="btn btn-outline" style="color:var(--danger);" onclick="AppMethods.deleteSelectedItems()">🗑️ Удалить выделенное</button>
                        <button class="btn btn-outline" onclick="AppMethods.resetEditorOffsets()">↺ Выровнять</button>
                        ${!isNew && !mId.startsWith('custom_') ? `<button class="btn btn-outline" onclick="AppMethods.resetMethodOverride('${mId}')">Сбросить</button>` : ''}
                        <button class="btn btn-primary" onclick="AppMethods.printDraftNow()">🖨️ Печать</button>
                        <button class="btn btn-success" onclick="AppMethods.saveMethodEditor()">💾 Сохранить</button>
                        <button class="close-btn" onclick="document.getElementById('modal-method-editor').remove()">✖</button>
                    </div>
                </div>
                <div style="display:grid; grid-template-columns: 440px 1fr; gap:12px; flex:1; overflow:hidden;">
                    <div style="background:var(--bg); padding:10px; border-radius:8px; overflow-y:auto; display:flex; flex-direction:column; gap:7px; font-size:12.5px;">
                        <label><b>Название:</b><input type="text" id="ed-m-title" value="${orig.title.replace(/"/g, '&quot;')}" style="width:100%;" oninput="AppMethods.refreshEditorPreview()"></label>
                        <label><b>Инструкция:</b><textarea id="ed-m-instr" rows="2" style="width:100%;" oninput="AppMethods.refreshEditorPreview()">${orig.instruction || ''}</textarea></label>
                        <div style="background:var(--card); padding:7px; border-radius:6px; border:1px solid var(--border); display:flex; flex-direction:column; gap:5px;">
                            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                <label><input type="checkbox" id="ed-p-header" checked onchange="AppMethods.refreshEditorPreview()"> Шапка</label>
                                <label><input type="checkbox" id="ed-p-instr" checked onchange="AppMethods.refreshEditorPreview()"> Инструкция</label>
                                <label><input type="checkbox" id="ed-p-cut" onchange="AppMethods.refreshEditorPreview()"> ✂ Разрез</label>
                            </div>
                            <div style="display:grid; grid-template-columns: 1fr 58px 68px; gap:4px;">
                                <select id="ed-p-font" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="'Times New Roman', serif" ${cl.fontFamily.includes('Times') ? 'selected' : ''}>Times New Roman</option>
                                    <option value="Arial, sans-serif" ${cl.fontFamily.includes('Arial') ? 'selected' : ''}>Arial</option>
                                    <option value="Calibri, sans-serif" ${cl.fontFamily.includes('Calibri') ? 'selected' : ''}>Calibri</option>
                                    <option value="Georgia, serif" ${cl.fontFamily.includes('Georgia') ? 'selected' : ''}>Georgia</option>
                                </select>
                                <input type="number" id="ed-p-size" min="8" max="16" value="${cl.fontSize || 12}" onchange="AppMethods.refreshEditorPreview()">
                                <select id="ed-p-lh" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="1.0" ${cl.lineHeight === 1.0 ? 'selected' : ''}>Int 1.0</option>
                                    <option value="1.15" ${cl.lineHeight === 1.15 ? 'selected' : ''}>Int 1.15</option>
                                    <option value="1.35" ${cl.lineHeight === 1.35 ? 'selected' : ''}>Int 1.35</option>
                                    <option value="1.5" ${cl.lineHeight === 1.5 ? 'selected' : ''}>Int 1.5</option>
                                </select>
                            </div>
                            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:4px;">
                                <select id="ed-p-anspos" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="auto" ${cl.ansPos === 'auto' ? 'selected' : ''}>Ответы: Авто-перенос</option>
                                    <option value="right" ${cl.ansPos === 'right' ? 'selected' : ''}>Ответы: Справа</option>
                                    <option value="below_row" ${cl.ansPos === 'below_row' ? 'selected' : ''}>Ответы: Под вопросом (ряд)</option>
                                    <option value="below_col" ${cl.ansPos === 'below_col' ? 'selected' : ''}>Ответы: Под вопросом (столб)</option>
                                </select>
                                <select id="ed-p-ansstyle" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="parens" ${cl.ansStyle === 'parens' ? 'selected' : ''}>Вид: ( В скобках )</option>
                                    <option value="none" ${cl.ansStyle === 'none' ? 'selected' : ''}>Вид: Без рамки/скобок</option>
                                    <option value="box" ${cl.ansStyle === 'box' ? 'selected' : ''}>Вид: [ В квадратике ]</option>
                                    <option value="oval" ${cl.ansStyle === 'oval' ? 'selected' : ''}>Вид: ( В овале )</option>
                                </select>
                            </div>
                            <div style="display:grid; grid-template-columns: 1fr 64px 1fr; gap:4px;">
                                <select id="ed-p-sepstyle" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="dotted" ${cl.sepStyle === 'dotted' ? 'selected' : ''}>Линия: Пунктир</option>
                                    <option value="dashed" ${cl.sepStyle === 'dashed' ? 'selected' : ''}>Линия: Штрих</option>
                                    <option value="solid" ${cl.sepStyle === 'solid' ? 'selected' : ''}>Линия: Сплошная</option>
                                    <option value="none" ${cl.sepStyle === 'none' ? 'selected' : ''}>Без линии</option>
                                </select>
                                <select id="ed-p-sepw" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="1" ${cl.sepWidth === 1 ? 'selected' : ''}>1 px</option>
                                    <option value="1.5" ${cl.sepWidth === 1.5 ? 'selected' : ''}>1.5 px</option>
                                    <option value="2" ${cl.sepWidth === 2 ? 'selected' : ''}>2 px</option>
                                </select>
                                <select id="ed-p-sepcol" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="#cccccc" ${cl.sepColor === '#cccccc' ? 'selected' : ''}>Светло-серая</option>
                                    <option value="#777777" ${cl.sepColor === '#777777' ? 'selected' : ''}>Тёмно-серая</option>
                                    <option value="#000000" ${cl.sepColor === '#000000' ? 'selected' : ''}>Чёрная жирная</option>
                                </select>
                            </div>
                            <div style="display:flex; gap:5px;">
                                <select id="ed-p-mode" style="flex:1;" onchange="AppMethods.refreshEditorPreview()">
                                    <option value="full">Вопросы + ответы</option>
                                    <option value="answers_only">Только сетка ответов</option>
                                    <option value="questions_only">Только вопросы</option>
                                </select>
                                ${orig.blankType === 'image_sheet' ? `<button type="button" class="btn btn-outline" style="padding:3px 8px;" onclick="AppMethods.rotateEditorImage90()">↻ 90°</button>` : ''}
                            </div>
                        </div>
                        <label><b>Общие ответы (Текст|балл):</b><textarea id="ed-m-options" rows="2" style="width:100%; font-family:monospace;" oninput="AppMethods.refreshEditorPreview()">${optsLines}</textarea></label>
                        <label><b>Вопросы (можно <code>|| Ответ1=балл; Ответ2=балл</code>):</b><textarea id="ed-m-questions" rows="6" style="width:100%; font-family:monospace;" oninput="AppMethods.refreshEditorPreview()">${qLines}</textarea></label>
                        <label><b>Шкалы (мин|макс|Уровень|RISK или OK|Рекомендация):</b><textarea id="ed-m-levels" rows="4" style="width:100%; font-family:monospace;">${lLines}</textarea></label>
                    </div>
                    <div id="ed-a4-preview-stage" style="background:#94a3b8; border-radius:8px; padding:16px; overflow-y:auto; display:flex; flex-direction:column; align-items:center; gap:18px; position:relative;"></div>
                </div>
            </div>`;
        this.refreshEditorPreview();
    },
    toggleDirectTextEdit() {
        this.directEditText = !this.directEditText;
        const btn = document.getElementById('btn-toggle-direct-edit');
        if (btn) {
            btn.textContent = this.directEditText ? '✍️ Правка на листе: ВКЛ (кликните по тексту)' : '✍️ Правка на листе: ВЫКЛ';
            btn.style.borderColor = this.directEditText ? 'var(--primary)' : 'var(--border)';
        }
        this.refreshEditorPreview();
    },

    addFreeTextNote() {
        const txt = prompt("Введите текст надписи, которую нужно разместить на листе А4:", "Примечание: ");
        if (!txt || !txt.trim()) return;
        const cl = this.editorDraft.customLayout;
        if (!Array.isArray(cl.freeNotes)) cl.freeNotes = [];
        cl.freeNotes.push({ id: 'free_' + Date.now(), text: txt.trim() });
        this.refreshEditorPreview();
    },

    rotateEditorImage90() {
        const cl = this.editorDraft.customLayout;
        cl.imgRotate = ((Number(cl.imgRotate) || 0) + 90) % 360;
        this.refreshEditorPreview();
    },

    resetEditorOffsets() {
        const cl = this.editorDraft.customLayout;
        cl.offsets = {};
        cl.hiddenKeys = [];
        cl.imgW = 0;
        cl.imgH = 0;
        this.selectedItemKeys = [];
        this.refreshEditorPreview();
    },

    deleteSelectedItems() {
        if (!this.selectedItemKeys || this.selectedItemKeys.length === 0) {
            return alert("Сначала выделите один или несколько элементов на листе А4 (кликом или рамкой мышкой).");
        }
        const cl = this.editorDraft.customLayout;
        if (!Array.isArray(cl.hiddenKeys)) cl.hiddenKeys = [];
        this.selectedItemKeys.forEach(k => {
            if (!cl.hiddenKeys.includes(k)) cl.hiddenKeys.push(k);
            if (Array.isArray(cl.freeNotes)) {
                cl.freeNotes = cl.freeNotes.filter(fn => fn.id !== k);
            }
        });
        this.selectedItemKeys = [];
        this.refreshEditorPreview();
    },

    buildDraftFromInputs() {
        const baseObj = this.editorDraft;
        const title = document.getElementById('ed-m-title')?.value.trim() || baseObj.title;
        const instruction = document.getElementById('ed-m-instr')?.value.trim() || '';

        const rawOpts = (document.getElementById('ed-m-options')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const options = rawOpts.length > 0 ? rawOpts.map(line => {
            const [lbl, sc] = line.split('|');
            return { label: (lbl || '').trim(), score: Number(sc) || 0 };
        }) : (baseObj.options || []);

        const rawQ = (document.getElementById('ed-m-questions')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const questions = rawQ.map(line => {
            if (line.includes('||')) {
                const [qPart, optsPart] = line.split('||');
                const customOpts = optsPart.split(';').map(pair => {
                    const [t, s] = pair.split('=');
                    return { t: (t || '').trim(), s: Number(s) || 0 };
                }).filter(x => x.t);
                return { text: qPart.trim(), opts: customOpts };
            }
            const inv = /\[INV\]/i.test(line);
            const clean = line.replace(/\[INV\]/i, '').trim();
            return inv ? { text: clean, inv: true } : clean;
        });

        const customLayout = {
            ...(baseObj.customLayout || {}),
            fontFamily: document.getElementById('ed-p-font')?.value || "'Times New Roman', serif",
            fontSize: Number(document.getElementById('ed-p-size')?.value) || 12,
            lineHeight: Number(document.getElementById('ed-p-lh')?.value) || 1.35,
            ansPos: document.getElementById('ed-p-anspos')?.value || 'auto',
            ansStyle: document.getElementById('ed-p-ansstyle')?.value || 'parens',
            sepStyle: document.getElementById('ed-p-sepstyle')?.value || 'dotted',
            sepWidth: Number(document.getElementById('ed-p-sepw')?.value) || 1,
            sepColor: document.getElementById('ed-p-sepcol')?.value || '#cccccc'
        };

        return { ...baseObj, title, instruction, options, questions, customLayout };
    },

    refreshEditorPreview() {
        const stage = document.getElementById('ed-a4-preview-stage');
        if (!stage) return;

        const draft = this.buildDraftFromInputs();
        this.editorDraft = draft;
        const cl = draft.customLayout;
        const itemCfg = {
            showHeader: document.getElementById('ed-p-header')?.checked ?? true,
            showInstr: document.getElementById('ed-p-instr')?.checked ?? true,
            cutAfter: document.getElementById('ed-p-cut')?.checked ?? false,
            mode: document.getElementById('ed-p-mode')?.value || 'full',
            ...cl
        };

        const elements = this.renderMethodElementList(draft, itemCfg);

        // Построчно измеряем высоту каждого блока, чтобы ни одна строка не разрезалась на стыке страниц А4
        const measurer = document.createElement('div');
        measurer.style.cssText = `position:fixed; left:-9999px; width:190mm; font-family:${cl.fontFamily}; font-size:${cl.fontSize}pt; line-height:${cl.lineHeight}; color:#000;`;
        document.body.appendChild(measurer);

        const pages = [[]];
        let curHeight = 0;
        const pageMaxPx = 990;

        let i = 0;
        while (i < elements.length) {
            if (elements[i].isTwoColItem) {
                const pair = [elements[i]];
                if (i + 1 < elements.length && elements[i + 1].isTwoColItem) pair.push(elements[i + 1]);
                measurer.innerHTML = `<div style="display:grid; grid-template-columns:1fr 1fr; gap:4px 16px;">${pair.map(p => p.html).join('')}</div>`;
                const h = measurer.offsetHeight || 28;
                if (curHeight + h > pageMaxPx && pages.at(-1).length > 0) {
                    pages.push([]);
                    curHeight = 0;
                }
                pair.forEach(p => pages.at(-1).push(p));
                curHeight += h;
                i += pair.length;
            } else {
                measurer.innerHTML = elements[i].html;
                const h = measurer.offsetHeight || 24;
                if (curHeight + h > pageMaxPx && pages.at(-1).length > 0) {
                    pages.push([]);
                    curHeight = 0;
                }
                pages.at(-1).push(elements[i]);
                curHeight += h;
                i++;
            }
        }
        measurer.remove();

        const lastFillPct = Math.min(100, Math.round((curHeight / pageMaxPx) * 100));
        let sheetsHtml = `
            <div style="background:#1e293b; color:#fff; padding:5px 14px; border-radius:999px; font-size:12px;">
                📄 Листов А4: <b>${pages.length}</b> &nbsp;|&nbsp; Заполнение посл. листа: <b>${lastFillPct}%</b> &nbsp;|&nbsp; 💡 Тяните рамку мышкой для выделения группы, синий угол — растянуть рисунок
            </div>`;

        pages.forEach((pageEls, pIdx) => {
            let pageBody = `<div style="font-family:${cl.fontFamily}; font-size:${cl.fontSize}pt; line-height:${cl.lineHeight}; color:#000000;">`;
            let colBuf = [];
            const flushCols = () => {
                if (colBuf.length > 0) {
                    pageBody += `<div style="display:grid; grid-template-columns:1fr 1fr; gap:4px 16px; align-items:start;">${colBuf.join('')}</div>`;
                    colBuf = [];
                }
            };
            pageEls.forEach(el => {
                if (el.isTwoColItem) colBuf.push(el.html);
                else { flushCols(); pageBody += el.html; }
            });
            flushCols();
            pageBody += `</div>`;

            sheetsHtml += `
                <div class="a4-sheet-page" style="width:210mm; min-height:297mm; background:#ffffff !important; color:#000000 !important; padding:10mm; box-shadow:0 10px 25px rgba(0,0,0,0.35); position:relative; flex-shrink:0;">
                    <div style="position:absolute; top:3mm; right:6mm; font-size:10px; color:#64748b; font-family:sans-serif;">Лист А4 — стр. ${pIdx + 1} из ${pages.length}</div>
                    ${pageBody}
                </div>`;
        });

        stage.innerHTML = sheetsHtml;
        this.bindInteractiveSheetEvents(stage);
    },
    bindInteractiveSheetEvents(stage) {
        const cl = this.editorDraft.customLayout;
        const updateSelectionVisuals = () => {
            stage.querySelectorAll('.a4-edit-item').forEach(el => {
                const k = el.getAttribute('data-item');
                el.style.outline = this.selectedItemKeys.includes(k) ? '1.5px dashed #2563eb' : 'none';
                el.style.backgroundColor = this.selectedItemKeys.includes(k) ? 'rgba(37,99,235,0.06)' : 'transparent';
            });
        };

        stage.querySelectorAll('.a4-edit-item').forEach(el => {
            const key = el.getAttribute('data-item');
            if (this.directEditText) {
                el.setAttribute('contenteditable', 'true');
                el.style.cursor = 'text';
                el.oninput = () => {
                    if (key === 'title') {
                        this.editorDraft.title = el.innerText.trim();
                        const inp = document.getElementById('ed-m-title');
                        if (inp) inp.value = this.editorDraft.title;
                    } else if (key === 'instr') {
                        this.editorDraft.instruction = el.innerText.trim();
                        const inp = document.getElementById('ed-m-instr');
                        if (inp) inp.value = this.editorDraft.instruction;
                    } else if (key.startsWith('free_')) {
                        const fn = (cl.freeNotes || []).find(x => x.id === key);
                        if (fn) fn.text = el.innerText;
                    } else if (key.startsWith('q_')) {
                        const idx = Number(key.split('_').at(1));
                        const firstLine = el.innerText.split('\n').at(0).trim();
                        if (typeof this.editorDraft.questions[idx] === 'string') {
                            this.editorDraft.questions[idx] = firstLine;
                        } else if (this.editorDraft.questions[idx]) {
                            this.editorDraft.questions[idx].text = firstLine;
                        }
                    }
                };
                return;
            }
            el.removeAttribute('contenteditable');
            el.style.cursor = 'move';
        });

        if (this.directEditText) return;

        let resizingWrap = null;
        let resStartX = 0, resStartY = 0, resStartW = 0, resStartH = 0;

        stage.querySelectorAll('.a4-img-resizer').forEach(handle => {
            handle.onmousedown = (e) => {
                e.stopPropagation();
                e.preventDefault();
                resizingWrap = handle.closest('.a4-img-wrap');
                const target = resizingWrap.querySelector('img') || resizingWrap;
                resStartX = e.clientX;
                resStartY = e.clientY;
                resStartW = target.offsetWidth;
                resStartH = target.offsetHeight;
            };
        });

        let draggingGroup = false;
        let dragStartX = 0, dragStartY = 0;
        let dragOrigOffsets = {};
        let selectingLasso = false;
        let lassoStartX = 0, lassoStartY = 0;
        let lassoBox = null;

        stage.onmousedown = (e) => {
            if (e.target.closest('.a4-img-resizer')) return;
            const itemEl = e.target.closest('.a4-edit-item');

            if (itemEl) {
                e.preventDefault();
                const key = itemEl.getAttribute('data-item');
                if (e.shiftKey || e.ctrlKey) {
                    if (this.selectedItemKeys.includes(key)) {
                        this.selectedItemKeys = this.selectedItemKeys.filter(k => k !== key);
                    } else {
                        this.selectedItemKeys.push(key);
                    }
                } else if (!this.selectedItemKeys.includes(key)) {
                    this.selectedItemKeys = [key];
                }
                updateSelectionVisuals();

                draggingGroup = true;
                dragStartX = e.clientX;
                dragStartY = e.clientY;
                dragOrigOffsets = {};
                this.selectedItemKeys.forEach(k => {
                    const cur = cl.offsets?.[k] || { x: 0, y: 0 };
                    dragOrigOffsets[k] = { x: cur.x || 0, y: cur.y || 0 };
                });
            } else {
                const rect = stage.getBoundingClientRect();
                selectingLasso = true;
                lassoStartX = e.clientX - rect.left + stage.scrollLeft;
                lassoStartY = e.clientY - rect.top + stage.scrollTop;
                if (!e.shiftKey) this.selectedItemKeys = [];
                updateSelectionVisuals();

                lassoBox = document.createElement('div');
                lassoBox.style.cssText = `position:absolute; left:${lassoStartX}px; top:${lassoStartY}px; width:0; height:0; border:1.5px dashed #2563eb; background:rgba(37,99,235,0.12); pointer-events:none; z-index:50;`;
                stage.appendChild(lassoBox);
            }
        };

        window.onmousemove = (e) => {
            if (resizingWrap) {
                const newW = Math.max(60, Math.round(resStartW + (e.clientX - resStartX)));
                const newH = Math.max(60, Math.round(resStartH + (e.clientY - resStartY)));
                cl.imgW = newW;
                cl.imgH = newH;
                const img = resizingWrap.querySelector('img');
                if (img) {
                    img.style.maxWidth = 'none';
                    img.style.maxHeight = 'none';
                    img.style.width = `${newW}px`;
                    img.style.height = `${newH}px`;
                } else {
                    resizingWrap.style.width = `${newW}px`;
                    resizingWrap.style.height = `${newH}px`;
                }
                return;
            }

            if (draggingGroup) {
                const dx = Math.round(e.clientX - dragStartX);
                const dy = Math.round(e.clientY - dragStartY);
                if (!cl.offsets) cl.offsets = {};
                this.selectedItemKeys.forEach(k => {
                    const orig = dragOrigOffsets[k] || { x: 0, y: 0 };
                    const nx = orig.x + dx;
                    const ny = orig.y + dy;
                    cl.offsets[k] = { x: nx, y: ny };
                    stage.querySelectorAll(`.a4-edit-item[data-item="${k}"]`).forEach(el => {
                        el.style.transform = `translate(${nx}px, ${ny}px)`;
                    });
                });
                return;
            }

            if (selectingLasso && lassoBox) {
                const rect = stage.getBoundingClientRect();
                const curX = e.clientX - rect.left + stage.scrollLeft;
                const curY = e.clientY - rect.top + stage.scrollTop;
                const left = Math.min(lassoStartX, curX);
                const top = Math.min(lassoStartY, curY);
                const w = Math.abs(curX - lassoStartX);
                const h = Math.abs(curY - lassoStartY);
                lassoBox.style.left = `${left}px`;
                lassoBox.style.top = `${top}px`;
                lassoBox.style.width = `${w}px`;
                lassoBox.style.height = `${h}px`;

                const boxRect = lassoBox.getBoundingClientRect();
                stage.querySelectorAll('.a4-edit-item').forEach(el => {
                    const r = el.getBoundingClientRect();
                    const intersects = !(r.right < boxRect.left || r.left > boxRect.right || r.bottom < boxRect.top || r.top > boxRect.bottom);
                    const k = el.getAttribute('data-item');
                    if (intersects && !this.selectedItemKeys.includes(k)) {
                        this.selectedItemKeys.push(k);
                    }
                });
                updateSelectionVisuals();
            }
        };

        window.onmouseup = () => {
            resizingWrap = null;
            draggingGroup = false;
            if (selectingLasso) {
                selectingLasso = false;
                if (lassoBox) { lassoBox.remove(); lassoBox = null; }
            }
        };

        window.onkeydown = (e) => {
            if (!document.getElementById('modal-method-editor')) return;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
            if (this.directEditText) return;
            if (e.key === 'Delete' && this.selectedItemKeys.length > 0) {
                e.preventDefault();
                this.deleteSelectedItems();
            }
        };

        updateSelectionVisuals();
    },
    printDraftNow() {
        const draft = this.buildDraftFromInputs();
        const cl = draft.customLayout;
        const itemCfg = {
            showHeader: document.getElementById('ed-p-header')?.checked ?? true,
            showInstr: document.getElementById('ed-p-instr')?.checked ?? true,
            cutAfter: document.getElementById('ed-p-cut')?.checked ?? false,
            mode: document.getElementById('ed-p-mode')?.value || 'full',
            ...cl
        };
        const win = window.open('', '_blank');
        win.document.write(`
            <!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>${draft.title}</title>
            <style>
                @page { size: A4 portrait; margin: 10mm; }
                body { font-family: ${cl.fontFamily}; font-size: ${cl.fontSize}pt; line-height: ${cl.lineHeight}; color: #000; margin: 0; }
                .no-print { display: none !important; }
            </style></head>
            <body>${this.renderSingleMethodPrintBlock(draft, itemCfg)}</body></html>`);
        win.document.close();
        setTimeout(() => { win.focus(); win.print(); }, 300);
    },

    saveMethodEditor() {
        const prof = AppCore.getCurrentProfile();
        if (!prof) return;
        const draft = this.buildDraftFromInputs();
        const rawL = (document.getElementById('ed-m-levels')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        draft.levels = rawL.map(line => {
            const [minS, maxS, label, riskFlag, rec] = line.split('|');
            return {
                min: Number(minS) || 0,
                max: Number(maxS) || 0,
                label: (label || 'Уровень').trim(),
                risk: (riskFlag || '').trim().toUpperCase() === 'RISK',
                recommendation: (rec || '').trim()
            };
        });

        if (this.editorIsNew) {
            if (!Array.isArray(prof.customMethods)) prof.customMethods = [];
            prof.customMethods.push(draft);
        } else if (draft.id.startsWith('custom_')) {
            const idx = (prof.customMethods || []).findIndex(x => x.id === draft.id);
            if (idx !== -1) prof.customMethods[idx] = draft;
        } else {
            if (!prof.methodOverrides) prof.methodOverrides = {};
            prof.methodOverrides[draft.id] = draft;
        }

        AppCore.triggerDataChange();
        document.getElementById('modal-method-editor')?.remove();
        this.render();
    },

    resetMethodOverride(id) {
        const prof = AppCore.getCurrentProfile();
        if (prof?.methodOverrides) delete prof.methodOverrides[id];
        AppCore.triggerDataChange();
        document.getElementById('modal-method-editor')?.remove();
        this.render();
    }
};
