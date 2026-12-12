const AppPrintPreview = {
    currentTitle: 'Документ',
    currentFileName: 'Документ_Социограф',
    marginMode: 'standard',
    orientation: 'portrait',
    fontSizePt: 12,
    onSaveCallback: null,
    docOptions: {
        showDate: false,
        customDate: new Date().toISOString().slice(0, 10),
        showRecs: false,
        showSign: false
    },

    open({ title = 'Предпросмотр и редактирование документа', fileName = 'Документ', html = '', orientation = 'portrait', onSave = null, options = {} }) {
        this.currentTitle = title;
        this.currentFileName = fileName;
        this.orientation = orientation;
        this.onSaveCallback = typeof onSave === 'function' ? onSave : null;
        this.docOptions = {
            showDate: Boolean(options.showDate),
            customDate: options.customDate || new Date().toISOString().slice(0, 10),
            showRecs: Boolean(options.showRecs),
            showSign: Boolean(options.showSign)
        };

        document.querySelectorAll('#modal-print-preview').forEach(el => el.remove());

        const modal = document.createElement('div');
        modal.id = 'modal-print-preview';
        modal.className = 'modal open';
        modal.style.zIndex = '9999';

        modal.innerHTML = `
            <div class="modal-content" style="width:1160px; max-width:98vw; height:95vh; display:flex; flex-direction:column; padding:12px; background:#cbd5e1;">
                <div style="background:var(--card); padding:9px 14px; border-radius:8px; border:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        <span style="font-size:15px;">📝 ${title}</span>
                        <span class="badge" style="background:#dcfce7; color:#166534;">Кликните по листу для правки • Enter — новая строка</span>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${this.onSaveCallback ? `<button class="btn btn-outline" onclick="AppPrintPreview.triggerSave()">💾 Запомнить правку</button>` : ''}
                        <button class="btn btn-outline" onclick="AppPrintPreview.copyToClipboard()">📋 Копировать</button>
                        <button class="btn btn-success" onclick="AppPrintPreview.downloadWord()">📄 Скачать Word (А4)</button>
                        <button class="btn btn-primary" onclick="AppPrintPreview.printA4()">🖨️ Печать А4</button>
                        <button class="close-btn" onclick="AppPrintPreview.close()" style="margin-left:6px;">✖</button>
                    </div>
                </div>

                <div style="background:var(--card); padding:7px 12px; border-radius:8px; border:1px solid var(--border); display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px; font-size:12.5px;">
                    <button class="btn btn-outline" style="padding:3px 9px; font-weight:bold;" onclick="document.execCommand('bold')" title="Жирный">Ж</button>
                    <button class="btn btn-outline" style="padding:3px 9px; font-style:italic;" onclick="document.execCommand('italic')" title="Курсив">К</button>
                    <button class="btn btn-outline" style="padding:3px 9px; text-decoration:underline;" onclick="document.execCommand('underline')" title="Подчёркнутый">Ч</button>
                    <button class="btn btn-outline" style="padding:3px 8px;" onclick="AppPrintPreview.clearBoldSelection()" title="Убрать жирность с выделенного">Обычный (без Ж)</button>
                    <span style="color:var(--border);">|</span>
                    <button class="btn btn-outline" style="padding:3px 7px;" onclick="document.execCommand('justifyLeft')">Лево</button>
                    <button class="btn btn-outline" style="padding:3px 7px;" onclick="document.execCommand('justifyCenter')">Центр</button>
                    <button class="btn btn-outline" style="padding:3px 7px;" onclick="document.execCommand('justifyFull')">Ширина</button>
                    <span style="color:var(--border);">|</span>
                    <label>Шрифт:
                        <select onchange="AppPrintPreview.setFontSize(Number(this.value))" style="padding:3px 5px; font-size:12.5px;">
                            ${[10, 11, 12, 12.5, 13, 14].map(sz => `<option value="${sz}" ${this.fontSizePt === sz ? 'selected' : ''}>${sz} pt</option>`).join('')}
                        </select>
                    </label>
                    <label>Поля:
                        <select onchange="AppPrintPreview.setMargins(this.value)" style="padding:3px 5px; font-size:12.5px;">
                            <option value="standard" ${this.marginMode === 'standard' ? 'selected' : ''}>15 мм</option>
                            <option value="narrow" ${this.marginMode === 'narrow' ? 'selected' : ''}>8 мм</option>
                        </select>
                    </label>
                    <label>Лист:
                        <select onchange="AppPrintPreview.setOrientation(this.value)" style="padding:3px 5px; font-size:12.5px;">
                            <option value="portrait" ${this.orientation === 'portrait' ? 'selected' : ''}>Книжная А4</option>
                            <option value="landscape" ${this.orientation === 'landscape' ? 'selected' : ''}>Альбомная А4</option>
                        </select>
                    </label>
                    <button class="btn btn-outline" style="padding:3px 8px;" onclick="AppPrintPreview.repaginateFromDom()" title="Перераспределить текст по листам А4">📐 Пересчитать листы</button>
                </div>

                <div style="background:var(--card); padding:6px 12px; border-radius:8px; border:1px solid var(--border); display:flex; align-items:center; gap:14px; flex-wrap:wrap; margin-bottom:10px; font-size:12.5px;">
                    <span>Параметры документа:</span>
                    <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                        <input type="checkbox" id="pp-opt-date" ${this.docOptions.showDate ? 'checked' : ''} onchange="AppPrintPreview.toggleDocPart('showDate', this.checked)"> Указывать дату:
                        <input type="date" id="pp-opt-dateval" value="${this.docOptions.customDate}" onchange="AppPrintPreview.updateDocDate(this.value)" style="padding:2px 6px; font-size:12px;">
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                        <input type="checkbox" id="pp-opt-recs" ${this.docOptions.showRecs ? 'checked' : ''} onchange="AppPrintPreview.toggleDocPart('showRecs', this.checked)"> Рекомендации
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                        <input type="checkbox" id="pp-opt-sign" ${this.docOptions.showSign ? 'checked' : ''} onchange="AppPrintPreview.toggleDocPart('showSign', this.checked)"> Подпись психолога
                    </label>
                </div>

                <div id="preview-pages-stage" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; align-items:center; gap:18px; padding:10px;"></div>
            </div>
        `;

        document.body.appendChild(modal);
        this.renderPagesFromHtml(html);
    },

    stripBold(rootEl) {
        rootEl.querySelectorAll('b, strong').forEach(el => {
            const span = document.createElement('span');
            span.innerHTML = el.innerHTML;
            el.replaceWith(span);
        });
        rootEl.querySelectorAll('*').forEach(el => {
            if (el.style && (el.style.fontWeight === 'bold' || Number(el.style.fontWeight) >= 600)) {
                el.style.fontWeight = 'normal';
            }
        });
    },

    clearBoldSelection() {
        document.execCommand('removeFormat');
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            const container = sel.getRangeAt(0).commonAncestorContainer;
            const el = container.nodeType === 1 ? container : container.parentElement;
            if (el) this.stripBold(el);
        }
    },

    normalizeTables(rootEl) {
        rootEl.querySelectorAll('table').forEach(tbl => {
            tbl.style.width = '100%';
            tbl.style.borderCollapse = 'collapse';
            tbl.style.tableLayout = 'fixed';
            tbl.style.wordWrap = 'break-word';
            tbl.style.margin = '6pt 0';
            tbl.style.fontWeight = 'normal';
        });
        rootEl.querySelectorAll('th, td').forEach(cell => {
            cell.style.border = '1px solid #000000';
            cell.style.padding = '3.5pt 5pt';
            cell.style.verticalAlign = 'middle';
            cell.style.fontWeight = 'normal';
            if (cell.tagName === 'TH') {
                cell.style.backgroundColor = '#f1f5f9';
            }
        });
    },

    applyDocOptionsVisibility(rootEl) {
        rootEl.querySelectorAll('.doc-part-date').forEach(el => {
            el.style.display = this.docOptions.showDate ? '' : 'none';
            const valSpan = el.querySelector('.doc-date-value');
            if (valSpan && this.docOptions.customDate) {
                const p = this.docOptions.customDate.split('-');
                valSpan.textContent = p.length === 3 ? `${p[2]}.${p[1]}.${p[0]} г.` : this.docOptions.customDate;
            }
        });
        rootEl.querySelectorAll('.doc-part-recs').forEach(el => {
            el.style.display = this.docOptions.showRecs ? '' : 'none';
        });
        rootEl.querySelectorAll('.doc-part-sign').forEach(el => {
            el.style.display = this.docOptions.showSign ? '' : 'none';
        });
    },
    renderPagesFromHtml(rawHtml) {
        const stage = document.getElementById('preview-pages-stage');
        if (!stage) return;

        const isLand = this.orientation === 'landscape';
        const padMm = this.marginMode === 'narrow' ? 8 : 15;
        const pageWmm = isLand ? 297 : 210;
        const pageHmm = isLand ? 210 : 297;
        const innerWmm = pageWmm - padMm * 2;
        const innerHmm = pageHmm - padMm * 2;

        const sandbox = document.createElement('div');
        sandbox.style.cssText = `position:fixed; left:-9999px; top:0; width:${innerWmm}mm; font-family:'Times New Roman', Times, serif; font-size:${this.fontSizePt}pt; line-height:1.38; font-weight:normal; color:#000;`;
        sandbox.innerHTML = rawHtml;
        sandbox.querySelectorAll('.no-print').forEach(el => el.remove());
        this.stripBold(sandbox);
        this.normalizeTables(sandbox);
        this.applyDocOptionsVisibility(sandbox);
        document.body.appendChild(sandbox);

        const pxPerMm = sandbox.offsetWidth / innerWmm || 3.78;
        const maxPageHeightPx = Math.floor(innerHmm * pxPerMm);

        const blocks = [];
        Array.from(sandbox.childNodes).forEach(node => {
            if (node.nodeType === 3) {
                const txt = node.textContent.trim();
                if (txt) {
                    const p = document.createElement('p');
                    p.textContent = txt;
                    blocks.push(p);
                }
            } else if (node.nodeType === 1) {
                blocks.push(node.cloneNode(true));
            }
        });

        const pages = [[]];
        const measurer = document.createElement('div');
        measurer.style.cssText = sandbox.style.cssText;
        document.body.appendChild(measurer);

        let curH = 0;
        blocks.forEach(blk => {
            if (blk.style && blk.style.display === 'none') {
                pages[pages.length - 1].push(blk.outerHTML);
                return;
            }
            measurer.innerHTML = blk.outerHTML;
            const h = measurer.offsetHeight || 20;
            if (curH + h > maxPageHeightPx && pages[pages.length - 1].length > 0) {
                pages.push([]);
                curH = 0;
            }
            pages[pages.length - 1].push(blk.outerHTML);
            curH += h;
        });

        const lastPct = Math.min(100, Math.max(1, Math.round((curH / maxPageHeightPx) * 100)));
        sandbox.remove();
        measurer.remove();

        stage.innerHTML = pages.map((pBlocks, idx) => {
            const isLast = idx === pages.length - 1;
            const fillPct = isLast ? lastPct : 100;
            return `
                <div class="a4-preview-wrapper" style="display:flex; flex-direction:column; align-items:center; width:100%;">
                    <div class="no-print" style="width:${pageWmm}mm; max-width:100%; display:flex; justify-content:space-between; font-size:12px; color:#1e293b; margin-bottom:4px; font-family:sans-serif;">
                        <span>📄 Лист <b>${idx + 1}</b> из <b>${pages.length}</b></span>
                        <span>Заполнение листа: <b>~${fillPct}%</b></span>
                    </div>
                    <div class="preview-a4-sheet" contenteditable="true" spellcheck="true"
                         style="background:#ffffff; color:#000000; width:${pageWmm}mm; min-height:${pageHmm}mm; padding:${padMm}mm; box-shadow:0 6px 20px rgba(0,0,0,0.22); font-family:'Times New Roman', Times, serif; font-size:${this.fontSizePt}pt; line-height:1.38; font-weight:normal; outline:none; box-sizing:border-box;">
                        ${pBlocks.join('')}
                    </div>
                </div>`;
        }).join('');

        stage.querySelectorAll('.preview-a4-sheet').forEach(sheet => {
            sheet.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    document.execCommand('insertHTML', false, '<br><br>');
                }
            });
        });
    },

    collectAllSheetsHtml() {
        const sheets = document.querySelectorAll('#preview-pages-stage .preview-a4-sheet');
        return Array.from(sheets).map(s => s.innerHTML).join('\n');
    },

    repaginateFromDom() {
        const combined = this.collectAllSheetsHtml();
        this.renderPagesFromHtml(combined);
    },

    toggleDocPart(key, checked) {
        this.docOptions[key] = Boolean(checked);
        const combined = this.collectAllSheetsHtml();
        this.renderPagesFromHtml(combined);
    },

    updateDocDate(val) {
        this.docOptions.customDate = val;
        if (!this.docOptions.showDate) {
            this.docOptions.showDate = true;
            const chk = document.getElementById('pp-opt-date');
            if (chk) chk.checked = true;
        }
        const combined = this.collectAllSheetsHtml();
        this.renderPagesFromHtml(combined);
    },

    setFontSize(sz) {
        this.fontSizePt = sz;
        this.repaginateFromDom();
    },

    setMargins(mode) {
        this.marginMode = mode;
        this.repaginateFromDom();
    },

    setOrientation(orient) {
        this.orientation = orient;
        this.repaginateFromDom();
    },

    close() {
        document.querySelectorAll('#modal-print-preview').forEach(el => el.remove());
    },

    triggerSave() {
        if (this.onSaveCallback) {
            this.onSaveCallback(this.collectAllSheetsHtml());
            alert('Отредактированный текст документа сохранён!');
        }
    },

    getCleanHtmlDocument() {
        const temp = document.createElement('div');
        temp.innerHTML = this.collectAllSheetsHtml();
        temp.querySelectorAll('[style*="display: none"], [style*="display:none"]').forEach(el => el.remove());

        const isLand = this.orientation === 'landscape';
        const marginMm = this.marginMode === 'narrow' ? 8 : 15;
        const marginTwips = Math.round(marginMm * 56.7);
        const pgW = isLand ? 16838 : 11906;
        const pgH = isLand ? 11906 : 16838;
        const orientAttr = isLand ? ' w:orient="landscape"' : '';

        return [
            '<!DOCTYPE html>',
            '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://w3.org">',
            `<head><meta charset="utf-8"><title>${this.currentTitle}</title>`,
            '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->',
            '<style>',
            `@page WordSection1 { size: ${isLand ? '297mm 210mm' : '210mm 297mm'}; mso-page-orientation: ${isLand ? 'landscape' : 'portrait'}; margin: ${marginMm}mm; }`,
            'div.WordSection1 { page: WordSection1; }',
            `body { font-family: 'Times New Roman', Times, serif; font-size: ${this.fontSizePt}pt; line-height: 1.38; font-weight: normal; color: #000000; margin: 0; }`,
            'h2 { font-size: 14pt; text-align: center; margin-top: 0; font-weight: normal; }',
            `h3, h4 { font-size: ${this.fontSizePt}pt; margin-top: 10pt; margin-bottom: 5pt; font-weight: normal; }`,
            'p, li, span, div { font-weight: normal; }',
            'table { width: 100%; border-collapse: collapse; table-layout: fixed; word-wrap: break-word; margin: 6pt 0; }',
            'th, td { border: 1px solid #000000; padding: 3.5pt 5pt; vertical-align: middle; font-weight: normal; }',
            'th { background-color: #f1f5f9; }',
            'svg { max-width: 100%; height: auto; }',
            '</style></head>',
            `<body><div class="WordSection1">${temp.innerHTML}<!--[if gte mso 9]><xml><w:sectPr><w:pgSz w:w="${pgW}" w:h="${pgH}"${orientAttr}/><w:pgMar w:top="${marginTwips}" w:right="${marginTwips}" w:bottom="${marginTwips}" w:left="${marginTwips}"/></w:sectPr></xml><![endif]--></div></body>`,
            '</html>'
        ].join('\n');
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
        const blob = new Blob(['\ufeff', fullHtml], { type: 'application/msword;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.currentFileName}_${this.docOptions.customDate || new Date().toISOString().slice(0, 10)}.doc`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
    },

    async copyToClipboard() {
        const stage = document.getElementById('preview-pages-stage');
        if (!stage) return;
        const cleanText = Array.from(stage.querySelectorAll('.preview-a4-sheet')).map(s => s.innerText).join('\n\n');
        const cleanHtml = this.collectAllSheetsHtml();
        try {
            const blobHtml = new Blob([cleanHtml], { type: 'text/html' });
            const blobText = new Blob([cleanText], { type: 'text/plain' });
            await navigator.clipboard.write([new ClipboardItem({ 'text/html': blobHtml, 'text/plain': blobText })]);
            alert('Текст и таблицы скопированы! Можно вставлять в Word или ONLYOFFICE (Ctrl + V).');
        } catch (e) {
            await navigator.clipboard.writeText(cleanText);
            alert('Текст скопирован в буфер обмена!');
        }
    }
};
