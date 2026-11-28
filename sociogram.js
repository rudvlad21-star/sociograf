const AppSociogram = {
    isOpen: false,
    mode: 'target',
    questionFilter: 'all_pos',
    draggingId: null,
    dragOffset: { x: 0, y: 0 },

    styleConfig: {
        boyShape: 'triangle',
        girlShape: 'circle',
        labelType: 'number',
        nodeRadius: 18,
        fontSize: 12,
        strokeWidth: 1.5,
        showMutual: true,
        showOneWay: true,
        showNegative: false,
        zoom: 1
    },

    open() {
        this.isOpen = true;
        this.renderModal();
    },

    close() {
        this.isOpen = false;
        const modal = document.getElementById('modal-sociogram');
        if (modal) modal.remove();
    },

    computePositions(cls, students, stats, forceReset = false) {
        const cfg = AppSociometry.ensureConfig(cls);
        if (!cfg.positions) cfg.positions = {};
        const pos = cfg.positions;
        const cx = 420, cy = 310;

        const zones = {
            leader: { r: 65, list: [] },
            popular: { r: 135, list: [] },
            accepted: { r: 205, list: [] },
            out: { r: 270, list: [] }
        };

        students.forEach(st => {
            const label = stats[st.id]?.statusLabel || '';
            if (label.startsWith('Лидер')) zones.leader.list.push(st);
            else if (label === 'Популярный') zones.popular.list.push(st);
            else if (label === 'Принимаемый') zones.accepted.list.push(st);
            else zones.out.list.push(st);
        });

        Object.values(zones).forEach(z => {
            z.list.forEach((st, idx) => {
                if (!pos[st.id] || forceReset) {
                    const angle = (2 * Math.PI * idx) / Math.max(1, z.list.length) - Math.PI / 2;
                    pos[st.id] = {
                        x: Math.round(cx + z.r * Math.cos(angle)),
                        y: Math.round(cy + z.r * Math.sin(angle))
                    };
                }
            });
        });

        return pos;
    },

    renderModal() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const soc = AppSociometry.ensureConfig(cls);
        const students = (cls.students || []).filter(s => s.status === 'active');
        const stats = AppSociometry.calculateStats(cls);
        const pos = this.computePositions(cls, students, stats, false);
        const cfg = this.styleConfig;

        let modal = document.getElementById('modal-sociogram');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-sociogram';
            modal.className = 'modal open';
            document.body.appendChild(modal);
        }

        modal.innerHTML = `
            <div class="modal-content" style="width:1180px; max-width:98vw; height:92vh; display:flex; flex-direction:column; padding:16px;">
                <div class="modal-header" style="margin-bottom:10px;">
                    <h3>Ч/Б Социограмма: ${cls.name}</h3>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn btn-outline" onclick="AppSociogram.setMode('target')" style="${this.mode === 'target' ? 'border-color:var(--primary); font-weight:700;' : ''}">🎯 Мишень</button>
                        <button class="btn btn-outline" onclick="AppSociogram.setMode('graph')" style="${this.mode === 'graph' ? 'border-color:var(--primary); font-weight:700;' : ''}">🕸️ Граф связей</button>
                        <button class="btn btn-outline" onclick="AppSociogram.autoSpread()">✨ Авто-разведение</button>
                        <button class="btn btn-primary" onclick="AppSociogram.exportSVG()">💾 Скачать SVG</button>
                        <button class="close-btn" onclick="AppSociogram.close()" style="margin-left:10px;">✖</button>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: 270px 1fr; gap:15px; flex:1; overflow:hidden;">
                    <div style="background:var(--bg); padding:12px; border-radius:8px; overflow-y:auto; font-size:13px; display:flex; flex-direction:column; gap:10px;">
                        <label>Критерий на схеме:
                            <select onchange="AppSociogram.questionFilter = this.value; AppSociogram.updateCfg('questionFilter', this.value);">
                                <option value="all_pos" ${this.questionFilter === 'all_pos' ? 'selected' : ''}>Все положительные (+)</option>
                                ${soc.questions.map(q => `<option value="${q.id}" ${this.questionFilter === q.id ? 'selected' : ''}>${q.roleName}</option>`).join('')}
                            </select>
                        </label>

                        <label>Подпись в фигуре:
                            <select onchange="AppSociogram.updateCfg('labelType', this.value)">
                                <option value="number" ${cfg.labelType === 'number' ? 'selected' : ''}>Номер по списку (1, 2...)</option>
                                <option value="name" ${cfg.labelType === 'name' ? 'selected' : ''}>Фамилия</option>
                            </select>
                        </label>

                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <label>Мальчики:
                                <select onchange="AppSociogram.updateCfg('boyShape', this.value)">
                                    <option value="triangle" ${cfg.boyShape === 'triangle' ? 'selected' : ''}>Треугольник</option>
                                    <option value="square" ${cfg.boyShape === 'square' ? 'selected' : ''}>Квадрат</option>
                                    <option value="circle" ${cfg.boyShape === 'circle' ? 'selected' : ''}>Круг</option>
                                </select>
                            </label>
                            <label>Девочки:
                                <select onchange="AppSociogram.updateCfg('girlShape', this.value)">
                                    <option value="circle" ${cfg.girlShape === 'circle' ? 'selected' : ''}>Круг</option>
                                    <option value="diamond" ${cfg.girlShape === 'diamond' ? 'selected' : ''}>Ромб</option>
                                    <option value="square" ${cfg.girlShape === 'square' ? 'selected' : ''}>Квадрат</option>
                                </select>
                            </label>
                        </div>

                        <label>Размер фигур: <input type="range" min="12" max="32" value="${cfg.nodeRadius}" oninput="AppSociogram.updateCfg('nodeRadius', Number(this.value))"></label>
                        <label>Размер шрифта: <input type="range" min="9" max="18" value="${cfg.fontSize}" oninput="AppSociogram.updateCfg('fontSize', Number(this.value))"></label>
                        <label>Толщина линий: <input type="range" min="1" max="4" step="0.5" value="${cfg.strokeWidth}" oninput="AppSociogram.updateCfg('strokeWidth', Number(this.value))"></label>
                        <label>Масштаб холста: <input type="range" min="0.6" max="1.6" step="0.1" value="${cfg.zoom}" oninput="AppSociogram.updateCfg('zoom', Number(this.value))"></label>

                        <div style="border-top:1px solid var(--border); padding-top:8px; display:flex; flex-direction:column; gap:5px;">
                            <b>Показать связи:</b>
                            <label><input type="checkbox" ${cfg.showMutual ? 'checked' : ''} onchange="AppSociogram.updateCfg('showMutual', this.checked)"> Взаимные (толстая линия)</label>
                            <label><input type="checkbox" ${cfg.showOneWay ? 'checked' : ''} onchange="AppSociogram.updateCfg('showOneWay', this.checked)"> Односторонние (тонкая)</label>
                            <label><input type="checkbox" ${cfg.showNegative ? 'checked' : ''} onchange="AppSociogram.updateCfg('showNegative', this.checked)"> Отвержения (пунктир)</label>
                        </div>

                        <div style="font-size:12px; color:var(--muted); border-top:1px solid var(--border); padding-top:8px;">
                            💡 Любую фигуру можно перетаскивать мышкой по холсту перед сохранением.
                        </div>
                    </div>

                    <div id="soc-canvas-wrap" style="background:#ffffff; border:1px solid var(--border); border-radius:8px; overflow:auto; display:flex; align-items:center; justify-content:center;">
                        ${this.buildSVG(soc, students, stats, pos)}
                    </div>
                </div>
            </div>
        `;
        this.bindDragEvents(cls);
    },
    buildSVG(soc, students, stats, pos) {
        const cfg = this.styleConfig;
        const w = 840, h = 620;
        const cx = 420, cy = 310;

        let svg = `<svg id="sociogram-svg" xmlns="http://w3.org" width="${w * cfg.zoom}" height="${h * cfg.zoom}" viewBox="0 0 ${w} ${h}" style="background:#ffffff; user-select:none;">`;

        svg += `
            <defs>
                <marker id="arrow-one" viewBox="0 0 10 10" refX="22" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#000000"/>
                </marker>
                <marker id="arrow-mut" viewBox="0 0 10 10" refX="20" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#000000"/>
                </marker>
            </defs>
        `;

        if (this.mode === 'target') {
            const rings = [
                { r: 95, label: 'Лидеры' },
                { r: 165, label: 'Популярные' },
                { r: 235, label: 'Принимаемые' },
                { r: 295, label: 'Изолированные / Отвергаемые' }
            ];
            rings.forEach(ring => {
                svg += `<circle cx="${cx}" cy="${cy}" r="${ring.r}" fill="none" stroke="#888888" stroke-width="1" stroke-dasharray="4,4"/>`;
                svg += `<text x="${cx}" y="${cy - ring.r + 12}" text-anchor="middle" font-size="10" fill="#555555" font-family="sans-serif">${ring.label}</text>`;
            });
        }

        const activeQs = this.questionFilter === 'all_pos'
            ? soc.questions.filter(q => q.type === 'pos')
            : soc.questions.filter(q => q.id === this.questionFilter);

        const edges = new Map();
        students.forEach(s1 => {
            const cData = soc.choices[s1.id] || {};
            activeQs.forEach(q => {
                (cData[q.id] || []).forEach(targetId => {
                    if (!pos[targetId]) return;
                    const key = `${s1.id}->${targetId}`;
                    edges.set(key, q.type);
                });
            });
        });

        const drawnMutual = new Set();
        edges.forEach((type, key) => {
            const [fromId, toId] = key.split('->');
            const revKey = `${toId}->${fromId}`;
            const p1 = pos[fromId], p2 = pos[toId];
            if (!p1 || !p2) return;

            const isMutual = edges.has(revKey) && edges.get(revKey) === type;

            if (type === 'neg') {
                if (!cfg.showNegative) return;
                svg += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#000000" stroke-width="${cfg.strokeWidth}" stroke-dasharray="5,5" marker-end="url(#arrow-one)"/>`;
            } else if (isMutual) {
                if (!cfg.showMutual) return;
                const pairId = [fromId, toId].sort().join('--');
                if (drawnMutual.has(pairId)) return;
                drawnMutual.add(pairId);
                svg += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#000000" stroke-width="${cfg.strokeWidth * 2}" marker-start="url(#arrow-mut)" marker-end="url(#arrow-mut)"/>`;
            } else {
                if (!cfg.showOneWay) return;
                svg += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#444444" stroke-width="${cfg.strokeWidth}" marker-end="url(#arrow-one)"/>`;
            }
        });

        students.forEach((st, idx) => {
            const p = pos[st.id];
            if (!p) return;
            const r = cfg.nodeRadius;
            const shape = st.gender === 'М' ? cfg.boyShape : cfg.girlShape;
            const stStatus = stats[st.id]?.statusLabel || '';
            const isLeader = stStatus.startsWith('Лидер');
            const label = cfg.labelType === 'number' ? (idx + 1) : AppCore.formatStudentName(st.fio).split(' ').at(0);

            svg += `<g class="soc-node" data-id="${st.id}" transform="translate(${p.x},${p.y})" style="cursor:grab;">`;

            if (shape === 'circle') {
                svg += `<circle r="${r}" fill="#ffffff" stroke="#000000" stroke-width="${isLeader ? 3 : 1.5}"/>`;
                if (isLeader) svg += `<circle r="${r + 3}" fill="none" stroke="#000000" stroke-width="1"/>`;
            } else if (shape === 'square') {
                svg += `<rect x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" fill="#ffffff" stroke="#000000" stroke-width="${isLeader ? 3 : 1.5}"/>`;
                if (isLeader) svg += `<rect x="${-r - 3}" y="${-r - 3}" width="${(r + 3) * 2}" height="${(r + 3) * 2}" fill="none" stroke="#000000" stroke-width="1"/>`;
            } else if (shape === 'triangle') {
                const pts = `0,${-r * 1.15} ${r * 1.1},${r * 0.85} ${-r * 1.1},${r * 0.85}`;
                svg += `<polygon points="${pts}" fill="#ffffff" stroke="#000000" stroke-width="${isLeader ? 3 : 1.5}"/>`;
            } else if (shape === 'diamond') {
                const pts = `0,${-r * 1.2} ${r * 1.2},0 0,${r * 1.2} ${-r * 1.2},0`;
                svg += `<polygon points="${pts}" fill="#ffffff" stroke="#000000" stroke-width="${isLeader ? 3 : 1.5}"/>`;
            }

            if (cfg.labelType === 'number') {
                svg += `<text y="4" text-anchor="middle" font-size="${cfg.fontSize}" font-weight="bold" fill="#000000" font-family="sans-serif">${label}</text>`;
            } else {
                svg += `<text y="${r + cfg.fontSize + 2}" text-anchor="middle" font-size="${cfg.fontSize}" font-weight="bold" fill="#000000" font-family="sans-serif">${label}</text>`;
            }

            svg += `<title>${idx + 1}. ${st.fio} (${stStatus})</title></g>`;
        });

        svg += `</svg>`;
        return svg;
    },
    redrawCanvasOnly() {
        const wrap = document.getElementById('soc-canvas-wrap');
        if (!wrap) return this.renderModal();
        const cls = AppClasses.getCurrentClass();
        const soc = AppSociometry.ensureConfig(cls);
        const students = (cls.students || []).filter(s => s.status === 'active');
        const stats = AppSociometry.calculateStats(cls);
        wrap.innerHTML = this.buildSVG(soc, students, stats, soc.positions);
        this.bindDragEvents(cls);
    },

    setMode(m) {
        this.mode = m;
        const cls = AppClasses.getCurrentClass();
        const students = (cls.students || []).filter(s => s.status === 'active');
        const stats = AppSociometry.calculateStats(cls);
        if (m === 'target') this.computePositions(cls, students, stats, true);
        this.renderModal();
    },

    autoSpread() {
        const cls = AppClasses.getCurrentClass();
        const soc = AppSociometry.ensureConfig(cls);
        const students = (cls.students || []).filter(s => s.status === 'active');
        const pos = soc.positions;
        const w = 840, h = 620;

        for (let iter = 0; iter < 60; iter++) {
            for (let i = 0; i < students.length; i++) {
                for (let j = i + 1; j < students.length; j++) {
                    const p1 = pos[students[i].id], p2 = pos[students[j].id];
                    if (!p1 || !p2) continue;
                    let dx = p1.x - p2.x, dy = p1.y - p2.y;
                    let dist = Math.hypot(dx, dy) || 1;
                    if (dist < 75) {
                        let push = (75 - dist) * 0.25;
                        p1.x = Math.max(40, Math.min(w - 40, p1.x + (dx / dist) * push));
                        p1.y = Math.max(40, Math.min(h - 40, p1.y + (dy / dist) * push));
                        p2.x = Math.max(40, Math.min(w - 40, p2.x - (dx / dist) * push));
                        p2.y = Math.max(40, Math.min(h - 40, p2.y - (dy / dist) * push));
                    }
                }
            }
        }
        AppCore.triggerDataChange();
        this.redrawCanvasOnly();
    },

    updateCfg(key, val) {
        if (key !== 'questionFilter') {
            this.styleConfig[key] = val;
        }
        this.redrawCanvasOnly();
    },

    bindDragEvents(cls) {
        const svg = document.getElementById('sociogram-svg');
        if (!svg) return;
        const soc = AppSociometry.ensureConfig(cls);

        svg.addEventListener('mousedown', (e) => {
            const node = e.target.closest('.soc-node');
            if (!node) return;
            this.draggingId = node.getAttribute('data-id');
            const pt = svg.createSVGPoint();
            pt.x = e.clientX; pt.y = e.clientY;
            const cursor = pt.matrixTransform(svg.getScreenCTM().inverse());
            const p = soc.positions[this.draggingId];
            this.dragOffset = { x: cursor.x - p.x, y: cursor.y - p.y };
        });

        window.onmousemove = (e) => {
            if (!this.draggingId || !this.isOpen) return;
            const currentSvg = document.getElementById('sociogram-svg');
            if (!currentSvg) return;
            const pt = currentSvg.createSVGPoint();
            pt.x = e.clientX; pt.y = e.clientY;
            const cursor = pt.matrixTransform(currentSvg.getScreenCTM().inverse());
            soc.positions[this.draggingId] = {
                x: Math.round(cursor.x - this.dragOffset.x),
                y: Math.round(cursor.y - this.dragOffset.y)
            };
            this.redrawCanvasOnly();
        };

        window.onmouseup = () => {
            if (this.draggingId) {
                this.draggingId = null;
                AppCore.triggerDataChange();
            }
        };
    },

    exportSVG() {
        const svgEl = document.getElementById('sociogram-svg');
        if (!svgEl) return;
        const cls = AppClasses.getCurrentClass();
        const blob = new Blob([svgEl.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Социограмма_${cls.name}.svg`;
        a.click();
        URL.revokeObjectURL(url);
    }
};
