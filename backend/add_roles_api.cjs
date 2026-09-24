const fs = require('fs');
let server = fs.readFileSync('server.ts', 'utf8');

const rolesAPI = `
  // Role API endpoints
  app.get('/api/admin/roles', authenticate, requirePermission(PERMISSIONS.ROLE_VIEW), async (req, res) => {
    if (mongoose.connection.readyState === 1) {
      const roles = await Role.find().lean();
      return res.json(roles.map(r => ({ ...r, id: r._id.toString() })));
    }
    return res.json([]);
  });

  app.post('/api/admin/roles', authenticate, requirePermission(PERMISSIONS.ROLE_CREATE), async (req, res) => {
    const { name, permissions } = req.body;
    if (!name || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Name and permissions are required' });
    }
    if (mongoose.connection.readyState === 1) {
      const newRole = new Role({ name, permissions });
      await newRole.save();
      return res.json({ ...newRole.toObject(), id: newRole._id.toString() });
    }
    return res.json({ id: 'dummy', name, permissions });
  });

  app.put('/api/admin/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLE_UPDATE), async (req, res) => {
    const { name, permissions } = req.body;
    if (!name || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Name and permissions are required' });
    }
    if (mongoose.connection.readyState === 1) {
      const updated = await Role.findByIdAndUpdate(req.params.id, { name, permissions }, { new: true }).lean();
      if (!updated) return res.status(404).json({ error: 'Role not found' });
      return res.json({ ...updated, id: updated._id.toString() });
    }
    return res.json({ id: req.params.id, name, permissions });
  });

  app.delete('/api/admin/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLE_DELETE), async (req, res) => {
    if (mongoose.connection.readyState === 1) {
      await Role.findByIdAndDelete(req.params.id);
      return res.json({ success: true });
    }
    return res.json({ success: true });
  });

`;

if (!server.includes("app.get('/api/admin/roles'")) {
  server = server.replace(
    "app.post('/api/admin/admins',",
    rolesAPI + "  app.post('/api/admin/admins',"
  );
  fs.writeFileSync('server.ts', server);
  console.log("Added roles API");
} else {
  console.log("Roles API already present");
}
