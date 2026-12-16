// Run from repository root with Playwright and Chromium available. Pass the built offline HTML as an optional argument.
const { chromium } = require('playwright'), assert = require('assert/strict'), url = require('url');
const root = 'public/';
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    try {
        const page = await b.newPage({ viewport: { width: 1360, height: 690 } });
        page.setDefaultTimeout(5000);
        let p = page, errors = [];
        page.on('pageerror', e => { errors.push(e.message); console.log(e.message); });
        page.on('dialog', d => d.accept());
        if (process.argv[2]) {
            await page.goto(url.pathToFileURL(process.argv[2]).href);
            await page.getByText('가로형 편집기', { exact: true }).click();
            p = page.frames()[1];
            await p.waitForSelector('#doc .slide.is-current');
        }
        else
            await page.goto(url.pathToFileURL(root + 'bond-landscape-editor.html').href);
        let L = s => p.locator(s).first(), click = s => L(s).click(), act = a => click('[data-act="' + a + '"]'), cur = '.slide.is-current ', c = s => p.locator(cur + s), panel = L('#toolPanel'), select = i => p.selectOption('#pageSelect', String(i)), over = () => p.evaluate(() => landscapeEditor.checkOverflow().filter(x => x.overflow));
        await select(5);
        await act('toggle-tools');
        await c('tbody td').last().click();
        console.log('panel', await panel.isVisible(), 'overflow', await over());
        assert(await panel.isVisible());
        const rows = () => c('tbody tr').count(), cols = () => c('thead tr:first-child th').count(), count = () => p.locator('#pageSelect option').count(), idx = () => L('#pageSelect').inputValue(), type = t => p.selectOption('#addType', t);
        let nr = await rows(), nc = await cols();
        await act('row-add');
        assert.equal(await rows(), nr + 1);
        await act('col-add');
        assert.equal(await cols(), nc + 1);
        await act('col-del');
        assert.equal(await cols(), nc);
        await act('row-del');
        assert.equal(await rows(), nr);
        await act('add-table');
        assert.equal(await c('table').count(), 2);
        let last = c('table').last();
        await last.locator('td').last().click();
        for (let i = 0; i < 17; i++)
            await act('row-add');
        assert.equal(await last.locator('tbody tr').count(), 19);
        assert((await over()).some(a => a.page === 6));
        console.log('overflow', await over(), await c('.body').evaluate(el => [el.clientHeight, el.scrollHeight]), await last.locator('td').last().boundingBox());
        await last.locator('td').last().click();
        await page.keyboard.type('edit last row');
        assert.equal(await last.locator('td').last().textContent(), 'edit last row');
        await act('row-del');
        assert.equal(await last.locator('tbody tr').count(), 18);
        await act('print');
        assert.equal(await idx(), '5');
        await last.locator('td').last().click();
        await act('del-block');
        assert.equal(await c('table').count(), 1);
        assert.equal((await over()).length, 0);
        await act('undo');
        assert.equal(await c('table').count(), 2);
        await act('redo');
        console.log('PASS table edit overflow + undo');
        await select(4);
        await c('.plot').nth(1).click();
        assert(await panel.isVisible());
        assert(await L('#toolPanel [data-act=chart-upload]').isEnabled());
        async function fileClick(action, file) { let [fc] = await Promise.all([page.waitForEvent('filechooser'), click(action)]); await fc.setFiles(file); }
        await fileClick('#toolPanel [data-act=chart-upload]', root + 'icon-32.png');
        await c('.plot').nth(1).locator('img').waitFor();
        assert(await panel.isVisible());
        await c('.chart h3').nth(1).click();
        await act('clear-image');
        assert.equal(await c('.plot img').count(), 0);
        await act('undo');
        await c('.plot').nth(1).click();
        await act('del-block');
        assert.equal(await c('.chart:not([hidden])').count(), 2);
        await act('undo');
        await type('charts');
        await act('page-replace');
        assert.equal(await count(), 8);
        assert.equal(await idx(), '4');
        assert.equal(await c('.plot img').count(), 1);
        await act('undo');
        assert.equal(await c('.chartgrid').getAttribute('data-n'), '3');
        await type('charts');
        await act('page-add');
        assert.equal(await idx(), '5');
        assert.equal(await count(), 9);
        for (let n of [1, 2, 3, 4, 5, 6, 7, 8]) {
            await click('[data-act=charts][data-n="' + n + '"]');
            assert.equal(await c('.chart:not([hidden])').count(), n);
        }
        await act('page-dup');
        assert.equal(await count(), 10);
        await act('page-up');
        assert.equal(await idx(), '5');
        await act('page-down');
        assert.equal(await idx(), '6');
        await act('page-del');
        await select(5);
        await act('page-del');
        assert.equal(await count(), 8);
        console.log('PASS image and page controls');
        await select(5);
        await act('take');
        await act('take');
        await act('add-p');
        await page.keyboard.type('para');
        await act('add-li');
        await page.keyboard.type('item');
        await act('block-up');
        await act('block-down');
        await act('del-block');
        await fileClick('[data-act=add-image]', root + 'icon-192.png');
        await c('.added-image img').waitFor();
        assert(await panel.isVisible());
        await act('del-block');
        assert.equal(await c('.added-image').count(), 0);
        let [download] = await Promise.all([page.waitForEvent('download'), act('backup')]);
        const backup = await download.path();
        await act('page-dup');
        await fileClick('[data-act=import]', { name: 'backup.json', mimeType: 'application/json', buffer: require('node:fs').readFileSync(backup) });
        await p.waitForFunction(() => document.querySelectorAll('#pageSelect option').length === 8);
        await p.evaluate(() => { window.print = () => window.printed = true; window.showSaveFilePicker = async () => ({ name: 'saved.html', createWritable: async () => ({ write: async (blob) => window.saved = await blob.text(), close: async () => { } }) }); });
        await act('print');
        assert(await p.evaluate(() => window.printed));
        if (await L('[data-act=save-as]').isVisible()) {
            await act('save-as');
            await p.waitForFunction(() => window.saved?.includes('embeddedState'));
        }
        assert.deepEqual(errors, []);
        console.log('PASS blocks, JSON, print, save');
        await select(7);
        for (let n of [8, 7, 6, 5, 4, 3, 2, 1]) {
            await click('[data-act=charts][data-n="' + n + '"]');

            await c('.chart:not([hidden]) .plot').last().click();
            await act('del-block');
            assert.equal(await c('.chartgrid:not([hidden]) .chart:not([hidden])').count(), n - 1);
        }
        await click('[data-act=charts][data-n="8"]');
        assert.equal(await c('.chart:not([hidden])').count(), 8);
        await c('.chart h3').nth(7).fill('긴 제목 '.repeat(170));
        assert((await over()).some(a => a.page === 8));
        await c('.chart h3').nth(7).click();
        await act('del-block');
        assert.equal(await c('.chart:not([hidden])').count(), 7);
        assert.equal((await over()).length, 0);
        await page.setViewportSize({ width: 600, height: 650 });
        await select(5);
        await c('td').last().click();
        await act('row-add');
        await act('row-del');
        assert(await panel.isVisible());
        console.log(await p.evaluate(() => [document.body.scrollWidth, innerWidth, document.querySelector('.toolbar').offsetHeight, document.querySelector('.is-current').getBoundingClientRect().top]));
        await page.keyboard.press('Escape');
        assert(await panel.isHidden());
        assert.deepEqual(errors, []);
        console.log('PASS narrow selection + deletion');
    }
    finally {
        await b.close();
    }
})();
