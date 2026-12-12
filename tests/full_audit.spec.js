const { test, expect } = require('@playwright/test');

test.use({ actionTimeout: 6000 });

test('Полный чек Социографа: все экраны, статусы, облако, А4, Word и SVG', async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(`[JS Error] ${err.message}`));
    page.on('console', msg => {
        if (msg.type() === 'error') errors.push(`[Console Error] ${msg.text()}`);
    });
    page.on('dialog', async dialog => {
        const msg = dialog.message();
        if (msg.includes('название нового класса')) await dialog.accept('5А');
        else if (msg.includes('ПЕРЕВЕСТИ')) await dialog.dismiss();
        else await dialog.accept();
    });

    await page.goto('');
    await expect(page.locator('#screen-profiles')).toBeVisible();

    // 1. Профиль и настройки
    await page.fill('#new-profile-name', 'Иванова Мария Петровна');
    await page.fill('#new-profile-role', 'Педагог-психолог');
    await page.click('button:has-text("+ Добавить профиль")');
    await page.click('.profile-card:has-text("Иванова Мария Петровна")');
    await expect(page.locator('#screen-dashboard')).toBeVisible();

    await page.click('button[onclick*="toggleSettingsModal(true)"]');
    await expect(page.locator('#modal-settings')).toBeVisible();
    await page.click('#modal-settings .close-btn');

    // 2. Класс, ученики и статусы (Надомное / Отказ / Не пришёл)
    await page.click('button[onclick*="promptNewClass"]');
    await page.click('.class-card:has-text("5А")');
    await expect(page.locator('#screen-class')).toBeVisible();

    const students = [
        'Алексеев Дмитрий Сергеевич',
        'Борисова Анна Игоревна',
        'Васильев Максим Олегович',
        'Григорьева Елена Павловна'
    ];
    for (const fio of students) {
        await page.fill('#manual-student-fio', fio);
        await page.click('button[onclick*="addStudentManual"]');
    }

    await page.click('tr:has-text("Борисова Анна Игоревна")');
    await page.locator('#card-student-diag-status').selectOption('home');
    await page.fill('#card-student-note', 'ОВЗ');
    await page.click('#student-drawer button[onclick*="saveStudentCard"]');
    await expect(page.locator('tr:has-text("Борисова Анна Игоревна")')).toContainText('Надомное');

    // Проверка слияния с облаком (не стирается ли статус "Надомное")
    const mergeSurvived = await page.evaluate(() => {
        const local = JSON.parse(JSON.stringify(AppCore.getSharedClasses()));
        const remote = JSON.parse(JSON.stringify(local));
        remote[0].students.forEach(s => { s.diagStatus = ''; });
        const merged = AppStorage.mergeClassesArrays(local, remote);
        const st = merged[0].students.find(s => s.fio.includes('Борисова'));
        return st && st.diagStatus === 'home';
    });
    if (!mergeSurvived) {
        errors.push('[Cloud Merge Bug] При слиянии с облаком стирается статус diagStatus (Надомное/Отказ)');
    }

    // 3. Рассадка за парты и предпросмотр А4
    await page.click('button[onclick*="openSeatingModal"]');
    await expect(page.locator('#modal-seating')).toBeVisible();
    await page.click('button[onclick*="printSeatingA4"]');
    await expect(page.locator('#modal-print-preview')).toBeVisible();
    await page.click('#modal-print-preview .close-btn');
    await page.click('#modal-seating .close-btn');

    // 4. Социометрия, выбор ответов, Социограмма и SVG
    await page.click('.class-tab-btn[data-tab="tab-sociometry"]');
    await page.click('#tab-sociometry button[onclick*="toggleChoice"] >> nth=0');
    await page.click('button[onclick*="setMode(\'matrix\')"]');
    await page.click('button[onclick*="setMode(\'settings\')"]');
    await page.click('button[onclick*="setMode(\'input\')"]');

    await page.click('button[onclick*="AppSociogram.open()"]');
    await expect(page.locator('#modal-sociogram')).toBeVisible();
    const svgXmlns = await page.locator('#sociogram-svg').getAttribute('xmlns');
    if (svgXmlns !== 'http://w3.org') {
        errors.push(`[SVG Bug] Неверный xmlns в социограмме: ${svgXmlns}`);
    }
    await page.click('button[onclick*="openPreviewWithTable"]');
    await expect(page.locator('#modal-print-preview')).toBeVisible();

    // Проверка генерации Word (формат А4 и отсутствие жирного по умолчанию)
    const wordHtml = await page.evaluate(() => AppPrintPreview.getCleanHtmlDocument());
    if (!wordHtml.includes('11906') || !wordHtml.includes('w:pgMar')) {
        errors.push('[Word Bug] В документе Word нет разметки страницы А4 и полей w:pgMar');
    }
    await page.click('#modal-print-preview .close-btn');
    await page.click('#modal-sociogram .close-btn');

    // 5. Методики, Конструктор печати А4 и Редактор методик
    await page.click('.class-tab-btn[data-tab="tab-methods"]');
    await page.click('#tab-methods button[onclick*="toggleMethod"] >> nth=0');
    await page.click('#tab-methods button[onclick*="quickAddToPrint"] >> nth=0');
    await expect(page.locator('#modal-print-preview, #modal-print-composer')).toBeVisible();
    await page.click('#modal-print-composer .close-btn');

    await page.click('#tab-methods button[onclick*="openMethodEditor"] >> nth=0');
    await expect(page.locator('#modal-method-editor')).toBeVisible();
    await page.click('#modal-method-editor .close-btn');

    // 6. Ввод результатов и Конструктор экспорта
    await page.click('.class-tab-btn[data-tab="tab-input"]');
    await page.click('#tab-input button[onclick*="pickAnswer"] >> nth=0');
    await page.click('button[onclick*="openExportModal"]');
    await expect(page.locator('#modal-results-export')).toBeVisible();
    await page.click('#modal-results-export .close-btn');

    // 7. Отчёты (Сводка, Конструктор справки, Характеристика, Школа)
    // 7. Отчёты (Сводка, Конструктор справки, Характеристика, Школа)
    await page.click('.class-tab-btn[data-tab="tab-reports"]');
    await page.click('#tab-reports button[onclick*="setMode(\'constructor\')"]');
    await page.click('#tab-reports button[onclick*="setMode(\'student\')"]');
    await page.click('#tab-reports button[onclick*="setMode(\'school\')"]');

    // 8. Дашборд, Паспорт риска, Мой кабинет и КРЗ
    await page.click('button[onclick*="backToDashboard"]');
    await page.click('button[onclick*="openRiskPassport"]');
    await expect(page.locator('#modal-risk-passport')).toBeVisible();
    await page.click('#modal-risk-passport .close-btn');

    await page.click('button[onclick*="AppCabinet.open()"]');
    await expect(page.locator('#modal-my-cabinet')).toBeVisible();
    await page.click('button[onclick*="createNewEvent(\'individual\')"]');
    await page.click('button[onclick*="setTab(\'krz\')"]');
    await page.click('#modal-my-cabinet .close-btn');

    // 9. Проверка сохранения после перезагрузки страницы
    await page.reload();
    await page.click('.profile-card:has-text("Иванова Мария Петровна")');
    await page.click('.class-card:has-text("5А")');
    await expect(page.locator('tr:has-text("Борисова Анна Игоревна")')).toContainText('Надомное');

    expect(errors, `Найдены ошибки:\n${errors.join('\n')}`).toEqual([]);
});
