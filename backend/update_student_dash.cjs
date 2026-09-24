const fs = require('fs');
let code = fs.readFileSync('src/pages/StudentDashboard.tsx', 'utf8');

code = code.replace(
  '        data.forEach((ex: any) => {',
  '        data.forEach((ex: any) => {\n          if (ex.status === "active" && ex.attempt_status !== "submitted") {'
);
code = code.replace(
  '          try { fetch(`/api/exam/${ex.id || ex._id}/enter`, { method: "POST", headers: { Authorization: `Bearer ${getAuthToken()}` } }).catch(() => {}); } catch(e) {}',
  '            try { fetch(`/api/exam/${ex.id || ex._id}/enter`, { method: "POST", headers: { Authorization: `Bearer ${getAuthToken()}` } }).catch(() => {}); } catch(e) {}\n          }'
);

fs.writeFileSync('src/pages/StudentDashboard.tsx', code);
console.log('Updated StudentDashboard.tsx to only enter active non-submitted exams');
