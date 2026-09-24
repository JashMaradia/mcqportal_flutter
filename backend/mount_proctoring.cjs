const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

if (!code.includes('proctoringRoutes')) {
  // Add import at the top
  const importStatement = "import proctoringRoutes from './src/routes/proctoring.js';\n";
  code = code.replace('import { Admin,', importStatement + 'import { Admin,');

  // Mount it before app.all('/api/*'
  const mountStatement = `  app.use('/api/proctoring', authenticate, proctoringRoutes);\n`;
  code = code.replace(
    "  app.all('/api/*',",
    mountStatement + "\n  app.all('/api/*',"
  );
  
  fs.writeFileSync('server.ts', code);
  console.log('Mounted proctoring routes');
}
