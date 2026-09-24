(async () => {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({identifier: 'admin@example.com', password: 'admin'})
  }).then(r => r.json());
  
  console.log('Login:', loginRes);
  
  const exams = await fetch('http://localhost:3000/api/admin/exams', {
    headers: { Authorization: `Bearer ${loginRes.token}` }
  });
  console.log('Exams status:', exams.status);
  console.log(await exams.text());
  
  const perms = await fetch('http://localhost:3000/api/admin/me/permissions', {
    headers: { Authorization: `Bearer ${loginRes.token}` }
  });
  console.log('Perms status:', perms.status);
  console.log(await perms.text());
})();
