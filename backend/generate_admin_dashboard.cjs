const fs = require('fs');

const code = `import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router';
import { LogOut, Plus, Clock, FileText, X, RefreshCw, Download, Trash2, Key } from 'lucide-react';
import { clearAuthToken, clearAuthUser, getAuthToken, getAuthUser } from '../utils';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'exams' | 'results' | 'students' | 'admins'>('exams');
  
  const [exams, setExams] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  
  const [loading, setLoading] = useState(true);

  // Filters
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [studentDepartmentFilter, setStudentDepartmentFilter] = useState('All');
  
  const [resultSearchTerm, setResultSearchTerm] = useState('');
  const [selectedExamFilter, setSelectedExamFilter] = useState('All');
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState('All');
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState('All');

  // Modals
  const [isCreateExamModalOpen, setIsCreateExamModalOpen] = useState(false);
  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordModalAdminId, setPasswordModalAdminId] = useState('');

  // Forms
  const [examForm, setExamForm] = useState({ title: '', subject: '', duration_minutes: 60, start_time: '', end_time: '' });
  const [studentForm, setStudentForm] = useState({ name: '', enrollment_number: '', department: '', division: '' });
  const [adminForm, setAdminForm] = useState({ name: '', email: '', password: '' });
  const [newPassword, setNewPassword] = useState('');

  // Bulk actions
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedResultIds, setSelectedResultIds] = useState<string[]>([]);

  useEffect(() => {
    const token = getAuthToken();
    const user = getAuthUser();
    if (!token || user?.role !== 'admin') {
      navigate('/admin/login');
      return;
    }
    fetchData();
  }, [navigate]);

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchExams(), fetchStudents(), fetchAdmins(), fetchResults()]);
    setLoading(false);
  };

  const fetchExams = async () => {
    try {
      const res = await fetch('/api/admin/exams', { headers: { Authorization: \`Bearer \${getAuthToken()}\` } });
      if (res.ok) setExams(await res.json());
    } catch (e) { console.error(e); }
  };

  const fetchStudents = async () => {
    try {
      const res = await fetch('/api/admin/students', { headers: { Authorization: \`Bearer \${getAuthToken()}\` } });
      if (res.ok) setStudents(await res.json());
    } catch (e) { console.error(e); }
  };

  const fetchAdmins = async () => {
    try {
      const res = await fetch('/api/admin/admins', { headers: { Authorization: \`Bearer \${getAuthToken()}\` } });
      if (res.ok) setAdmins(await res.json());
    } catch (e) { console.error(e); }
  };

  const fetchResults = async () => {
    try {
      const res = await fetch('/api/admin/results', { headers: { Authorization: \`Bearer \${getAuthToken()}\` } });
      if (res.ok) setResults(await res.json());
    } catch (e) { console.error(e); }
  };

  const handleSignOut = () => {
    clearAuthToken();
    clearAuthUser();
    navigate('/admin/login');
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/exams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${getAuthToken()}\`
        },
        body: JSON.stringify(examForm)
      });
      if (res.ok) {
        toast.success('Exam created successfully');
        setIsCreateExamModalOpen(false);
        setExamForm({ title: '', subject: '', duration_minutes: 60, start_time: '', end_time: '' });
        fetchExams();
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to create exam');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${getAuthToken()}\`
        },
        body: JSON.stringify(studentForm)
      });
      if (res.ok) {
        toast.success('Student added successfully');
        setIsAddStudentModalOpen(false);
        setStudentForm({ name: '', enrollment_number: '', department: '', division: '' });
        fetchStudents();
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to add student');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/admins', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${getAuthToken()}\`
        },
        body: JSON.stringify(adminForm)
      });
      if (res.ok) {
        toast.success('Admin added successfully');
        setIsAddAdminModalOpen(false);
        setAdminForm({ name: '', email: '', password: '' });
        fetchAdmins();
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to add admin');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${getAuthToken()}\`
        },
        body: JSON.stringify({ adminId: passwordModalAdminId, newPassword })
      });
      if (res.ok) {
        toast.success('Password updated');
        setIsPasswordModalOpen(false);
        setNewPassword('');
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to update password');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleDeleteExam = async (id: string) => {
    if (!confirm('Are you sure you want to delete this exam?')) return;
    try {
      const res = await fetch(\`/api/admin/exams/\${id}\`, {
        method: 'DELETE',
        headers: { Authorization: \`Bearer \${getAuthToken()}\` }
      });
      if (res.ok) {
        toast.success('Exam deleted');
        fetchExams();
      } else toast.error('Failed to delete exam');
    } catch (e) { toast.error('Error deleting exam'); }
  };

  const handleDeleteStudent = async (id: string) => {
    if (!confirm('Are you sure you want to delete this student?')) return;
    try {
      const res = await fetch(\`/api/admin/students/\${id}\`, {
        method: 'DELETE',
        headers: { Authorization: \`Bearer \${getAuthToken()}\` }
      });
      if (res.ok) {
        toast.success('Student deleted');
        fetchStudents();
      } else toast.error('Failed to delete student');
    } catch (e) { toast.error('Error deleting student'); }
  };

  const handleDeleteAdmin = async (id: string) => {
    if (!confirm('Are you sure you want to delete this admin?')) return;
    try {
      const res = await fetch(\`/api/admin/admins/\${id}\`, {
        method: 'DELETE',
        headers: { Authorization: \`Bearer \${getAuthToken()}\` }
      });
      if (res.ok) {
        toast.success('Admin deleted');
        fetchAdmins();
      } else toast.error('Failed to delete admin');
    } catch (e) { toast.error('Error deleting admin'); }
  };

  const handleBulkDeleteStudents = async () => {
    if (!confirm(\`Are you sure you want to delete \${selectedStudentIds.length} students?\`)) return;
    try {
      const res = await fetch('/api/admin/students/bulk', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${getAuthToken()}\`
        },
        body: JSON.stringify({ ids: selectedStudentIds })
      });
      if (res.ok) {
        toast.success('Students deleted');
        setSelectedStudentIds([]);
        fetchStudents();
      } else toast.error('Failed to delete students');
    } catch (e) { toast.error('Error deleting students'); }
  };

  const handleBulkDeleteResults = async () => {
    if (!confirm(\`Are you sure you want to delete \${selectedResultIds.length} results?\`)) return;
    try {
      const res = await fetch('/api/admin/results/bulk', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: \`Bearer \${getAuthToken()}\`
        },
        body: JSON.stringify({ ids: selectedResultIds })
      });
      if (res.ok) {
        toast.success('Results deleted');
        setSelectedResultIds([]);
        fetchResults();
      } else toast.error('Failed to delete results');
    } catch (e) { toast.error('Error deleting results'); }
  };

  const handleDownloadExcel = () => {
    const dataToExport = filteredResults.map(r => ({
      Student: r.studentName || 'Unknown',
      'Enrollment No': r.enrollment_number || 'N/A',
      Department: r.studentDepartment || 'N/A',
      Exam: r.examTitle || 'Unknown',
      Score: r.score,
      Status: r.status,
      'Joined At': r.joined_at ? format(new Date(r.joined_at), 'PP p') : 'N/A',
      'Submitted At': r.submitted_at ? format(new Date(r.submitted_at), 'PP p') : 'N/A',
    }));
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Results');
    XLSX.writeFile(workbook, 'student_results.xlsx');
  };

  const handleDownloadPDF = () => {
    const doc = new jsPDF();
    doc.text('Student Results', 14, 15);
    const tableColumn = ["Student", "Enrollment No", "Dept", "Exam", "Score", "Status"];
    const tableRows = filteredResults.map(r => [
      r.studentName || 'Unknown',
      r.enrollment_number || 'N/A',
      r.studentDepartment || 'N/A',
      r.examTitle || 'Unknown',
      r.score,
      r.status
    ]);
    (doc as any).autoTable({
      head: [tableColumn],
      body: tableRows,
      startY: 20,
    });
    doc.save('student_results.pdf');
  };

  const departments = Array.from(new Set(students.map(s => s.department).filter(Boolean)));
  const divisions = Array.from(new Set(students.map(s => s.division).filter(Boolean)));

  const filteredStudents = students.filter(s => {
    if (studentDepartmentFilter !== 'All' && s.department !== studentDepartmentFilter) return false;
    if (studentSearchTerm && !s.enrollment_number?.toLowerCase().includes(studentSearchTerm.toLowerCase())) return false;
    return true;
  });

  const filteredResults = results.filter(r => {
    if (selectedExamFilter !== 'All' && r.exam_id !== selectedExamFilter) return false;
    if (selectedDepartmentFilter !== 'All' && r.studentDepartment !== selectedDepartmentFilter) return false;
    if (selectedDivisionFilter !== 'All' && r.studentDivision !== selectedDivisionFilter) return false;
    if (resultSearchTerm && !r.enrollment_number?.toLowerCase().includes(resultSearchTerm.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                <FileText className="w-5 h-5 text-white" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">Exam Portal - Admin</h1>
            </div>
            <div className="flex items-center gap-4">
              <button onClick={fetchData} className="text-slate-500 hover:text-slate-700 transition-colors" title="Refresh">
                <RefreshCw className="w-5 h-5" />
              </button>
              <button 
                onClick={handleSignOut}
                className="flex items-center gap-2 text-slate-500 hover:text-slate-700 transition-colors text-sm font-medium"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-[1400px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
          <div className="bg-slate-100 p-1 rounded-xl inline-flex shadow-sm">
            {['exams', 'results', 'students', 'admins'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab as any)}
                className={\`py-2 px-6 rounded-lg text-sm font-semibold transition-all \${
                  activeTab === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }\`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          <div>
            {activeTab === 'exams' && (
              <button onClick={() => setIsCreateExamModalOpen(true)} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Create Exam
              </button>
            )}
            {activeTab === 'students' && (
              <button onClick={() => setIsAddStudentModalOpen(true)} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Add Student
              </button>
            )}
            {activeTab === 'admins' && (
              <button onClick={() => setIsAddAdminModalOpen(true)} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Add Admin
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
          </div>
        ) : (
          <>
            {activeTab === 'exams' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {exams.map(exam => {
                  const start = new Date(exam.start_time);
                  const end = new Date(exam.end_time);
                  const isTimeOver = Date.now() > end.getTime();
                  const isEnded = exam.status === 'completed' || isTimeOver;
                  
                  return (
                    <div key={exam.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col">
                      <div className="flex justify-between items-start mb-1">
                        <h3 className="text-xl font-bold tracking-tight text-slate-900">{exam.title}</h3>
                        {isEnded ? (
                          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-600">ENDED</span>
                        ) : (
                          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700">ACTIVE</span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-slate-500 mb-6">{exam.subject}</p>
                      
                      <div className="space-y-3 mb-6">
                        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
                          <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center">
                            <Clock className="w-4 h-4 text-slate-400" />
                          </div>
                          {exam.duration_minutes} minutes
                        </div>
                        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
                          <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center">
                            <FileText className="w-4 h-4 text-slate-400" />
                          </div>
                          {exam.questions?.reduce((acc: number, q: any) => acc + (q.marks || 1), 0) || 50} marks
                        </div>
                      </div>

                      <div className="text-xs font-medium text-slate-500 bg-[#F8FAFC] p-4 rounded-xl border border-slate-100 space-y-3 mb-6">
                        <div className="flex justify-between">
                          <span className="text-slate-400 uppercase tracking-widest text-[10px]">STARTS</span>
                          <span className="text-slate-700">{format(start, 'MMM d, yyyy h:mm a')}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400 uppercase tracking-widest text-[10px]">ENDS</span>
                          <span className="text-slate-700">{format(end, 'MMM d, yyyy h:mm a')}</span>
                        </div>
                      </div>

                      <div className="mt-auto">
                        {isEnded ? (
                          <button className="w-full text-center text-sm font-semibold text-slate-400 py-3 bg-slate-50 rounded-xl border border-slate-100 cursor-not-allowed">
                            Exam Closed
                          </button>
                        ) : (
                          <div className="flex gap-3">
                            <button className="flex-1 text-center text-sm font-bold text-white py-3 bg-[#0EA5E9] hover:bg-[#0284C7] rounded-xl transition-colors">
                              Restart Exam
                            </button>
                            <Link to={\`/admin/exam/\${exam.id}/builder\`} className="flex-1 text-center text-sm font-bold text-indigo-700 py-3 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors">
                              Manage
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'results' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-center bg-white gap-4">
                  <h2 className="font-bold tracking-tight text-slate-800">Student Results</h2>
                  <div className="flex flex-wrap sm:flex-row gap-2 w-full sm:w-auto items-center">
                    <input 
                      type="text" 
                      placeholder="Search Enrollment No." 
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none w-full sm:w-auto min-w-[200px]"
                      value={resultSearchTerm}
                      onChange={(e) => setResultSearchTerm(e.target.value)}
                    />
                    <select 
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none"
                      value={selectedExamFilter}
                      onChange={(e) => setSelectedExamFilter(e.target.value)}
                    >
                      <option value="All">All Exams</option>
                      {exams.map(ex => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
                    </select>
                    <select 
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none"
                      value={selectedDepartmentFilter}
                      onChange={(e) => setSelectedDepartmentFilter(e.target.value)}
                    >
                      <option value="All">All Departments</option>
                      {departments.map((dept: any) => <option key={dept} value={dept}>{dept}</option>)}
                    </select>
                    <select 
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none"
                      value={selectedDivisionFilter}
                      onChange={(e) => setSelectedDivisionFilter(e.target.value)}
                    >
                      <option value="All">All Divisions</option>
                      {divisions.map((div: any) => <option key={div} value={div}>{div}</option>)}
                    </select>
                    <button onClick={handleDownloadExcel} className="flex items-center gap-2 bg-[#059669] hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors">
                      <Download className="w-4 h-4" /> Excel
                    </button>
                    <button onClick={handleDownloadPDF} className="flex items-center gap-2 bg-[#1E293B] hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors">
                      <Download className="w-4 h-4" /> PDF
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-100">
                        <th className="px-6 py-4 w-12">
                          <input 
                            type="checkbox" 
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                            checked={selectedResultIds.length > 0 && selectedResultIds.length === filteredResults.length}
                            onChange={(e) => setSelectedResultIds(e.target.checked ? filteredResults.map(r => r.id) : [])}
                          />
                        </th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Student</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Enrollment</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Department</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Exam</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Joined At</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Submitted At</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Attempted / Skipped</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Score</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Status</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredResults.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="px-6 py-12 text-center text-slate-500 font-medium">
                            No results available yet.
                          </td>
                        </tr>
                      ) : (
                        filteredResults.map(r => (
                          <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4">
                              <input 
                                type="checkbox" 
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                                checked={selectedResultIds.includes(r.id)}
                                onChange={(e) => {
                                  if (e.target.checked) setSelectedResultIds(prev => [...prev, r.id]);
                                  else setSelectedResultIds(prev => prev.filter(id => id !== r.id));
                                }}
                              />
                            </td>
                            <td className="px-6 py-4 font-bold text-slate-900">{r.studentName || 'Unknown'}</td>
                            <td className="px-6 py-4 text-slate-500">{r.enrollment_number || '-'}</td>
                            <td className="px-6 py-4 text-slate-500">{r.studentDepartment || '-'}</td>
                            <td className="px-6 py-4 text-slate-500 font-medium">{r.examTitle || 'Unknown'}</td>
                            <td className="px-6 py-4 text-slate-500 text-sm">{r.joined_at ? format(new Date(r.joined_at), 'MMM d, h:mm a') : '-'}</td>
                            <td className="px-6 py-4 text-slate-500 text-sm">{r.submitted_at ? format(new Date(r.submitted_at), 'MMM d, h:mm a') : '-'}</td>
                            <td className="px-6 py-4 text-slate-500 font-medium">{r.attempted || 0} / {r.skipped || 0}</td>
                            <td className="px-6 py-4 font-bold text-slate-700">{r.score}</td>
                            <td className="px-6 py-4">
                              <span className="text-slate-500 text-sm uppercase tracking-wider font-semibold">
                                {r.status === 'exposed' ? 'EXPOSED' : (r.status || '').replace('_', ' ').toUpperCase()}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              {/* actions */}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {selectedResultIds.length > 0 && (
                  <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
                    <button onClick={handleBulkDeleteResults} className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors">
                      <Trash2 className="w-4 h-4" /> Delete Selected ({selectedResultIds.length})
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'students' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-center bg-white gap-4">
                  <h2 className="font-bold tracking-tight text-slate-800">Students</h2>
                  <div className="flex flex-wrap sm:flex-row gap-2 w-full sm:w-auto items-center">
                    <input 
                      type="text" 
                      placeholder="Search Enrollment No." 
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none w-full sm:w-auto min-w-[200px]"
                      value={studentSearchTerm}
                      onChange={(e) => setStudentSearchTerm(e.target.value)}
                    />
                    <select 
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none"
                      value={studentDepartmentFilter}
                      onChange={(e) => setStudentDepartmentFilter(e.target.value)}
                    >
                      <option value="All">All Departments</option>
                      {departments.map((dept: any) => <option key={dept} value={dept}>{dept}</option>)}
                    </select>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-100">
                        <th className="px-6 py-4 w-12">
                          <input 
                            type="checkbox" 
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                            checked={selectedStudentIds.length > 0 && selectedStudentIds.length === filteredStudents.length}
                            onChange={(e) => setSelectedStudentIds(e.target.checked ? filteredStudents.map(s => s.id) : [])}
                          />
                        </th>
                        <th className="px-6 py-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">Logged In: 0</span>
                            <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Given Exam: 0</span>
                            <span className="text-xs font-bold text-[#64748B] uppercase tracking-widest mt-1">Name</span>
                          </div>
                        </th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest align-bottom">Enrollment Number</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest align-bottom">Department</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest align-bottom">Division</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest text-right align-bottom">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-slate-500 font-medium">
                            No students available.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map(s => (
                          <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4">
                              <input 
                                type="checkbox" 
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                                checked={selectedStudentIds.includes(s.id)}
                                onChange={(e) => {
                                  if (e.target.checked) setSelectedStudentIds(prev => [...prev, s.id]);
                                  else setSelectedStudentIds(prev => prev.filter(id => id !== s.id));
                                }}
                              />
                            </td>
                            <td className="px-6 py-4 font-bold text-slate-900">{s.name}</td>
                            <td className="px-6 py-4 text-slate-500">{s.enrollment_number}</td>
                            <td className="px-6 py-4 text-slate-500">{s.department || '-'}</td>
                            <td className="px-6 py-4 text-slate-500">{s.division || '-'}</td>
                            <td className="px-6 py-4 text-right flex justify-end gap-2">
                              <button onClick={() => handleDeleteStudent(s.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="Delete Student">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {selectedStudentIds.length > 0 && (
                  <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
                    <button onClick={handleBulkDeleteStudents} className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors">
                      <Trash2 className="w-4 h-4" /> Delete Selected ({selectedStudentIds.length})
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'admins' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="p-4 sm:p-6 border-b border-slate-100 flex justify-between items-center bg-white">
                  <h2 className="font-bold tracking-tight text-slate-800">Admins</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-100">
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Name</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Email</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {admins.map(a => (
                        <tr key={a.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-900">{a.name}</td>
                          <td className="px-6 py-4 text-slate-500">{a.email}</td>
                          <td className="px-6 py-4 text-right flex justify-end gap-2">
                            <button onClick={() => { setPasswordModalAdminId(a.id); setIsPasswordModalOpen(true); }} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Change Password">
                              <Key className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDeleteAdmin(a.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="Delete Admin">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create Exam Modal */}
      {isCreateExamModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="font-bold text-slate-800">Create Exam</h3>
              <button onClick={() => setIsCreateExamModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateExam} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Title</label>
                <input required type="text" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.title} onChange={e => setExamForm({...examForm, title: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Subject</label>
                <input required type="text" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.subject} onChange={e => setExamForm({...examForm, subject: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Duration (minutes)</label>
                <input required type="number" min="1" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.duration_minutes} onChange={e => setExamForm({...examForm, duration_minutes: parseInt(e.target.value)})} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Start Time</label>
                  <input required type="datetime-local" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.start_time} onChange={e => setExamForm({...examForm, start_time: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">End Time</label>
                  <input required type="datetime-local" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.end_time} onChange={e => setExamForm({...examForm, end_time: e.target.value})} />
                </div>
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsCreateExamModalOpen(false)} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-colors">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Student Modal */}
      {isAddStudentModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="font-bold text-slate-800">Add Student</h3>
              <button onClick={() => setIsAddStudentModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Name</label>
                <input required type="text" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={studentForm.name} onChange={e => setStudentForm({...studentForm, name: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Enrollment Number (14 digits)</label>
                <input required type="text" pattern="\d{14}" title="Must be exactly 14 digits" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={studentForm.enrollment_number} onChange={e => setStudentForm({...studentForm, enrollment_number: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Department</label>
                <input required type="text" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={studentForm.department} onChange={e => setStudentForm({...studentForm, department: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Division</label>
                <input required type="text" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={studentForm.division} onChange={e => setStudentForm({...studentForm, division: e.target.value})} />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsAddStudentModalOpen(false)} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-colors">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Admin Modal */}
      {isAddAdminModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="font-bold text-slate-800">Add Admin</h3>
              <button onClick={() => setIsAddAdminModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddAdmin} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Name</label>
                <input required type="text" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={adminForm.name} onChange={e => setAdminForm({...adminForm, name: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
                <input required type="email" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={adminForm.email} onChange={e => setAdminForm({...adminForm, email: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Password</label>
                <input required type="password" minLength={6} className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={adminForm.password} onChange={e => setAdminForm({...adminForm, password: e.target.value})} />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsAddAdminModalOpen(false)} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-colors">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="font-bold text-slate-800">Change Password</h3>
              <button onClick={() => setIsPasswordModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">New Password</label>
                <input required type="password" minLength={6} className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsPasswordModalOpen(false)} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-colors">Update</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
`;

fs.writeFileSync('src/pages/AdminDashboard.tsx', code);
