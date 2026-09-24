const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.error('PAGE ERROR:', err.toString()));
  
  await page.goto('http://localhost:3000/');
  
  // Wait for React to render
  await new Promise(r => setTimeout(r, 1000));
  
  // Get real token
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({identifier: 'admin@example.com', password: 'admin'})
  }).then(r => r.json());
  
  await page.evaluate((data) => {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
  }, loginRes);
  
  await page.goto('http://localhost:3000/admin');
  
  await new Promise(r => setTimeout(r, 3000));
  
  // dump html
  const html = await page.evaluate(() => document.body.innerHTML);
  console.log('HTML:', html.substring(0, 1000));
  
  await browser.close();
})();
