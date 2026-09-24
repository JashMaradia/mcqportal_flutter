const fs = require('fs');
let code = fs.readFileSync('src/pages/AdminDashboard.tsx', 'utf8');

code = code.replace(
  "const [activeTab, setActiveTab] = useState<'exams' | 'results' | 'students' | 'admins' | 'departments' | 'live'>('exams');",
  "const [activeTab, setActiveTab] = useState<'exams' | 'results' | 'students' | 'admins' | 'departments' | 'live' | 'blocked'>('exams');\n  const [blockedStudents, setBlockedStudents] = useState<any[]>([]);"
);

code = code.replace(
  "{['exams', 'results', 'students', 'admins', 'departments', 'live'].map((tab) => (",
  "{['exams', 'results', 'students', 'admins', 'departments', 'live', 'blocked'].map((tab) => ("
);

// Add fetchBlocked function inside AdminDashboard
const fetchBlockedFn = `
  const fetchBlockedStudents = async () => {
    try {
      const res = await fetch('/api/admin/blocked-students', { headers: { Authorization: \`Bearer \${getAuthToken()}\` } });
      if (res.ok) setBlockedStudents(await res.json());
    } catch (e) { console.error(e); }
  };
`;

code = code.replace(
  "const fetchStudents = async () => {",
  fetchBlockedFn + "\n  const fetchStudents = async () => {"
);

// Add to interval
code = code.replace(
  "if (activeTab === 'departments') fetchDepartments();",
  "if (activeTab === 'departments') fetchDepartments();\n      if (activeTab === 'blocked') fetchBlockedStudents();"
);

fs.writeFileSync('src/pages/AdminDashboard.tsx', code);
console.log('Added blocked tab state and fetch');
