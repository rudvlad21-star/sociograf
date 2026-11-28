const AppCabinet = {
    currentYear: new Date().getFullYear(),
    currentMonth: new Date().getMonth(),
    selectedDate: new Date().toISOString().slice(0, 10),
    activeEventId: null,

    ensureData() {
        const prof = AppCore.getCurrentProfile();
        if (!prof) return [];
        if (!prof.cabinetEvents) prof.cabinetEvents = [];
        return prof.cabinetEvents;
    },

    // Открытие или закрытие экрана «Мой кабинет» поверх рабочего стола
    open() {
        const events = this.ensureData();
        let modal = document.getElementById('modal-my-cabinet');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modal-my-cabinet';
            modal.className = 'modal open';
            document.body.appendChild(modal);
        }

        const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
        const dayEvents = events.filter(e => e.date === this.selectedDate);

        modal.innerHTML = `
            <div class="modal-content" style="width:1240px; max-width:98vw; height:94vh; display:flex; flex-direction:column; padding:14px;">
                <div class="modal-header" style="margin-bottom:10px;">
                    <h3>📅 Мой кабинет — План, консультации и план-конспекты</h3>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn btn-outline" onclick="AppCabinet.openJournalReport()">📒 Журнал консультаций (ГОСТ / Excel)</button>
                        <button class="close-btn" onclick="document.getElementById('modal-my-cabinet').remove()" style="margin-left:8px;">✖</button>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns: 350px 1fr; gap:16px; flex:1; overflow:hidden;">
                    <!-- Левая колонка: Календарь месяца и события выбранного дня -->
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

                        <div style="border-top:1px solid var(--border); padding-top:8px;">
                            <b style="font-size:13px;">Записи на ${this.formatDateRu(this.selectedDate)} (${dayEvents.length}):</b>
                            <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
                                ${dayEvents.length === 0 ? '<span style="font-size:12px; color:var(--muted);">На этот день записей пока нет.</span>' : ''}
                                ${dayEvents.map(ev => {
                                    const isSel = ev.id === this.activeEventId;
                                    const badge = ev.kind === 'individual' ? '👤 Инд.' : '👥 Групп.';
                                    return `
                                        <div onclick="AppCabinet.selectEvent('${ev.id}')" style="padding:8px 10px; border-radius:6px; cursor:pointer; border:1.5px solid ${isSel ? 'var(--primary)' : 'var(--border)'}; background:${isSel ? '#eff6ff' : 'var(--card)'}; font-size:13px;">
                                            <div style="display:flex; justify-content:space-between;">
                                                <span class="note-tag">${badge}</span>
                                                <span style="font-size:11px; color:var(--muted);">${ev.time || ''}</span>
                                            </div>
                                            <div style="font-weight:600; margin-top:4px;">${ev.title || 'Новая встреча'}</div>
                                        </div>`;
                                }).join('')}
                            </div>
                        </div>
                    </div>

                    <!-- Правая колонка: Рабочая карточка встречи и генератор план-конспекта -->
                    <div id="cabinet-event-workspace" style="background:var(--card); border:1px solid var(--border); border-radius:8px; padding:16px; overflow-y:auto;">
                        ${this.renderEventWorkspace(events)}
                    </div>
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

        for (let i = 0; i < startOffset; i++) {
            html += `<div></div>`;
        }

        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${this.currentYear}-${String(this.currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const dayEvs = events.filter(e => e.date === dateStr);
            const isSel = dateStr === this.selectedDate;
            const hasInd = dayEvs.some(e => e.kind === 'individual');
            const hasGrp = dayEvs.some(e => e.kind === 'group');

            html += `
                <div onclick="AppCabinet.selectDate('${dateStr}')" style="padding:5px 2px; border-radius:6px; cursor:pointer; border:1px solid ${isSel ? 'var(--primary)' : 'var(--border)'}; background:${isSel ? 'var(--primary)' : 'var(--card)'}; color:${isSel ? '#fff' : 'var(--text)'}; font-weight:${dayEvs.length ? '700' : '400'};">
                    <div>${d}</div>
                    <div style="display:flex; justify-content:center; gap:2px; height:5px; margin-top:2px;">
                        ${hasInd ? `<span style="width:5px; height:5px; border-radius:50%; background:${isSel ? '#fff' : 'var(--primary)'};"></span>` : ''}
                        ${hasGrp ? `<span style="width:5px; height:5px; border-radius:50%; background:${isSel ? '#fde047' : 'var(--success)'};"></span>` : ''}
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
        this.activeEventId = dayEvs.length ? dayEvs[0].id : null;
        this.open();
    },

    selectEvent(evId) {
        this.activeEventId = evId;
        this.open();
    },

    createNewEvent(kind) {
        const events = this.ensureData();
        const prof = AppCore.getCurrentProfile();
        const firstClass = prof && AppCore.getSharedClasses() && AppCore.getSharedClasses()[0];
        const firstStudent = firstClass && firstClass.students && firstClass.students.find(s => s.status === 'active');

        const newEv = {
            id: 'ev_' + Date.now(),
            kind: kind, // 'individual' | 'group'
            date: this.selectedDate,
            time: '10:00',
            classId: firstClass ? firstClass.id : '',
            studentId: kind === 'individual' && firstStudent ? firstStudent.id : '',
            initiator: 'Самостоятельное обращение (обучающийся)',
            reasonId: 'free_consult',
            title: kind === 'individual' ? (firstStudent ? firstStudent.fio : 'Индивидуальная консультация') : 'Групповое занятие / план',
            notes: '',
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
        return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : isoDate;
    },
    renderEventWorkspace(events) {
        const ev = events.find(e => e.id === this.activeEventId);
        if (!ev) {
            return `
                <div style="text-align:center; padding:60px 20px; color:var(--muted);">
                    <h4>Выберите запись слева или создайте новую встречу на ${this.formatDateRu(this.selectedDate)}</h4>
                    <p>Здесь вы сможете выбрать причину обращения, получить готовый план-конспект беседы, распечатать бумажные бланки методик для ребёнка и записать ход встречи.</p>
                </div>`;
        }

        const prof = AppCore.getCurrentProfile();
        const classes = (prof && AppCore.getSharedClasses()) || [];
        const selectedClass = classes.find(c => c.id === ev.classId) || classes;
        const students = selectedClass ? (selectedClass.students || []).filter(s => s.status === 'active') : [];
        const guide = CONSULTATION_GUIDE_DB.find(g => g.id === ev.reasonId) || CONSULTATION_GUIDE_DB.at(0);
        const lib = AppMethods.getLibrary();

        const initiators = [
            'Самостоятельное обращение (обучающийся)',
            'Родитель (законный представитель)',
            'Классный руководитель / учитель',
            'Администрация школы',
            'Иное'
        ];

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border); padding-bottom:10px; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
                <div>
                    <span class="badge" style="background:${ev.kind === 'individual' ? 'var(--primary)' : 'var(--success)'};">
                        ${ev.kind === 'individual' ? 'Индивидуальная консультация' : 'Групповая работа / План'}
                    </span>
                    <b style="margin-left:8px; font-size:16px;">${this.formatDateRu(ev.date)}</b>
                </div>
                <div style="display:flex; gap:8px;">
                    <button class="btn btn-outline" style="font-size:12px;" onclick="AppCabinet.scheduleFollowUp('${ev.id}')">📅 Назначить следующую встречу</button>
                    <button class="btn btn-outline" style="font-size:12px; color:var(--danger);" onclick="AppCabinet.deleteEvent('${ev.id}')">Удалить</button>
                </div>
            </div>

            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:10px; margin-bottom:12px; font-size:13px;">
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
                            <option value="">— Выберите ученика —</option>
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
                        <input type="text" value="${ev.title}" style="width:100%; margin-top:4px; box-sizing:border-box;" onchange="AppCabinet.updateEvent('${ev.id}', 'title', this.value)">
                    </label>
                `}
            </div>

            <!-- Выбор причины обращения и кнопка генерации план-конспекта -->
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
                        <div style="background:#fffbeb; border:1px solid #fcd34d; padding:10px; border-radius:6px; margin-bottom:10px;">
                            <b>⚠️ На что обратить внимание при наблюдении:</b>
                            <ul style="margin:4px 0 0 0; padding-left:20px;">${guide.attention.map(a => `<li>${a}</li>`).join('')}</ul>
                        </div>

                        <div style="margin-bottom:10px;">
                            <b>📋 Рекомендуемый план-конспект беседы:</b>
                            <ul style="margin:4px 0 0 0; padding-left:20px;">${guide.plan.map(p => `<li>${p}</li>`).join('')}</ul>
                        </div>

                        <div style="background:#eff6ff; border:1px solid #bfdbfe; padding:10px; border-radius:6px; margin-bottom:10px;">
                            <b>🖨️ Рекомендуемые методики (строго: сначала печать бланка для заполнения рукой ребёнка!):</b>
                            <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
                                ${guide.methods.map(mId => {
                                    const m = lib.find(item => item.id === mId);
                                    if (!m) return '';
                                    return `
                                        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; background:#fff; padding:6px 10px; border-radius:6px; border:1px solid #cbd5e1;">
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

            <!-- Поле записи хода беседы -->
            <div style="font-size:13px;">
                <b>Ход беседы, наблюдения и итоги встречи (личные рабочие заметки):</b>
                <textarea rows="5" style="width:100%; margin-top:6px; box-sizing:border-box; padding:10px; border-radius:6px; border:1px solid var(--border); font-family:inherit;"
                          placeholder="Запишите ключевые моменты разговора, реакции ребёнка и договорённости..."
                          oninput="AppCabinet.updateEventNotes('${ev.id}', this.value)">${ev.notes || ''}</textarea>
            </div>
        `;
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

    changeEventClass(evId, classId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev.classId = classId;
        ev.studentId = '';
        AppCore.triggerDataChange();
        this.open();
    },

    changeEventStudent(evId, studentId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev.studentId = studentId;
        const prof = AppCore.getCurrentProfile();
        const cls = prof && AppCore.getSharedClasses() && AppCore.getSharedClasses().find(c => c.id === ev.classId);
        const st = cls && cls.students && cls.students.find(s => s.id === studentId);
        if (st && ev.kind === 'individual') ev.title = st.fio;
        AppCore.triggerDataChange();
        this.open();
    },

    toggleGuide(evId) {
        const ev = this.ensureData().find(e => e.id === evId);
        if (!ev) return;
        ev.showGuide = !ev.showGuide;
        this.open();
    },

    deleteEvent(evId) {
        if (!confirm("Удалить эту запись из календаря?")) return;
        const prof = AppCore.getCurrentProfile();
        prof.cabinetEvents = (prof.cabinetEvents || []).filter(e => e.id !== evId);
        this.activeEventId = null;
        AppCore.triggerDataChange();
        this.open();
    },

    // Назначить следующую встречу с автоматическим переносом темы и ученика
    scheduleFollowUp(evId) {
        const events = this.ensureData();
        const oldEv = events.find(e => e.id === evId);
        if (!oldEv) return;

        const nextDate = prompt("Введите дату следующей встречи (ГГГГ-ММ-ДД):", this.selectedDate);
        if (!nextDate || !/^\d{4}-\d{2}-\d{2}$/.test(nextDate.trim())) {
            alert("Введите дату в формате ГГГГ-ММ-ДД (например, 2026-12-04).");
            return;
        }

        const followUp = {
            id: 'ev_' + Date.now(),
            kind: oldEv.kind,
            date: nextDate.trim(),
            time: oldEv.time || '10:00',
            classId: oldEv.classId,
            studentId: oldEv.studentId,
            initiator: oldEv.initiator,
            reasonId: oldEv.reasonId,
            title: oldEv.title + ' (повторная)',
            notes: `Продолжение работы от ${this.formatDateRu(oldEv.date)}. `,
            showGuide: false
        };

        events.push(followUp);
        this.selectedDate = followUp.date;
        this.activeEventId = followUp.id;
        AppCore.triggerDataChange();
        this.open();
    },

    // Переход ко вводу заполненного ребёнком бумажного бланка с авто-привязкой методики к классу
    jumpToInput(classId, studentId, methodId) {
        if (!classId) return alert("Сначала выберите класс в карточке консультации!");
        const prof = AppCore.getCurrentProfile();
        const cls = prof && AppCore.getSharedClasses() && AppCore.getSharedClasses().find(c => c.id === classId);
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

    // Автоматический Журнал учёта консультаций для отчётности (просмотр и выгрузка в Excel)
    openJournalReport() {
        const events = this.ensureData().slice().sort((a, b) => a.date.localeCompare(b.date));
        const prof = AppCore.getCurrentProfile();
        const classes = (prof && AppCore.getSharedClasses()) || [];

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
                    </tr>
                </thead>
                <tbody>${rows || '<tr><td colspan="7" style="border:1px solid #000; padding:8px; text-align:center;">Записей пока нет</td></tr>'}</tbody>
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


