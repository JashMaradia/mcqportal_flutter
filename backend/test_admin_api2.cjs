const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('response', async (response) => {
    if (response.url().includes('/api/')) {
      const text = await response.text().catch(() => '');
      if (text.startsWith('<')) {
        console.log(`[HTML_RESPONSE] ${response.url()} -> ${text.substring(0, 50)}`);
      }
    }
  });

  await page.goto('http://localhost:3000/');
  await page.type('input[type="text"]', 'admin@example.com');
  await page.type('input[type="password"]', 'admin');
  await page.click('button[type="submit"]');

  await new Promise(r => setTimeout(r, 2000));
  await browser.close();
})();
