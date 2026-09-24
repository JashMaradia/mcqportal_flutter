import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.error('PAGE ERROR:', err.toString()));
  
  await page.goto('http://localhost:3000/');
  
  await page.evaluate(() => {
    localStorage.setItem('token', 'fake_token');
    localStorage.setItem('user', JSON.stringify({id: "1", role: "admin", name: "System Admin", email: "admin@example.com"}));
  });
  
  await page.goto('http://localhost:3000/admin');
  
  await new Promise(r => setTimeout(r, 2000));
  
  await browser.close();
})();
