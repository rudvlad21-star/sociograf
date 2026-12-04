const AppSociogram = {
    isOpen: false,
    mode: 'target', // 'target' | 'graph'
    questionFilter: 'all_pos',
    selectedNodeId: null,
    draggingId: null,
    dragOffset: { x: 0, y: 0 },

    styleConfig: {
        boyShape: 'triangle',
        girlShape: 'circle',
        labelType: 'number',
        nodeRadius: 17,
        fontSize: 11,
        strokeWidth: 1.5,
        showMutual: true,
        showOneWay: false,
        showNegative: false,
        curvedEdges: true,
        targetLayout: 'gender', // 'gender' | 'all' | 'boys' | 'girls'
        zoom: 1
    },

    open() {
        this.isOpen = true;
        this.selectedNodeId = null;
        this.renderModal();
    },

    close() {
        this.isOpen = false;
        this.selectedNodeId = null;
        const modal = document.getElementById('modal-sociogram');
        if (modal) modal.remove();
    },

    getVisibleStudents(students) {
        const lay = this.styleConfig.targetLayout;
        if (lay === 'boys') return students.filter(s => s.gender !== 'Ж');
        if (lay === 'girls') return students.filter(s => s.gender === 'Ж');
        return students;
    },

    getZoneKeyForStatus(label) {
        if (!label) return 'out';
        if (label.startsWith('Лидер')) return 'leader';
        if (label === 'Популярный') return 'popular';
        if (label === 'Принимаемый') return 'accepted';
        return 'out';
    },
    computePositions(cls, students, stats, forceReset = false) {
        const cfg = AppSociometry.ensureConfig(cls);
        if (!cfg.positions) cfg.positions = {};
        const pos = cfg.positions;
        const cx = 440, cy = 320;
        const lay = this.styleConfig.targetLayout;

        const zoneRadii = {
            leader: 58,
            popular: 132,
            accepted: 205,
            out: 276
        };

        const buckets = {
            leader: { M: [], F: [] },
            popular: { M: [], F: [] },
            accepted: { M: [], F: [] },
            out: { M: [], F: [] }
        };

        students.forEach(st => {
            const zKey = this.getZoneKeyForStatus(stats[st.id]?.statusLabel || '');
            const gKey = st.gender === 'Ж' ? 'F' : 'M';
            buckets[zKey][gKey].push(st);
        });

        Object.entries(buckets).forEach(([zKey, halves]) => {
            const r = zoneRadii[zKey];
            if (lay === 'all' || lay === 'boys' || lay === 'girls') {
                const listInZone = lay === 'boys' ? halves.M : (lay === 'girls' ? halves.F : [...halves.M, ...halves.F]);
                listInZone.forEach((st, idx) => {
                    if (!pos[st.id] || forceReset) {
                        const angle = (2 * Math.PI * idx) / (listInZone.length || 1) - Math.PI / 2;
                        pos[st.id] = {
                            x: Math.round(cx + r * Math.cos(angle)),
                            y: Math.round(cy + r * Math.sin(angle))
                        };
                    }
                });
            } else {
                halves.M.forEach((st, idx) => {
                    if (!pos[st.id] || forceReset) {
                        const frac = (idx + 1) / (halves.M.length + 1);
                        const angle = (Math.PI * 0.58) + frac * (Math.PI * 0.84);
                        pos[st.id] = {
                            x: Math.round(cx + r * Math.cos(angle)),
                            y: Math.round(cy + r * Math.sin(angle))
                        };
                    }
                });
                halves.F.forEach((st, idx) => {
                    if (!pos[st.id] || forceReset) {
                        const frac = (idx + 1) / (halves.F.length + 1);
                        const angle = (-Math.PI * 0.42) + frac * (Math.PI * 0.84);
                        pos[st.id] = {
                            x: Math.round(cx + r * Math.cos(angle)),
                            y: Math.round(cy + r * Math.sin(angle))
                        };
                    }
                });
            }
        });

        return pos;
    },
    renderModal() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const soc = AppSociometry.ensureConfig(cls);
        const allStudents = (cls.students || []).filter(s => s.status === 'active');
        const visibleStudents = this.getVisibleStudents(allStudents);
        const stats = AppSociometry.calculateStats(cls);
        const pos = this.computePositions(cls, allStudents, stats, false);
        const cfg = this.styleConfig;

        let modal = document.getElementById('modal-sociogram');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-sociogram';
            modal.className = 'modal open';
            document.body.appendChild(modal);
        }

        const selSt = this.selectedNodeId ? allStudents.find(s => s.id === this.selectedNodeId) : null;
        const selStat = selSt ? stats[selSt.id] : null;

        modal.innerHTML = `
            <div class="modal-content" style="width:1240px; max-width:98vw; height:94vh; display:flex; flex-direction:column; padding:14px;">
                <div class="modal-header" style="margin-bottom:10px;">
                    <h3>🎯 Ч/Б Социограмма: ${cls.name}</h3>
                    <div style="display:flex; gap:7px; flex-wrap:wrap;">
                        <button class="btn btn-outline" onclick="AppSociogram.setMode('target')" style="${this.mode === 'target' ? 'border-color:var(--primary); font-weight:700;' : ''}">🎯 Мишень</button>
                        <button class="btn btn-outline" onclick="AppSociogram.setMode('graph')" style="${this.mode === 'graph' ? 'border-color:var(--primary); font-weight:700;' : ''}">🕸️ Свободный граф</button>
                        <button class="btn btn-outline" onclick="AppSociogram.autoSpread()">✨ Развести фигуры</button>
                        <button class="btn btn-outline" onclick="AppSociogram.resetLayout()">↺ Сбросить раскладку</button>
                        <button class="btn btn-success" onclick="AppSociogram.openPreviewWithTable()">📝 Схема + Таблица (А4)</button>
                        <button class="btn btn-outline" onclick="AppSociogram.printSVG()">🖨️ Только схема</button>
                        <button class="btn btn-primary" onclick="AppSociogram.exportSVG()">💾 SVG</button>
                        <button class="close-btn" onclick="AppSociogram.close()" style="margin-left:8px;">✖</button>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: 285px 1fr; gap:14px; flex:1; overflow:hidden;">
                    <div style="background:var(--bg); padding:12px; border-radius:8px; overflow-y:auto; font-size:13px; display:flex; flex-direction:column; gap:9px;">
                        <label><b>Состав и раскладка схемы:</b>
                            <select style="width:100%; margin-top:3px;" onchange="AppSociogram.setTargetLayout(this.value)">
                                <option value="gender" ${cfg.targetLayout === 'gender' ? 'selected' : ''}>Мальчики (слева) / Девочки (справа)</option>
                                <option value="all" ${cfg.targetLayout === 'all' ? 'selected' : ''}>Общий класс (по кругу 360°)</option>
                                <option value="boys" ${cfg.targetLayout === 'boys' ? 'selected' : ''}>Только мальчики (по кругу)</option>
                                <option value="girls" ${cfg.targetLayout === 'girls' ? 'selected' : ''}>Только девочки (по кругу)</option>
                            </select>
                        </label>

                        <label><b>Критерий на схеме:</b>
                            <select style="width:100%; margin-top:3px;" onchange="AppSociogram.questionFilter = this.value; AppSociogram.updateCfg('questionFilter', this.value);">
                                <option value="all_pos" ${this.questionFilter === 'all_pos' ? 'selected' : ''}>Все положительные (+)</option>
                                ${soc.questions.map(q => `<option value="${q.id}" ${this.questionFilter === q.id ? 'selected' : ''}>${q.roleName}</option>`).join('')}
                            </select>
                        </label>

                        <label><b>Подпись в фигуре:</b>
                            <select style="width:100%; margin-top:3px;" onchange="AppSociogram.updateCfg('labelType', this.value)">
                                <option value="number" ${cfg.labelType === 'number' ? 'selected' : ''}>Номер по списку (1, 2...)</option>
                                <option value="name" ${cfg.labelType === 'name' ? 'selected' : ''}>Фамилия</option>
                            </select>
                        </label>

                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <label>Мальчики:
                                <select style="width:100%; margin-top:2px;" onchange="AppSociogram.updateCfg('boyShape', this.value)">
                                    <option value="triangle" ${cfg.boyShape === 'triangle' ? 'selected' : ''}>Треугольник</option>
                                    <option value="square" ${cfg.boyShape === 'square' ? 'selected' : ''}>Квадрат</option>
                                    <option value="circle" ${cfg.boyShape === 'circle' ? 'selected' : ''}>Круг</option>
                                </select>
                            </label>
                            <label>Девочки:
                                <select style="width:100%; margin-top:2px;" onchange="AppSociogram.updateCfg('girlShape', this.value)">
                                    <option value="circle" ${cfg.girlShape === 'circle' ? 'selected' : ''}>Круг</option>
                                    <option value="diamond" ${cfg.girlShape === 'diamond' ? 'selected' : ''}>Ромб</option>
                                    <option value="square" ${cfg.girlShape === 'square' ? 'selected' : ''}>Квадрат</option>
                                </select>
                            </label>
                        </div>

                        <label>Размер фигур: <input type="range" min="12" max="28" value="${cfg.nodeRadius}" style="width:100%;" oninput="AppSociogram.updateCfg('nodeRadius', Number(this.value))"></label>
                        <label>Размер шрифта: <input type="range" min="9" max="16" value="${cfg.fontSize}" style="width:100%;" oninput="AppSociogram.updateCfg('fontSize', Number(this.value))"></label>
                        <label>Толщина линий: <input type="range" min="1" max="3.5" step="0.5" value="${cfg.strokeWidth}" style="width:100%;" oninput="AppSociogram.updateCfg('strokeWidth', Number(this.value))"></label>
                        <label>Масштаб холста: <input type="range" min="0.65" max="1.5" step="0.05" value="${cfg.zoom}" style="width:100%;" oninput="AppSociogram.updateCfg('zoom', Number(this.value))"></label>

                        <div style="border-top:1px solid var(--border); padding-top:8px; display:flex; flex-direction:column; gap:5px;">
                            <b>Отображение связей:</b>
                            <label style="cursor:pointer;"><input type="checkbox" ${cfg.showMutual ? 'checked' : ''} onchange="AppSociogram.updateCfg('showMutual', this.checked)"> Взаимные (толстая линия)</label>
                            <label style="cursor:pointer;"><input type="checkbox" ${cfg.showOneWay ? 'checked' : ''} onchange="AppSociogram.updateCfg('showOneWay', this.checked)"> Все односторонние (тонкие)</label>
                            <label style="cursor:pointer;"><input type="checkbox" ${cfg.showNegative ? 'checked' : ''} onchange="AppSociogram.updateCfg('showNegative', this.checked)"> Отвержения (пунктир)</label>
                            <label style="cursor:pointer;"><input type="checkbox" ${cfg.curvedEdges ? 'checked' : ''} onchange="AppSociogram.updateCfg('curvedEdges', this.checked)"> Плавные дуги (в обход центра)</label>
                        </div>

                        <div style="font-size:12px; color:var(--muted); border-top:1px solid var(--border); padding-top:8px; line-height:1.4;">
                            💡 <b>Кликните по фигуре ученика</b>, чтобы подсветить только его входящие и исходящие выборы.<br>
                            🖱️ Потяните фигуру мышкой, чтобы передвинуть её.
                        </div>
                    </div>

                    <div style="display:flex; flex-direction:column; gap:8px; overflow:hidden;">
                        ${selSt && selStat ? `
                            <div style="background:var(--bg); border:1.5px solid var(--primary); border-radius:8px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:13px;">
                                <div>
                                    <b>Выбран: ${selSt.fio}</b> &nbsp;
                                    <span class="badge" style="background:${selStat.statusColor}; color:#fff;">${selStat.statusLabel}</span> &nbsp;
                                    <span>Положительных выборов: <b>${selStat.posTotal}</b> | Отвержений: <b>${selStat.negTotal}</b></span>
                                </div>
                                <button class="btn btn-outline" style="padding:3px 9px; font-size:12px;" onclick="AppSociogram.clearSelection()">Показать весь класс</button>
                            </div>
                        ` : ''}

                        <div id="soc-canvas-wrap" style="flex:1; background:#ffffff; border:1px solid var(--border); border-radius:8px; overflow:auto; display:flex; align-items:center; justify-content:center;">
                            ${this.buildSVG(soc, allStudents, visibleStudents, stats, pos)}
                        </div>
                    </div>
                </div>
            </div>
        `;
        this.bindDragEvents(cls);
    },
    buildSVG(soc, allStudents, visibleStudents, stats, pos) {
        const cfg = this.styleConfig;
        const w = 880, h = 680;
        const cx = 440, cy = 320;
        const selId = this.selectedNodeId;
        const lay = cfg.targetLayout;

        const indexMap = new Map();
        allStudents.forEach((s, i) => indexMap.set(s.id, i + 1));
        const visibleSet = new Set(visibleStudents.map(s => s.id));

        let svg = `<svg id="sociogram-svg" xmlns="http://w3.org" width="${Math.round(w * cfg.zoom)}" height="${Math.round(h * cfg.zoom)}" viewBox="0 0 ${w} ${h}" style="background:#ffffff; user-select:none;">`;

        svg += `
            <defs>
                <marker id="arrow-one" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#222222"/>
                </marker>
                <marker id="arrow-sel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M 0 1 L 9 5 L 0 9 z" fill="#000000"/>
                </marker>
                <marker id="arrow-mut" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                    <path d="M 0 1 L 9 5 L 0 9 z" fill="#000000"/>
                </marker>
                <marker id="arrow-mut-start" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                    <path d="M 10 1 L 1 5 L 10 9 z" fill="#000000"/>
                </marker>
            </defs>
        `;

        if (this.mode === 'target') {
            if (lay === 'gender') {
                svg += `<line x1="${cx}" y1="24" x2="${cx}" y2="${cy * 2 - 20}" stroke="#bbbbbb" stroke-width="1" stroke-dasharray="3,4"/>`;
                svg += `<text x="150" y="34" text-anchor="middle" font-size="12" font-weight="bold" fill="#333333" font-family="sans-serif">МАЛЬЧИКИ (левая полусфера)</text>`;
                svg += `<text x="${w - 150}" y="34" text-anchor="middle" font-size="12" font-weight="bold" fill="#333333" font-family="sans-serif">ДЕВОЧКИ (правая полусфера)</text>`;
            } else if (lay === 'boys') {
                svg += `<text x="${cx}" y="22" text-anchor="middle" font-size="12" font-weight="bold" fill="#333333" font-family="sans-serif">ПОДГРУППА МАЛЬЧИКОВ</text>`;
            } else if (lay === 'girls') {
                svg += `<text x="${cx}" y="22" text-anchor="middle" font-size="12" font-weight="bold" fill="#333333" font-family="sans-serif">ПОДГРУППА ДЕВОЧЕК</text>`;
            }

            const rings = [
                { r: 92, label: 'Лидеры' },
                { r: 165, label: 'Популярные' },
                { r: 238, label: 'Принимаемые' },
                { r: 304, label: 'Изолированные / Отвергаемые' }
            ];
            const diagAngle = -Math.PI / 4;
            rings.forEach(ring => {
                svg += `<circle cx="${cx}" cy="${cy}" r="${ring.r}" fill="none" stroke="#888888" stroke-width="1" stroke-dasharray="4,4"/>`;
                const lx = Math.round(cx + (ring.r - 4) * Math.cos(diagAngle));
                const ly = Math.round(cy + (ring.r - 4) * Math.sin(diagAngle));
                svg += `<text x="${lx}" y="${ly}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#444444" stroke="#ffffff" stroke-width="4" paint-order="stroke" font-family="sans-serif">${ring.label}</text>`;
            });
        }

        const activeQs = this.questionFilter === 'all_pos'
            ? soc.questions.filter(q => q.type === 'pos')
            : soc.questions.filter(q => q.id === this.questionFilter);

        const edges = new Map();
        visibleStudents.forEach(s1 => {
            const cData = soc.choices[s1.id] || {};
            activeQs.forEach(q => {
                (cData[q.id] || []).forEach(targetId => {
                    if (!visibleSet.has(targetId) || !pos[targetId]) return;
                    const key = `${s1.id}->${targetId}`;
                    edges.set(key, q.type);
                });
            });
        });

        const connectedToSelected = new Set();
        if (selId && visibleSet.has(selId)) {
            connectedToSelected.add(selId);
            edges.forEach((_, key) => {
                const [fId, tId] = key.split('->');
                if (fId === selId) connectedToSelected.add(tId);
                if (tId === selId) connectedToSelected.add(fId);
            });
        }
        const rPad = cfg.nodeRadius + 4;
        const makeEdgeGeometry = (p1, p2, bendSign = 1) => {
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist;
            const uy = dy / dist;

            const sx = p1.x + ux * rPad;
            const sy = p1.y + uy * rPad;
            const ex = p2.x - ux * rPad;
            const ey = p2.y - uy * rPad;

            if (!cfg.curvedEdges || dist < 50) {
                return `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`;
            }

            const mx = (sx + ex) / 2;
            const my = (sy + ey) / 2;
            const nx = -uy;
            const ny = ux;
            const toCenterDot = (cx - mx) * nx + (cy - my) * ny;
            const awaySign = toCenterDot > 0 ? -1 : 1;
            const curveOffset = Math.min(34, dist * 0.14) * awaySign * bendSign;
            const qx = mx + nx * curveOffset;
            const qy = my + ny * curveOffset;
            return `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
        };

        const drawnMutual = new Set();
        edges.forEach((type, key) => {
            const [fromId, toId] = key.split('->');
            const revKey = `${toId}->${fromId}`;
            const p1 = pos[fromId], p2 = pos[toId];
            if (!p1 || !p2) return;

            const isRelatedToSel = !selId || !visibleSet.has(selId) || fromId === selId || toId === selId;
            const isMutual = edges.has(revKey) && edges.get(revKey) === type;

            if (type === 'neg') {
                if (!cfg.showNegative && !(selId && visibleSet.has(selId) && isRelatedToSel)) return;
                const dPath = makeEdgeGeometry(p1, p2, 1);
                const op = isRelatedToSel ? '0.9' : '0.1';
                svg += `<path d="${dPath}" fill="none" stroke="#000000" stroke-width="${cfg.strokeWidth}" stroke-dasharray="5,4" opacity="${op}" marker-end="url(#arrow-one)"/>`;
            } else if (isMutual) {
                if (!cfg.showMutual && !(selId && visibleSet.has(selId) && isRelatedToSel)) return;
                const pairId = [fromId, toId].sort().join('--');
                if (drawnMutual.has(pairId)) return;
                drawnMutual.add(pairId);
                const dPath = makeEdgeGeometry(p1, p2, 1);
                const op = isRelatedToSel ? '1' : '0.12';
                const sw = selId && visibleSet.has(selId) && isRelatedToSel ? cfg.strokeWidth * 2.4 : cfg.strokeWidth * 2;
                svg += `<path d="${dPath}" fill="none" stroke="#000000" stroke-width="${sw}" opacity="${op}" marker-start="url(#arrow-mut-start)" marker-end="url(#arrow-mut)"/>`;
            } else {
                if (!cfg.showOneWay && !(selId && visibleSet.has(selId) && isRelatedToSel)) return;
                const dPath = makeEdgeGeometry(p1, p2, 1);
                const op = (selId && visibleSet.has(selId)) ? (isRelatedToSel ? '0.95' : '0.07') : '0.65';
                const sw = (selId && visibleSet.has(selId) && isRelatedToSel) ? cfg.strokeWidth * 1.35 : cfg.strokeWidth * 0.9;
                const marker = (selId && visibleSet.has(selId) && isRelatedToSel) ? 'url(#arrow-sel)' : 'url(#arrow-one)';
                svg += `<path d="${dPath}" fill="none" stroke="#333333" stroke-width="${sw}" opacity="${op}" marker-end="${marker}"/>`;
            }
        });

        visibleStudents.forEach((st) => {
            const p = pos[st.id];
            if (!p) return;
            const listNum = indexMap.get(st.id) || '';
            const r = cfg.nodeRadius;
            const shape = st.gender === 'М' ? cfg.boyShape : cfg.girlShape;
            const stStatus = stats[st.id]?.statusLabel || '';
            const isLeader = stStatus.startsWith('Лидер');
            const isSelected = st.id === selId;
            const isDimmed = selId && visibleSet.has(selId) && !connectedToSelected.has(st.id);
            const nodeOpacity = isDimmed ? '0.28' : '1';
            const strokeW = isSelected ? 3.5 : (isLeader ? 2.6 : 1.5);
            const label = cfg.labelType === 'number' ? listNum : AppCore.formatStudentName(st.fio).split(' ').at(0);

            svg += `<g class="soc-node" data-id="${st.id}" transform="translate(${p.x},${p.y})" opacity="${nodeOpacity}" style="cursor:pointer;">`;

            if (shape === 'circle') {
                svg += `<circle r="${r}" fill="#ffffff" stroke="#000000" stroke-width="${strokeW}"/>`;
                if (isLeader || isSelected) svg += `<circle r="${r + 3.5}" fill="none" stroke="#000000" stroke-width="1"/>`;
            } else if (shape === 'square') {
                svg += `<rect x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" fill="#ffffff" stroke="#000000" stroke-width="${strokeW}"/>`;
                if (isLeader || isSelected) svg += `<rect x="${-r - 3.5}" y="${-r - 3.5}" width="${(r + 3.5) * 2}" height="${(r + 3.5) * 2}" fill="none" stroke="#000000" stroke-width="1"/>`;
            } else if (shape === 'triangle') {
                const pts = `0,${-r * 1.18} ${r * 1.12},${r * 0.86} ${-r * 1.12},${r * 0.86}`;
                svg += `<polygon points="${pts}" fill="#ffffff" stroke="#000000" stroke-width="${strokeW}"/>`;
                if (isLeader || isSelected) {
                    const pts2 = `0,${-(r + 4) * 1.18} ${(r + 4) * 1.12},${(r + 4) * 0.86} ${-(r + 4) * 1.12},${(r + 4) * 0.86}`;
                    svg += `<polygon points="${pts2}" fill="none" stroke="#000000" stroke-width="1"/>`;
                }
            } else if (shape === 'diamond') {
                const pts = `0,${-r * 1.22} ${r * 1.22},0 0,${r * 1.22} ${-r * 1.22},0`;
                svg += `<polygon points="${pts}" fill="#ffffff" stroke="#000000" stroke-width="${strokeW}"/>`;
                if (isLeader || isSelected) {
                    const pts2 = `0,${-(r + 4) * 1.22} ${(r + 4) * 1.22},0 0,${(r + 4) * 1.22} ${-(r + 4) * 1.22},0`;
                    svg += `<polygon points="${pts2}" fill="none" stroke="#000000" stroke-width="1"/>`;
                }
            }

            if (cfg.labelType === 'number') {
                svg += `<text y="4" text-anchor="middle" font-size="${cfg.fontSize}" font-weight="bold" fill="#000000" font-family="sans-serif">${label}</text>`;
            } else {
                svg += `<text y="${r + cfg.fontSize + 3}" text-anchor="middle" font-size="${cfg.fontSize}" font-weight="bold" fill="#000000" stroke="#ffffff" stroke-width="3" paint-order="stroke" font-family="sans-serif">${label}</text>`;
            }

            svg += `<title>${listNum}. ${st.fio} (${stStatus})</title></g>`;
        });

        svg += `
            <g transform="translate(24, ${h - 38})" font-family="sans-serif" font-size="11" fill="#111111">
                <rect x="0" y="0" width="${w - 48}" height="28" rx="4" fill="#f8fafc" stroke="#cccccc" stroke-width="1"/>
                <text x="12" y="18" font-weight="bold">Условные обозначения:</text>
                <text x="155" y="18">△ Мальчик &nbsp;|&nbsp; ○ Девочка &nbsp;|&nbsp; ◎ Двойной контур — Лидер &nbsp;|&nbsp; ━━ Взаимный выбор &nbsp;|&nbsp; ──→ Односторонний &nbsp;|&nbsp; ┄┄→ Отвержение</text>
            </g>
        `;

        svg += `</svg>`;
        return svg;
    },
    redrawCanvasOnly() {
        const wrap = document.getElementById('soc-canvas-wrap');
        if (!wrap) return this.renderModal();
        const cls = AppClasses.getCurrentClass();
        const soc = AppSociometry.ensureConfig(cls);
        const allStudents = (cls.students || []).filter(s => s.status === 'active');
        const visibleStudents = this.getVisibleStudents(allStudents);
        const stats = AppSociometry.calculateStats(cls);
        wrap.innerHTML = this.buildSVG(soc, allStudents, visibleStudents, stats, soc.positions);
        this.bindDragEvents(cls);
    },

    setTargetLayout(val) {
        this.styleConfig.targetLayout = val;
        this.resetLayout();
    },

    setMode(m) {
        this.mode = m;
        const cls = AppClasses.getCurrentClass();
        const allStudents = (cls.students || []).filter(s => s.status === 'active');
        const stats = AppSociometry.calculateStats(cls);
        if (m === 'target') this.computePositions(cls, allStudents, stats, true);
        this.renderModal();
    },

    resetLayout() {
        const cls = AppClasses.getCurrentClass();
        if (!cls) return;
        const allStudents = (cls.students || []).filter(s => s.status === 'active');
        const stats = AppSociometry.calculateStats(cls);
        this.selectedNodeId = null;
        this.computePositions(cls, allStudents, stats, true);
        AppCore.triggerDataChange();
        this.renderModal();
    },

    clearSelection() {
        this.selectedNodeId = null;
        this.renderModal();
    },

    autoSpread() {
        const cls = AppClasses.getCurrentClass();
        const soc = AppSociometry.ensureConfig(cls);
        const allStudents = (cls.students || []).filter(s => s.status === 'active');
        const visibleStudents = this.getVisibleStudents(allStudents);
        const stats = AppSociometry.calculateStats(cls);
        const pos = soc.positions;
        const w = 880, h = 620;
        const cx = 440, cy = 320;
        const zoneRadii = { leader: 58, popular: 132, accepted: 205, out: 276 };

        for (let iter = 0; iter < 60; iter++) {
            for (let i = 0; i < visibleStudents.length; i++) {
                for (let j = i + 1; j < visibleStudents.length; j++) {
                    const p1 = pos[visibleStudents[i].id], p2 = pos[visibleStudents[j].id];
                    if (!p1 || !p2) continue;
                    let dx = p1.x - p2.x, dy = p1.y - p2.y;
                    let dist = Math.hypot(dx, dy) || 1;
                    if (dist < 62) {
                        let push = (62 - dist) * 0.25;
                        p1.x += (dx / dist) * push;
                        p1.y += (dy / dist) * push;
                        p2.x -= (dx / dist) * push;
                        p2.y -= (dy / dist) * push;
                    }
                }
            }

            visibleStudents.forEach(st => {
                const p = pos[st.id];
                if (!p) return;
                if (this.mode === 'target') {
                    const zKey = this.getZoneKeyForStatus(stats[st.id]?.statusLabel || '');
                    const targetR = zoneRadii[zKey];
                    const vx = p.x - cx;
                    const vy = p.y - cy;
                    const curR = Math.hypot(vx, vy) || 1;
                    const diff = targetR - curR;
                    p.x += (vx / curR) * diff * 0.65;
                    p.y += (vy / curR) * diff * 0.65;
                }
                p.x = Math.max(40, Math.min(w - 40, Math.round(p.x)));
                p.y = Math.max(48, Math.min(h - 30, Math.round(p.y)));
            });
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
        let didDrag = false;
        let downX = 0, downY = 0;

        svg.addEventListener('mousedown', (e) => {
            const node = e.target.closest('.soc-node');
            if (!node) return;
            this.draggingId = node.getAttribute('data-id');
            didDrag = false;
            downX = e.clientX;
            downY = e.clientY;
            const pt = svg.createSVGPoint();
            pt.x = e.clientX; pt.y = e.clientY;
            const cursor = pt.matrixTransform(svg.getScreenCTM().inverse());
            const p = soc.positions[this.draggingId];
            this.dragOffset = { x: cursor.x - p.x, y: cursor.y - p.y };
        });

        window.onmousemove = (e) => {
            if (!this.draggingId || !this.isOpen) return;
            if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4) {
                didDrag = true;
            }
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
                const clickedId = this.draggingId;
                this.draggingId = null;
                if (didDrag) {
                    AppCore.triggerDataChange();
                } else {
                    this.selectedNodeId = (this.selectedNodeId === clickedId) ? null : clickedId;
                    this.renderModal();
                }
            }
        };
    },
    openPreviewWithTable() {
        const svgEl = document.getElementById('sociogram-svg');
        const cls = AppClasses.getCurrentClass();
        if (!svgEl || !cls || typeof AppPrintPreview === 'undefined') return;

        const clone = svgEl.cloneNode(true);
        clone.removeAttribute('width');
        clone.removeAttribute('height');
        clone.style.width = '100%';
        clone.style.maxHeight = '145mm';
        clone.style.height = 'auto';

        const allStudents = (cls.students || []).filter(s => s.status === 'active');
        const stats = AppSociometry.calculateStats(cls);
        const profName = AppCore.getCurrentProfile()?.name || 'Педагог-психолог';

        const rowsHtml = allStudents.map((st, idx) => {
            const sObj = stats[st.id] || { statusLabel: '—', posTotal: 0, negTotal: 0, reasonsList: [] };
            return `
                <tr>
                    <td align="center"><b>${idx + 1}</b></td>
                    <td>${st.fio}</td>
                    <td align="center">${sObj.statusLabel}</td>
                    <td align="center">${sObj.posTotal} / ${sObj.negTotal}</td>
                    <td style="font-size:9pt;">${sObj.reasonsList.join(', ') || '—'}</td>
                </tr>`;
        }).join('');

        const html = `
            <h2 style="text-align:center; margin:0 0 4px 0;">Социограмма и статусная структура ${cls.name} класса</h2>
            <p style="text-align:center; margin:0 0 6px 0; font-size:10.5pt;">Дата: ${new Date().toLocaleDateString('ru-RU')} г. | Всего обучающихся: ${allStudents.length} чел.</p>
            <div style="text-align:center; margin-bottom:8px;">${clone.outerHTML}</div>
            <h4 style="margin:6px 0 4px 0;">Расшифровка номеров и социометрический статус обучающихся:</h4>
            <table style="font-size:9.5pt;">
                <thead>
                    <tr>
                        <th style="width:36px; text-align:center;">№</th>
                        <th style="width:32%;">ФИО обучающегося</th>
                        <th style="width:24%; text-align:center;">Социометрический статус</th>
                        <th style="width:14%; text-align:center;">Выборы (+ / −)</th>
                        <th>Примечание / Причины</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
            <p style="margin-top:12px; font-size:11pt;">Педагог-психолог: _____________________ / ${profName} /</p>
        `;

        AppPrintPreview.open({
            title: `Социограмма и таблица — ${cls.name} класс`,
            fileName: `Социограмма_и_таблица_${cls.name}`,
            html: html,
            orientation: 'portrait'
        });
    },

    printSVG() {
        const svgEl = document.getElementById('sociogram-svg');
        if (!svgEl) return;
        const cls = AppClasses.getCurrentClass();
        const clone = svgEl.cloneNode(true);
        clone.removeAttribute('width');
        clone.removeAttribute('height');
        clone.style.width = '100%';
        clone.style.maxHeight = '265mm';
        clone.style.height = 'auto';

        const win = window.open('', '_blank');
        win.document.write(`
            <!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Социограмма ${cls.name}</title>
            <style>
                @page { size: A4 portrait; margin: 10mm; }
                body { font-family: 'Times New Roman', serif; margin: 0; text-align: center; color: #000; }
                h3 { margin: 0 0 8px 0; font-size: 14pt; }
            </style></head>
            <body>
                <h3>Социограмма классного коллектива (${cls.name} класс)</h3>
                ${clone.outerHTML}
            </body></html>`);
        win.document.close();
        setTimeout(() => { win.focus(); win.print(); }, 300);
    },

    exportSVG() {
        const svgEl = document.getElementById('sociogram-svg');
        if (!svgEl) return;
        const cls = AppClasses.getCurrentClass();
        const clone = svgEl.cloneNode(true);
        clone.setAttribute('width', '880');
        clone.setAttribute('height', '680');
        const blob = new Blob([clone.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Социограмма_${cls.name}.svg`;
        a.click();
        URL.revokeObjectURL(url);
    }
};
