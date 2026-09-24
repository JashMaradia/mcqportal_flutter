const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('console', msg => {
    console.log('[CONSOLE]', msg.type(), msg.text());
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
  console.log('Clicking Roles tab...');
  
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const roleBtn = btns.find(b => b.textContent.trim() === 'Roles');
    if (roleBtn) {
      console.log('Found Roles tab button, clicking...');
      roleBtn.click();
    } else {
      console.log('Could not find Roles tab button');
    }
  });
  await new Promise(r => setTimeout(r, 2000));
  
  await browser.close();
})();
