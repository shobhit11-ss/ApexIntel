const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({headless:true, channel:'chrome'});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Captured API responses from the audit; browser checks are deterministic, not live-source verification.
    await page.route('https://api.openf1.org/v1/**', route => {
      const url = new URL(route.request().url());
      const name = url.pathname.split('/').at(-1);
      let data;
      if (name === 'meetings') data = JSON.parse(fs.readFileSync('/tmp/apex-meetings.json')).filter(m => new Date(m.date_start) <= new Date('2026-11-22'));
      else if (name === 'sessions') data = [{meeting_key:1300,session_key:11420,session_name:'Race'}];
      else data = JSON.parse(fs.readFileSync(`/tmp/apex-${name}.json`));
      return route.fulfill({json:data});
    });
    await page.route('https://api.jolpi.ca/**', route => route.fulfill({json:JSON.parse(fs.readFileSync(route.request().url().includes('constructorStandings') ? '/tmp/apex-constructors.json' : '/tmp/apex-standings.json'))}));
    await page.goto('http://127.0.0.1:4173');
    await page.waitForSelector('#loader.is-hidden');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#loader')).visibility === 'hidden');
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.locator('#themeToggle').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await page.reload();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#loader')).visibility === 'hidden');
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    assert.equal(await page.locator('#themeToggle').getAttribute('aria-pressed'),'false');
    await page.locator('#themeToggle').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.setViewportSize({width:1440,height:1000});
    await page.waitForTimeout(300);
    await page.screenshot({path:'/tmp/apex-overview-desktop.png'});
    await page.setViewportSize({width:390,height:1000});
    await page.waitForTimeout(250);
    await page.screenshot({path:'/tmp/apex-overview-mobile.png'});
    assert.equal(await page.locator('#driverStandings tr').count(),25);
    await page.locator('[data-open-intel="stints"]').click();
    assert.equal(await page.locator('.stint-row').count(),22);
    await page.locator('#clearDrivers').click();
    assert.equal(await page.locator('.stint-row').count(),0);
    await page.locator('#driverFilters input[value="LAW"]').check();
    assert.equal(await page.locator('.stint-row').count(),1);
    await page.locator('#selectAllDrivers').click();
    assert.equal(await page.locator('.stint-row').count(),22);
    assert.equal(await page.locator('#lapTable tr').count(),984);
    const darkPixels = await page.locator('#paceCanvas').evaluate(el => el.toDataURL());
    await page.locator('#themeToggle').click();
    const lightPixels = await page.locator('#paceCanvas').evaluate(el => el.toDataURL());
    assert.notEqual(darkPixels, lightPixels);
    await page.locator('#themeToggle').click();
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:1000});
      await page.waitForTimeout(250);
      await page.locator('.comparison-controls').scrollIntoViewIfNeeded();
      await page.screenshot({path:`/tmp/apex-${width}.png`});
      const layout = await page.evaluate(() => ({body:document.documentElement.scrollWidth,width:innerWidth,canvas:document.querySelector('#paceCanvas').height}));
      assert.ok(layout.body <= width, JSON.stringify(layout));
      await page.locator('#closeDrawer').click();
      assert.equal(await page.locator('#intelDrawer').isVisible(),false);
      assert.equal(await page.locator('[data-open-intel].active').count(),0);
      const stintButton = page.locator('[data-open-intel="stints"]');
      assert.equal(await stintButton.getAttribute('aria-expanded'),'false');
      await stintButton.hover();
      await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-open-intel="stints"]')).backgroundColor === 'rgba(0, 0, 0, 0)');
      assert.equal(await stintButton.evaluate(el => getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
      await stintButton.click();
      assert.equal(await stintButton.getAttribute('aria-expanded'),'true');
    }
    await page.locator('[data-chart="sector"]').click();
    assert.equal(await page.locator('#sectorTable tbody tr').count(),21);
    await page.locator('#driverSearch').fill('law');
    assert.equal(await page.locator('#sectorTable tbody tr').count(),1);
    assert.equal(await page.locator('#driverTable tr').count(),1);
    await page.route('https://api.jolpi.ca/**', route => route.fulfill({json:{}}));
    await page.route('https://api.openf1.org/v1/**', route => route.fulfill({json:[]}));
    await page.locator('#refreshButton').click();
    await page.waitForFunction(() => document.querySelector('#sourceBadge').textContent === 'Data unavailable');
    assert.equal(await page.locator('#driverStandings tr').count(),0);
    assert.equal(await page.locator('#constructorStandings tr').count(),0);
    assert.equal(await page.locator('.race-card').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Browser checks passed: saved light/dark theme, canvas redraw, standings, stints, filtering, 984 lap rows, desktop/mobile overflow, sectors, empty API responses without fallback.');
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
