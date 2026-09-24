const fs = require('fs');
let code = fs.readFileSync('src/pages/AdminDashboard.tsx', 'utf8');

const PERMISSIONS = [
  // Student
  'student:view', 'student:create', 'student:delete', 'student:bulk_delete', 'student:view_blocked', 'student:block', 'student:unblock',
  // Exam
  'exam:view', 'exam:create', 'exam:view_details', 'exam:update_status', 'exam:delete', 'exam:assign_students',
  // Question
  'question:create', 'question:delete',
  // Result
  'result:view', 'result:view_details', 'result:delete', 'result:bulk_delete',
  // Admin & Role
  'admin:view', 'admin:create', 'admin:reset_password', 'admin:delete',
  'role:view', 'role:create', 'role:update', 'role:delete',
  // Department
  'department:view', 'department:toggle', 'department:update_schedule',
  // System
  'system:view_metrics', 'system:view_maintenance', 'system:toggle_maintenance'
];

const rolesJsx = `
            {activeTab === 'roles' && has('role:view') && (
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="py-4 px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Role Name</th>
                        <th className="py-4 px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Permissions</th>
                        <th className="py-4 px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {roles.map((role) => (
                        <tr key={role.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 px-6 text-sm font-medium text-slate-900">{role.name}</td>
                          <td className="py-4 px-6 text-sm text-slate-500">
                            <div className="flex flex-wrap gap-1">
                              {role.permissions?.slice(0, 3).map((p: string) => (
                                <span key={p} className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-xs">{p}</span>
                              ))}
                              {role.permissions?.length > 3 && (
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-xs">+{role.permissions.length - 3}</span>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-6 text-sm text-right">
                            {has('role:update') && (
                              <button onClick={() => { setEditingRole(role); setRoleForm({ name: role.name, permissions: role.permissions || [] }); setIsRoleModalOpen(true); }} className="text-indigo-600 hover:text-indigo-900 mx-2">Edit</button>
                            )}
                            {has('role:delete') && (
                              <button onClick={() => handleDeleteRole(role.id)} className="text-red-600 hover:text-red-900">Delete</button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {roles.length === 0 && (
                        <tr>
                          <td colSpan={3} className="py-8 text-center text-slate-500">No roles found</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
`;

code = code.replace(
  "{activeTab === 'admins' && has('admin:view') && (",
  rolesJsx + "\n            {activeTab === 'admins' && has('admin:view') && ("
);

const rolesBtnJsx = `
            {activeTab === 'roles' && has('role:view') && ( has('role:create') && (<button onClick={() => { setEditingRole(null); setRoleForm({ name: '', permissions: [] }); setIsRoleModalOpen(true); }} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm"><Plus className="w-4 h-4" /> Add Role</button>) )}
`;
code = code.replace(
  "{activeTab === 'admins' && has('admin:view') && ( has('admin:create') && (<button onClick={() => setIsAddAdminModalOpen(true)}",
  rolesBtnJsx + "\n            {activeTab === 'admins' && has('admin:view') && ( has('admin:create') && (<button onClick={() => setIsAddAdminModalOpen(true)}"
);

const roleModalJsx = `
      {isRoleModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center shrink-0">
              <h2 className="text-xl font-semibold text-slate-900">{editingRole ? 'Edit Role' : 'Create Role'}</h2>
              <button onClick={() => setIsRoleModalOpen(false)} className="text-slate-400 hover:text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Role Name</label>
                  <input
                    type="text"
                    value={roleForm.name}
                    onChange={e => setRoleForm({ ...roleForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                    placeholder="e.g. Sub-Admin"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Permissions</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {${JSON.stringify(PERMISSIONS)}.map(perm => (
                      <label key={perm} className="flex items-start gap-2 cursor-pointer p-2 rounded hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={roleForm.permissions.includes(perm)}
                          onChange={e => {
                            if (e.target.checked) {
                              setRoleForm({ ...roleForm, permissions: [...roleForm.permissions, perm] });
                            } else {
                              setRoleForm({ ...roleForm, permissions: roleForm.permissions.filter(p => p !== perm) });
                            }
                          }}
                          className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                        />
                        <span className="text-sm text-slate-600">{perm}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="p-6 border-t border-slate-100 flex justify-end gap-3 shrink-0">
              <button
                onClick={() => setIsRoleModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveRole}
                disabled={!roleForm.name}
                className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
              >
                {editingRole ? 'Save Changes' : 'Create Role'}
              </button>
            </div>
          </div>
        </div>
      )}
`;

code = code.replace(
  "{isAddAdminModalOpen && (",
  roleModalJsx + "\n      {isAddAdminModalOpen && ("
);

fs.writeFileSync('src/pages/AdminDashboard.tsx', code);
console.log('Roles JSX injected');
