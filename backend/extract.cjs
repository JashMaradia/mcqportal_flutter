const fs = require('fs');
const mapFiles = fs.readdirSync('/tmp').filter(f => f.includes('esbuild') && f.endsWith(''));
for (const f of mapFiles) {
  try {
    const data = fs.readFileSync('/tmp/' + f, 'utf8');
    if (data.includes('AdminDashboard')) {
      console.log("Found in", f);
    }
  } catch (e) {}
}
