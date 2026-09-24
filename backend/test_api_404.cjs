(async () => {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({identifier: 'admin@example.com', password: 'admin'})
  }).then(r => r.json());
  
  const token = loginRes.token;
  const res = await fetch(`http://localhost:3000/api/admin/exams/exam1`, { headers: { Authorization: `Bearer ${token}` } });
  console.log(res.status);
  console.log(await res.text());
})();
