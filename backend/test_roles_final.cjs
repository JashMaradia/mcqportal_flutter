const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('[PAGE ERROR]', msg.text());
  });
  
  await page.goto('http://localhost:3000/');
  await page.waitForSelector('input[type="text"]');
  await page.type('input[type="text"]', 'admin@example.com');
  await page.type('input[type="password"]', 'admin');
  await page.click('button[type="submit"]');

  await new Promise(r => setTimeout(r, 2000));
  
  console.log('Testing Roles Tab...');
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Roles');
    if (btn) btn.click();
  });
  await new Promise(r => setTimeout(r, 2000));
  let html = await page.evaluate(() => document.body.innerHTML);
  if (html.includes('Test') && html.includes('SuperAdmin') && html.includes('Role Name')) {
    console.log('[SUCCESS] Roles visible in DOM!');
  } else {
    console.log('[ERROR] Roles missing. Here is the snapshot of the loaded page:\n');
    console.log(html.substring(0, 500));
  }

  await browser.close();
})();
