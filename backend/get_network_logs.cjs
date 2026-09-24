const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('response', async (response) => {
    if (response.url().includes('/api/')) {
      const status = response.status();
      const text = await response.text().catch(() => 'could not read text');
      console.log(`[NETWORK] ${response.url()} -> ${status}`);
      if (status !== 200) {
         console.log(`   [BODY] ${text.substring(0, 100)}`);
      }
    }
  });

  page.on('pageerror', err => {
    console.error('[PAGE_ERROR]', err.toString());
  });
  page.on('console', msg => {
    if (msg.type() === 'error') {
       console.log('[CONSOLE_ERROR]', msg.text());
    }
  });

  await page.goto('http://localhost:3000/');
  
  // Try to login
  await page.type('input[type="text"]', 'admin@example.com');
  await page.type('input[type="password"]', 'admin');
  await page.click('button[type="submit"]');

  await new Promise(r => setTimeout(r, 2000));
  await browser.close();
})();
