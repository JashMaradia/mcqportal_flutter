const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('response', async (response) => {
    if (response.url().includes('/api/')) {
      const text = await response.text().catch(() => 'could not read text');
      if (text.startsWith('<')) {
        console.log(`[HTML_RESPONSE] ${response.url()} -> ${text.substring(0, 100)}`);
      }
    }
  });

  await page.goto('http://localhost:3000/admin');
  
  await new Promise(r => setTimeout(r, 2000));
  await browser.close();
})();
