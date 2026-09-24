(async () => {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({identifier: 'admin@example.com', password: 'admin'})
  }).then(r => r.json());
  
  const exams = await fetch('http://localhost:3000/api/admin/exams', {
    headers: { Authorization: `Bearer ${loginRes.token}` }
  });
  console.log(await exams.text());
})();
