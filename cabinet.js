const AppCabinet = {
    currentYear: new Date().getFullYear(),
    currentMonth: new Date().getMonth(),
    selectedDate: new Date().toISOString().slice(0, 10),
    activeEventId: null,
    activeTab: 'consultations', // 'consultations' | 'krz'

    ensureData() {
        const prof = AppCore.getCurrentProfile();
        if (!prof) return [];
        if (!Array.isArray(prof.cabinetEvents)) prof.cabinetEvents = [];
        if (!Array.isArray(prof.krzSchedule)) prof.krzSchedule = [];
        return prof.cabinetEvents;
    },

    getSortedClasses() {
        return [...AppCore.getSharedClasses()].sort((a, b) =>
            String(a.name || '').localeCompare(String(b.name || ''), 'ru', { numeric: true, sensitivity: 'base' })
        );
    },

    setTab(tabName) {
        this.activeTab = tabName;
        this.open();
    },

    open() {
        const events = this.ensureData();
        const prof = AppCore.getCurrentProfile();
        const krzList = prof?.krzSchedule || [];

        let modal = document.getElementById('modal-my-cabinet');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-my-cabinet';
            modal.className = 'modal open';
            document.body.appendChild(modal);
        }

        const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
        const dayEvents = events.filter(e => e.date === this.selectedDate);
        const doneCount = dayEvents.filter(e => e.completed).length;

        modal.innerHTML = `
            <div class="modal-content" style="width:1240px; max-width:98vw; height:94vh; display:flex; flex-direction:column; padding:14px;">
                <div class="modal-header" style="margin-bottom:8px;">
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                        <h3 style="margin:0;">📅 Мой кабинет</h3>
                        <div style="display:inline-flex; border:1px solid var(--border); border-radius:6px; overflow:hidden;">
                            <button class="btn ${this.activeTab === 'consultations' ? 'btn-primary' : 'btn-outline'}" style="border:none; border-radius:0; padding:5px 12px; font-size:13px;" onclick="AppCabinet.setTab('consultations')">👤 Консультации и план-конспекты</button>
                            <button class="btn ${this.activeTab === 'krz' ? 'btn-primary' : 'btn-outline'}" style="border:none; border-radius:0; padding:5px 12px; font-size:13px;" onclick="AppCabinet.setTab('krz')">🧩 КРЗ (График занятий: ${krzList.length})</button>
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        ${this.activeTab === 'consultations'
                            ? `<button class="btn btn-outline" onclick="AppCabinet.openJournalReport()">📒 Журнал консультаций (Excel)</button>`
                            : `<button class="btn btn-success" onclick="AppCabinet.printKrzScheduleA4()">📝 Печать графика КРЗ (А4)</button>`}
                        <button class="close-btn" onclick="document.getElementById('modal-my-cabinet').remove()" style="margin-left:6px;">✖</button>
                    </div>
                </div>

                ${AppCore.renderHint('cab_main', 'Начните вводить фамилию в строку <b>«🔍 Быстрый поиск ученика»</b> — класс и ребёнок подставятся сами. Нажмите <b>«✅ Консультация проведена»</b>, чтобы закрыть встречу.')}

                ${this.activeTab === 'krz'
                    ? this.renderKrzTab(prof, krzList)
                    : this.renderConsultationsTab(events, monthNames, dayEvents, doneCount)}
            </div>`;
    },
    getKrzForIsoDate(isoDate) {
        const prof = AppCore.getCurrentProfile();
        const krzList = prof?.krzSchedule || [];
        if (!isoDate || krzList.length === 0) return [];
        const dObj = new Date(isoDate + 'T12:00:00');
        const jsDay = dObj.getDay(); // 1..5 = Пн..Пт
        if (jsDay < 1 || jsDay > 5) return [];
        const dayIdx = jsDay - 1;
        return krzList
            .filter(item => item.days && String(item.days[dayIdx] || '').trim() !== '')
            .map(item => ({
                ...item,
                slotTime: String(item.days[dayIdx] || '').trim()
            }));
    },

    renderConsultationsTab(events, monthNames, dayEvents, doneCount) {
        const krzToday = this.getKrzForIsoDate(this.selectedDate);
        return `
            <div style="display:grid; grid-template-columns: 350px 1fr; gap:16px; flex:1; overflow:hidden;">
                <div style="background:var(--bg); padding:12px; border-radius:8px; overflow-y:auto; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <button class="btn btn-outline" style="padding:4px 10px;" onclick="AppCabinet.changeMonth(-1)">◀</button>
                        <b>${monthNames[this.currentMonth]} ${this.currentYear}</b>
                        <button class="btn btn-outline" style="padding:4px 10px;" onclick="AppCabinet.changeMonth(1)">▶</button>
                    </div>

                    ${this.renderCalendarGrid(events)}

                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn btn-primary" style="flex:1; font-size:12px; padding:7px;" onclick="AppCabinet.createNewEvent('individual')">+ Инд. консультация</button>
                        <button class="btn btn-success" style="flex:1; font-size:12px; padding:7px;" onclick="AppCabinet.createNewEvent('group')">+ Групповая / План</button>
                    </div>

                    ${krzToday.length ? `
                        <div style="background:rgba(124,58,237,0.08); border:1px solid rgba(124,58,237,0.3); border-radius:8px; padding:8px 10px;">
                            <div style="font-size:12.5px; font-weight:700; color:#6d28d9; margin-bottom:6px;">🧩 По графику КРЗ на ${this.formatDateRu(this.selectedDate)} (${krzToday.length}):</div>
                            <div style="display:flex; flex-direction:column; gap:5px;">
                                ${krzToday.map(k => {
                                    const alreadyLogged = dayEvents.some(e => e.studentId === k.studentId && String(e.title || '').includes('(КРЗ)'));
                                    return `
                                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; background:var(--card); padding:5px 8px; border-radius:6px; border:1px solid var(--border); font-size:12.5px;">
                                            <div>
                                                <b>${AppCore.formatStudentName(k.fio)}</b> ${k.clsName ? `<span class="badge">${k.clsName}</span>` : ''}
                                                <div style="font-size:11px; color:var(--muted);">⏰ ${k.slotTime}${k.note ? ` • ${k.note}` : ''}</div>
                                            </div>
                                            ${alreadyLogged
                                                ? '<span class="badge" style="background:#16a34a; color:#fff; font-size:10.5px;">✅ Проведено</span>'
                                                : `<button class="btn btn-outline" style="padding:3px 7px; font-size:11px;" onclick="AppCabinet.logKrzDone('${k.id}', '${this.selectedDate}')">✅ Отметить</button>`}
                                        </div>`;
                                }).join('')}
                            </div>
                        </div>
                    ` : ''}

                    <div style="border-top:1px solid var(--border); padding-top:8px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <b style="font-size:13px;">Записи на ${this.formatDateRu(this.selectedDate)} (${dayEvents.length}):</b>
                            ${dayEvents.length ? `<span class="badge" style="background:var(--success); color:#fff; font-size:11px;">✔ ${doneCount}/${dayEvents.length}</span>` : ''}
                        </div>
                        <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
                            ${dayEvents.length === 0 ? '<span style="font-size:12px; color:var(--muted);">На этот день записей пока нет.</span>' : ''}
                            ${dayEvents.map(ev => {
                                const isSel = ev.id === this.activeEventId;
                                const isDone = Boolean(ev.completed);
                                const badge = ev.kind === 'individual' ? '👤 Инд.' : '👥 Групп.';
                                let bg = isDone ? 'rgba(22, 163, 74, 0.12)' : 'var(--card)';
                                let border = isSel ? 'var(--primary)' : (isDone ? '#16a34a' : 'var(--border)');
                                return `
                                    <div onclick="AppCabinet.selectEvent('${ev.id}')" style="padding:8px 10px; border-radius:6px; cursor:pointer; border:2px solid ${border}; background:${bg}; font-size:13px;">
                                        <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                                            <span class="note-tag">${badge}</span>
                                            ${isDone ? '<span class="badge" style="background:#16a34a; color:#fff; font-size:10.5px;">✅ Проведена</span>' : ''}
                                            <span style="font-size:11px; color:var(--muted); margin-left:auto;">${ev.time || ''}</span>
                                        </div>
                                        <div style="font-weight:600; margin-top:4px;">${ev.title || 'Новая встреча'}</div>
                                    </div>`;
                            }).join('')}
                        </div>
                    </div>
                </div>

                <div id="cabinet-event-workspace" style="background:var(--card); border:1px solid var(--border); border-radius:8px; padding:16px; overflow-y:auto;">
                    ${this.renderEventWorkspace(events)}
                </div>
            </div>`;
    },
    renderCalendarGrid(events) {
        const firstDay = new Date(this.currentYear, this.currentMonth, 1).getDay();
        const startOffset = firstDay === 0 ? 6 : firstDay - 1;
        const daysInMonth = new Date(this.currentYear, this.currentMonth + 1, 0).getDate();

        const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
        let html = `<div style="display:grid; grid-template-columns: repeat(7, 1fr); gap:3px; text-align:center; font-size:12px;">`;
        weekDays.forEach(d => { html += `<div style="font-weight:700; color:var(--muted); padding:2px;">${d}</div>`; });

        for (let i = 0; i < startOffset; i++) html += `<div></div>`;

        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const dayEvs = events.filter(e => e.date === dateStr);
            const krzDay = this.getKrzForIsoDate(dateStr);
            const isSel = dateStr === this.selectedDate;
            const hasInd = dayEvs.some(e => e.kind === 'individual');
            const hasGrp = dayEvs.some(e => e.kind === 'group');
            const hasKrz = krzDay.length > 0;
            const allDone = dayEvs.length > 0 && dayEvs.every(e => e.completed);

            html += `
                <div onclick="AppCabinet.selectDate('${dateStr}')" style="padding:5px 2px; border-radius:6px; cursor:pointer; border:1px solid ${isSel ? 'var(--primary)' : (allDone ? '#16a34a' : 'var(--border)')}; background:${isSel ? 'var(--primary)' : (allDone ? 'rgba(22,163,74,0.12)' : 'var(--card)')}; color:${isSel ? '#fff' : 'var(--text)'}; font-weight:${(dayEvs.length || hasKrz) ? '700' : '400'};">
                    <div>${d}</div>
                    <div style="display:flex; justify-content:center; gap:2px; height:5px; margin-top:2px;">
                        ${hasInd ? `<span title="Инд. консультация" style="width:5px; height:5px; border-radius:50%; background:${isSel ? '#fff' : 'var(--primary)'};"></span>` : ''}
                        ${hasGrp ? `<span title="Групповое занятие" style="width:5px; height:5px; border-radius:50%; background:${isSel ? '#fde047' : 'var(--success)'};"></span>` : ''}
                        ${hasKrz ? `<span title="Занятие по графику КРЗ" style="width:5px; height:5px; border-radius:50%; background:${isSel ? '#e9d5ff' : '#7c3aed'};"></span>` : ''}
                    </div>
                </div>`;
        }
        html += `</div>`;
        return html;
    },

    changeMonth(delta) {
        this.currentMonth += delta;
        if (this.currentMonth < 0) { this.currentMonth = 11; this.currentYear--; }
        if (this.currentMonth > 11) { this.currentMonth = 0; this.currentYear++; }
        this.open();
    },

    selectDate(dateStr) {
        this.selectedDate = dateStr;
        const events = this.ensureData();
        const dayEvs = events.filter(e => e.date === dateStr);
        this.activeEventId = dayEvs.length ? dayEvs.at(0).id : null;
        this.open();
    },

    selectEvent(evId) {
        this.activeEventId = evId;
        this.open();
    },

    createNewEvent(kind) {
        const events = this.ensureData();
        const sortedClasses = this.getSortedClasses();
        const firstClass = sortedClasses.at(0);
        const firstStudent = firstClass && firstClass.students && firstClass.students.find(s => s.status === 'active');

        const newEv = {
            id: 'ev_' + Date.now(),
            kind: kind,
            date: this.selectedDate,
            time: '10:00',
            classId: firstClass ? firstClass.id : '',
            studentId: kind === 'individual' && firstStudent ? firstStudent.id : '',
            initiator: 'Самостоятельное обращение (обучающийся)',
            reasonId: 'free_consult',
            title: kind === 'individual' ? (firstStudent ? firstStudent.fio : 'Индивидуальная консультация') : 'Групповое занятие / план',
            notes: '',
            completed: false,
            showGuide: false
        };

        events.push(newEv);
        this.activeEventId = newEv.id;
        AppCore.triggerDataChange();
        this.open();
    },

    formatDateRu(isoDate) {
        if (!isoDate) return '';
        const p = isoDate.split('-');
        return p.length === 3 ? `${p.at(2)}.${p.at(1)}.${p.at(0)}` : isoDate;
    },
    renderEventWorkspace(events) {
        const ev = events.find(e => e.id === this.activeEventId);
        if (!ev) {
            return `
                <div style="text-align:center; padding:60px 20px; color:var(--muted);">
                    <h4>Выберите запись слева или создайте новую встречу на ${this.formatDateRu(this.selectedDate)}</h4>
                    <p>Здесь вы сможете быстро найти ученика по ФИО, выбрать причину обращения, получить готовый план-конспект беседы, распечатать бланки методик и отметить встречу как проведённую.</p>
                </div>`;
        }

        const classes = this.getSortedClasses();
        const selectedClass = classes.find(c => c.id === ev.classId) || null;
        const students = selectedClass ? (selectedClass.students || []).filter(s => s.status === 'active') : [];
        const guide = CONSULTATION_GUIDE_DB.find(g => g.id === ev.reasonId) || CONSULTATION_GUIDE_DB.at(0);
        const lib = AppMethods.getLibrary();
        const isDone = Boolean(ev.completed);

        const initiators = [
            'Самостоятельное обращение (обучающийся)',
            'Родитель (законный представитель)',
            'Классный руководитель / учитель',
            'Администрация школы',
            'Иное'
        ];

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border); padding-bottom:10px; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <span class="badge" style="background:${ev.kind === 'individual' ? 'var(--primary)' : 'var(--success)'}; color:#fff;">
                        ${ev.kind === 'individual' ? 'Индивидуальная консультация' : 'Групповая работа / План'}
                    </span>
                    <b style="font-size:16px;">${this.formatDateRu(ev.date)}</b>
                    ${isDone ? '<span class="badge" style="background:#16a34a; color:#fff;">✅ Проведена</span>' : '<span class="badge" style="background:#fef3c7; color:#92400e;">⏳ Запланирована</span>'}
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button class="btn ${isDone ? 'btn-outline' : 'btn-success'}" style="font-size:12.5px; font-weight:600;" onclick="AppCabinet.toggleEventCompleted('${ev.id}')">
                        ${isDone ? '↩️ Вернуть в запланированные' : '✅ Консультация проведена'}
                    </button>
                    <button class="btn btn-outline" style="font-size:12px;" onclick="AppCabinet.scheduleFollowUp('${ev.id}')">📅 Назначить следующую встречу</button>
                    <button class="btn btn-outline" style="font-size:12px; color:var(--danger);" onclick="AppCabinet.deleteEvent('${ev.id}')">Удалить</button>
                </div>
            </div>

            ${ev.kind === 'individual' ? `
                <div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:9px 12px; margin-bottom:12px; position:relative;">
                    <label style="font-size:12.5px; font-weight:600; display:block; margin-bottom:4px;">🔍 Быстрый поиск ученика по ФИО (по всей школе — класс и ребёнок подставятся сами):</label>
                    <input type="text" id="cab-quick-student-search" placeholder="Начните вводить фамилию (например: Иванов)..." oninput="AppCabinet.searchStudentForEvent('${ev.id}', this.value)" style="width:100%; font-size:13px; padding:6px 10px;">
                    <div id="cab-quick-student-dropdown" style="display:none; position:absolute; left:12px; right:12px; top:64px; max-height:210px; overflow-y:auto; background:var(--card); border:1.5px solid var(--primary); border-radius:6px; z-index:99; box-shadow:0 6px 16px rgba(0,0,0,0.18);"></div>
                </div>
            ` : ''}

            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap:10px; margin-bottom:12px; font-size:13px;">
                <label>Дата и время:
                    <div style="display:flex; gap:6px; margin-top:4px;">
                        <input type="date" value="${ev.date}" onchange="AppCabinet.updateEvent('${ev.id}', 'date', this.value)">
                        <input type="time" value="${ev.time || '10:00'}" onchange="AppCabinet.updateEvent('${ev.id}', 'time', this.value)" style="width:95px;">
                    </div>
                </label>

                <label>Класс:
                    <select style="width:100%; margin-top:4px;" onchange="AppCabinet.changeEventClass('${ev.id}', this.value)">
                        <option value="">— Без привязки к классу —</option>
                        ${classes.map(c => `<option value="${c.id}" ${c.id === ev.classId ? 'selected' : ''}>${c.name}</option>`).join('')}
                    </select>
                </label>

                ${ev.kind === 'individual' ? `
                    <label>Обучающийся:
                        <select style="width:100%; margin-top:4px;" onchange="AppCabinet.changeEventStudent('${ev.id}', this.value)">
                            <option value="">— Без привязки / Выберите ученика —</option>
                            ${students.map(s => `<option value="${s.id}" ${s.id === ev.studentId ? 'selected' : ''}>${s.fio}</option>`).join('')}
                        </select>
                    </label>
                    <label>Инициатор обращения:
                        <select style="width:100%; margin-top:4px;" onchange="AppCabinet.updateEvent('${ev.id}', 'initiator', this.value)">
                            ${initiators.map(ini => `<option value="${ini}" ${ev.initiator === ini ? 'selected' : ''}>${ini}</option>`).join('')}
                        </select>
                    </label>
                ` : `
                    <label>Тема / название мероприятия:
                        <input type="text" value="${(ev.title || '').replace(/"/g, '&quot;')}" style="width:100%; margin-top:4px; box-sizing:border-box;" onchange="AppCabinet.updateEvent('${ev.id}', 'title', this.value)">
                    </label>
                `}
            </div>
            <div style="background:var(--bg); padding:12px; border-radius:8px; border:1px solid var(--border); margin-bottom:14px;">
                <div style="display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap;">
                    <label style="flex:1; min-width:250px; font-size:13px;"><b>Причина обращения / запрос:</b>
                        <select style="width:100%; margin-top:4px;" onchange="AppCabinet.updateEvent('${ev.id}', 'reasonId', this.value)">
                            ${CONSULTATION_GUIDE_DB.map(g => `<option value="${g.id}" ${g.id === ev.reasonId ? 'selected' : ''}>${g.title}</option>`).join('')}
                        </select>
                    </label>
                    <button class="btn btn-primary" onclick="AppCabinet.toggleGuide('${ev.id}')">
                        💡 ${ev.showGuide ? 'Скрыть план-конспект' : 'Сформировать план-конспект и методики'}
                    </button>
                </div>

                ${ev.showGuide ? `
                    <div style="margin-top:12px; padding-top:12px; border-top:1px dashed var(--border); font-size:13px; line-height:1.5;">
                        <div style="background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4); padding:10px; border-radius:6px; margin-bottom:10px;">
                            <b>⚠️ На что обратить внимание при наблюдении:</b>
                            <ul style="margin:4px 0 0 0; padding-left:20px;">${guide.attention.map(a => `<li>${a}</li>`).join('')}</ul>
                        </div>

                        <div style="margin-bottom:10px;">
                            <b>📋 Рекомендуемый план-конспект беседы:</b>
                            <ul style="margin:4px 0 0 0; padding-left:20px;">${guide.plan.map(p => `<li>${p}</li>`).join('')}</ul>
                        </div>

                        <div style="background:rgba(37,99,235,0.08); border:1px solid rgba(37,99,235,0.28); padding:10px; border-radius:6px; margin-bottom:10px;">
                            <b>🖨️ Рекомендуемые методики (сначала печать бланка для заполнения рукой ребёнка):</b>
                            <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
                                ${guide.methods.map(mId => {
                                    const m = lib.find(item => item.id === mId);
                                    if (!m) return '';
                                    return `
                                        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; background:var(--card); padding:6px 10px; border-radius:6px; border:1px solid var(--border);">
                                            <span><b>${m.title}</b></span>
                                            <div style="display:flex; gap:6px;">
                                                <button class="btn btn-outline" style="padding:4px 8px; font-size:12px;" onclick="AppMethods.openDesigner('${m.id}')">🖨️ 1. Распечатать бланк (А4)</button>
                                                <button class="btn btn-success" style="padding:4px 8px; font-size:12px;" onclick="AppCabinet.jumpToInput('${ev.classId}', '${ev.studentId}', '${m.id}')">⌨️ 2. Внести ответы с бланка</button>
                                            </div>
                                        </div>`;
                                }).join('')}
                            </div>
                        </div>

                        <div style="color:var(--muted);"><b>Рекомендации взрослым:</b> ${guide.recommendations}</div>
                    </div>
                ` : ''}
            </div>

            <div style="font-size:13px;">
                <b>Ход беседы, наблюдения и итоги встречи (личные рабочие заметки):</b>
                <textarea rows="5" style="width:100%; margin-top:6px; box-sizing:border-box; padding:10px; border-radius:6px; border:1px solid var(--border); font-family:inherit;"
                          placeholder="Запишите ключевые моменты разговора, реакции ребёнка и договорённости..."
                          oninput="AppCabinet.updateEventNotes('${ev.id}', this.value)">${ev.notes || ''}</textarea>
            </div>
        `;
    },
    toggleEventCompleted(evId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev.completed = !ev.completed;
        AppCore.triggerDataChange();
        this.open();
    },

    searchStudentForEvent(evId, query) {
        const drop = document.getElementById('cab-quick-student-dropdown');
        if (!drop) return;
        const q = (query || '').trim().toLowerCase();
        if (q.length < 2) { drop.style.display = 'none'; return; }

        const matches = [];
        this.getSortedClasses().forEach(cls => {
            (cls.students || []).filter(s => s.status === 'active').forEach(st => {
                if (st.fio.toLowerCase().includes(q)) {
                    matches.push({ clsId: cls.id, clsName: cls.name, stId: st.id, fio: st.fio });
                }
            });
        });

        drop.innerHTML = matches.length
            ? matches.slice(0, 14).map(m => `
                <div onclick="AppCabinet.pickStudentForEvent('${evId}', '${m.clsId}', '${m.stId}')"
                     style="padding:7px 10px; cursor:pointer; border-bottom:1px solid var(--border); font-size:13px; display:flex; justify-content:space-between; align-items:center;">
                    <span><b>${m.fio}</b></span>
                    <span class="badge">${m.clsName}</span>
                </div>`).join('')
            : '<div style="padding:8px; font-size:12.5px; color:var(--muted);">Ученик не найден</div>';
        drop.style.display = 'block';
    },

    pickStudentForEvent(evId, clsId, stId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        const cls = AppCore.getSharedClasses().find(c => c.id === clsId);
        const st = cls ? (cls.students || []).find(s => s.id === stId) : null;
        ev.classId = clsId;
        ev.studentId = stId;
        if (st && ev.kind === 'individual') ev.title = st.fio;
        AppCore.triggerDataChange();
        this.open();
    },

    updateEvent(evId, field, val) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev[field] = val;
        if (field === 'date') this.selectedDate = val;
        AppCore.triggerDataChange();
        this.open();
    },

    updateEventNotes(evId, val) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (ev) {
            ev.notes = val;
            AppCore.triggerDataChange();
        }
    },

    toggleGuide(evId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev.showGuide = !ev.showGuide;
        AppCore.triggerDataChange();
        this.open();
    },

    changeEventClass(evId, classId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev.classId = classId;
        ev.studentId = '';
        if (!classId && ev.kind === 'individual') ev.title = 'Индивидуальная консультация (без класса)';
        AppCore.triggerDataChange();
        this.open();
    },

    changeEventStudent(evId, studentId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev.studentId = studentId;
        const cls = AppCore.getSharedClasses().find(c => c.id === ev.classId);
        const st = cls && (cls.students || []).find(s => s.id === studentId);
        if (st) ev.title = st.fio;
        AppCore.triggerDataChange();
        this.open();
    },

    scheduleFollowUp(evId) {
        const events = this.ensureData();
        const orig = events.find(e => e.id === evId);
        if (!orig) return;

        const nextDate = new Date(orig.date || this.selectedDate);
        nextDate.setDate(nextDate.getDate() + 7);
        const nextIso = nextDate.toISOString().slice(0, 10);

        const copy = {
            ...orig,
            id: 'ev_' + Date.now(),
            date: nextIso,
            completed: false,
            notes: `Повторная встреча (продолжение от ${this.formatDateRu(orig.date)}).\n`
        };
        events.push(copy);
        this.selectedDate = nextIso;
        this.activeEventId = copy.id;
        AppCore.triggerDataChange();
        this.open();
    },

    deleteEvent(evId) {
        if (!confirm("Удалить эту запись из календаря?")) return;
        const prof = AppCore.getCurrentProfile();
        if (!prof) return;
        prof.cabinetEvents = (prof.cabinetEvents || []).filter(e => e.id !== evId);
        this.activeEventId = null;
        AppCore.triggerDataChange();
        this.open();
    },

    jumpToInput(classId, studentId, methodId) {
        if (!classId) return alert("Сначала выберите класс или ученика в карточке консультации!");
        const cls = AppCore.getSharedClasses().find(c => c.id === classId);
        if (!cls) return;

        if (!cls.assignedMethods) cls.assignedMethods = [];
        if (!cls.assignedMethods.includes(methodId)) {
            cls.assignedMethods.push(methodId);
            AppCore.triggerDataChange();
        }

        document.getElementById('modal-my-cabinet').remove();
        AppClasses.openClass(classId);
        AppClasses.switchTab('tab-input');
        AppResultsInput.activeMethodId = methodId;
        if (studentId) AppResultsInput.activeStudentId = studentId;
        AppResultsInput.render();
    },
    renderKrzTab(prof, krzList) {
        const dayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];
        const jsDay = new Date().getDay(); // 1..5 = Пн..Пт
        const todayIdx = jsDay >= 1 && jsDay <= 5 ? jsDay - 1 : -1;

        return `
            <div style="display:flex; flex-direction:column; gap:12px; flex:1; overflow-y:auto;">
                <div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:12px; position:relative;">
                    <div style="font-weight:600; font-size:13.5px; margin-bottom:8px;">➕ Добавить обучающегося в график регулярных занятий (КРЗ):</div>
                    <div style="display:grid; grid-template-columns: 250px 1fr auto; gap:8px; align-items:center;">
                        <div style="position:relative;">
                            <input type="text" id="krz-search-input" placeholder="🔍 Начните вводить ФИО..." oninput="AppCabinet.searchStudentForKrz(this.value)" style="width:100%; font-size:13px; padding:6px 10px;">
                            <input type="hidden" id="krz-selected-stid">
                            <input type="hidden" id="krz-selected-clsid">
                            <div id="krz-search-dropdown" style="display:none; position:absolute; left:0; top:34px; width:320px; max-height:200px; overflow-y:auto; background:var(--card); border:1.5px solid var(--primary); border-radius:6px; z-index:99; box-shadow:0 6px 16px rgba(0,0,0,0.18);"></div>
                        </div>
                        <input type="text" id="krz-note-input" placeholder="Примечание / нозология или цель (напр.: ЗПР, ТНР, РАС, Адаптация...)" style="font-size:13px; padding:6px 10px;">
                        <button class="btn btn-primary" style="padding:6px 14px; font-size:13px;" onclick="AppCabinet.addStudentToKrz()">+ Добавить в график</button>
                    </div>
                    <label style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; margin-top:8px; cursor:pointer; color:var(--text);">
                        <input type="checkbox" id="krz-is-ovz"> Статус ОВЗ / АООП (автоматически проставить пометку «ОВЗ» в карте ученика в классе)
                    </label>
                </div>

                <div style="overflow-x:auto;">
                    <table class="data-table" style="margin-top:0; font-size:13px;">
                        <thead>
                            <tr>
                                <th style="width:36px;">№</th>
                                <th style="width:22%;">Ф.И.О. обучающегося (Класс)</th>
                                ${dayNames.map((d, idx) => `<th style="text-align:center; width:11%; ${idx === todayIdx ? 'background:rgba(37,99,235,0.15); color:var(--primary);' : ''}">${d}${idx === todayIdx ? ' (сегодня)' : ''}</th>`).join('')}
                                <th>Примечание / Нозология</th>
                                <th style="width:95px; text-align:center;">Действия</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${krzList.length ? krzList.map((item, idx) => {
                                const cls = AppCore.getSharedClasses().find(c => c.id === item.classId);
                                const st = cls ? (cls.students || []).find(s => s.id === item.studentId) : null;
                                const fio = st ? st.fio : (item.fio || 'Ученик');
                                const clsName = cls ? cls.name : (item.clsName || '');
                                const days = item.days || ['', '', '', '', ''];
                                return `
                                    <tr style="cursor:default;">
                                        <td>${idx + 1}</td>
                                        <td>
                                            <b>${fio}</b> ${clsName ? `<span class="badge">${clsName}</span>` : ''}
                                            ${item.isOvz ? '<div style="margin-top:2px;"><span class="note-tag" style="background:#e0e7ff; color:#3730a3; font-size:11px;">ОВЗ / АООП</span></div>' : ''}
                                        </td>
                                        ${days.map((timeVal, dIdx) => `
                                            <td style="padding:4px; ${dIdx === todayIdx ? 'background:rgba(37,99,235,0.06);' : ''}">
                                                <input type="text" value="${(timeVal || '').replace(/"/g, '&quot;')}" placeholder="—"
                                                       onchange="AppCabinet.updateKrzDay('${item.id}', ${dIdx}, this.value)"
                                                       style="width:100%; text-align:center; font-size:12px; padding:4px 3px;">
                                            </td>`).join('')}
                                        <td style="padding:4px;">
                                            <input type="text" value="${(item.note || '').replace(/"/g, '&quot;')}"
                                                   onchange="AppCabinet.updateKrzNote('${item.id}', this.value)"
                                                   style="width:100%; font-size:12.5px; padding:4px 6px;">
                                        </td>
                                        <td style="text-align:center; white-space:nowrap;">
                                            <button class="btn btn-outline" style="padding:3px 6px; font-size:11.5px;" onclick="AppCabinet.logKrzDone('${item.id}')" title="Зафиксировать проведённое занятие в журнале на сегодня">✅</button>
                                            <button class="close-btn" style="font-size:13px;" onclick="AppCabinet.removeKrzItem('${item.id}')" title="Убрать из графика">✖</button>
                                        </td>
                                    </tr>`;
                            }).join('') : '<tr><td colspan="9" style="text-align:center; color:var(--muted); padding:20px;">График КРЗ пока пуст. Добавьте учеников через строку поиска выше.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>`;
    },

    searchStudentForKrz(query) {
        const drop = document.getElementById('krz-search-dropdown');
        if (!drop) return;
        const q = (query || '').trim().toLowerCase();
        if (q.length < 2) { drop.style.display = 'none'; return; }

        const matches = [];
        this.getSortedClasses().forEach(cls => {
            (cls.students || []).filter(s => s.status === 'active').forEach(st => {
                if (st.fio.toLowerCase().includes(q)) {
                    matches.push({ clsId: cls.id, clsName: cls.name, stId: st.id, fio: st.fio, note: st.note || '' });
                }
            });
        });

        drop.innerHTML = matches.length
            ? matches.slice(0, 14).map(m => `
                <div onclick="AppCabinet.pickStudentForKrz('${m.clsId}', '${m.stId}', '${m.fio.replace(/'/g, "\\'")} (${m.clsName})', '${m.note.replace(/'/g, "\\'")}')"
                     style="padding:7px 10px; cursor:pointer; border-bottom:1px solid var(--border); font-size:13px; display:flex; justify-content:space-between; align-items:center;">
                    <span><b>${m.fio}</b></span>
                    <span class="badge">${m.clsName}</span>
                </div>`).join('')
            : '<div style="padding:8px; font-size:12.5px; color:var(--muted);">Не найдено</div>';
        drop.style.display = 'block';
    },
    pickStudentForKrz(clsId, stId, label, existingNote) {
        document.getElementById('krz-selected-clsid').value = clsId;
        document.getElementById('krz-selected-stid').value = stId;
        document.getElementById('krz-search-input').value = label;
        document.getElementById('krz-search-dropdown').style.display = 'none';
        if (existingNote) {
            const noteInp = document.getElementById('krz-note-input');
            if (noteInp && !noteInp.value) noteInp.value = existingNote;
            if (/овз|зпр|тнр|рас|нода|аооп/i.test(existingNote)) {
                const ovzChk = document.getElementById('krz-is-ovz');
                if (ovzChk) ovzChk.checked = true;
            }
        }
    },

    addStudentToKrz() {
        const prof = AppCore.getCurrentProfile();
        if (!prof) return;
        const clsId = document.getElementById('krz-selected-clsid')?.value;
        const stId = document.getElementById('krz-selected-stid')?.value;
        if (!clsId || !stId) return alert("Выберите ученика из выпадающего списка при поиске по ФИО!");

        const note = (document.getElementById('krz-note-input')?.value || '').trim();
        const isOvz = Boolean(document.getElementById('krz-is-ovz')?.checked);

        const cls = AppCore.getSharedClasses().find(c => c.id === clsId);
        const st = cls ? (cls.students || []).find(s => s.id === stId) : null;
        if (!cls || !st) return;

        if (isOvz) {
            const ovzLabel = note ? `ОВЗ (${note})` : 'ОВЗ';
            if (!st.note) st.note = ovzLabel;
            else if (!/овз/i.test(st.note)) st.note = `${st.note}, ${ovzLabel}`;
        }

        if (!Array.isArray(prof.krzSchedule)) prof.krzSchedule = [];
        if (prof.krzSchedule.some(k => k.studentId === stId)) {
            return alert("Этот ученик уже есть в графике КРЗ.");
        }

        prof.krzSchedule.push({
            id: 'krz_' + Date.now(),
            classId: clsId,
            clsName: cls.name,
            studentId: stId,
            fio: st.fio,
            days: ['', '', '', '', ''],
            note: note,
            isOvz: isOvz
        });

        AppCore.triggerDataChange();
        this.open();
    },

    updateKrzDay(krzId, dayIdx, val) {
        const prof = AppCore.getCurrentProfile();
        const item = (prof?.krzSchedule || []).find(k => k.id === krzId);
        if (!item) return;
        if (!Array.isArray(item.days)) item.days = ['', '', '', '', ''];
        item.days[dayIdx] = val.trim();
        AppCore.triggerDataChange();
    },

    updateKrzNote(krzId, val) {
        const prof = AppCore.getCurrentProfile();
        const item = (prof?.krzSchedule || []).find(k => k.id === krzId);
        if (!item) return;
        item.note = val.trim();
        AppCore.triggerDataChange();
    },

    logKrzDone(krzId, targetDate) {
        const prof = AppCore.getCurrentProfile();
        const item = (prof?.krzSchedule || []).find(k => k.id === krzId);
        if (!item) return;
        const events = this.ensureData();
        const todayIso = targetDate || new Date().toISOString().slice(0, 10);
        const dObj = new Date(todayIso + 'T12:00:00');
        const jsDay = dObj.getDay();
        const timeStr = (jsDay >= 1 && jsDay <= 5 && item.days?.[jsDay - 1]) ? item.days[jsDay - 1].split('-').at(0).trim() : '12:00';

        events.push({
            id: 'ev_' + Date.now(),
            kind: 'individual',
            date: todayIso,
            time: timeStr || '12:00',
            classId: item.classId,
            studentId: item.studentId,
            initiator: 'Коррекционно-развивающее занятие (КРЗ)',
            reasonId: 'free_consult',
            title: `${item.fio} (КРЗ)`,
            notes: `Проведено плановое коррекционно-развивающее занятие (${item.note || 'по графику'}).`,
            completed: true,
            showGuide: false
        });
        AppCore.triggerDataChange();
        this.open();
        alert(`Занятие с учеником ${item.fio} зафиксировано как проведённое на ${this.formatDateRu(todayIso)}!`);
    },

        events.push({
            id: 'ev_' + Date.now(),
            kind: 'individual',
            date: todayIso,
            time: timeStr || '12:00',
            classId: item.classId,
            studentId: item.studentId,
            initiator: 'Коррекционно-развивающее занятие (КРЗ)',
            reasonId: 'free_consult',
            title: `${item.fio} (КРЗ)`,
            notes: `Проведено плановое коррекционно-развивающее занятие (${item.note || 'по графику'}).`,
            completed: true,
            showGuide: false
        });
        AppCore.triggerDataChange();
        alert(`Занятие с учеником ${item.fio} зафиксировано как проведённое на ${this.formatDateRu(todayIso)}!`);
    },

    removeKrzItem(krzId) {
        if (!confirm("Убрать ученика из графика КРЗ?")) return;
        const prof = AppCore.getCurrentProfile();
        if (!prof) return;
        prof.krzSchedule = (prof.krzSchedule || []).filter(k => k.id !== krzId);
        AppCore.triggerDataChange();
        this.open();
    },
    printKrzScheduleA4() {
        const prof = AppCore.getCurrentProfile();
        const krzList = prof?.krzSchedule || [];
        if (typeof AppPrintPreview === 'undefined') return;
        const profName = prof?.name || 'Педагог-психолог';

        const rowsHtml = krzList.map((item, idx) => {
            const cls = AppCore.getSharedClasses().find(c => c.id === item.classId);
            const st = cls ? (cls.students || []).find(s => s.id === item.studentId) : null;
            const fio = st ? st.fio : (item.fio || '');
            const clsName = cls ? cls.name : (item.clsName || '');
            const days = item.days || ['', '', '', '', ''];
            return `
                <tr>
                    <td align="center">${idx + 1}</td>
                    <td><b>${fio}</b>${clsName ? ` (${clsName})` : ''}</td>
                    <td align="center">${days.at(0) || ''}</td>
                    <td align="center">${days.at(1) || ''}</td>
                    <td align="center">${days.at(2) || ''}</td>
                    <td align="center">${days.at(3) || ''}</td>
                    <td align="center">${days.at(4) || ''}</td>
                    <td>${item.note || (item.isOvz ? 'ОВЗ / АООП' : '')}</td>
                </tr>`;
        }).join('');

        const html = `
            <h2 style="text-align:center; margin:0 0 6px 0;">График коррекционно-развивающих занятий обучающихся</h2>
            <p style="text-align:center; margin:0 0 10px 0; font-size:11pt;">Педагог-психолог: <b>${profName}</b> | Дата утверждения: ${new Date().toLocaleDateString('ru-RU')} г.</p>
            <table>
                <thead>
                    <tr>
                        <th style="width:36px; text-align:center;">№</th>
                        <th style="width:26%;">Ф.И.О. (Класс)</th>
                        <th style="width:10%; text-align:center;">Пон.</th>
                        <th style="width:10%; text-align:center;">Вт.</th>
                        <th style="width:10%; text-align:center;">Ср.</th>
                        <th style="width:10%; text-align:center;">Чт.</th>
                        <th style="width:10%; text-align:center;">Пт.</th>
                        <th>Примечание</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml || '<tr><td colspan="8" align="center">Список пуст</td></tr>'}</tbody>
            </table>
            <p style="margin-top:18px; font-size:11pt;">Педагог-психолог: _____________________ / ${profName} /</p>
        `;

        AppPrintPreview.open({
            title: 'График коррекционно-развивающих занятий (А4)',
            fileName: 'График_КРЗ',
            html: html,
            orientation: 'landscape'
        });
    },

    openJournalReport() {
        const events = this.ensureData().slice().sort((a, b) => a.date.localeCompare(b.date));
        const classes = this.getSortedClasses();

        const rows = events.map((ev, idx) => {
            const cls = classes.find(c => c.id === ev.classId);
            const guide = CONSULTATION_GUIDE_DB.find(g => g.id === ev.reasonId);
            return `
                <tr>
                    <td style="border:1px solid #000; padding:4px; text-align:center;">${idx + 1}</td>
                    <td style="border:1px solid #000; padding:4px;">${this.formatDateRu(ev.date)}</td>
                    <td style="border:1px solid #000; padding:4px;">${ev.kind === 'individual' ? 'Индивидуальная' : 'Групповая / План'}</td>
                    <td style="border:1px solid #000; padding:4px;">${cls ? cls.name : '—'}</td>
                    <td style="border:1px solid #000; padding:4px;">${ev.title || '—'}</td>
                    <td style="border:1px solid #000; padding:4px;">${ev.kind === 'individual' ? (ev.initiator || '—') : 'План работы'}</td>
                    <td style="border:1px solid #000; padding:4px;">${guide ? guide.title : '—'}</td>
                    <td style="border:1px solid #000; padding:4px; text-align:center;">${ev.completed ? 'Проведена' : 'Запланирована'}</td>
                </tr>`;
        }).join('');

        const tableHtml = `
            <h3 style="text-align:center;">Журнал учёта консультаций и мероприятий педагога-психолога</h3>
            <table style="width:100%; border-collapse:collapse; font-family:'Times New Roman', serif; font-size:12pt;">
                <thead>
                    <tr style="background:#f1f5f9;">
                        <th style="border:1px solid #000; padding:5px;">№</th>
                        <th style="border:1px solid #000; padding:5px;">Дата</th>
                        <th style="border:1px solid #000; padding:5px;">Форма</th>
                        <th style="border:1px solid #000; padding:5px;">Класс</th>
                        <th style="border:1px solid #000; padding:5px;">ФИО / Тема</th>
                        <th style="border:1px solid #000; padding:5px;">Инициатор обращения</th>
                        <th style="border:1px solid #000; padding:5px;">Причина / запрос</th>
                        <th style="border:1px solid #000; padding:5px;">Статус</th>
                    </tr>
                </thead>
                <tbody>${rows || '<tr><td colspan="8" style="border:1px solid #000; padding:8px; text-align:center;">Записей пока нет</td></tr>'}</tbody>
            </table>`;

        const htmlExcel = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://w3.org"><head><meta charset="utf-8"></head><body>${tableHtml}</body></html>`;
        const blob = new Blob(['\ufeff', htmlExcel], { type: 'application/vnd.ms-excel;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Журнал_консультаций_${new Date().toISOString().slice(0, 10)}.xls`;
        a.click();
        URL.revokeObjectURL(url);
    }
};
