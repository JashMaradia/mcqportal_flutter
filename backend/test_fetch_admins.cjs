(async () => {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({identifier: 'admin@example.com', password: 'admin'})
  }).then(r => r.json());
  
  const token = loginRes.token;

  let res = await fetch(`http://localhost:3000/api/admin/admins`, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  console.log("admins API response type:", typeof JSON.parse(text), Array.isArray(JSON.parse(text)));
  console.log("admins API text:", text);
})();
