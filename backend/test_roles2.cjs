const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('[PAGE ERROR]', msg.text());
  });
  page.on('pageerror', err => {
    console.log('[PAGE EXCEPTION]', err.toString());
  });

  await page.goto('http://localhost:3000/');
  await page.waitForSelector('input[type="text"]');
  await page.type('input[type="text"]', 'admin@example.com');
  await page.type('input[type="password"]', 'admin');
  await page.click('button[type="submit"]');

  await new Promise(r => setTimeout(r, 2000));
  
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const roleBtn = btns.find(b => b.textContent.includes('Roles'));
    if (roleBtn) roleBtn.click();
  });
  await new Promise(r => setTimeout(r, 1000));
  
  await browser.close();
})();
