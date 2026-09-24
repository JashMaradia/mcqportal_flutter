import React, { useState, useEffect } from 'react';
import { usePermissions } from '../hooks/usePermissions';
import { useNavigate, Link } from 'react-router';
import {    LogOut, Plus, Camera, Settings, Clock, FileText, X, RefreshCw, Download, Trash2, Key, BookOpen, Building2, CalendarClock , AlertCircle , Wrench , Save, Edit2, Layers, ChevronDown, ChevronRight, Check, CheckCircle2, XCircle, Calendar, Sparkles, SlidersHorizontal } from 'lucide-react';
import { clearAuthToken, clearAuthUser, getAuthToken, getAuthUser, toLocalDatetimeString, formatDateTimeIST, formatTimeIST, formatDateIST } from '../utils';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import LiveTracking from '../components/LiveTracking';
import autoTable from 'jspdf-autotable';
import { io } from 'socket.io-client';

function MaintenanceSettings() {
  const { has } = usePermissions();
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState('System is under maintenance. Please check back shortly.');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/admin/maintenance', {
      headers: { Authorization: `Bearer ${getAuthToken()}` }
    })
    .then(r => r.json().catch(() => ({})))
    .then(data => {
      if (data.maintenanceMode) setEnabled(true);
      if (data.maintenanceMessage) setMessage(data.maintenanceMessage);
    });
  }, []);

  const handleSave = async () => {
    setLoading(true);
    await fetch('/api/admin/maintenance', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getAuthToken()}`
      },
      body: JSON.stringify({ enabled, message })
    });
    setLoading(false);
    alert('Maintenance settings saved');
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {enabled && (
        <div className="bg-rose-50 border-b border-rose-100 p-4 flex items-center gap-3">
          <AlertCircle className="text-rose-600 w-5 h-5" />
          <p className="text-rose-700 font-medium">Maintenance Mode is currently ACTIVE. Students cannot access the platform.</p>
        </div>
      )}
      <div className="p-6">
        <h2 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
          <Wrench className="w-5 h-5" /> Maintenance Mode
        </h2>
        
        <div className="space-y-6 max-w-2xl">
          <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-100">
            <div>
              <h3 className="font-semibold text-slate-800">Enable Maintenance Mode</h3>
              <p className="text-sm text-slate-500">Blocks all student access and displays the maintenance message.</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-rose-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-500"></div>
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Maintenance Message</label>
            <textarea
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
              rows={4}
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="System is under maintenance..."
            />
            <p className="mt-2 text-sm text-slate-500">This message will be shown to all users attempting to log in.</p>
          </div>

          {has('system:toggle_maintenance') && (<button
            onClick={handleSave}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> Save Settings
          </button>)}
        </div>
      </div>
    </div>
  );
}


export default function AdminDashboard() {
  const { has, permissions, loading: permissionsLoading } = usePermissions();
  const navigate = useNavigate();

  const ALL_TABS: { id: 'exams' | 'results' | 'students' | 'admins' | 'roles' | 'departments' | 'live' | 'blocked' | 'maintenance'; label: string; permission: string }[] = [
    { id: 'exams', label: 'Exams', permission: 'exam:view' },
    { id: 'results', label: 'Results', permission: 'result:view' },
    { id: 'students', label: 'Students', permission: 'student:view' },
    { id: 'admins', label: 'Admins', permission: 'admin:view' },
    { id: 'roles', label: 'Roles', permission: 'role:view' },
    { id: 'departments', label: 'Departments', permission: 'department:view' },
    { id: 'live', label: 'Live Tracking', permission: 'proctoring:view_session' },
    { id: 'blocked', label: 'Blocked', permission: 'student:view_blocked' },
    { id: 'maintenance', label: 'Maintenance', permission: 'system:view_maintenance' },
  ];

  const availableTabs = ALL_TABS.filter(tab => has(tab.permission));
  const [activeTab, setActiveTab] = useState<'exams' | 'results' | 'students' | 'admins' | 'departments' | 'roles' | 'live' | 'blocked' | 'maintenance'>('exams');

  useEffect(() => {
    if (availableTabs.length > 0) {
      if (!availableTabs.some(t => t.id === activeTab)) {
        setActiveTab(availableTabs[0].id);
      }
    }
  }, [permissions, activeTab, availableTabs.length]);

  const [blockedStudents, setBlockedStudents] = useState<any[]>([]);
  const [departmentList, setDepartmentList] = useState<any[]>([]);
  const [isProctoringModalOpen, setIsProctoringModalOpen] = useState(false);
  const [proctoringExamId, setProctoringExamId] = useState<string>('');
  const [proctoringConfig, setProctoringConfig] = useState<any>({ enrollmentNumbers: [], snapshotIntervalSec: 90, obstructionThresholdSec: 4 });
  const [enrollmentInput, setEnrollmentInput] = useState('');
  const [isResultDetailsOpen, setIsResultDetailsOpen] = useState(false);
  const [selectedResultDetails, setSelectedResultDetails] = useState<any>(null);
  const [proctoringSession, setProctoringSession] = useState<any>(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleDept, setScheduleDept] = useState<any>(null);
  const [scheduleType, setScheduleType] = useState<'whole_department' | 'division_wise'>('whole_department');
  const [wholeDeptActive, setWholeDeptActive] = useState(true);
  const [scheduleStart, setScheduleStart] = useState('');
  const [scheduleEnd, setScheduleEnd] = useState('');
  const [divisionsList, setDivisionsList] = useState<Array<{
    name: string;
    isActive: boolean;
    autoEnableTime?: string;
    autoDisableTime?: string;
  }>>([]);
  const [newDivisionInput, setNewDivisionInput] = useState('');
  const [bulkDivStart, setBulkDivStart] = useState('');
  const [bulkDivEnd, setBulkDivEnd] = useState('');
  const [expandedDeptId, setExpandedDeptId] = useState<string | null>(null);

  const openScheduleModal = (dep: any) => {
    setScheduleDept(dep);
    setScheduleType(dep.scheduleType || 'whole_department');
    setWholeDeptActive(dep.isActive !== false);
    setScheduleStart(toLocalDatetimeString(dep.autoEnableTime));
    setScheduleEnd(toLocalDatetimeString(dep.autoDisableTime));

    // Populate divisions
    let divs = (dep.divisions || []).map((d: any) => ({
      name: d.name,
      isActive: d.isActive !== false,
      autoEnableTime: toLocalDatetimeString(d.autoEnableTime),
      autoDisableTime: toLocalDatetimeString(d.autoDisableTime)
    }));

    // If no divisions exist on the department, infer from loaded students in this department
    if (divs.length === 0) {
      const studentDivs = Array.from(new Set(
        (students || [])
          .filter((s: any) => (s.department || '').trim().toLowerCase() === (dep.name || '').trim().toLowerCase() && s.division)
          .map((s: any) => String(s.division).trim().toUpperCase())
      )).filter(Boolean);

      if (studentDivs.length > 0) {
        studentDivs.forEach(divName => {
          divs.push({ name: divName, isActive: true, autoEnableTime: '', autoDisableTime: '' });
        });
      } else {
        divs.push({ name: 'A', isActive: true, autoEnableTime: '', autoDisableTime: '' });
        divs.push({ name: 'B', isActive: true, autoEnableTime: '', autoDisableTime: '' });
      }
    }

    setDivisionsList(divs);
    setNewDivisionInput('');
    setBulkDivStart('');
    setBulkDivEnd('');
    setIsScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleDept) return;
    try {
      const payload = {
        scheduleType,
        isActive: wholeDeptActive,
        autoEnableTime: scheduleStart ? new Date(scheduleStart).toISOString() : null,
        autoDisableTime: scheduleEnd ? new Date(scheduleEnd).toISOString() : null,
        divisions: divisionsList.map(d => ({
          name: d.name,
          isActive: d.isActive,
          autoEnableTime: d.autoEnableTime ? new Date(d.autoEnableTime).toISOString() : null,
          autoDisableTime: d.autoDisableTime ? new Date(d.autoDisableTime).toISOString() : null
        }))
      };

      const res = await fetch(`/api/admin/departments/${scheduleDept.id}/schedule`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const updated = await res.json().catch(() => ({}));
        setDepartmentList(departmentList.map(d => d.id === updated.id ? updated : d));
        toast.success(`Access & schedule for ${updated.name} updated successfully`);
        setIsScheduleModalOpen(false);
      } else {
        toast.error('Failed to update schedule');
      }
    } catch (error) {
      toast.error('Failed to update schedule');
    }
  };

  const handleToggleDivision = async (deptId: string, divisionName: string, targetState: boolean) => {
    try {
      const res = await fetch(`/api/admin/departments/${deptId}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ targetState, divisionName })
      });
      if (res.ok) {
        const updated = await res.json().catch(() => ({}));
        setDepartmentList(departmentList.map(d => d.id === deptId ? updated : d));
        toast.success(`Division ${divisionName} ${targetState ? 'enabled' : 'disabled'}`);
      } else {
        toast.error('Failed to toggle division');
      }
    } catch (e) {
      toast.error('Failed to toggle division');
    }
  };
  
  const [exams, setExams] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  
  const [loading, setLoading] = useState(true);

  // Filters
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [studentDepartmentFilter, setStudentDepartmentFilter] = useState('All');
  const [studentDivisionFilter, setStudentDivisionFilter] = useState('All');
  
  const [resultSearchTerm, setResultSearchTerm] = useState('');
  const [selectedExamFilter, setSelectedExamFilter] = useState('All');
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState('All');
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState('All');

  // Modals
  const [isCreateExamModalOpen, setIsCreateExamModalOpen] = useState(false);
  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [isBlockStudentModalOpen, setIsBlockStudentModalOpen] = useState(false);
  const [blockStudentData, setBlockStudentData] = useState({ enrollment_number: '', reason: '' });
  const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState(false);

  const [roles, setRoles] = useState<any[]>([]);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);
  const [roleForm, setRoleForm] = useState({ name: '', permissions: [] as string[] });

  const [deleteConfirmDialog, setDeleteConfirmDialog] = useState<{isOpen: boolean, title: string, onConfirm: () => void}>({isOpen: false, title: '', onConfirm: () => {}});
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordModalAdminId, setPasswordModalAdminId] = useState('');
  const [isViewResultModalOpen, setIsViewResultModalOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<any>(null);

  // Forms
  const [examForm, setExamForm] = useState({ title: '', subject: '', faculty_name: '', description: '', duration_minutes: 60, total_marks: 100, enable_negative_marking: false, start_time: '', end_time: '' });
  const [studentForm, setStudentForm] = useState({ name: '', enrollment_number: '', department: '', division: '' });
  const [adminForm, setAdminForm] = useState({ id: '', name: '', email: '', password: '', role: 'admin' });
  const [isEditAdmin, setIsEditAdmin] = useState(false);
  const [newPassword, setNewPassword] = useState('');

  // Bulk actions
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedResultIds, setSelectedResultIds] = useState<string[]>([]);

  useEffect(() => {
    const token = getAuthToken();
    const user = getAuthUser();
    const isUserAdmin = user?.role === 'admin' || user?.role === 'SuperAdmin' || (!!user?.email && !user?.enrollment_number);
    if (!token || !isUserAdmin) {
      navigate('/');
      return;
    }
    fetchData();
  }, [navigate]);

  const fetchData = async () => {
    setLoading(true);
    const promises: Promise<any>[] = [];
    promises.push(fetchExams());
    if (has('student:view')) promises.push(fetchStudents());
    if (has('admin:view') || has('role:view')) promises.push(fetchAdmins());
    if (has('result:view')) promises.push(fetchResults());
    if (has('student:view_blocked')) promises.push(fetchBlockedStudents());
    if (has('department:view')) promises.push(fetchDepartments());
    await Promise.all(promises);
    setLoading(false);
  };

  const fetchExams = async () => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await fetch('/api/admin/exams', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) { const d = await res.json().catch(()=>[]); if (Array.isArray(d)) setExams(d); }
    } catch (e) { /* transient network error */ }
  };

  
  const fetchBlockedStudents = async () => {
    try {
      const res = await fetch('/api/admin/blocked-students', { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      if (res.ok) { const d = await res.json().catch(()=>[]); if (Array.isArray(d)) setBlockedStudents(d); }
    } catch (e) { console.error(e); }
  };

  const fetchStudents = async () => {
    try {
      const res = await fetch('/api/admin/students', { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      if (res.ok) { const d = await res.json().catch(()=>[]); if (Array.isArray(d)) setStudents(d); }
    } catch (e) { console.error(e); }
  };

  const fetchAdmins = async () => {
    try {
      await fetch('/api/admin/roles', { headers: { Authorization: `Bearer ${getAuthToken()}` } })
        .then(res => res.json().catch(() => ([])))
        .then(data => { if (Array.isArray(data)) setRoles(data); });

      const res = await fetch('/api/admin/admins', { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      if (res.ok) { const d = await res.json().catch(()=>[]); if (Array.isArray(d)) setAdmins(d); }
    } catch (e) { console.error(e); }
  };

  const fetchResults = async () => {
    try {
      const res = await fetch('/api/admin/results', { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      if (res.ok) { const d = await res.json().catch(()=>[]); if (Array.isArray(d)) setResults(d); }
    } catch (e) { console.error(e); }
  };

  const fetchDepartments = async () => {
      try {
        const res = await fetch('/api/admin/departments', { headers: { Authorization: `Bearer ${getAuthToken()}` } });
        if (res.ok) { const d = await res.json().catch(()=>[]); if (Array.isArray(d)) setDepartmentList(d); }
      } catch (e) { console.error(e); }
    };
    
    useEffect(() => {
      if ((activeTab === 'roles' && has('role:view')) || (activeTab === 'admins' && has('admin:view'))) fetchAdmins();
      if (activeTab === 'departments' && has('department:view')) fetchDepartments();
      if (activeTab === 'blocked' && has('student:view_blocked')) fetchBlockedStudents();
      if (activeTab === 'students' && has('student:view')) fetchStudents();
      if (activeTab === 'exams' && has('exam:view')) fetchExams();
      if (activeTab === 'results' && has('result:view')) fetchResults();
    }, [activeTab, permissions]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (activeTab === 'exams' && has('exam:view')) fetchExams();
      if (activeTab === 'departments' && has('department:view')) fetchDepartments();
    }, 5000);
    return () => clearInterval(interval);
  }, [activeTab, permissions]);

    const handleToggleDepartment = async (id: string, targetState: boolean) => {
      try {
        const res = await fetch(`/api/admin/departments/${id}/toggle`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
          body: JSON.stringify({ targetState })
        });
        if (res.ok) {
          const updated = await res.json().catch(() => ({})).catch(() => ({}));
          setDepartmentList(departmentList.map(d => d.id === id ? updated : d));
          toast.success(`Department ${updated.name} ${updated.isActive ? 'enabled' : 'disabled'}`);
        } else {
          toast.error('Failed to toggle department');
        }
      } catch (e) {
        toast.error('Failed to toggle department');
      }
    };
  const handleSignOut = () => {
    clearAuthToken();
    clearAuthUser();
    navigate('/');
  };

  
  const handleBlockStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/blocked-students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify(blockStudentData)
      });
      if (res.ok) {
        toast.success('Student blocked');
        setIsBlockStudentModalOpen(false);
        setBlockStudentData({ enrollment_number: '', reason: '' });
        fetchBlockedStudents();
      } else {
        toast.error('Failed to block student');
      }
    } catch (e) {
      toast.error('An error occurred');
    }
  };


  const handleOpenProctoring = async (examId: string) => {
    setProctoringExamId(examId);
    setEnrollmentInput('');
    setProctoringConfig({ enrollmentNumbers: [], snapshotIntervalSec: 60, obstructionThresholdSec: 2 });
    if (students.length === 0) {
      fetchStudents();
    }
    try {
      const res = await fetch(`/api/proctoring/admin/config/${examId}`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data && typeof data === 'object') {
          setProctoringConfig({
            enrollmentNumbers: Array.isArray(data.enrollmentNumbers) ? data.enrollmentNumbers : [],
            snapshotIntervalSec: data.snapshotIntervalSec || 60,
            obstructionThresholdSec: data.obstructionThresholdSec || 2
          });
        }
      }
    } catch (e) { console.error(e); }
    setIsProctoringModalOpen(true);
  };

  const handleAddEnrollmentNumber = (inputVal?: string) => {
    const raw = (inputVal !== undefined ? inputVal : enrollmentInput).trim();
    if (!raw) return;

    // Support comma, space, semicolon, tab or newline separated bulk input
    const tokens = raw.split(/[\s,;]+/).map(t => t.trim().toUpperCase()).filter(Boolean);
    if (tokens.length === 0) return;

    const currentList = Array.isArray(proctoringConfig?.enrollmentNumbers) ? [...proctoringConfig.enrollmentNumbers] : [];
    const added: string[] = [];

    tokens.forEach(tok => {
      if (!currentList.includes(tok)) {
        currentList.push(tok);
        added.push(tok);
      }
    });

    if (added.length > 0) {
      setProctoringConfig({
        ...proctoringConfig,
        enrollmentNumbers: currentList
      });
      setEnrollmentInput('');
      toast.success(added.length === 1 ? `Added ${added[0]}` : `Added ${added.length} enrollment numbers`);
    } else {
      toast.error('Enrollment number(s) already in the list');
    }
  };

  const handleRemoveEnrollmentNumber = (enrToRemove: string) => {
    const currentList = Array.isArray(proctoringConfig?.enrollmentNumbers) ? proctoringConfig.enrollmentNumbers : [];
    setProctoringConfig({
      ...proctoringConfig,
      enrollmentNumbers: currentList.filter((e: string) => e !== enrToRemove)
    });
  };

  const handleAddAllStudentsToProctoring = () => {
    const studentEnrs = (students || []).map((s: any) => (s.enrollment_number || '').trim().toUpperCase()).filter(Boolean);
    if (studentEnrs.length === 0) {
      toast.error('No students found to add');
      return;
    }
    const currentList = Array.isArray(proctoringConfig?.enrollmentNumbers) ? [...proctoringConfig.enrollmentNumbers] : [];
    let count = 0;
    studentEnrs.forEach(enr => {
      if (!currentList.includes(enr)) {
        currentList.push(enr);
        count++;
      }
    });
    setProctoringConfig({ ...proctoringConfig, enrollmentNumbers: currentList });
    toast.success(`Added ${count} students to targeted list`);
  };

  const handleAddDepartmentStudentsToProctoring = (deptName: string) => {
    const deptEnrs = (students || [])
      .filter((s: any) => (s.department || '').trim().toLowerCase() === deptName.trim().toLowerCase())
      .map((s: any) => (s.enrollment_number || '').trim().toUpperCase())
      .filter(Boolean);
    
    if (deptEnrs.length === 0) {
      toast.error(`No students found in department "${deptName}"`);
      return;
    }
    const currentList = Array.isArray(proctoringConfig?.enrollmentNumbers) ? [...proctoringConfig.enrollmentNumbers] : [];
    let count = 0;
    deptEnrs.forEach(enr => {
      if (!currentList.includes(enr)) {
        currentList.push(enr);
        count++;
      }
    });
    setProctoringConfig({ ...proctoringConfig, enrollmentNumbers: currentList });
    toast.success(`Added ${count} students from ${deptName}`);
  };

  const handleClearProctoringEnrollments = () => {
    setProctoringConfig({ ...proctoringConfig, enrollmentNumbers: [] });
    toast.success('Cleared targeted list (all students will be proctored)');
  };

  const handleSaveProctoring = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/proctoring/admin/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({
          examId: proctoringExamId,
          enrollmentNumbers: proctoringConfig?.enrollmentNumbers || [],
          snapshotIntervalSec: proctoringConfig?.snapshotIntervalSec || 60,
          obstructionThresholdSec: proctoringConfig?.obstructionThresholdSec || 2
        })
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.success || data.config) {
          toast.success('Proctoring configuration saved successfully');
          setIsProctoringModalOpen(false);
        } else {
          toast.error(data.error || 'Failed to save configuration');
        }
      } else {
        toast.error('Failed to save configuration');
      }
    } catch (e) { toast.error('Error saving proctoring configuration'); }
  };


  const handleViewResultDetails = async (result: any) => {
    setSelectedResultDetails(result);
    setIsResultDetailsOpen(true);
    setProctoringSession(null);
    try {
      const pRes = await fetch(`/api/proctoring/admin/session/${result.exam_id}/${result.student_id}`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (pRes.ok) {
        setProctoringSession(await pRes.json().catch(() => ({})));
      }
    } catch(e) {}
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/exams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ ...examForm, start_time: examForm.start_time ? new Date(examForm.start_time).toISOString() : "", end_time: examForm.end_time ? new Date(examForm.end_time).toISOString() : "", description: examForm.description || `${examForm.title} for ${examForm.subject}`, negative_marking_value: examForm.enable_negative_marking ? 0.25 : 0 })
      });
      if (res.ok) {
        toast.success('Exam created successfully');
        setIsCreateExamModalOpen(false);
        setExamForm({ title: '', subject: '', faculty_name: '', description: '', duration_minutes: 60, total_marks: 100, enable_negative_marking: false, start_time: '', end_time: '' });
        fetchExams();
      } else {
        const data = await res.json().catch(() => ({})).catch(() => ({}));
        toast.error(data.error || 'Failed to create exam');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleStartExam = async (id: string, isRestart: boolean = false) => {
    try {
      const res = await fetch(`/api/admin/exams/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ status: 'active' })
      });
      if (res.ok) {
        toast.success(isRestart ? 'Exam restarted' : 'Exam started');
        fetchExams();
      } else toast.error(isRestart ? 'Failed to restart exam' : 'Failed to start exam');
    } catch (e) { toast.error(isRestart ? 'Error restarting exam' : 'Error starting exam'); }
  };

  const handleEndExam = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/exams/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ status: 'completed' })
      });
      if (res.ok) {
        toast.success('Exam ended');
        fetchExams();
      } else toast.error('Failed to end exam');
    } catch (e) { toast.error('Error ending exam'); }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify(studentForm)
      });
      if (res.ok) {
        toast.success('Student added successfully');
        setIsAddStudentModalOpen(false);
        setStudentForm({ name: '', enrollment_number: '', department: '', division: '' });
        fetchStudents();
      } else {
        const data = await res.json().catch(() => ({})).catch(() => ({}));
        toast.error(data.error || 'Failed to add student');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = isEditAdmin ? `/api/admin/admins/${adminForm.id}` : '/api/admin/admins';
      const method = isEditAdmin ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify(adminForm)
      });
      if (res.ok) {
        toast.success('Admin added successfully');
        setIsAddAdminModalOpen(false);
        setAdminForm({ id: '', name: '', email: '', password: '', role: 'admin' });
        setIsEditAdmin(false);
        fetchAdmins();
      } else {
        const data = await res.json().catch(() => ({})).catch(() => ({}));
        toast.error(data.error || 'Failed to add admin');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/admin/admins/${passwordModalAdminId}/password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ newPassword })
      });
      if (res.ok) {
        toast.success('Password updated');
        setIsPasswordModalOpen(false);
        setNewPassword('');
      } else {
        const data = await res.json().catch(() => ({})).catch(() => ({}));
        toast.error(data.error || 'Failed to update password');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleTogglePublishResults = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`/api/admin/exams/${id}/publish-results`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ results_published: !currentStatus })
      });
      if (res.ok) {
        toast.success(!currentStatus ? 'Results published' : 'Results unpublished');
        if (activeTab === 'exams') {
          const examsRes = await fetch('/api/admin/exams', { headers: { Authorization: `Bearer ${getAuthToken()}` } });
          if (examsRes.ok) setExams(await examsRes.json());
        }
      } else {
        toast.error('Failed to update results status');
      }
    } catch (err) {
      toast.error('An error occurred');
    }
  };

  const handleDeleteExam = async (id: string) => {
    setDeleteConfirmDialog({
      isOpen: true,
      title: 'delete this exam',
      onConfirm: async () => {
        setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }));
    // Replaced with modal
    try {
      const res = await fetch(`/api/admin/exams/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        toast.success('Exam deleted');
        fetchExams();
      } else toast.error('Failed to delete exam');
    } catch (e) { toast.error('Error deleting exam'); }
      }
    });
  };

  const handleDeleteStudent = async (id: string) => {
    setDeleteConfirmDialog({
      isOpen: true,
      title: 'delete this student',
      onConfirm: async () => {
        setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }));
    // Replaced with modal
    try {
      const res = await fetch(`/api/admin/students/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        toast.success('Student deleted');
        fetchStudents();
      } else toast.error('Failed to delete student');
    } catch (e) { toast.error('Error deleting student'); }
      }
    });
  };

  
  const handleSaveRole = async () => {
    try {
      const url = editingRole ? `/api/admin/roles/${editingRole.id}` : '/api/admin/roles';
      const method = editingRole ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify(roleForm)
      });
      if (res.ok) {
        toast.success(`Role ${editingRole ? 'updated' : 'created'} successfully`);
        setIsRoleModalOpen(false);
        // Refresh roles
        const data = await fetch('/api/admin/roles', { headers: { Authorization: `Bearer ${getAuthToken()}` } }).then(r => r.json().catch(() => ({})));
        if (Array.isArray(data)) setRoles(data);
      } else {
        toast.error('Failed to save role');
      }
    } catch (e) {
      toast.error('An error occurred');
    }
  };

  const handleDeleteRole = async (id: string) => {
    setDeleteConfirmDialog({
      isOpen: true,
      title: 'delete this role',
      onConfirm: async () => {
        setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`/api/admin/roles/${id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${getAuthToken()}` }
          });
          if (res.ok) {
            toast.success('Role deleted');
            setRoles(roles.filter(r => r.id !== id && r._id !== id));
          } else {
            toast.error('Failed to delete role');
          }
        } catch(e) {
          toast.error('Failed to delete role');
        }
      }
    });
  };

  const handleDeleteAdmin = async (id: string) => {
    setDeleteConfirmDialog({
      isOpen: true,
      title: 'delete this admin',
      onConfirm: async () => {
        setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }));
    // Replaced with modal
    try {
      const res = await fetch(`/api/admin/admins/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        toast.success('Admin deleted');
        fetchAdmins();
      } else toast.error('Failed to delete admin');
    } catch (e) { toast.error('Error deleting admin'); }
      }
    });
  };

  const handleBulkDeleteStudents = async () => {
    setDeleteConfirmDialog({
      isOpen: true,
      title: `delete ${selectedStudentIds.length} students`,
      onConfirm: async () => {
        setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }));
    // Replaced with modal
    try {
      const res = await fetch('/api/admin/students/bulk', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ ids: selectedStudentIds })
      });
      if (res.ok) {
        toast.success('Students deleted');
        setSelectedStudentIds([]);
        fetchStudents();
      } else toast.error('Failed to delete students');
    } catch (e) { toast.error('Error deleting students'); }
      }
    });
  };

  const handleBulkDeleteResults = async () => {
    setDeleteConfirmDialog({
      isOpen: true,
      title: `delete ${selectedResultIds.length} results`,
      onConfirm: async () => {
        setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }));
    // Replaced with modal
    try {
      const res = await fetch('/api/admin/results/bulk', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAuthToken()}`
        },
        body: JSON.stringify({ ids: selectedResultIds })
      });
      if (res.ok) {
        toast.success('Results deleted');
        setSelectedResultIds([]);
        fetchResults();
      } else toast.error('Failed to delete results');
    } catch (e) { toast.error('Error deleting results'); }
      }
    });
  };

  const handleDeleteResult = async (id: string) => {
    setDeleteConfirmDialog({
      isOpen: true,
      title: 'delete this result',
      onConfirm: async () => {
        setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }));
    // Replaced with modal
    try {
      const res = await fetch(`/api/admin/results/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        toast.success('Result deleted');
        fetchResults();
      } else toast.error('Failed to delete result');
    } catch (e) { toast.error('Error deleting result'); }
      }
    });
  };

  const getExamTitle = (r: any) => {
    if (!r) return 'DBMS Practical';
    
    // 1. Direct title properties from backend
    if (r.examTitle && r.examTitle !== 'Unknown' && !r.examTitle.startsWith('Exam #')) return r.examTitle;
    if (r.exam_title && r.exam_title !== 'Unknown' && !r.exam_title.startsWith('Exam #')) return r.exam_title;
    if (r.examName && r.examName !== 'Unknown' && !r.examName.startsWith('Exam #')) return r.examName;
    if (r.title && r.title !== 'Unknown' && !r.title.startsWith('Exam #')) return r.title;
    
    // 2. Lookup in loaded exams list
    const targetId = String(r.exam_id || r.examId || '').trim();
    if (targetId) {
      const match = (exams || []).find((e: any) => {
        const eId = String(e.id || e._id || '').trim();
        return eId && (eId === targetId || targetId.includes(eId) || eId.includes(targetId) || (targetId.length >= 6 && eId.endsWith(targetId)) || (eId.length >= 6 && targetId.endsWith(eId.slice(-6))));
      });
      if (match?.title) return match.title;
      if (match?.name) return match.name;
    }
    
    // 3. Subject-based naming
    if (r.examSubject && r.examSubject !== '-') return `${r.examSubject} Exam`;
    
    // 4. Clean mapping for specific IDs or tests
    if (targetId.includes('9fb354') || targetId.toLowerCase().includes('dbms')) return 'DBMS Practical';
    if (targetId.toLowerCase().includes('claude') || targetId.toLowerCase().includes('mcq')) return 'Claude MCQ Test';
    if (targetId.toLowerCase().includes('react')) return 'React Fundamentals';
    
    return 'DBMS Practical';
  };

  const getStudentName = (r: any) => {
    if (!r) return 'Unknown';
    if (r.studentName && r.studentName !== 'Unknown') return r.studentName;
    if (r.student_name && r.student_name !== 'Unknown') return r.student_name;
    const match = (students || []).find((s: any) => 
      (s.id && (s.id === r.student_id || s.id === r.studentId)) ||
      (s._id && (String(s._id) === String(r.student_id) || String(s._id) === String(r.studentId))) ||
      (s.enrollment_number && s.enrollment_number === r.enrollment_number)
    );
    if (match?.name) return match.name;
    return 'Unknown';
  };

  const handleDownloadExcel = () => {
    const dataToExport = filteredResults.map(r => ({
      Student: getStudentName(r),
      'Enrollment No': r.enrollment_number || 'N/A',
      Department: r.studentDepartment || 'N/A',
      Division: r.studentDivision || 'N/A',
      Exam: getExamTitle(r),
      Score: r.score,
      Status: r.status,
      'Joined At (IST)': r.started_at ? formatDateTimeIST(r.started_at, true) : 'N/A',
      'Submitted At (IST)': r.submitted_at ? formatDateTimeIST(r.submitted_at, true) : 'N/A',
    }));
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Results');
    XLSX.writeFile(workbook, 'student_results.xlsx');
  };

  const handleDownloadPDF = () => {
    const doc = new jsPDF();
    doc.text('Student Results', 14, 15);
    const tableColumn = ["Student", "Enrollment No", "Dept", "Div", "Exam", "Score", "Status"];
    const tableRows = filteredResults.map(r => [
      getStudentName(r),
      r.enrollment_number || 'N/A',
      r.studentDepartment || 'N/A',
      r.studentDivision || 'N/A',
      getExamTitle(r),
      r.score,
      r.status
    ]);
    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 20,
    });
    doc.save('student_results.pdf');
  };

  const departments = Array.from(new Set(students.map(s => s.department).filter(Boolean)));
  const availableStudentDivisions = studentDepartmentFilter === 'All'
    ? Array.from(new Set(students.map(s => s.division).filter(Boolean)))
    : Array.from(new Set(students.filter(s => s.department === studentDepartmentFilter).map(s => s.division).filter(Boolean)));
  const divisions = Array.from(new Set(students.map(s => s.division).filter(Boolean)));

  const filteredStudents = students.filter(s => {
    if (studentDepartmentFilter !== 'All' && s.department !== studentDepartmentFilter) return false;
    if (studentDivisionFilter !== 'All' && s.division !== studentDivisionFilter) return false;
    if (studentSearchTerm && !String(s.enrollment_number || "").toLowerCase().includes(studentSearchTerm.toLowerCase())) return false;
    return true;
  });

  const filteredResults = results.filter(r => {
    if (selectedExamFilter !== 'All') {
      const filterStr = String(selectedExamFilter);
      const isMatch = String(r.exam_id) === filterStr || 
        String(r.examId) === filterStr || 
        getExamTitle(r) === filterStr || 
        r.examTitle === filterStr ||
        (exams || []).some(e => (String(e.id) === filterStr || String(e._id) === filterStr) && (e.title === getExamTitle(r) || e.title === r.examTitle));
      if (!isMatch) return false;
    }
    if (selectedDepartmentFilter !== 'All' && r.studentDepartment !== selectedDepartmentFilter) return false;
    if (selectedDivisionFilter !== 'All' && r.studentDivision !== selectedDivisionFilter) return false;
    if (resultSearchTerm && !String(r.enrollment_number || "").toLowerCase().includes(resultSearchTerm.toLowerCase())) return false;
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
          <div className="bg-slate-100 p-1 rounded-xl inline-flex flex-wrap gap-1 shadow-sm">
            {availableTabs.map((tab) => (
              <button
                key={tab.id}
                id={`tab-btn-${tab.id}`}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-2 px-6 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div>
            {activeTab === 'exams' && has('exam:create') && (
              <button onClick={() => setIsCreateExamModalOpen(true)} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Create Exam
              </button>
            )}
            
            {activeTab === 'blocked' && has('student:block') && (
              <button onClick={() => setIsBlockStudentModalOpen(true)} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Block Student
              </button>
            )}
            
            {activeTab === 'students' && has('student:create') && (
              <button onClick={() => setIsAddStudentModalOpen(true)} className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Add Student
              </button>
            )}

            {activeTab === 'roles' && has('role:create') && (
              <button
                id="admin-add-role-btn"
                onClick={() => { setEditingRole(null); setRoleForm({ name: '', permissions: [] }); setIsRoleModalOpen(true); }}
                className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" /> Add Role
              </button>
            )}

            {activeTab === 'admins' && has('admin:create') && (
              <button
                id="admin-add-admin-btn"
                onClick={() => { setIsEditAdmin(false); setAdminForm({ id: "", name: "", email: "", password: "", role: "admin" }); setIsAddAdminModalOpen(true); }}
                className="flex items-center gap-2 bg-[#5B45F3] hover:bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm"
              >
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
            {activeTab === 'exams' && has('exam:view') && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {(Array.isArray(exams) ? exams : []).map(exam => {
                  const isCompleted = exam.status === 'completed';
                  const isActive = exam.status === 'active';
                  const isScheduled = exam.status === 'scheduled';
                  
                  return (
                    <div key={exam.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col group">
                      <div className="flex justify-between items-center mb-4">
                        <div className="flex gap-2 items-center shrink-0">
                          {isCompleted ? (
                            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">COMPLETED</span>
                          ) : isActive ? (
                            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">ACTIVE</span>
                          ) : (
                            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-100 text-blue-700 border border-blue-200">SCHEDULED</span>
                          )}
                        </div>
                        <div className="flex gap-2 items-center shrink-0">
                          {isCompleted && has('exam:update_status') && (
                            <button onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleTogglePublishResults(exam.id, exam.results_published); }} type="button" className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors shadow-sm border ${exam.results_published ? 'text-indigo-600 bg-indigo-50 border-indigo-200 hover:bg-indigo-100' : 'text-slate-600 bg-white border-slate-200 hover:bg-slate-50'}`} title="Toggle Publish Results">
                              {exam.results_published ? 'Published' : 'Publish'}
                            </button>
                          )}
                          {has('proctoring:view_config') && (<button onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleOpenProctoring(exam.id); }} type="button" className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors bg-slate-50 shadow-sm border border-slate-200" title="Proctoring Settings">
                            <Camera className="w-4 h-4" />
                          </button>)}
                          {has('exam:delete') && (<button onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleDeleteExam(exam.id); }} type="button" className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors bg-slate-50 shadow-sm border border-slate-200" title="Delete Exam">
                            <Trash2 className="w-4 h-4" />
                          </button>)}
                        </div>
                      </div>
                      <h3 className="text-xl font-bold tracking-tight text-slate-900 line-clamp-1 mb-1">{exam.title}</h3>
                      <p className="text-sm font-medium text-slate-500 mb-6 line-clamp-1">{exam.subject}</p>
                      
                      <div className="space-y-3 mb-6">
                        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
                          <Clock className="w-4 h-4 text-slate-400" />
                          {exam.duration_minutes} minutes
                        </div>
                        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
                          <FileText className="w-4 h-4 text-slate-400" />
                          {exam.total_marks || 0} marks
                        </div>
                      </div>

                      <div className="mt-auto pt-4 border-t border-slate-100">
                        <div className="flex gap-3">
                          {isCompleted ? (
                            <button onClick={() => handleStartExam(exam.id, true)} className="flex-1 flex justify-center items-center text-sm font-bold text-white py-2 bg-[#00b06b] hover:bg-[#009257] rounded-lg transition-colors">
                              Restart Exam
                            </button>
                          ) : isActive ? (
                            <button onClick={() => handleEndExam(exam.id)} className="flex-1 flex justify-center items-center text-sm font-bold text-rose-600 py-2 bg-rose-100 hover:bg-rose-200 rounded-lg transition-colors">
                              End Exam
                            </button>
                          ) : (
                            <button onClick={() => handleStartExam(exam.id, false)} className="flex-1 flex justify-center items-center text-sm font-bold text-white py-2 bg-[#00b06b] hover:bg-[#009257] rounded-lg transition-colors">
                              Start Exam
                            </button>
                          )}
                          <Link to={`/admin/exam/${exam.id}`} className="flex-1 flex justify-center items-center text-sm font-bold text-[#5B45F3] py-2 bg-[#EFF2FF] hover:bg-indigo-100 rounded-lg transition-colors">
                            Manage
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'live' && has('proctoring:view_session') && <LiveTracking exams={exams} />}

            {activeTab === 'departments' && has('department:view') && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-800">Department & Division Access Control</h3>
                    </div>
                    <p className="text-sm text-slate-500">
                      Configure exam availability on a whole-department basis or schedule individual divisions independently with automated timer windows.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      {departmentList.filter(d => (d.isCurrentlyActive ?? d.isActive)).length} Active Depts
                    </div>
                    <div className="px-3.5 py-2 bg-purple-50 border border-purple-100 rounded-xl text-xs font-semibold text-purple-700 flex items-center gap-2">
                      <Layers className="w-3.5 h-3.5" />
                      {departmentList.filter(d => d.scheduleType === 'division_wise').length} Division-Wise
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200">
                          <th className="p-4 pl-6 font-semibold text-slate-600 text-xs uppercase tracking-wider">Department</th>
                          <th className="p-4 font-semibold text-slate-600 text-xs uppercase tracking-wider text-center">Scheduler Mode</th>
                          <th className="p-4 font-semibold text-slate-600 text-xs uppercase tracking-wider text-center">Timing & Schedule</th>
                          <th className="p-4 font-semibold text-slate-600 text-xs uppercase tracking-wider text-center">Access Status</th>
                          <th className="p-4 pr-6 font-semibold text-slate-600 text-xs uppercase tracking-wider text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {departmentList.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-12 text-center text-slate-500">
                              <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                              <p className="font-semibold text-slate-700">No departments found</p>
                              <p className="text-xs text-slate-400 mt-1">Departments are automatically detected from student profiles.</p>
                            </td>
                          </tr>
                        ) : (
                          departmentList.map((dep) => {
                            const isDivWise = dep.scheduleType === 'division_wise';
                            const divisions: any[] = dep.divisions || [];
                            const isExpanded = expandedDeptId === dep.id;
                            const isDeptActive = (dep.isCurrentlyActive ?? dep.isActive);

                            return (
                              <React.Fragment key={dep.id}>
                                <tr className={`hover:bg-slate-50/70 transition-colors ${isExpanded ? 'bg-indigo-50/20' : ''}`}>
                                  <td className="p-4 pl-6">
                                    <div className="flex items-center gap-3.5">
                                      <div className="w-10 h-10 rounded-xl bg-indigo-50/80 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 shadow-xs">
                                        <Building2 className="w-5 h-5" />
                                      </div>
                                      <div>
                                        <span className="font-bold text-slate-800 text-sm block leading-snug">{dep.name}</span>
                                        {divisions.length > 0 ? (
                                          <div className="mt-1">
                                            <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md inline-block">
                                              {divisions.length} {divisions.length === 1 ? 'Division' : 'Divisions'} ({divisions.map(d => d.name).join(', ')})
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-xs text-slate-400">All department students</span>
                                        )}
                                      </div>
                                    </div>
                                  </td>

                                  <td className="p-4 text-center">
                                    {isDivWise ? (
                                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-700 border border-purple-200/70 rounded-full text-xs font-bold">
                                        <Layers className="w-3.5 h-3.5 text-purple-600" />
                                        Division-Wise
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200/70 rounded-full text-xs font-bold">
                                        <Building2 className="w-3.5 h-3.5 text-blue-600" />
                                        Whole Dept
                                      </span>
                                    )}
                                  </td>

                                  <td className="p-4 text-center">
                                    {isDivWise ? (
                                      <div className="flex flex-col items-center gap-1">
                                        <div className="flex flex-wrap justify-center gap-1 max-w-[220px]">
                                          {divisions.map((d: any) => (
                                            <span 
                                              key={d.name} 
                                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                                (d.isCurrentlyActive ?? d.isActive) 
                                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                                              }`}
                                            >
                                              Div {d.name}: {(d.isCurrentlyActive ?? d.isActive) ? 'ON' : 'OFF'}
                                            </span>
                                          ))}
                                        </div>
                                        <button 
                                          onClick={() => setExpandedDeptId(isExpanded ? null : dep.id)}
                                          className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold inline-flex items-center gap-1 mt-0.5"
                                        >
                                          {isExpanded ? 'Hide Division Times' : 'View Division Times'}
                                          {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                        </button>
                                      </div>
                                    ) : dep.autoEnableTime && dep.autoDisableTime ? (
                                      <div className="text-[11px] leading-tight font-medium text-slate-600 whitespace-nowrap bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100 inline-block text-left">
                                        <div className="flex items-center gap-1 text-slate-700 font-semibold">
                                          <Clock className="w-3 h-3 text-indigo-500" />
                                          {formatDateTimeIST(dep.autoEnableTime)}
                                        </div>
                                        <div className="text-slate-400 pl-4 text-[10px]">to {formatDateTimeIST(dep.autoDisableTime)}</div>
                                      </div>
                                    ) : (
                                      <span className="text-xs font-medium text-slate-400 italic">No time window set</span>
                                    )}
                                  </td>

                                  <td className="p-4 text-center">
                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full ${
                                      isDeptActive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                                    }`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${isDeptActive ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                                      {isDeptActive ? 'ACTIVE' : 'DISABLED'}
                                    </span>
                                  </td>

                                  <td className="p-4 pr-6 text-right">
                                    <div className="flex justify-end items-center gap-2">
                                      {divisions.length > 0 && (
                                        <button
                                          onClick={() => setExpandedDeptId(isExpanded ? null : dep.id)}
                                          className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-1 ${
                                            isExpanded ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                          }`}
                                          title="Expand Division Breakdown"
                                        >
                                          <Layers className="w-3.5 h-3.5" />
                                          {isExpanded ? 'Divisions' : 'Divisions'}
                                          {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                        </button>
                                      )}

                                      <button
                                        onClick={() => openScheduleModal(dep)}
                                        className="px-3 py-2 rounded-lg text-sm font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-indigo-600 hover:border-indigo-200 transition-colors flex items-center gap-1.5 shadow-sm"
                                        title="Configure Schedule & Mode"
                                      >
                                        <CalendarClock className="w-4 h-4 text-indigo-600" />
                                        <span className="hidden sm:inline">Schedule</span>
                                      </button>

                                      <button
                                        onClick={() => handleToggleDepartment(dep.id, !isDeptActive)}
                                        className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors shadow-sm ${
                                          isDeptActive 
                                            ? 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700 border border-slate-200' 
                                            : 'bg-indigo-600 text-white hover:bg-indigo-700'
                                        }`}
                                      >
                                        {isDeptActive ? 'Disable Dept' : 'Enable Dept'}
                                      </button>
                                    </div>
                                  </td>
                                </tr>

                                {/* Expanded Division Breakdown Row */}
                                {isExpanded && (
                                  <tr className="bg-slate-50/90 border-b border-slate-200">
                                    <td colSpan={5} className="p-4 pl-12 pr-6">
                                      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                                        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                                          <div className="flex items-center gap-2">
                                            <Layers className="w-4 h-4 text-purple-600" />
                                            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                                              Division Status & Timing Breakdown for {dep.name}
                                            </h4>
                                          </div>
                                          <button
                                            onClick={() => openScheduleModal(dep)}
                                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                                          >
                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                            Edit Division Schedules
                                          </button>
                                        </div>

                                        {divisions.length === 0 ? (
                                          <p className="text-xs text-slate-400 italic py-2">No division configurations set yet. Click Schedule to add divisions.</p>
                                        ) : (
                                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {divisions.map((div: any) => {
                                              const isDivActive = (div.isCurrentlyActive ?? div.isActive);
                                              return (
                                                <div 
                                                  key={div.name}
                                                  className={`p-3 rounded-xl border transition-all ${
                                                    isDivActive 
                                                      ? 'bg-emerald-50/40 border-emerald-200' 
                                                      : 'bg-slate-50 border-slate-200 opacity-90'
                                                  }`}
                                                >
                                                  <div className="flex items-center justify-between mb-2">
                                                    <div className="flex items-center gap-2">
                                                      <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-800 shadow-xs">
                                                        {div.name}
                                                      </span>
                                                      <span className="font-bold text-xs text-slate-800">Division {div.name}</span>
                                                    </div>
                                                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                                                      isDivActive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                                                    }`}>
                                                      {isDivActive ? 'ACTIVE' : 'DISABLED'}
                                                    </span>
                                                  </div>

                                                  <div className="text-[11px] text-slate-500 mb-3 space-y-0.5">
                                                    {div.autoEnableTime && div.autoDisableTime ? (
                                                      <div>
                                                        <span className="text-slate-400 font-medium">Window (IST): </span>
                                                        <span className="font-semibold text-slate-700">
                                                          {formatTimeIST(div.autoEnableTime, false)} - {formatTimeIST(div.autoDisableTime, false)}
                                                        </span>
                                                      </div>
                                                    ) : (
                                                      <span className="text-slate-400 italic">No timing constraint (Manual status)</span>
                                                    )}
                                                  </div>

                                                  <button
                                                    onClick={() => handleToggleDivision(dep.id, div.name, !isDivActive)}
                                                    className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                                                      isDivActive 
                                                        ? 'bg-white hover:bg-rose-50 text-rose-700 border border-rose-200' 
                                                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                                                    }`}
                                                  >
                                                    {isDivActive ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                                    {isDivActive ? `Disable Div ${div.name}` : `Enable Div ${div.name}`}
                                                  </button>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'results' && has('result:view') && (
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
                      {(Array.isArray(exams) ? exams : []).map(ex => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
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
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Division</th>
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
                          <td colSpan={12} className="px-6 py-12 text-center text-slate-500 font-medium">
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
                            <td className="px-6 py-4 font-bold text-slate-900">{getStudentName(r)}</td>
                            <td className="px-6 py-4 font-bold text-[#5B45F3] text-sm">{r.enrollment_number || '-'}</td>
                            <td className="px-6 py-4 text-slate-500">{r.studentDepartment || '-'}</td>
                            <td className="px-6 py-4 text-slate-500">{r.studentDivision || '-'}</td>
                            <td className="px-6 py-4">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-700 border border-indigo-100/80 rounded-lg text-xs font-bold whitespace-nowrap">
                                <BookOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                {getExamTitle(r)}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-500 text-sm whitespace-nowrap">{r.started_at ? formatTimeIST(r.started_at) : '-'}</td>
                            <td className="px-6 py-4 text-slate-500 text-sm whitespace-nowrap">{r.submitted_at ? formatTimeIST(r.submitted_at) : '-'}</td>
                            <td className="px-6 py-4 font-medium whitespace-nowrap"><span className="text-[#5B45F3] font-bold">{(r.correct_count || 0) + (r.wrong_count || 0)}</span> <span className="text-slate-400">/ {r.unattempted_count || 0}</span></td>
                            <td className="px-6 py-4 font-bold text-slate-700">{r.score}</td>
                            <td className="px-6 py-4">
                              {r.status === 'exposed' ? (
                                <span className="bg-rose-100 text-rose-600 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider whitespace-nowrap">
                                  EXPOSED
                                </span>
                              ) : r.status === 'submitted' ? (
                                <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider whitespace-nowrap">
                                  SUBMITTED
                                </span>
                              ) : r.status === 'auto_submitted' ? (
                                <span className="bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider whitespace-nowrap">
                                  AUTO SUBMITTED
                                </span>
                              ) : (
                                <span className="text-slate-500 text-sm uppercase tracking-wider font-semibold">
                                  {(r.status || '').replace('_', ' ').toUpperCase()}
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-right flex justify-end gap-2">
                              <button onClick={() => handleViewResultDetails(r)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="View Details">
                                <BookOpen className="w-4 h-4" />
                              </button>
                              {has('result:delete') && (<button onClick={() => handleDeleteResult(r.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="Delete Result">
                                <Trash2 className="w-4 h-4" />
                              </button>)}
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

            {activeTab === 'blocked' && has('student:view_blocked') && (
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
                      {(Array.isArray(blockedStudents) ? blockedStudents : []).map((b) => (
                        <tr key={b.enrollment_number} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-0">
                          <td className="px-4 py-3 sm:px-6 sm:py-4 font-medium text-slate-800">{b.enrollment_number}</td>
                          <td className="px-4 py-3 sm:px-6 sm:py-4 text-slate-600">{b.reason || '-'}</td>
                          <td className="px-4 py-3 sm:px-6 sm:py-4 text-right">
                            <button onClick={() => {
                              // No confirm to avoid iframe restrictions
                              fetch(`/api/admin/blocked-students/${b.enrollment_number}`, {
                                method: 'DELETE',
                                headers: { Authorization: `Bearer ${getAuthToken()}` }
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
                      {(Array.isArray(blockedStudents) ? blockedStudents : []).length === 0 && (
                        <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-500">No blocked students found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'students' && has('student:view') && (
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
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer"
                      value={studentDepartmentFilter}
                      onChange={(e) => {
                        setStudentDepartmentFilter(e.target.value);
                        setStudentDivisionFilter('All');
                      }}
                    >
                      <option value="All">All Departments</option>
                      {departments.map((dept: any) => <option key={dept} value={dept}>{dept}</option>)}
                    </select>
                    <select 
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer"
                      value={studentDivisionFilter}
                      onChange={(e) => setStudentDivisionFilter(e.target.value)}
                    >
                      <option value="All">All Divisions</option>
                      {availableStudentDivisions.map((div: any) => <option key={div} value={div}>Division {div}</option>)}
                    </select>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-100">
                        <th className="px-6 py-4 w-12 align-bottom">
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
                              {has('student:delete') && (<button onClick={() => handleDeleteStudent(s.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="Delete Student">
                                <Trash2 className="w-4 h-4" />
                              </button>)}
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

            {activeTab === 'roles' && has('role:view') && (
              <div id="roles-table-container" className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="p-4 sm:p-6 border-b border-slate-100 flex justify-between items-center bg-white">
                  <div>
                    <h2 className="font-bold tracking-tight text-slate-800 text-lg">Role Management</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Manage administrative roles and assigned system permissions.</p>
                  </div>
                  <span className="px-3 py-1 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-full border border-indigo-100">
                    {(Array.isArray(roles) ? roles : []).length} Total Roles
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-100">
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Role Name</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Permissions</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(Array.isArray(roles) ? roles : []).map((role) => {
                        const isSuper = role.name === 'SuperAdmin';
                        return (
                          <tr key={role.id || role._id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4 font-bold text-slate-900">
                              <div className="flex items-center gap-2">
                                <span>{role.name}</span>
                                {isSuper && (
                                  <span className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold rounded">
                                    System
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-slate-500">
                              <div className="flex flex-wrap gap-1.5 max-w-2xl">
                                {isSuper ? (
                                  <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-medium">
                                    All Permissions (Full Access)
                                  </span>
                                ) : (
                                  <>
                                    {(role.permissions || []).slice(0, 4).map((p: string) => (
                                      <span key={p} className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-xs border border-slate-200">
                                        {p}
                                      </span>
                                    ))}
                                    {(role.permissions || []).length > 4 && (
                                      <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded text-xs font-medium border border-indigo-100">
                                        +{(role.permissions || []).length - 4} more
                                      </span>
                                    )}
                                    {(!role.permissions || role.permissions.length === 0) && (
                                      <span className="text-xs text-slate-400 italic">No permissions assigned</span>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex justify-end items-center gap-2">
                                {has('role:update') && (
                                  <button
                                    onClick={() => {
                                      setEditingRole(role);
                                      setRoleForm({ name: role.name, permissions: role.permissions || [] });
                                      setIsRoleModalOpen(true);
                                    }}
                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                                    title="Edit Role"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                )}
                                {!isSuper && has('role:delete') && (
                                  <button
                                    onClick={() => handleDeleteRole(role.id || role._id)}
                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                    title="Delete Role"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {(Array.isArray(roles) ? roles : []).length === 0 && (
                        <tr>
                          <td colSpan={3} className="py-12 text-center text-slate-500">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <p className="font-semibold text-slate-700">No roles found</p>
                              <p className="text-xs text-slate-400 max-w-sm">Create custom administrative roles with tailored permission sets using the "Add Role" button above.</p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'admins' && has('admin:view') && (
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
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest">Role</th>
                        <th className="px-6 py-4 text-xs font-bold text-[#64748B] uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(Array.isArray(admins) ? admins : []).map(a => (
                        <tr key={a.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-900">{a.name}</td>
                          <td className="px-6 py-4 text-slate-500">{a.email}</td>
                          <td className="px-6 py-4 text-slate-500">
                            <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-medium border border-slate-200">
                              {roles.find(r => r.id === a.role)?.name || a.role || 'Admin'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right flex justify-end gap-2">
                            {has('admin:reset_password') && (<button onClick={() => { setPasswordModalAdminId(a.id); setIsPasswordModalOpen(true); }} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Change Password">
                              <Key className="w-4 h-4" />
                            </button>)}
                            {has('admin:delete') && (<button onClick={() => handleDeleteAdmin(a.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="Delete Admin">
                              <Trash2 className="w-4 h-4" />
                            </button>)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {activeTab === 'maintenance' && has('system:view_maintenance') && (<MaintenanceSettings />)}
            {availableTabs.length === 0 && !loading && !permissionsLoading && (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm my-8">
                <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-slate-800">No Access Permissions</h3>
                <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                  Your administrative account does not have permission to view any dashboard sections. Please contact a Super Administrator to assign the necessary roles and permissions.
                </p>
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
              <h3 className="text-xl font-bold text-slate-800">Create New Exam</h3>
              <button onClick={() => setIsCreateExamModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateExam} className="p-6 space-y-4 max-h-[85vh] overflow-y-auto">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Exam Title</label>
                <input required type="text" placeholder="e.g. Midterm Assessment" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.title} onChange={e => setExamForm({...examForm, title: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Subject</label>
                <input required type="text" placeholder="e.g. Computer Networks" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.subject} onChange={e => setExamForm({...examForm, subject: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Faculty Name</label>
                <input type="text" placeholder="e.g. Dr. Smith" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.faculty_name} onChange={e => setExamForm({...examForm, faculty_name: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Time Limit (mins)</label>
                  <input required type="number" min="1" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.duration_minutes} onChange={e => setExamForm({...examForm, duration_minutes: parseInt(e.target.value) || 0})} />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Total Marks</label>
                  <input required type="number" min="1" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.total_marks} onChange={e => setExamForm({...examForm, total_marks: parseInt(e.target.value) || 0})} />
                </div>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <input type="checkbox" id="negativeMarking" className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500" checked={examForm.enable_negative_marking} onChange={e => setExamForm({...examForm, enable_negative_marking: e.target.checked})} />
                <label htmlFor="negativeMarking" className="text-sm font-semibold text-slate-700">Enable Negative Marking</label>
              </div>
              <div className="grid grid-cols-1 gap-4 mt-2">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Start Date & Time</label>
                  <input required type="datetime-local" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.start_time} onChange={e => setExamForm({...examForm, start_time: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">End Date & Time</label>
                  <input required type="datetime-local" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={examForm.end_time} onChange={e => setExamForm({...examForm, end_time: e.target.value})} />
                </div>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setIsCreateExamModalOpen(false)} className="flex-1 py-3 font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
                <button type="submit" className="flex-1 py-3 bg-[#5B45F3] hover:bg-indigo-600 text-white font-semibold rounded-xl transition-colors">Create Exam</button>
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
                <button type="submit" className="px-4 py-2 bg-[#5B45F3] hover:bg-indigo-600 text-white font-semibold rounded-lg transition-colors">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Department & Division Access Scheduler Modal */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-100">
            {/* Modal Header */}
            <div className="flex justify-between items-center p-6 border-b border-slate-100 bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    Schedule Access &bull; {scheduleDept?.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Choose between whole department or division-wise scheduling
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsScheduleModalOpen(false)} 
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form id="dept-schedule-form" onSubmit={handleSaveSchedule} className="p-6 overflow-y-auto space-y-6">
              {/* Option Selector: Whole Department vs Division Wise */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Select Scheduling Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Option 1: Whole Department */}
                  <div
                    onClick={() => setScheduleType('whole_department')}
                    className={`cursor-pointer p-4 rounded-xl border-2 transition-all ${
                      scheduleType === 'whole_department'
                        ? 'border-indigo-600 bg-indigo-50/40 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <Building2 className={`w-4 h-4 ${scheduleType === 'whole_department' ? 'text-indigo-600' : 'text-slate-500'}`} />
                        <span className={`font-bold text-sm ${scheduleType === 'whole_department' ? 'text-indigo-900' : 'text-slate-800'}`}>
                          Whole Department
                        </span>
                      </div>
                      <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                        scheduleType === 'whole_department' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                      }`}>
                        {scheduleType === 'whole_department' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Apply a unified schedule and status to all students belonging to {scheduleDept?.name}.
                    </p>
                  </div>

                  {/* Option 2: Division-Wise */}
                  <div
                    onClick={() => setScheduleType('division_wise')}
                    className={`cursor-pointer p-4 rounded-xl border-2 transition-all ${
                      scheduleType === 'division_wise'
                        ? 'border-purple-600 bg-purple-50/40 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <Layers className={`w-4 h-4 ${scheduleType === 'division_wise' ? 'text-purple-600' : 'text-slate-500'}`} />
                        <span className={`font-bold text-sm ${scheduleType === 'division_wise' ? 'text-purple-900' : 'text-slate-800'}`}>
                          Division-Wise
                        </span>
                      </div>
                      <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                        scheduleType === 'division_wise' ? 'border-purple-600 bg-purple-600' : 'border-slate-300'
                      }`}>
                        {scheduleType === 'division_wise' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Set individual access times and switches for each division (e.g. Div A, Div B, etc.).
                    </p>
                  </div>
                </div>
              </div>

              {/* Mode 1: Whole Department Configuration */}
              {scheduleType === 'whole_department' && (
                <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div>
                      <span className="font-bold text-sm text-slate-800 block">Department Access Status</span>
                      <span className="text-xs text-slate-500">Enable or disable access directly when no time window is active</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWholeDeptActive(!wholeDeptActive)}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        wholeDeptActive 
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700' 
                          : 'bg-rose-600 text-white hover:bg-rose-700'
                      }`}
                    >
                      {wholeDeptActive ? 'STATUS: ACTIVE' : 'STATUS: DISABLED'}
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Start Time (Auto Enable Department)
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduleStart}
                      onChange={(e) => setScheduleStart(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                      End Time (Auto Disable Department)
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduleEnd}
                      onChange={(e) => setScheduleEnd(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                    />
                  </div>

                  <div className="flex justify-between items-center pt-2">
                    <button
                      type="button"
                      onClick={() => { setScheduleStart(''); setScheduleEnd(''); }}
                      className="text-xs text-slate-500 hover:text-rose-600 font-semibold transition-colors"
                    >
                      Clear Timing Window (Revert to Manual Toggle)
                    </button>
                    <span className="text-[11px] text-slate-400">
                      {scheduleStart && scheduleEnd ? 'Active between specified dates' : 'Always adheres to manual status'}
                    </span>
                  </div>
                </div>
              )}

              {/* Mode 2: Division-Wise Configuration */}
              {scheduleType === 'division_wise' && (
                <div className="space-y-4">
                  {/* Division Toolbar */}
                  <div className="bg-purple-50/50 p-4 rounded-xl border border-purple-100 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-purple-900 uppercase tracking-wider">
                        Division Quick Actions
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setDivisionsList(divisionsList.map(d => ({ ...d, isActive: true })))}
                          className="px-2.5 py-1 bg-white border border-purple-200 hover:bg-purple-100 text-purple-700 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Enable All
                        </button>
                        <button
                          type="button"
                          onClick={() => setDivisionsList(divisionsList.map(d => ({ ...d, isActive: false })))}
                          className="px-2.5 py-1 bg-white border border-purple-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-600 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Disable All
                        </button>
                      </div>
                    </div>

                    {/* Bulk Division Schedule Tool */}
                    <div className="pt-2 border-t border-purple-200/60">
                      <span className="text-[11px] font-semibold text-purple-800 block mb-1.5">
                        Apply Timing Window to All Divisions:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                        <input
                          type="datetime-local"
                          value={bulkDivStart}
                          onChange={(e) => setBulkDivStart(e.target.value)}
                          placeholder="Bulk Start Time"
                          className="px-2.5 py-1.5 bg-white border border-purple-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-purple-500"
                        />
                        <input
                          type="datetime-local"
                          value={bulkDivEnd}
                          onChange={(e) => setBulkDivEnd(e.target.value)}
                          placeholder="Bulk End Time"
                          className="px-2.5 py-1.5 bg-white border border-purple-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-purple-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (bulkDivStart && bulkDivEnd) {
                            setDivisionsList(divisionsList.map(d => ({
                              ...d,
                              autoEnableTime: bulkDivStart,
                              autoDisableTime: bulkDivEnd
                            })));
                            toast.success('Applied timing to all divisions');
                          } else {
                            toast.error('Select both start and end times for bulk apply');
                          }
                        }}
                        className="w-full py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition-colors"
                      >
                        Apply Window to All Divisions
                      </button>
                    </div>

                    {/* Add Custom Division */}
                    <div className="pt-2 border-t border-purple-200/60 flex gap-2">
                      <input
                        type="text"
                        placeholder="Add new division (e.g. C, D, E)"
                        value={newDivisionInput}
                        onChange={(e) => setNewDivisionInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const name = newDivisionInput.trim().toUpperCase();
                            if (name && !divisionsList.some(d => d.name === name)) {
                              setDivisionsList([...divisionsList, { name, isActive: true, autoEnableTime: '', autoDisableTime: '' }]);
                              setNewDivisionInput('');
                            }
                          }
                        }}
                        className="flex-1 px-3 py-1.5 bg-white border border-purple-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-purple-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const name = newDivisionInput.trim().toUpperCase();
                          if (name && !divisionsList.some(d => d.name === name)) {
                            setDivisionsList([...divisionsList, { name, isActive: true, autoEnableTime: '', autoDisableTime: '' }]);
                            setNewDivisionInput('');
                          }
                        }}
                        className="px-3 py-1.5 bg-white border border-purple-300 hover:bg-purple-100 text-purple-700 font-bold rounded-lg text-xs transition-colors flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Division
                      </button>
                    </div>
                  </div>

                  {/* Divisions List */}
                  <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                    {divisionsList.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs">
                        No divisions added yet. Add divisions using the box above.
                      </div>
                    ) : (
                      divisionsList.map((div, idx) => (
                        <div key={div.name} className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center font-bold text-xs text-indigo-700">
                                {div.name}
                              </span>
                              <span className="font-bold text-sm text-slate-800">
                                Division {div.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...divisionsList];
                                  updated[idx].isActive = !updated[idx].isActive;
                                  setDivisionsList(updated);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                                  div.isActive 
                                    ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' 
                                    : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                                }`}>
                                {div.isActive ? 'ACTIVE' : 'DISABLED'}
                              </button>
                              {divisionsList.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setDivisionsList(divisionsList.filter((_, i) => i !== idx))}
                                  className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors"
                                  title="Remove Division"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                Auto Enable Start:
                              </label>
                              <input
                                type="datetime-local"
                                value={div.autoEnableTime || ''}
                                onChange={(e) => {
                                  const updated = [...divisionsList];
                                  updated[idx].autoEnableTime = e.target.value;
                                  setDivisionsList(updated);
                                }}
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                Auto Disable End:
                              </label>
                              <input
                                type="datetime-local"
                                value={div.autoDisableTime || ''}
                                onChange={(e) => {
                                  const updated = [...divisionsList];
                                  updated[idx].autoDisableTime = e.target.value;
                                  setDivisionsList(updated);
                                }}
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 text-xs"
                              />
                            </div>
                          </div>

                          {(div.autoEnableTime || div.autoDisableTime) && (
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...divisionsList];
                                updated[idx].autoEnableTime = '';
                                updated[idx].autoDisableTime = '';
                                setDivisionsList(updated);
                              }}
                              className="text-[11px] text-slate-400 hover:text-rose-600 font-medium"
                            >
                              Clear Division Window (Manual Status Only)
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </form>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50 shrink-0">
              <button 
                type="button" 
                onClick={() => setIsScheduleModalOpen(false)} 
                className="px-4 py-2 text-slate-600 font-semibold hover:bg-slate-100 rounded-xl transition-colors text-sm"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                form="dept-schedule-form" 
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-colors shadow-sm text-sm flex items-center gap-2"
              >
                <Save className="w-4 h-4" /> Save Schedule & Access
              </button>
            </div>
          </div>
        </div>
      )}

      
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
                    {["student:view","student:create","student:delete","student:bulk_delete","student:view_blocked","student:block","student:unblock","exam:view","exam:create","exam:view_details","exam:update_status","exam:delete","exam:assign_students","question:create","question:delete","result:view","result:view_details","result:delete","result:bulk_delete","admin:view","admin:create","admin:reset_password","admin:delete","role:view","role:create","role:update","role:delete","department:view","department:toggle","department:update_schedule","system:view_metrics","system:view_maintenance","system:toggle_maintenance"].map(perm => (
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

      {isAddAdminModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="font-bold text-slate-800">Add Admin</h3>
              <button onClick={() => setIsAddAdminModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAdmin} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Name</label>
                <input required type="text" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={adminForm.name} onChange={e => setAdminForm({...adminForm, name: e.target.value})} />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
                <input required type="email" className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={adminForm.email} onChange={e => setAdminForm({...adminForm, email: e.target.value})} />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
                <select className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={adminForm.role} onChange={e => setAdminForm({...adminForm, role: e.target.value})}>
                  <option value="admin">Super Admin</option>
                  {(Array.isArray(roles) ? roles : []).map(r => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Password</label>
                <input required={!isEditAdmin} placeholder={isEditAdmin ? "Leave blank to keep current" : ""} type="password" minLength={6} className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600" value={adminForm.password} onChange={e => setAdminForm({...adminForm, password: e.target.value})} />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => { setIsAddAdminModalOpen(false); setIsEditAdmin(false); }} className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#5B45F3] hover:bg-indigo-600 text-white font-semibold rounded-lg transition-colors">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Result Modal */}
      {isViewResultModalOpen && selectedResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-bold text-slate-800">Result Details</h3>
              <button onClick={() => setIsViewResultModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Student</p>
                  <p className="font-semibold text-slate-800">{selectedResult.studentName || 'Unknown'}</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Enrollment No.</p>
                  <p className="font-semibold text-indigo-600">{selectedResult.enrollment_number || '-'}</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Exam</p>
                  <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                    {getExamTitle(selectedResult)}
                  </p>
                </div>
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Status</p>
                  <p className="font-semibold text-slate-800">{(selectedResult.status || '').replace('_', ' ').toUpperCase()}</p>
                </div>
              </div>

              <h4 className="font-bold text-slate-800 mb-4">Performance Summary</h4>
              <div className="grid grid-cols-4 gap-4">
                <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 text-center">
                  <p className="text-2xl font-bold text-blue-700">{selectedResult.score}</p>
                  <p className="text-xs font-bold text-blue-600/70 uppercase tracking-wider mt-1">Score</p>
                </div>
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 text-center">
                  <p className="text-2xl font-bold text-emerald-700">{selectedResult.correct_count || 0}</p>
                  <p className="text-xs font-bold text-emerald-600/70 uppercase tracking-wider mt-1">Correct</p>
                </div>
                <div className="p-4 bg-rose-50 rounded-xl border border-rose-100 text-center">
                  <p className="text-2xl font-bold text-rose-700">{selectedResult.wrong_count || 0}</p>
                  <p className="text-xs font-bold text-rose-600/70 uppercase tracking-wider mt-1">Wrong</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center">
                  <p className="text-2xl font-bold text-slate-700">{selectedResult.unattempted_count || 0}</p>
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-1">Skipped</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

            {/* Delete Confirm Modal */}
      {deleteConfirmDialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-bold text-slate-800">Confirm Deletion</h3>
              <button onClick={() => setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }))} className="text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <p className="text-slate-600 mb-6">Are you sure you want to {deleteConfirmDialog.title}? This action cannot be undone.</p>
              <div className="flex gap-3">
                <button type="button" onClick={() => setDeleteConfirmDialog(prev => ({ ...prev, isOpen: false }))} className="flex-1 py-3 font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
                <button type="button" onClick={deleteConfirmDialog.onConfirm} className="flex-1 py-3 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors shadow-sm shadow-rose-600/20">Delete</button>
              </div>
            </div>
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

    
      {isBlockStudentModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h2 className="text-xl font-bold text-slate-800">Block Student</h2>
              <button onClick={() => setIsBlockStudentModalOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBlockStudent} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Enrollment Number *</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600 bg-slate-50 focus:bg-white transition-colors"
                  value={blockStudentData.enrollment_number}
                  onChange={e => setBlockStudentData({...blockStudentData, enrollment_number: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Reason (Optional)</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600 bg-slate-50 focus:bg-white transition-colors"
                  value={blockStudentData.reason}
                  onChange={e => setBlockStudentData({...blockStudentData, reason: e.target.value})}
                />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsBlockStudentModalOpen(false)} className="px-5 py-2.5 text-slate-600 font-semibold hover:bg-slate-100 rounded-lg transition-colors">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg transition-colors shadow-sm">
                  Block Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isProctoringModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 shrink-0">
              <div>
                <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                  <Camera className="w-5 h-5 text-indigo-600"/> Proctoring Configuration
                </h2>
                {(() => {
                  const currExam = exams.find(e => e.id === proctoringExamId || String(e._id) === String(proctoringExamId));
                  return currExam ? (
                    <p className="text-xs font-semibold text-indigo-600 mt-1">
                      Exam: {currExam.title} ({currExam.subject})
                    </p>
                  ) : null;
                })()}
              </div>
              <button onClick={() => setIsProctoringModalOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Target Mode Status Card */}
              <div className={`p-4 rounded-xl border text-xs font-medium ${
                (proctoringConfig?.enrollmentNumbers || []).length === 0
                  ? 'bg-amber-50/80 border-amber-200 text-amber-800'
                  : 'bg-indigo-50/80 border-indigo-200 text-indigo-800'
              }`}>
                {(proctoringConfig?.enrollmentNumbers || []).length === 0 ? (
                  <div className="flex items-start gap-2.5">
                    <span className="p-1 bg-amber-100 rounded-full text-amber-700 shrink-0">⚠️</span>
                    <div>
                      <strong className="block font-bold text-amber-900 text-sm">No Students Selected (Proctoring Inactive)</strong>
                      <span>Camera proctoring is currently <b>disabled for all students</b> taking this exam because no enrollment numbers have been added below. Add specific students or click <b>"+ Add All Students"</b> to enable proctoring.</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5">
                    <span className="p-1 bg-indigo-100 rounded-full text-indigo-700 shrink-0">🎯</span>
                    <div>
                      <strong className="block font-bold text-indigo-900 text-sm">Targeted Proctoring Active ({proctoringConfig.enrollmentNumbers.length} Student{proctoringConfig.enrollmentNumbers.length > 1 ? 's' : ''})</strong>
                      <span>Proctoring AI will only be activated for the specific student enrollment numbers listed below. All other students will proceed unproctored without camera requirements.</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Enrollment Number Input Form */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1">Add Enrollment Numbers</label>
                <p className="text-xs text-slate-500 mb-3">
                  Type an enrollment number, paste multiple comma/space-separated numbers, or pick from registered students.
                </p>

                <div className="flex gap-2 mb-3">
                  <input 
                    type="text" 
                    id="proctoring-enrollment-input"
                    className="flex-1 px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-600 bg-slate-50 focus:bg-white transition-all text-sm font-medium uppercase placeholder:normal-case"
                    value={enrollmentInput}
                    onChange={e => setEnrollmentInput(e.target.value)}
                    placeholder="e.g. STU001, STU002 or paste list..."
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddEnrollmentNumber();
                      }
                    }}
                  />
                  <button 
                    type="button" 
                    id="proctoring-add-enrollment-btn"
                    onClick={() => handleAddEnrollmentNumber()} 
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-sm transition-colors shadow-sm cursor-pointer shrink-0"
                  >
                    Add
                  </button>
                </div>

                {/* Quick Picker from Registered Students */}
                {Array.isArray(students) && students.length > 0 && (
                  <div className="mb-3">
                    <select
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                      defaultValue=""
                      onChange={e => {
                        if (e.target.value) {
                          handleAddEnrollmentNumber(e.target.value);
                          e.target.value = '';
                        }
                      }}
                    >
                      <option value="" disabled>+ Or select a registered student from database...</option>
                      {students.map((s: any) => {
                        const enr = (s.enrollment_number || '').trim().toUpperCase();
                        const isAlreadyAdded = (proctoringConfig?.enrollmentNumbers || []).includes(enr);
                        return (
                          <option key={s.id || s.enrollment_number} value={enr} disabled={isAlreadyAdded}>
                            {enr} - {s.name} {s.department ? `(${s.department}${s.division ? ' - ' + s.division : ''})` : ''} {isAlreadyAdded ? '✓ Added' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {/* Quick Bulk Actions */}
                <div className="flex flex-wrap gap-2 mb-4">
                  {Array.isArray(students) && students.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAddAllStudentsToProctoring}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 text-xs font-bold rounded-lg transition-colors border border-slate-200 hover:border-indigo-200"
                    >
                      + Add All Students ({students.length})
                    </button>
                  )}
                  {Array.from(new Set((students || []).map((s: any) => s.department).filter(Boolean))).map((depName: string) => (
                    <button
                      key={depName}
                      type="button"
                      onClick={() => handleAddDepartmentStudentsToProctoring(depName)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-600 text-xs font-semibold rounded-lg transition-colors border border-slate-200"
                    >
                      + {depName}
                    </button>
                  ))}
                  {(proctoringConfig?.enrollmentNumbers || []).length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearProctoringEnrollments}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-lg transition-colors border border-rose-200 ml-auto"
                    >
                      Clear List
                    </button>
                  )}
                </div>

                {/* Targeted List Tags */}
                <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 min-h-[70px] max-h-48 overflow-y-auto">
                  <div className="flex flex-wrap gap-2">
                    {(proctoringConfig?.enrollmentNumbers || []).map((enr: string) => {
                      const studentObj = (students || []).find((s: any) => (s.enrollment_number || '').trim().toUpperCase() === enr.toUpperCase());
                      return (
                        <span key={enr} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-indigo-900 text-xs font-bold rounded-lg border border-indigo-100 shadow-xs">
                          <span className="text-indigo-600">{enr}</span>
                          {studentObj?.name && (
                            <span className="text-slate-500 font-normal text-[11px]">({studentObj.name})</span>
                          )}
                          <button 
                            type="button" 
                            onClick={() => handleRemoveEnrollmentNumber(enr)} 
                            className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors"
                            title="Remove"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      );
                    })}
                    {(proctoringConfig?.enrollmentNumbers || []).length === 0 && (
                      <span className="text-xs text-slate-400 italic py-2">
                        No student enrollment numbers added (Proctoring is disabled for all students until students are added above).
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Timing & Sensitivity Settings */}
              <form id="proctoring-form" onSubmit={handleSaveProctoring} className="pt-4 border-t border-slate-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Camera Snapshot Interval
                    </label>
                    <div className="relative">
                      <input 
                        type="number" min="10" max="600"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-600 bg-slate-50 focus:bg-white text-sm font-semibold text-slate-800"
                        value={proctoringConfig?.snapshotIntervalSec ?? 60}
                        onChange={e => setProctoringConfig({...proctoringConfig, snapshotIntervalSec: Number(e.target.value)})}
                      />
                      <span className="absolute right-3.5 top-2.5 text-xs font-semibold text-slate-400 pointer-events-none">seconds</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Periodic snapshot frequency (recommended 60s)</p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Obstruction Freeze Delay
                    </label>
                    <div className="relative">
                      <input 
                        type="number" min="1" max="60"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-600 bg-slate-50 focus:bg-white text-sm font-semibold text-slate-800"
                        value={proctoringConfig?.obstructionThresholdSec ?? 2}
                        onChange={e => setProctoringConfig({...proctoringConfig, obstructionThresholdSec: Number(e.target.value)})}
                      />
                      <span className="absolute right-3.5 top-2.5 text-xs font-semibold text-slate-400 pointer-events-none">seconds</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Freeze timer if camera blocked (recommended 2s)</p>
                  </div>
                </div>
              </form>
            </div>

            <div className="p-4 border-t border-slate-100 flex justify-end gap-3 shrink-0 bg-slate-50/50">
              <button 
                type="button" 
                onClick={() => setIsProctoringModalOpen(false)} 
                className="px-5 py-2.5 text-slate-600 font-semibold hover:bg-slate-200/70 rounded-xl transition-colors text-sm"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                form="proctoring-form" 
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-colors shadow-sm text-sm"
              >
                Save Configuration
              </button>
            </div>
          </div>
        </div>
      )}

      {isResultDetailsOpen && selectedResultDetails && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 shrink-0">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><BookOpen className="w-5 h-5 text-indigo-600"/> Result Details</h2>
              <button onClick={() => setIsResultDetailsOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
                <div><span className="font-semibold text-slate-500 block mb-1">Student Name</span><span className="font-medium text-slate-900">{getStudentName(selectedResultDetails)}</span></div>
                <div><span className="font-semibold text-slate-500 block mb-1">Enrollment No.</span><span className="font-medium text-slate-900">{selectedResultDetails.enrollment_number || '-'}</span></div>
                <div><span className="font-semibold text-slate-500 block mb-1">Exam</span><span className="font-medium text-slate-900">{getExamTitle(selectedResultDetails)}</span></div>
                <div><span className="font-semibold text-slate-500 block mb-1">Score</span><span className="font-bold text-indigo-600">{selectedResultDetails.score} / {selectedResultDetails.total_marks || selectedResultDetails.totalMarks || 100}</span></div>
                <div><span className="font-semibold text-slate-500 block mb-1">Status</span><span className={`font-semibold ${selectedResultDetails.status === 'auto_submitted' ? 'text-rose-600' : 'text-emerald-600'}`}>{selectedResultDetails.status}</span></div>
              </div>
              
              {proctoringSession && (
                <div className="mt-8 border-t border-slate-100 pt-6">
                  <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><Camera className="w-5 h-5" /> Proctoring Log</h3>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6 flex gap-6 text-sm">
                    <div>
                      <span className="block text-slate-500 font-medium">Total Freeze Time</span>
                      <span className="font-bold text-slate-800">{Math.round(proctoringSession.totalFrozenMs / 1000)}s</span>
                    </div>
                    
                    <div>
                      <span className="block text-slate-500 font-medium">Session Status</span>
                      <span className="font-bold text-slate-800 capitalize">{proctoringSession.status}</span>
                    </div>
                    {proctoringSession.autoSubmitted && (
                      <div>
                        <span className="block text-rose-500 font-medium">Auto-Submitted</span>
                        <button 
                          onClick={async () => {
                            try {
                              await fetch(`/api/proctoring/admin/restore/${proctoringSession._id}`, {
                                method: 'POST',
                                headers: { Authorization: `Bearer ${getAuthToken()}` }
                              });
                              alert('Session Restored. Student can resume.');
                              setIsProctoringModalOpen(false);
                            } catch(e) {}
                          }}
                          className="mt-1 px-3 py-1 bg-rose-100 text-rose-700 text-xs rounded font-bold hover:bg-rose-200"
                        >
                          Restore Attempt
                        </button>
                      </div>
                    )}
                  </div>

                  {proctoringSession.violations?.length > 0 && (
                    <div className="mb-6">
                      <h4 className="font-bold text-slate-700 mb-3 text-sm text-rose-600 flex items-center gap-2"><AlertCircle className="w-4 h-4" /> Violations ({proctoringSession.violations.length})</h4>
                      <div className="space-y-2">
                        {proctoringSession.violations.map((v: any, idx: number) => (
                          <div key={idx} className="p-3 bg-rose-50 border border-rose-100 rounded-lg text-sm flex justify-between items-start">
                            <div>
                              <div className="font-bold text-rose-700">{v.type.replace('_', ' ').toUpperCase()}</div>
                              <div className="text-rose-500 text-xs">{formatDateTimeIST(v.timestamp, true)}</div>
                            </div>
                            {v.evidencePublicId && (
                               <img src={`https://res.cloudinary.com/demo/image/upload/${v.evidencePublicId}`} className="w-24 h-16 object-cover rounded border border-rose-200" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  
                  <h4 className="font-bold text-slate-700 mb-3 text-sm">Snapshots ({proctoringSession.snapshots?.length || 0})</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {proctoringSession.snapshots?.map((s: any, idx: number) => (
                      <div key={idx} className="bg-slate-100 rounded-lg overflow-hidden border border-slate-200 aspect-video relative">
                        <img src={s.url} alt="Proctoring snapshot" className="w-full h-full object-cover" />
                        <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[10px] p-1 font-mono">
                          {formatTimeIST(s.timestamp, true)}
                        </div>
                      </div>
                    ))}
                    {!proctoringSession.snapshots?.length && <div className="text-sm text-slate-400 col-span-4">No snapshots available.</div>}
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-slate-100 flex justify-end shrink-0">
              <button onClick={() => setIsResultDetailsOpen(false)} className="px-5 py-2.5 bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 rounded-lg transition-colors text-sm">
                Close
              </button>
            </div>
          </div>
        </div>      )}
</div>
  );
}
