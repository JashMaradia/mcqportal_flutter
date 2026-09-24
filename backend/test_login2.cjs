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
  await new Promise(r => setTimeout(r, 2000));
  const html = await page.evaluate(() => document.body.innerHTML);
  if (html.includes('Unexpected token')) console.log('[ERROR FOUND IN DOM]', html);
  
  await browser.close();
})();
