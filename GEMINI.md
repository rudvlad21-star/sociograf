# Контекст проекта «Социограф» (АРМ педагога-психолога)

Ты работаешь над веб-приложением **«Социограф»** — автономным рабочим местом педагога-психолога школы (диагностика, социометрия Дж. Морено, конструктор бланков А4, журнал консультаций «Мой кабинет» и генерация отчётов по ГОСТ).

---

## 1. Железные правила (не нарушать при правках!)

1. **Никаких сборщиков и фреймворков:** проект работает на чистом HTML5 + CSS3 + Vanilla JS без `npm`, `webpack` и `node_modules`, чтобы любой школьный психолог мог открыть `index.html` или `index_offline.html` двойным кликом или с GitHub Pages.
2. **Два стартовых файла в одной папке:**
   * `index.html` — основной режим с пофайловой облачной синхронизацией через REST API Яндекс.Диска (`app:/profile_...json`).
   * `index_offline.html` — автономный локальный режим (`window.SOCIOGRAF_OFFLINE_ONLY = true`), скрывает кнопки облака и работает только с папкой ПК (`File System Access API`) и `localStorage`.
3. **Защита от обрезания URL:** адреса API Яндекс.Диска всегда формировать безопасно (например, `['https:/', 'cloud-api.yandex.net', 'v1', 'disk', 'resources'].join('/')`).
4. **Печатные бланки А4 всегда белые:** контейнеры `#printable-doc-a4`, `#printable-method-sheet`, `#socio-print-area` принудительно имеют белый фон (`#ffffff`) и чёрный текст (`#000000`) при любой выбранной теме оформления (`light`, `dark`, `gray`, `mint`, `cream`).

---

## 2. Архитектура файлов и глобальные объекты

* `index.html` / `index_offline.html` — экраны `#screen-profiles`, `#screen-dashboard`, `#screen-class` (вкладки: `tab-students`, `tab-sociometry`, `tab-methods`, `tab-input`, `tab-reports`) и модальные окна `#modal-import`, `#student-drawer`.
* `styles.css` — переменные тем и стили интерфейса. Неактивные экраны и вкладки скрываются через `.screen:not(.active)` и `.class-tab-pane:not(.active)`.
* `app.js` (`AppCore`) — ядро, управление профилями, 5 тем оформления, система закрываемых подсказок (`renderHint`, `dismissHint`) и глобальный поиск ученика.
* `storage.js` (`AppStorage`) — синхронизация с Яндекс.Диском, локальной папкой ПК, `localStorage`, индикатор времени и места сохранения `.global-save-badge`.
* `classes.js` (`AppClasses`) — список класса (`#students-tbody`), добавление учеников, импорт списков, карта ученика (`#student-drawer`).
* `sociometry.js` (`AppSociometry`) + `sociogram.js` (`AppSociogram`) — социоматрица, статусы и интерактивная социограмма.
* `methods_db.js` (`METHODS_LIBRARY`) — база 32 диагностических методик по 4 разделам плана работы.
* `methods.js` (`AppMethods`) — библиотека методик, скрытие лишних методик, конструктор печатных бланков А4 (`combined`, `questions_only`, `answers_only`, а также `graphic_tree`, `graphic_lesenka`, `table_schulte`, `table_gorbov`, `drawing_box`, `luria_words`).
* `results_input.js` (`AppResultsInput`) — ввод ответов с бумажных бланков и расчёт баллов с учётом прямых и инверсных (`inv: true`) вопросов.
* `consultation_db.js` (`CONSULTATION_GUIDE_DB`) + `cabinet.js` (`AppCabinet`) — календарь «Мой кабинет», план-конспекты консультаций и журнал.
* `reports.js` (`AppReports`) — генератор справок по классу, характеристик на ученика и сводных ведомостей с выгрузкой в Word (`.doc`) и Excel (`.xls`).

---

## 3. Единый стандарт объекта методики в `methods_db.js`

При добавлении новых методик строго соблюдать схему:
```javascript
{
    id: 'unique_latin_id',
    title: 'Название методики (Автор)',
    category: '1. Познавательное развитие и самооценка', // или 2, 3, 4 раздел
    age: '1–4 классы',
    blankType: 'standard', // опционально: graphic_tree, graphic_lesenka, table_schulte, table_gorbov, drawing_box, luria_words
    instruction: 'Точный текст инструкции для обучающегося.',
    options: [
        { label: 'Да (2)', score: 2 },
        { label: 'Иногда (1)', score: 1 },
        { label: 'Нет (0)', score: 0 }
    ],
    questions: [
        '1. Прямой вопрос без инверсии',
        { text: '2. Обратный вопрос (инверсный подсчёт баллов)', inv: true }
    ],
    levels: [
        { min: 0, max: 10, label: 'Низкий уровень (группа риска)', risk: true, recommendation: 'Текст рекомендации для отчёта и кабинета' },
        { min: 11, max: 20, label: 'Нормальный уровень', risk: false, recommendation: 'Рекомендации по плановому сопровождению' }
    ]
}
```

---

## 4. Текущий список задач (выполнять строго по порядку)

### Этап 1. Исправление текущих нестыковок (в приоритете)
1. **`storage.js`**: восстановить корректный базовый URL Яндекс.Диска `['https:/', 'cloud-api.yandex.net', 'v1', 'disk', 'resources'].join('/')` (ранее при копировании обрезался до `https://yandex.net{...}`).
2. **`results_input.js` и `methods.js`**: убедиться, что `results_input.js` читает формат `method.options` + `inv: true`, а в `methods.js` есть псевдоним `getLibrary() { return this.getAllMethods(); }` и `openDesigner(id) { return this.openBlankEditor(id); }`.
3. **`index.html` и `index_offline.html`**: проверить подключение всех скриптов в правильном порядке (`methods_db.js`, `consultation_db.js`, `storage.js`, `classes.js`, `sociometry.js`, `sociogram.js`, `methods.js`, `results_input.js`, `cabinet.js`, `reports.js`, `app.js`).
4. **`consultation_db.js`**: обновить массивы `methods: [...]` в темах консультаций, чтобы они ссылались на актуальные `id` из `methods_db.js` (например, `luskanova`, `tree_lampen`, `lesenka`, `phillips_anxiety`, `prikhozhan_anxiety`, `spielberger_learning`, `buss_durkee`, `fedorenko_climate`, `ador_parents`, `faces3_olson`, `hads_scale`, `kees_readiness`).

### Этап 2. Оптимизация и ускорение работы
1. **Прямой импорт Excel (`.xlsx` / `.xls`)**: добавить в `#modal-import` загрузку файла `.xlsx` через уже подключённую локально библиотеку `xlsx.full.min.js`.
2. **Режим быстрого ввода списком по классу**: во вкладке `tab-input` добавить переключатель «По ученику (бланк)» ↔ «Списком по классу» для методик с 1–2 вопросами («Лесенка», «Дерево», «Кактус», ДДЧ, Шульте, Горбов).
3. **Персональные рекомендации и субшкалы**: выводить `level.recommendation` в `reports.js` и `cabinet.js`, а для многофакторных опросников (Филлипс, Басс–Дарки, Мадди, HADS) добавить расчёт по субшкалам.

### Этап 3. Архив прошлых лет и сводка по школе
1. **Архив диагностики за прошлые учебные годы**: в индивидуальной карте ученика (`#student-drawer`) добавить раздел `archiveResults` (`[{ year: '2024/2025', methodTitle: '...', resultText: '...', isRisk: false }]`) + массовый импорт архивных ведомостей из `.xlsx` + сравнение динамики в характеристике (`reports.js`).
2. **Перевод классов на новый учебный год**: кнопка на рабочем столе для перевода классов (1А → 2А и т.д.) с переносом текущих результатов в архив.
3. **Сводный мониторинг по всем классам**: кнопка на рабочем столе для формирования общей статистики по всем классам психолога.
