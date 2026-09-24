const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  let errors = 0;
  page.on('pageerror', err => {
    console.error('PAGE ERROR:', err.toString());
    errors++;
  });
  
  await page.goto('http://localhost:3000/');
  await new Promise(r => setTimeout(r, 1500));
  
  const title = await page.title();
  console.log('Title:', title);
  
  const bodyText = await page.evaluate(() => document.body.innerText);
  console.log('Body snippet:', bodyText.substring(0, 100).replace(/\n/g, ' '));
  
  console.log('Errors:', errors);
  await browser.close();
})();
