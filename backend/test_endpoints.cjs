(async () => {
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({identifier: 'admin@example.com', password: 'admin'})
  }).then(r => r.json());
  
  const token = loginRes.token;

  console.log("Fetching /api/admin/roles");
  let res = await fetch(`http://localhost:3000/api/admin/roles`, { headers: { Authorization: `Bearer ${token}` } });
  console.log("roles status", res.status);
  console.log("roles text", await res.text());

  console.log("Fetching /api/admin/admins");
  res = await fetch(`http://localhost:3000/api/admin/admins`, { headers: { Authorization: `Bearer ${token}` } });
  console.log("admins status", res.status);
  console.log("admins text", (await res.text()).substring(0, 50));
  
  // try saving a role
  console.log("POST /api/admin/roles");
  res = await fetch(`http://localhost:3000/api/admin/roles`, { 
    method: 'POST', 
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test', permissions: ['student:view'] })
  });
  console.log("post roles status", res.status);
  console.log("post roles text", await res.text());
})();
