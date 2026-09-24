const fs = require('fs');
let code = fs.readFileSync('src/pages/StudentDashboard.tsx', 'utf8');
let lines = code.split('\n');

lines[384] = "                          );";
lines[388] = "                  );";
lines[477] = "                  ) : 'Save Profile'}";

fs.writeFileSync('src/pages/StudentDashboard.tsx', lines.join('\n'));
console.log('Fixed lines');
