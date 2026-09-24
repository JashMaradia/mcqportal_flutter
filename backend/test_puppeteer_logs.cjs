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
  page.on('response', async (response) => {
    if (response.url().includes('/api/')) {
      const text = await response.text().catch(() => '');
      if (text.startsWith('<')) {
        console.log(`[HTML_RESPONSE] ${response.url()}`);
      }
    }
  });

  await page.goto('http://localhost:3000/');
  await page.waitForSelector('input[type="text"]');
  await page.type('input[type="text"]', 'admin@example.com');
  await page.type('input[type="password"]', 'admin');
  await page.click('button[type="submit"]');

  await new Promise(r => setTimeout(r, 4000));
  
  await browser.close();
})();
