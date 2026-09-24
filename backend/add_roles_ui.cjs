const fs = require('fs');

let code = fs.readFileSync('src/pages/AdminDashboard.tsx', 'utf8');

// Add 'roles' to the activeTab state
code = code.replace(
  "useState<'exams' | 'results' | 'students' | 'admins' | 'departments' | 'live' | 'blocked' | 'maintenance'>('exams');",
  "useState<'exams' | 'results' | 'students' | 'admins' | 'departments' | 'roles' | 'live' | 'blocked' | 'maintenance'>('exams');"
);

// Add 'roles' to the tabs array
code = code.replace(
  "['exams', 'results', 'students', 'admins', 'departments', 'live', 'blocked', 'maintenance']",
  "['exams', 'results', 'students', 'admins', 'roles', 'departments', 'live', 'blocked', 'maintenance']"
);

// Add states for roles
const statesToAdd = `
  const [roles, setRoles] = useState<any[]>([]);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);
  const [roleForm, setRoleForm] = useState({ name: '', permissions: [] as string[] });
`;
code = code.replace(
  "const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState(false);",
  "const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState(false);\n" + statesToAdd
);

// Add fetch for roles in useEffect
const fetchRolesStr = `
      fetch('/api/admin/roles', { headers: { Authorization: \`Bearer \${token}\` } })
        .then(res => res.json())
        .then(data => { if (Array.isArray(data)) setRoles(data); }),
`;
code = code.replace(
  "fetch('/api/admin/admins'",
  fetchRolesStr + "\n      fetch('/api/admin/admins'"
);

// Add handler for saving role
const saveRoleHandler = `
  const handleSaveRole = async () => {
    try {
      const url = editingRole ? \`/api/admin/roles/\${editingRole.id}\` : '/api/admin/roles';
      const method = editingRole ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${getAuthToken()}\`
        },
        body: JSON.stringify(roleForm)
      });
      if (res.ok) {
        toast.success(\`Role \${editingRole ? 'updated' : 'created'} successfully\`);
        setIsRoleModalOpen(false);
        // Refresh roles
        const data = await fetch('/api/admin/roles', { headers: { Authorization: \`Bearer \${getAuthToken()}\` } }).then(r => r.json());
        if (Array.isArray(data)) setRoles(data);
      } else {
        toast.error('Failed to save role');
      }
    } catch (e) {
      toast.error('An error occurred');
    }
  };

  const handleDeleteRole = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this role?')) return;
    try {
      const res = await fetch(\`/api/admin/roles/\${id}\`, {
        method: 'DELETE',
        headers: { Authorization: \`Bearer \${getAuthToken()}\` }
      });
      if (res.ok) {
        toast.success('Role deleted');
        setRoles(roles.filter(r => r.id !== id));
      }
    } catch(e) { toast.error('Failed to delete role'); }
  };
`;
code = code.replace(
  "const handleDeleteAdmin = async (id: string) => {",
  saveRoleHandler + "\n  const handleDeleteAdmin = async (id: string) => {"
);

fs.writeFileSync('src/pages/AdminDashboard.tsx', code);
console.log('Roles UI hooks injected');
