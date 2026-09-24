import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { getAuthToken, getAuthUser, setAuthUser, clearAuthToken, clearAuthUser, formatDateTimeIST } from '../utils';
import {   LogOut, BookOpen, Clock, PlayCircle, RefreshCw, UserCircle, Building2, Hash , X , AlertCircle, Calendar, CheckCircle2, XCircle, MinusCircle, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { format, isBefore, isAfter } from 'date-fns';
import { io } from 'socket.io-client';

export default function StudentDashboard() {

  const [maintenanceMessage, setMaintenanceMessage] = useState<string | null>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [detailedData, setDetailedData] = useState<any>(null);
  const [loadingResult, setLoadingResult] = useState<string | null>(null);

  const handleViewResults = async (attemptId: string) => {
    setLoadingResult(attemptId);
    try {
      const res = await fetch(`/api/public/results/${attemptId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollment_number: user?.enrollment_number })
      });
      if (res.ok) {
        const data = await res.json();
        setDetailedData(data);
      } else {
        toast.error('Could not load results');
      }
    } catch (e) {
      toast.error('An error occurred');
    }
    setLoadingResult(null);
  };

  const [tick, setTick] = useState(0);
  const user = getAuthUser();
  const navigate = useNavigate();

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState(user?.name === 'Demo Student' ? '' : user?.name || '');
  const [profileDept, setProfileDept] = useState(user?.department || '');
  const [profileDiv, setProfileDiv] = useState(user?.division || '');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  useEffect(() => {
    const checkMaintenance = () => {
      fetch('/api/status')
        .then(res => res.json().catch(() => ({})))
        .then(data => {
          if (data.maintenanceMode) setMaintenanceMessage(data.message);
        })
        .catch(() => {});
    };
    checkMaintenance();
    const interval = setInterval(checkMaintenance, 20000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (user && (user.name === 'Demo Student' || !user.department || !user.division)) {
      setShowProfileModal(true);
    }
    fetchExams();
    const interval = setInterval(() => {
      fetchExams();
    }, 10000);

    const tickInterval = setInterval(() => setTick(t => t + 1), 1000);
    const socket = io({
      path: '/socket.io',
    });
    socket.on('refresh_student_dashboard', () => {
      fetchExams();
    });

    return () => {
      clearInterval(interval);
      clearInterval(tickInterval);
      socket.disconnect();
    };
  }, []);

  if (maintenanceMessage) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 z-[9999] fixed inset-0">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-amber-200 overflow-hidden text-center p-8">
           <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
           <h2 className="text-xl font-bold text-slate-900 mb-2">System Maintenance</h2>
           <p className="text-slate-600">{maintenanceMessage}</p>
        </div>
      </div>
    );
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim() || !profileDept.trim() || !profileDiv.trim()) {
      toast.error('Please fill all fields');
      return;
    }
    setIsUpdatingProfile(true);
    try {
      const res = await fetch('/api/student/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ name: profileName, department: profileDept, division: profileDiv })
      });
      if (res.ok) {
        const updatedUser = await res.json().catch(() => ({}));
        setAuthUser(updatedUser);
        setShowProfileModal(false);
        toast.success('Profile updated successfully');
        window.location.reload();
      } else {
        toast.error('Failed to update profile');
      }
    } catch (err) {
      toast.error('Failed to update profile');
    } finally {
      setIsUpdatingProfile(false);
    }
  };




  const fetchExams = async () => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await fetch('/api/student/exams', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      if (res.status === 401 || res.status === 403) {
        return;
      }
      const contentType = res.headers.get('content-type');
      if (res.ok && contentType && contentType.includes('application/json')) {
        const data = await res.json().catch(() => null);
        if (Array.isArray(data)) {
          setExams(data);
          data.forEach((ex: any) => {
            if (ex.status === "active" && ex.attempt_status !== "submitted") {
              fetch(`/api/exam/${ex.id || ex._id}/enter`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` }
              }).catch(() => {});
            }
          });
        }
      }
    } catch (error) {
      // Ignore network retries or transient connection errors
    }
  };

  const handleLogout = () => {
    clearAuthToken();
    clearAuthUser();
    navigate('/');
  };

  const handleEnterExam = (examId: string) => {
    const el = document.documentElement as any;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
    navigate(`/student/exam/${examId}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
            <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-indigo-600 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl md:text-2xl font-semibold tracking-tight text-slate-900 truncate">Exam Portal - Student</h1>
              <p className="text-slate-500 text-xs sm:text-sm font-medium truncate">{user?.name} <span className="font-mono">({user?.enrollment_number})</span></p>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-4 shrink-0 pl-2">
            <button 
              onClick={() => fetchExams()} 
              className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
              title="Refresh Data"
            >
              <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button onClick={handleLogout} className="flex items-center gap-2 p-2 sm:px-4 sm:py-2 bg-transparent hover:bg-slate-100 sm:bg-slate-100 sm:hover:bg-slate-200 rounded-lg text-sm font-semibold text-slate-700 transition-colors shrink-0">
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 mb-8">Assigned Exams</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {exams.map(exam => {
            const now = new Date();
            const start = new Date(exam.start_time);
            const end = new Date(exam.end_time);
            const isSubmitted = exam.attempt_status === 'submitted' || exam.attempt_status === 'auto_submitted';
            const isAdminStarted = exam.status === 'active';

            return (
              <div key={exam.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col">
                <div className="flex flex-col sm:flex-row justify-between items-start mb-6 pb-4 border-b border-slate-100 gap-3">
                  <div className="min-w-0 w-full">
                    <h3 className="text-xl font-bold tracking-tight text-slate-900 line-clamp-1">{exam.title}</h3>
                    <p className="text-sm font-medium text-slate-500 mt-1 line-clamp-1">{exam.subject}</p>
                  </div>
                  <div className="shrink-0 mt-2 sm:mt-0">
                    {isSubmitted ? (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-emerald-100 text-emerald-700 border border-emerald-200">Completed</span>
                    ) : isAdminStarted ? (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="whitespace-nowrap">Active Now</span>
                      </span>
                    ) : exam.status === 'completed' ? (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-slate-100 text-slate-600 border border-slate-200">Ended</span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-amber-100 text-amber-700 border border-amber-200">Scheduled</span>
                    )}
                  </div>
                </div>
                
                <div className="space-y-3 mb-6">
                  <div className="flex items-center gap-3 text-sm font-semibold text-slate-600">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4 text-slate-500" />
                    </div>
                    <span>{exam.duration_minutes} mins duration</span>
                  </div>
                  {exam.start_time && (
                    <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
                      <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4 text-indigo-600" />
                      </div>
                      <div className="leading-tight">
                        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Start Time (IST)</div>
                        <div className="text-xs font-semibold text-slate-700">{new Date(exam.start_time).toLocaleString('en-IN', {timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short'})}</div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-auto pt-2">
                  {isSubmitted ? (
                    exam.results_published ? (
                        <button disabled={loadingResult === exam.attempt_id} onClick={() => handleViewResults(exam.attempt_id)} className="w-full flex items-center justify-center gap-2 text-sm font-bold text-indigo-700 py-3 bg-indigo-50 rounded-xl border border-indigo-200 hover:bg-indigo-100 transition-colors">
                          {loadingResult === exam.attempt_id ? <div className="w-4 h-4 border-2 border-indigo-400 border-t-indigo-700 rounded-full animate-spin" /> : <FileText className="w-4 h-4" />}
                          View Results
                        </button>
                    ) : (
                        <div className="w-full text-center text-sm font-bold text-emerald-700 py-3 bg-emerald-50 rounded-xl border border-emerald-100">
                          Exam Completed
                        </div>
                    )
                  ) : exam.department_active === false ? (
                    <div className="w-full text-center text-xs sm:text-sm font-bold text-rose-700 py-3 px-3 bg-rose-50 rounded-xl border border-rose-200 leading-tight">
                      {exam.department_message || 'Access Disabled by Admin'}
                    </div>
                  ) : isAdminStarted ? (
                    <button
                      onClick={() => handleEnterExam(exam.id)}
                      className="w-full flex items-center justify-center gap-2 text-sm font-bold text-white py-3 bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-sm"
                    >
                      {exam.attempt_status === 'in_progress' ? 'Resume Exam' : 'Start Exam'}
                      <PlayCircle className="w-4 h-4" />
                    </button>
                  ) : exam.status === 'completed' ? (
                    <button disabled className="w-full text-center text-sm font-semibold text-slate-400 py-3 bg-slate-50 rounded-xl border border-slate-100 cursor-not-allowed">
                      Exam Closed
                    </button>
                  ) : (
                    <button
                      onClick={() => handleEnterExam(exam.id)}
                      className="w-full flex items-center justify-center gap-2 text-sm font-bold text-indigo-700 py-3 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors"
                    >
                      Enter Waiting Room
                      <Clock className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {exams.length === 0 && (
            <div className="col-span-full py-16 text-center text-slate-500 border-2 border-dashed border-slate-200 rounded-2xl font-medium">
              No exams assigned to you yet.
            </div>
          )}
        </div>
      </main>
    
      
      {detailedData && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center z-[100] p-4 overflow-y-auto pt-12 pb-12">
          <div className="bg-slate-50 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden relative mt-12 animate-in fade-in zoom-in-95 duration-200">
            
            <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-slate-900">{detailedData.exam.title}</h1>
                <p className="text-slate-500 font-medium text-sm">{detailedData.exam.subject}</p>
              </div>
              <button onClick={() => setDetailedData(null)} className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-500 hover:text-slate-900">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6">
              <div className="w-full bg-indigo-600 rounded-2xl shadow-sm overflow-hidden mb-8">
                <div className="p-8 text-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
                  <div>
                    <p className="text-indigo-100 font-medium mb-1">Total Score</p>
                    <h2 className="text-5xl font-extrabold">{detailedData.attempt.score} <span className="text-2xl font-semibold opacity-75">/ {detailedData.exam.total_marks}</span></h2>
                  </div>
                  <div className="flex gap-4 overflow-x-auto w-full sm:w-auto pb-2 sm:pb-0 hide-scrollbar">
                    <div className="bg-white/10 rounded-xl p-4 text-center min-w-[90px]">
                      <p className="text-indigo-100 text-sm font-medium mb-1">Correct</p>
                      <p className="text-2xl font-bold text-emerald-300">{detailedData.attempt.correct_count}</p>
                    </div>
                    <div className="bg-white/10 rounded-xl p-4 text-center min-w-[90px]">
                      <p className="text-indigo-100 text-sm font-medium mb-1">Wrong</p>
                      <p className="text-2xl font-bold text-rose-300">{detailedData.attempt.wrong_count}</p>
                    </div>
                    <div className="bg-white/10 rounded-xl p-4 text-center min-w-[90px]">
                      <p className="text-indigo-100 text-sm font-medium mb-1">Skipped</p>
                      <p className="text-2xl font-bold text-slate-300">{detailedData.attempt.unattempted_count}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <h3 className="text-xl font-bold text-slate-800 border-b border-slate-200 pb-2">Questions Analysis</h3>
                {detailedData.questions.map((q: any, i: number) => {
                  const resp = detailedData.responses.find((r: any) => r.question_id === q._id || r.question_id === q.id);
                  const isCorrect = resp && resp.selected_option === q.correct_option;
                  const isWrong = resp && resp.selected_option && resp.selected_option !== q.correct_option;
                  const isSkipped = !resp || !resp.selected_option;

                  return (
                    <div key={q._id || q.id || i} className={`bg-white rounded-xl shadow-sm border-2 p-6 ${isCorrect ? 'border-emerald-200 bg-emerald-50/30' : isWrong ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200'}`}>
                      <div className="flex flex-col sm:flex-row justify-between items-start mb-4 gap-4">
                        <div className="flex flex-1">
                          <span className="font-bold text-slate-500 shrink-0">Q{i + 1}.</span>
                          <p className="ml-3 text-lg font-medium text-slate-900 whitespace-pre-wrap">{q.question_text}</p>
                        </div>
                        <div className="shrink-0">
                          {isCorrect && <span className="flex items-center text-emerald-600 font-bold bg-emerald-100 px-3 py-1 rounded-full text-sm"><CheckCircle2 className="w-4 h-4 mr-1" /> Correct (+{q.marks})</span>}
                          {isWrong && <span className="flex items-center text-rose-600 font-bold bg-rose-100 px-3 py-1 rounded-full text-sm"><XCircle className="w-4 h-4 mr-1" /> Wrong (-${detailedData.exam.negative_marking_value || 0})</span>}
                          {isSkipped && <span className="flex items-center text-slate-500 font-bold bg-slate-100 px-3 py-1 rounded-full text-sm"><MinusCircle className="w-4 h-4 mr-1" /> Skipped</span>}
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                        {['A', 'B', 'C', 'D'].map(opt => {
                          if (!q[`option_${opt.toLowerCase()}`]) return null;
                          const isSelected = resp?.selected_option === opt;
                          const isActualCorrect = q.correct_option === opt;
                          
                          let bgClass = "bg-slate-50 border-slate-200 text-slate-700";
                          if (isActualCorrect) bgClass = "bg-emerald-100 border-emerald-500 text-emerald-800 font-medium";
                          else if (isSelected && isWrong) bgClass = "bg-rose-100 border-rose-500 text-rose-800 font-medium";
                          
                          return (
                            <div key={opt} className={`p-3 rounded-lg border ${bgClass} flex items-start`}>
                              <span className="font-bold mr-3 opacity-70">{opt}</span>
                              <span>{q[`option_${opt.toLowerCase()}`]}</span>
                              {isSelected && !isActualCorrect && <XCircle className="w-5 h-5 ml-auto text-rose-500 shrink-0" />}
                              {isActualCorrect && <CheckCircle2 className="w-5 h-5 ml-auto text-emerald-600 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {showProfileModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-slate-100 bg-indigo-50/50">
              <h2 className="text-xl font-bold tracking-tight text-slate-900">Complete Your Profile</h2>
              <p className="text-sm text-slate-500 mt-1">Please provide your details before taking an exam.</p>
            </div>
            <form onSubmit={handleUpdateProfile} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Full Name</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <UserCircle className="w-5 h-5 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    required
                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    placeholder="Enter your full name"
                    value={profileName}
                    onChange={e => setProfileName(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Department</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Building2 className="w-5 h-5 text-slate-400" />
                  </div>
                  <select
                    required
                    className="w-full pl-10 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all appearance-none"
                    value={profileDept}
                    onChange={e => setProfileDept(e.target.value)}
                  >
                    <option value="" disabled>Select Department</option>
                    <option value="MSC-IT Noon">MSC-IT Noon</option>
                    <option value="MCA">MCA</option>
                    <option value="IMCA">IMCA</option>
                    <option value="MSc-IT intigrated">MSc-IT intigrated</option>
                  </select>
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Division (Div)</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Hash className="w-5 h-5 text-slate-400" />
                  </div>
                  <select
                    required
                    className="w-full pl-10 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all appearance-none"
                    value={profileDiv}
                    onChange={e => setProfileDiv(e.target.value)}
                  >
                    <option value="" disabled>Select Division</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                    <option value="E">E</option>
                    <option value="F">F</option>
                    <option value="G">G</option>
                  </select>
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                  </div>
                </div>
              </div>
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={isUpdatingProfile}
                  className="w-full py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-75 flex items-center justify-center gap-2"
                >
                  {isUpdatingProfile ? (
                    <><div className="w-4 h-4 border-2 border-indigo-200 border-t-white rounded-full animate-spin"></div> Saving...</>
                  ) : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



    </div>
  );
}
