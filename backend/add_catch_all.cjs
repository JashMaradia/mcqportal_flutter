const fs = require('fs');
let app = fs.readFileSync('src/App.tsx', 'utf8');
app = app.replace(
  '</Routes>',
  '        <Route path="*" element={<Navigate to="/" replace />} />\n      </Routes>'
);
fs.writeFileSync('src/App.tsx', app);
console.log('Added catch-all route');
