(async () => {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({identifier: 'admin@example.com', password: 'admin'})
  }).then(r => r.json());
  
  const token = loginRes.token;
  const headers = { Authorization: `Bearer ${token}` };
  
  const apis = [
    '/api/admin/exams',
    '/api/admin/students',
    '/api/admin/admins',
    '/api/admin/results',
    '/api/admin/departments',
    '/api/admin/blocked-students'
  ];
  
  for (const api of apis) {
    const res = await fetch(`http://localhost:3000${api}`, { headers });
    console.log(`${api} - ${res.status}`);
    if (!res.ok) {
      console.log(await res.text());
    }
  }
})();
