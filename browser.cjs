const { chromium } = require('playwright');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const server = require('./server.cjs');
async function main() {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const b = (name) => page.getByRole('button', { name, exact: true });
    const click = async (name) => b(name).click();
    const ready = () => page.getByText('16,777,216 combinations checked', { exact: true }).waitFor();
    const has = async (s, re) => assert.match(await page.locator(s).innerText(), re);
    const download = async (name) => {
      await click('Export');
      const [file] = await Promise.all([page.waitForEvent('download'), click(name)]);
      return fs.readFileSync(await file.path());
    };
    await page.goto(base);
    await ready();
    await has('#stats', /2,573/);
    await click('Before');
    await has('#stats', /854/);
    await click('After');
    await click('East Gate · 360 residents');
    await has('#inspect', /Exchange · 6 min/);
    await click('Impact table');
    assert.equal(await page.locator('#table tbody tr').count(), 12);
    await click('Planner');
    await page.locator('#budget').press('Home');
    await has('#stats', /854/);
    await click('Undo');
    await ready();
    await has('#stats', /2,573/);
    await page.selectOption('#target', 'school');
    await ready();
    await page.selectOption('#limit', '6');
    await ready();
    await page.reload();
    await ready();
    assert.equal(await page.inputValue('#target'), 'school');
    assert.equal(await page.inputValue('#limit'), '6');
    await page.selectOption('#target', 'any');
    await ready();
    await page.selectOption('#limit', '7');
    await ready();
    const snapshot = await download('Editable district · JSON');
    assert.equal(JSON.parse(snapshot).roads.length, 56);
    assert.match((await download('Impact table · CSV')).toString(), /East Gate/);
    await click('Choose repairs manually');
    await page.locator('#checks input:checked').first().uncheck();
    await click('Apply selection');
    await has('#stats', /Manual/);
    await page.locator('[data-do=optimize]').click();
    await has('#stats', /2,573/);
    await click('Test any path');
    await page.locator('#checks input').nth(1).check();
    await click('Apply closure test');
    await ready();
    await has('#warn', /Closed/);
    await click('Reopen');
    await ready();
    await click('Edit map');
    await click('Places & paths');
    await click('New place');
    await page.locator('[name=label]').fill('Workshop');
    await click('Save place');
    await ready();
    await click('Places & paths');
    await click('New path');
    await page.selectOption('[name=b]', '35');
    await click('Save path');
    await ready();
    assert.equal(await page.locator('#roads g[data-node]').count(), 36);
    await click('Alderbank');
    await click('Start blank map');
    await click('Start blank');
    await page.getByText('1 combination checked', { exact: true }).waitFor();
    await click('My district');
    await page
      .locator('#file')
      .setInputFiles({ name: 'example.json', mimeType: 'application/json', buffer: snapshot });
    await click('Open district');
    await ready();
    await has('#stats', /2,573/);
    assert.equal(await page.inputValue('#budget'), '12');
    await click('Export');
    await click('Print brief or save PDF');
    await page.emulateMedia({ media: 'print' });
    await has('#paper', /2,573/);
    assert((await page.pdf({ format: 'A4', printBackground: true })).length > 10000);
    await page.emulateMedia({ media: 'screen' });
    for (const width of [1440, 1024, 870, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 820 });
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'overflow ' + width,
      );
      await click('Before');
      await has('#stats', /854/);
      await click('After');
      await click('Impact table');
      await click('Planner');
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS solver startup, map, undo, manual selection, closures, editing, persistence, JSON round trip, CSV, PDF and six layouts',
    );
  } finally {
    await browser.close();
  }
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
