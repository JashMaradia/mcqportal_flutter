import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { getAuthToken, formatDateTimeIST, formatTimeIST } from '../utils';
import { RefreshCw, Activity, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function LiveTracking({ exams }: { exams: any[] }) {
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedExamId) {
      setRecords([]);
      setSelectedDepartment('');
      return;
    }
    
    let isMounted = true;
    const fetchStats = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/exam/${selectedExamId}/stats`, {
          headers: { Authorization: `Bearer ${getAuthToken()}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (isMounted) setRecords(data);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    
    fetchStats();

    // Socket
    const socket = io({
       path: '/socket.io',
    });
    
    socket.on('connect', () => {
      socket.emit('joinRoom', `exam:${selectedExamId}`);
    });

    socket.on('examStatsUpdate', (update: any) => {
      if (update.examId !== selectedExamId) return;
      
      setRecords(prev => {
        const newRecords = [...prev];
        const existingIdx = newRecords.findIndex(r => r.studentId === update.student.studentId);
        
        if (existingIdx !== -1) {
          newRecords[existingIdx] = { 
            ...newRecords[existingIdx], 
            ...update.student, 
            department: update.department 
          };
        } else {
          newRecords.push({
            studentId: update.student.studentId,
            studentName: update.student.studentName,
            studentNumber: update.student.studentNumber,
            department: update.department,
            enteredAt: update.student.enteredAt,
            submittedAt: update.student.submittedAt
          });
        }
        return newRecords;
      });
    });

    socket.on('examStatsCleared', (data: any) => {
      if (data?.studentId) {
        setRecords(prev => prev.filter(r => r.studentId !== data.studentId));
      } else {
        setRecords([]);
      }
    });

    return () => {
      isMounted = false;
      socket.disconnect();
    };
  }, [selectedExamId]);

  const handleDeleteRecord = async (studentId: string, studentName: string) => {
    if (!confirm(`Are you sure you want to delete live tracking data for ${studentName}?`)) return;
    try {
      const res = await fetch(`/api/exam/${selectedExamId}/stats?studentId=${studentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        setRecords(prev => prev.filter(r => r.studentId !== studentId));
        toast.success(`Deleted tracking record for ${studentName}`);
      } else {
        toast.error('Failed to delete tracking record');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error deleting record');
    }
  };

  const handleClearAll = async () => {
    if (!confirm('Are you sure you want to clear ALL live tracking data for this exam?')) return;
    try {
      const res = await fetch(`/api/exam/${selectedExamId}/stats`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {
        setRecords([]);
        toast.success('Cleared all live tracking records for this exam');
      } else {
        toast.error('Failed to clear tracking records');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error clearing records');
    }
  };

  const uniqueDepartments = Array.from(new Set(records.map(r => r.department))).sort();
  
  const filteredRecords = selectedDepartment 
    ? records.filter(r => r.department === selectedDepartment)
    : records;

  const totalEntered = filteredRecords.length;
  const totalSubmitted = filteredRecords.filter(r => r.submittedAt).length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="font-bold tracking-tight text-slate-800 flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-600" /> Live Exam Tracking
        </h2>
        <div className="flex items-center gap-4">
          {loading && <RefreshCw className="w-4 h-4 text-slate-400 animate-spin" />}
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-indigo-500"></span>
          </span>
          <span className="text-sm text-slate-500">Live</span>
        </div>
      </div>
      
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="flex-1">
          <label className="block text-sm font-semibold text-slate-700 mb-2">Select Exam to Monitor</label>
          <select 
            className="w-full px-4 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600 bg-white"
            value={selectedExamId}
            onChange={e => setSelectedExamId(e.target.value)}
          >
            <option value="">-- Select an Exam --</option>
            {exams.map(ex => (
              <option key={ex.id || ex._id} value={ex.id || ex._id}>{ex.title}</option>
            ))}
          </select>
        </div>
        
        {selectedExamId && (
          <div className="flex-1">
            <label className="block text-sm font-semibold text-slate-700 mb-2">Filter by Department</label>
            <select 
              className="w-full px-4 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-600 bg-white disabled:bg-slate-50"
              value={selectedDepartment}
              onChange={e => setSelectedDepartment(e.target.value)}
              disabled={uniqueDepartments.length === 0}
            >
              <option value="">All Departments</option>
              {uniqueDepartments.map(dep => (
                <option key={dep as string} value={dep as string}>{dep as string}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {selectedExamId ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <div className="bg-slate-50 p-4 border-b border-slate-200 flex flex-wrap gap-4 justify-between items-center text-sm">
             <div className="font-semibold text-slate-700">
               {selectedDepartment ? `Department: ${selectedDepartment}` : 'All Departments'}
             </div>
             <div className="flex items-center gap-4">
               <span className="text-slate-600">Total Logged In: <strong className="text-slate-800">{totalEntered}</strong></span>
               <span className="text-slate-600">Total Submitted: <strong className="text-slate-800">{totalSubmitted}</strong></span>
               {records.length > 0 && (
                 <button
                   onClick={handleClearAll}
                   className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg transition-colors border border-rose-200 flex items-center gap-1.5 ml-2"
                   title="Clear all live tracking data for this exam"
                 >
                   <Trash2 className="w-3.5 h-3.5" /> Clear All Data
                 </button>
               )}
             </div>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-3 font-semibold text-sm">Student Name</th>
                <th className="px-4 py-3 font-semibold text-sm">Enrollment No.</th>
                {!selectedDepartment && <th className="px-4 py-3 font-semibold text-sm">Department</th>}
                <th className="px-4 py-3 font-semibold text-sm">Entered At</th>
                <th className="px-4 py-3 font-semibold text-sm">Status</th>
                <th className="px-4 py-3 font-semibold text-sm text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((r, idx) => (
                <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-700">{r.studentName}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{r.studentNumber}</td>
                  {!selectedDepartment && <td className="px-4 py-3 text-sm text-slate-600">{r.department}</td>}
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {r.enteredAt ? formatDateTimeIST(r.enteredAt, true) : '-'}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {r.submittedAt ? (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                        Submitted ({formatTimeIST(r.submittedAt, false)})
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                        In Progress
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-right">
                    <button
                      onClick={() => handleDeleteRecord(r.studentId, r.studentName)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors inline-flex items-center gap-1 text-xs font-medium"
                      title="Delete student tracking record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredRecords.length === 0 && !loading && (
                <tr>
                  <td colSpan={selectedDepartment ? 5 : 6} className="px-4 py-8 text-center text-sm text-slate-500">
                    No student activity recorded for this selection yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-12 text-slate-500 border border-dashed border-slate-200 rounded-xl">
          Please select an exam to monitor live stats.
        </div>
      )}
    </div>
  );
}
