const fs = require('fs');

let app = fs.readFileSync('src/App.tsx', 'utf8');

// Wrap everything inside <BrowserRouter> with <AppWrapper>
app = app.replace(
  '<BrowserRouter>',
  '<BrowserRouter>\n      <AppWrapper>'
);
app = app.replace(
  '</BrowserRouter>',
  '      </AppWrapper>\n    </BrowserRouter>'
);

fs.writeFileSync('src/App.tsx', app);
console.log('Added AppWrapper to App.tsx');
