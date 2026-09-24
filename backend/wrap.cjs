const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

if (!code.includes('ErrorBoundary')) {
  code = code.replace(
    `import ExamRoom from './pages/ExamRoom';`,
    `import ExamRoom from './pages/ExamRoom';\nimport ErrorBoundary from './components/ErrorBoundary';`
  );
  code = code.replace(
    `<ExamRoom />`,
    `<ErrorBoundary><ExamRoom /></ErrorBoundary>`
  );
  fs.writeFileSync('src/App.tsx', code);
  console.log('Wrapped');
}
