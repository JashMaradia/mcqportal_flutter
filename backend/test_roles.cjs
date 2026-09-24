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
  
  // Try to click on the Roles tab if it exists
  try {
    const rolesBtn = await page.$x("//button[contains(., 'Roles')]");
    if (rolesBtn.length > 0) {
      await rolesBtn[0].click();
      await new Promise(r => setTimeout(r, 1000));
    }
  } catch (e) {
    console.log("Could not click roles tab", e);
  }
  
  try {
    const adminsBtn = await page.$x("//button[contains(., 'Admins')]");
    if (adminsBtn.length > 0) {
      await adminsBtn[0].click();
      await new Promise(r => setTimeout(r, 1000));
    }
  } catch (e) {
    console.log("Could not click admins tab", e);
  }
  
  await browser.close();
})();
