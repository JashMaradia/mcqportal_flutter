const fs = require('fs');
let code = fs.readFileSync('src/pages/AdminDashboard.tsx', 'utf8');

const blockedButtonHtml = `
            {activeTab === 'blocked' && (
              <button onClick={() => {
                const enr = prompt("Enter Enrollment Number to block:");
                if (!enr) return;
                const reason = prompt("Enter Reason (optional):");
                fetch('/api/admin/blocked-students', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: \`Bearer \${getAuthToken()}\` },
                  body: JSON.stringify({ enrollment_number: enr, reason })
                }).then(res => {
                  if (res.ok) {
                    toast.success('Student blocked');
                    fetchBlockedStudents();
                  } else {
                    toast.error('Failed to block student');
                  }
                });
              }} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Block Student
              </button>
            )}`;

code = code.replace(
  "{activeTab === 'students' && (",
  blockedButtonHtml + "\n            {activeTab === 'students' && ("
);

const blockedContentHtml = `
            {activeTab === 'blocked' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-center bg-white gap-4">
                  <h2 className="font-bold tracking-tight text-slate-800">Blocked Students</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50">
                        <th className="px-4 py-3 sm:px-6 sm:py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">Enrollment No.</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">Reason</th>
                        <th className="px-4 py-3 sm:px-6 sm:py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {blockedStudents.map((b) => (
                        <tr key={b.enrollment_number} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-0">
                          <td className="px-4 py-3 sm:px-6 sm:py-4 font-medium text-slate-800">{b.enrollment_number}</td>
                          <td className="px-4 py-3 sm:px-6 sm:py-4 text-slate-600">{b.reason || '-'}</td>
                          <td className="px-4 py-3 sm:px-6 sm:py-4 text-right">
                            <button onClick={() => {
                              if (!confirm('Unblock this student?')) return;
                              fetch(\`/api/admin/blocked-students/\${b.enrollment_number}\`, {
                                method: 'DELETE',
                                headers: { Authorization: \`Bearer \${getAuthToken()}\` }
                              }).then(res => {
                                if (res.ok) {
                                  toast.success('Student unblocked');
                                  fetchBlockedStudents();
                                } else {
                                  toast.error('Failed to unblock student');
                                }
                              });
                            }} className="text-sm font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-lg transition-colors">
                              Unblock
                            </button>
                          </td>
                        </tr>
                      ))}
                      {blockedStudents.length === 0 && (
                        <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-500">No blocked students found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
`;

code = code.replace(
  "{activeTab === 'students' && (",
  blockedContentHtml + "\n            {activeTab === 'students' && ("
);

fs.writeFileSync('src/pages/AdminDashboard.tsx', code);
console.log('Added blocked UI');
