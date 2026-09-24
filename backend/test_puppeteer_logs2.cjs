const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('requestfailed', request => {
    console.log(`[REQUEST FAILED] ${request.url()} - ${request.failure()?.errorText || request.response()?.status()}`);
  });
  
  page.on('response', response => {
    if (response.status() === 404) {
      console.log(`[404 NOT FOUND] ${response.url()}`);
    }
  });

  await page.goto('http://localhost:3000/');
  await page.waitForSelector('input[type="text"]');
  await page.type('input[type="text"]', 'admin@example.com');
  await page.type('input[type="password"]', 'admin');
  await page.click('button[type="submit"]');

  await new Promise(r => setTimeout(r, 2000));
  await browser.close();
})();
