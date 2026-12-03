const AppPrintPreview = {
    currentTitle: 'Документ',
    currentFileName: 'Документ_Социограф',
    marginMode: 'standard', // 'standard' (15mm) | 'narrow' (8mm)
    orientation: 'portrait', // 'portrait' | 'landscape'
    onSaveCallback: null,

    open({ title = 'Предпросмотр и редактирование документа', fileName = 'Документ', html = '', orientation = 'portrait', onSave = null }) {
        this.currentTitle = title;
        this.currentFileName = fileName;
        this.orientation = orientation;
        this.onSaveCallback = typeof onSave === 'function' ? onSave : null;

        document.querySelectorAll('#modal-print-preview').forEach(el => el.remove());

        const modal = document.createElement('div');
        modal.id = 'modal-print-preview';
        modal.className = 'modal open';
        modal.style.zIndex = '9999';

        modal.innerHTML = `
            <div class="modal-content" style="width:1080px; max-width:98vw; height:95vh; display:flex; flex-direction:column; padding:12px; background:#e2e8f0;">
                <div style="background:var(--card); padding:10px 14px; border-radius:8px; border:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        <b style="font-size:15px;">📝 ${title}</b>
                        <span class="badge" style="background:#dcfce7; color:#166534;">Кликните на текст, чтобы исправить дату или формулировку</span>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${this.onSaveCallback ? `<button class="btn btn-outline" onclick="AppPrintPreview.triggerSave()" title="Запомнить отредактированный текст для этого класса">💾 Запомнить правку</button>` : ''}
                        <button class="btn btn-outline" onclick="AppPrintPreview.copyToClipboard()">📋 Копировать всё</button>
                        <button class="btn btn-success" onclick="AppPrintPreview.downloadWord()">📄 Скачать Word (.doc)</button>
                        <button class="btn btn-primary" onclick="AppPrintPreview.printA4()">🖨️ Печать А4</button>
                        <button class="close-btn" onclick="AppPrintPreview.close()" style="margin-left:6px;">✖</button>
                    </div>
                </div>

                <div style="background:var(--card); padding:7px 12px; border-radius:8px; border:1px solid var(--border); display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px; font-size:12.5px;">
                    <b>Форматирование:</b>
                    <button class="btn btn-outline" style="padding:3px 9px; font-weight:bold;" onclick="document.execCommand('bold')">Ж</button>
                    <button class="btn btn-outline" style="padding:3px 9px; font-style:italic;" onclick="document.execCommand('italic')">К</button>
                    <button class="btn btn-outline" style="padding:3px 9px; text-decoration:underline;" onclick="document.execCommand('underline')">Ч</button>
                    <span style="color:var(--border);">|</span>
                    <button class="btn btn-outline" style="padding:3px 8px;" onclick="document.execCommand('justifyLeft')">По левому</button>
                    <button class="btn btn-outline" style="padding:3px 8px;" onclick="document.execCommand('justifyCenter')">По центру</button>
                    <button class="btn btn-outline" style="padding:3px 8px;" onclick="document.execCommand('justifyFull')">По ширине</button>
                    <span style="color:var(--border);">|</span>
                    <label><b>Поля А4:</b>
                        <select onchange="AppPrintPreview.setMargins(this.value)" style="padding:3px 6px; font-size:12.5px;">
                            <option value="standard" ${this.marginMode === 'standard' ? 'selected' : ''}>Стандартные (15 мм)</option>
                            <option value="narrow" ${this.marginMode === 'narrow' ? 'selected' : ''}>Узкие (8 мм)</option>
                        </select>
                    </label>
                    <label><b>Ориентация:</b>
                        <select onchange="AppPrintPreview.setOrientation(this.value)" style="padding:3px 6px; font-size:12.5px;">
                            <option value="portrait" ${this.orientation === 'portrait' ? 'selected' : ''}>Книжная А4</option>
                            <option value="landscape" ${this.orientation === 'landscape' ? 'selected' : ''}>Альбомная А4</option>
                        </select>
                    </label>
                </div>

                <div style="flex:1; overflow-y:auto; display:flex; justify-content:center; padding:8px;">
                    <div id="preview-a4-sheet" contenteditable="true" spellcheck="true"
                         style="background:#ffffff; color:#000000; width:${this.orientation === 'landscape' ? '297mm' : '210mm'}; min-height:${this.orientation === 'landscape' ? '210mm' : '297mm'}; padding:${this.marginMode === 'narrow' ? '8mm' : '15mm'}; box-shadow:0 4px 18px rgba(0,0,0,0.18); font-family:'Times New Roman', Times, serif; font-size:12.5pt; line-height:1.4; outline:none; box-sizing:border-box;">
                        ${html}
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        const sheet = document.getElementById('preview-a4-sheet');
        if (sheet) {
            sheet.querySelectorAll('.no-print').forEach(el => el.remove());
            this.normalizeTables(sheet);
        }
    },
    normalizeTables(rootEl) {
        rootEl.querySelectorAll('table').forEach(tbl => {
            tbl.style.width = '100%';
            tbl.style.borderCollapse = 'collapse';
            tbl.style.tableLayout = 'fixed';
            tbl.style.wordWrap = 'break-word';
            tbl.style.margin = '8pt 0';
        });
        rootEl.querySelectorAll('th, td').forEach(cell => {
            cell.style.border = '1px solid #000000';
            cell.style.padding = '4pt 6pt';
            cell.style.verticalAlign = 'middle';
            if (cell.tagName === 'TH') {
                cell.style.backgroundColor = '#f1f5f9';
                cell.style.fontWeight = 'bold';
            }
        });
    },

    setMargins(mode) {
        this.marginMode = mode;
        const sheet = document.getElementById('preview-a4-sheet');
        if (sheet) sheet.style.padding = mode === 'narrow' ? '8mm' : '15mm';
    },

    setOrientation(orient) {
        this.orientation = orient;
        const sheet = document.getElementById('preview-a4-sheet');
        if (sheet) {
            sheet.style.width = orient === 'landscape' ? '297mm' : '210mm';
            sheet.style.minHeight = orient === 'landscape' ? '210mm' : '297mm';
        }
    },

    close() {
        document.querySelectorAll('#modal-print-preview').forEach(el => el.remove());
    },

    triggerSave() {
        const sheet = document.getElementById('preview-a4-sheet');
        if (sheet && this.onSaveCallback) {
            this.onSaveCallback(sheet.innerHTML);
            alert('Отредактированный текст документа сохранён!');
        }
    },

    getCleanHtmlDocument() {
        const sheet = document.getElementById('preview-a4-sheet');
        const content = sheet ? sheet.innerHTML : '';
        const marginMm = this.marginMode === 'narrow' ? '8mm' : '15mm';
        const pageOrient = this.orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';

        return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://w3.org">
<head>
<meta charset="utf-8">
<title>${this.currentTitle}</title>
<style>
    @page { size: ${pageOrient}; margin: ${marginMm}; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 12.5pt; line-height: 1.4; color: #000000; margin: 0; }
    h2 { font-size: 14pt; text-align: center; margin-top: 0; }
    h3, h4 { font-size: 12.5pt; margin-top: 10pt; margin-bottom: 5pt; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; word-wrap: break-word; margin: 8pt 0; }
    th, td { border: 1px solid #000000; padding: 4pt 6pt; vertical-align: middle; }
    th { background-color: #f1f5f9; font-weight: bold; }
    svg { max-width: 100%; height: auto; }
</style>
</head>
<body>${content}</body>
</html>`;
    },

    printA4() {
        const fullHtml = this.getCleanHtmlDocument();
        const win = window.open('', '_blank');
        if (!win) return alert('Разрешите всплывающие окна в браузере для печати.');
        win.document.write(fullHtml);
        win.document.close();
        setTimeout(() => { win.focus(); win.print(); }, 300);
    },

    downloadWord() {
        const fullHtml = this.getCleanHtmlDocument();
        const blob = new Blob(['\ufeff', fullHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.currentFileName}_${new Date().toISOString().slice(0, 10)}.doc`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
    },

    async copyToClipboard() {
        const sheet = document.getElementById('preview-a4-sheet');
        if (!sheet) return;
        try {
            const blobHtml = new Blob([sheet.innerHTML], { type: 'text/html' });
            const blobText = new Blob([sheet.innerText], { type: 'text/plain' });
            await navigator.clipboard.write([new ClipboardItem({ 'text/html': blobHtml, 'text/plain': blobText })]);
            alert('Текст и таблицы скопированы! Можно вставлять в Word, ONLYOFFICE или письмо (Ctrl + V).');
        } catch (e) {
            const range = document.createRange();
            range.selectNodeContents(sheet);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            document.execCommand('copy');
            sel.removeAllRanges();
            alert('Содержимое документа скопировано в буфер обмена!');
        }
    }
};
