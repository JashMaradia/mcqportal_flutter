import { useEffect, useState, useRef, useCallback } from 'react';
import ProctoringLayer from '../components/proctoring/ProctoringLayer';
import FreezeOverlay from '../components/proctoring/FreezeOverlay';
import { useProctoringGate } from '../components/proctoring/useProctoringGate';
import { useParams, useNavigate } from 'react-router';
import { getAuthToken, getAuthUser, formatDateTimeIST } from '../utils';
const fetchWithRetry = async (url: string, options: any, retries = 3, delay = 1000): Promise<Response> => {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, options);
      if (res.ok || res.status >= 400) return res; 
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise(res => setTimeout(res, delay));
    }
  }
  throw new Error('Network failed');
};
import {  AlertTriangle, X, Clock, Flag, LayoutGrid, ChevronLeft, ChevronRight, RefreshCw, LogOut, FileText , AlertCircle, Calendar, Camera, CheckCircle2, ShieldCheck } from 'lucide-react';

const ContentRenderer = ({ text, className = '' }: { text: string, className?: string }) => {
  return (
    <div className={className} style={{ whiteSpace: 'pre-wrap' }}>
      {text}
    </div>
  );
};

export default function ExamRoom() {

  const [maintenanceMessage, setMaintenanceMessage] = useState<string | null>(null);
  const { id } = useParams();
  const navigate = useNavigate();
  const [examState, setExamState] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [showConfirm, setShowConfirm] = useState(false);
  const [viewed, setViewed] = useState<Set<number>>(new Set([0]));
  const [submitting, setSubmitting] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [examInfo, setExamInfo] = useState<any>(null);
  const [isProctorReady, setIsProctorReady] = useState(false);
  const [isFrozen, setIsFrozen] = useState(false);
  
  // Targeted Proctoring and Pre-Exam Camera State
  const { proctored, config, loading: proctorLoading } = useProctoringGate(id || '');
  const [cameraPermission, setCameraPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [cameraReady, setCameraReady] = useState(false);
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);
  const waitingVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const examStartTimeRef = useRef<number>(0);
  const examEndsAtRef = useRef<number>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const user = getAuthUser();

  const [violationCount, setViolationCount] = useState(0);
  const [isFocused, setIsFocused] = useState(true);

  // Check if browser already granted camera permission on load
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'camera' as PermissionName })
        .then(res => {
          if (res.state === 'granted') {
            setCameraPermission('granted');
            // If already granted and waiting, connect stream for live preview
            if (!hasStarted && proctored === true) {
              navigator.mediaDevices?.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false
              }).then(stream => {
                streamRef.current = stream;
                setCameraReady(true);
                if (waitingVideoRef.current) {
                  waitingVideoRef.current.srcObject = stream;
                  waitingVideoRef.current.play().catch(() => {});
                }
              }).catch(() => {});
            }
          } else if (res.state === 'denied') {
            setCameraPermission('denied');
          }
          res.onchange = () => {
            if (res.state === 'granted') setCameraPermission('granted');
            else if (res.state === 'denied') setCameraPermission('denied');
          };
        })
        .catch(() => {});
    }
  }, [hasStarted, proctored]);

  // When proctored is true and student is in waiting room, auto-request or initialize camera
  useEffect(() => {
    if (!hasStarted && proctored === true && !cameraReady && !isRequestingCamera && cameraPermission !== 'denied') {
      handleWaitingRoomRequestCamera().catch(() => {});
    }
  }, [hasStarted, proctored, cameraReady, cameraPermission]);

  // Attach stream to waiting room video element when available
  useEffect(() => {
    if (streamRef.current && waitingVideoRef.current && !waitingVideoRef.current.srcObject) {
      waitingVideoRef.current.srcObject = streamRef.current;
      waitingVideoRef.current.play().catch(() => {});
    }
  }, [cameraPermission, cameraReady]);

  const handleWaitingRoomRequestCamera = async (): Promise<boolean> => {
    setIsRequestingCamera(true);
    try {
      if (streamRef.current && streamRef.current.active && streamRef.current.getVideoTracks().some(t => t.readyState === 'live')) {
        setCameraPermission('granted');
        setCameraReady(true);
        if (waitingVideoRef.current) {
          waitingVideoRef.current.srcObject = streamRef.current;
          waitingVideoRef.current.play().catch(() => {});
        }
        setIsRequestingCamera(false);
        return true;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });
      streamRef.current = stream;
      setCameraPermission('granted');
      setCameraReady(true);
      if (waitingVideoRef.current) {
        waitingVideoRef.current.srcObject = stream;
        waitingVideoRef.current.play().catch(() => {});
      }
      return true;
    } catch (err: any) {
      setCameraPermission('denied');
      setCameraReady(false);
      return false;
    } finally {
      setIsRequestingCamera(false);
    }
  };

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

  useEffect(() => {
    fetchExamInfo();
    // Block popstate (back button)
    window.history.pushState(null, '', window.location.href);
    
    // Poll for exam status if not started
    const interval = setInterval(() => {
      if (!hasStarted) fetchExamInfo();
    }, 5000);
    return () => clearInterval(interval);
  }, [id, hasStarted]);

  const fetchExamInfo = async () => {
    try {
      const res = await fetchWithRetry(`/api/student/exams/${id}`, {
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (!res.ok) throw new Error("Could not fetch exam");
      const data = await res.json().catch(() => ({}));
      setExamInfo(data);
      try { fetch(`/api/exam/${id}/enter`, { method: "POST", headers: { Authorization: `Bearer ${getAuthToken()}` } }).catch(() => {}); } catch(e) {}
      if (!hasStarted) setLoading(false);
    } catch (e) {
      alert("Failed to load exam details.");
      navigate('/student');
    }
  };

  useEffect(() => {
    setViewed(prev => new Set(prev).add(currentQIdx));
  }, [currentQIdx]);

  const initExam = async () => {
    if (proctorLoading) {
      alert("Please wait a moment while verifying exam settings...");
      return;
    }

    if (proctored === true) {
      const isLive = cameraReady && streamRef.current && streamRef.current.active && streamRef.current.getVideoTracks().some(t => t.readyState === 'live');
      if (!isLive) {
        const ok = await handleWaitingRoomRequestCamera();
        if (!ok || !streamRef.current || !streamRef.current.active) {
          alert("Camera verification is mandatory for this proctored exam. Please allow camera permissions in your browser to proceed.");
          return;
        }
      }
    }

    enterFullscreen();
    setLoading(true);
    try {
      const res = await fetchWithRetry(`/api/student/exams/${id}/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})).catch(() => ({}));
        throw new Error(err.error || "Could not start exam");
      }
      const data = await res.json().catch(() => ({}));
      setExamState(data);
      try { fetch(`/api/exam/${id}/enter`, { method: "POST", headers: { Authorization: `Bearer ${getAuthToken()}` } }).catch(() => {}); } catch(e) {}
      
      const savedAnswers: Record<string, string> = {};
      data.responses.forEach((r: any) => {
        if (r.selected_option) savedAnswers[r.question_id] = r.selected_option;
      });
      setAnswers(savedAnswers);

      // calculate time left
      const started = new Date(data.attempt.started_at).getTime();
      const durationMs = (data.exam?.duration_minutes || 60) * 60 * 1000 + (data.attempt?.deadlineExtensionMs || 0); 
      const endsAt = started + durationMs;
      // Give student full duration from when they started
      const absoluteEndsAt = endsAt;
      examEndsAtRef.current = absoluteEndsAt;
      const remaining = Math.floor((absoluteEndsAt - Date.now()) / 1000);
      setTimeLeft(remaining > 0 ? remaining : 0);
      
      setHasStarted(true);
      setLoading(false);
      examStartTimeRef.current = Date.now(); // Reset timestamp after all network and loading completes
      
      // Push state multiple times to trap back button fully
      for(let i=0; i<3; i++) {
        window.history.pushState(null, '', window.location.href);
      }
      
      document.body.classList.add('exam-in-progress');
    } catch (e: any) {
      alert("Failed to start exam: " + e.message);
      navigate('/student');
    }
  };

  const enterFullscreen = () => {
    const el = document.documentElement as any;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const res = await fetchWithRetry(`/api/student/exams/${id}/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getAuthToken()}` }
      });
      if (res.ok) {

        const data = await res.json().catch(() => ({}));
        setExamState(data);
        const savedAnswers: Record<string, string> = {};
        data.responses.forEach((r: any) => {
          if (r.selected_option) savedAnswers[r.question_id] = r.selected_option;
        });
        setAnswers(savedAnswers);
        
        const started = new Date(data.attempt.started_at).getTime();
        const durationMs = (data.exam?.duration_minutes || 60) * 60 * 1000 + (data.attempt?.deadlineExtensionMs || 0); 
        examEndsAtRef.current = started + durationMs;
        const remaining = Math.floor((examEndsAtRef.current - Date.now()) / 1000);
        setTimeLeft(remaining > 0 ? remaining : 0);
      }
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };



  // Integrity Monitoring
  const submitExam = useCallback(async (isAuto = false) => {
    document.body.classList.remove('exam-in-progress');
    if (!examState?.attempt?.id || submitting) return;
    setSubmitting(true);
    const isAutoFlag = typeof isAuto === 'boolean' ? isAuto : false;
    try {
      const res = await fetchWithRetry(`/api/student/attempts/${examState.attempt.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ answers, is_auto_submit: isAutoFlag })
      }, 5, 2000);
      
      if (!res.ok) {
         throw new Error("Failed to submit to server");
      }
      try { fetch(`/api/exam/${id}/submit`, { method: "POST", headers: { Authorization: `Bearer ${getAuthToken()}` } }).catch(() => {}); } catch (e) {}
      
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(()=>{});
      }
      navigate('/student');
    } catch (e) {
      console.error(e);
      if (isAutoFlag) {
        alert('CRITICAL: Rule violation detected. Your exam has been locked. Please reconnect to network to sync the final state.');
        navigate('/student');
      } else {
        alert('Failed to submit exam. Please check your network and try again.');
        setSubmitting(false);
      }
    }
  }, [examState, navigate, submitting, answers, id]);

  useEffect(() => {
    if (loading || !hasStarted) return;

    let resizeTimeout: any;
    const handleResize = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        if (window.innerWidth < window.screen.availWidth * 0.8) {
          logViolation('split_screen', "Split screen or resized window detected");
        }
      }, 2000);
    };
    window.addEventListener('resize', handleResize);

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    const handleVisibilityChange = () => {
      if (isAlertingRef.current) return;
      if (Date.now() - examStartTimeRef.current < 10000) return;
      if (document.hidden) {
        logViolation('tab_switch', "Switched tab or minimized browser");
      }
    };
    
    const handleBlur = () => {
      if (isAlertingRef.current) return;
      if (Date.now() - examStartTimeRef.current < 10000) return;
      setIsFocused(false);
      logViolation('focus_lost', "Window lost focus");
    };
    
    const handleFocus = () => {
      setIsFocused(true);
    };

    const handleFullscreenChange = () => {
      if (Date.now() - examStartTimeRef.current < 10000) return;
      if (!document.fullscreenElement && document.fullscreenEnabled) {
        logViolation('fullscreen_exit', "Exited fullscreen mode");
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    const handlePopState = (e: PopStateEvent) => {
      e.preventDefault();
      logViolation('navigation_attempt', "Attempted to go back");
      window.history.pushState(null, '', window.location.href);
      window.history.pushState(null, '', window.location.href); // Double push to trap
    };
    
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      // Right-click / long-press is disabled, but we don't log a violation
      // because long-press on mobile happens accidentally.
    };

        const handleKeyDown = (e: KeyboardEvent) => {
      // Screenshot key detection
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        logViolation('screenshot_attempt', "Screenshot captured (PrintScreen)");
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        logViolation('escape_attempt', "Escape key pressed");
      }
      if (e.metaKey && e.shiftKey && ['3', '4', '5', 's', 'S'].includes(e.key)) {
        e.preventDefault();
        logViolation('screenshot_attempt', "Screenshot captured (Shortcut)");
      }
      if (e.key === 'Backspace' && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
      }
      if (e.ctrlKey || e.metaKey) {
        const forbiddenKeys = ['p', 's', 'c', 'v', 'x', 'i']; 
        if (forbiddenKeys.includes((e.key || "").toLowerCase())) {
          e.preventDefault();
          logViolation('keyboard_shortcut_attempt', "Keyboard shortcuts disabled");
        }
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      logViolation('copy_attempt', "Copying disabled");
    };
    const handlePaste = (e: ClipboardEvent) => {
      e.preventDefault();
      logViolation('paste_attempt', "Pasting disabled");
    };
    const handleCut = (e: ClipboardEvent) => {
      e.preventDefault();
      logViolation('cut_attempt', "Cutting disabled");
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('popstate', handlePopState);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown);
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        logViolation('screenshot_attempt', "Screenshot captured (PrintScreen)");
      }
    };

    document.addEventListener('keyup', handleKeyUp);
    document.addEventListener('copy', handleCopy);
    document.addEventListener('paste', handlePaste);
    document.addEventListener('cut', handleCut);

    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('paste', handlePaste);
      document.removeEventListener('cut', handleCut);
      document.removeEventListener('keyup', handleKeyUp);
      document.body.classList.remove('exam-in-progress');
    };
  }, [loading, hasStarted, examState, submitting]);

  const [hasAutoSubmitted, setHasAutoSubmitted] = useState(false);
  const [needsResume, setNeedsResume] = useState(false);

  // Timer
  useEffect(() => {
    if (loading || isFrozen || !isProctorReady || examEndsAtRef.current === 0) return;

    const timer = setInterval(() => {
      const remaining = Math.floor((examEndsAtRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        setTimeLeft(0);
        clearInterval(timer);
      } else {
        setTimeLeft(remaining);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [loading, isFrozen, isProctorReady]);

  // Auto-submit effect
  useEffect(() => {
    if (timeLeft === 0 && !loading && !submitting && !hasAutoSubmitted && hasStarted) {
       setHasAutoSubmitted(true);
       submitExam(true);
    }
  }, [timeLeft, loading, submitting, hasAutoSubmitted, hasStarted, submitExam]);

  const isAlertingRef = useRef(false);

  const logViolation = async (type: string, reason: string) => {
    if (submitting || !hasStarted || !examState?.attempt) return;
    if (examState?.attempt?.status !== 'in_progress') return;
    if (isAlertingRef.current) return;
    
    let res;
    try {
      res = await fetchWithRetry(`/api/student/attempts/${examState.attempt.id}/violation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ type })
      }, 2, 1000);
    } catch (e) {
      console.warn("Failed to log violation due to network.", e);
      return;
    }
    if (res && res.ok) {
      const data = await res.json().catch(() => ({}));
      isAlertingRef.current = true; // Block subsequent blur/visibility events caused by this alert
      
      if (data.auto_submitted) {
        alert(`CRITICAL: ${reason}. You have violated the exam rules. Your exam is automatically submitted.`);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(()=>{});
        }
        navigate('/student');
      } else {
        alert(`WARNING: ${reason}. You have violated exam rules.`);
        setTimeout(() => { isAlertingRef.current = false; }, 1000); // Re-enable after they dismiss alert
      }
    }
  };

  const saveAnswer = async (qId: string, opt: string) => {
    setAnswers(prev => ({ ...prev, [qId]: opt }));
    try {
      await fetchWithRetry(`/api/student/attempts/${examState.attempt.id}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ question_id: qId, selected_option: opt })
      });
    } catch (e) {
      console.warn('Failed to sync answer to server, but it is saved locally.', e);
    }
  };

  

  const [waitingTimeLeft, setWaitingTimeLeft] = useState<number>(0);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [showLucky, setShowLucky] = useState(false);
  
  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);

  const handleSecretTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 500) {
      tapCountRef.current += 1;
      if (tapCountRef.current >= 5) {
        setShowLucky(prev => !prev);
        tapCountRef.current = 0;
      }
    } else {
      tapCountRef.current = 1;
    }
    lastTapRef.current = now;
  };


  useEffect(() => {
    const handleKeyDown = (e) => {
      // Secret key combination: Ctrl + Shift + L
      if (e.ctrlKey && e.shiftKey && e.key === 'L') {
        setShowLucky(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!hasStarted && examInfo?.start_time) {
      const updateWaiting = () => {
        const now = Date.now();
        const start = new Date(examInfo.start_time).getTime();
        const diff = Math.floor((start - now) / 1000);
        setWaitingTimeLeft(diff > 0 ? diff : 0);
      };
      updateWaiting();
      const interval = setInterval(updateWaiting, 1000);
      return () => clearInterval(interval);
    }
  }, [hasStarted, examInfo]);

  if (needsResume) {
    return (
      <div className="fixed inset-0 z-[100] bg-slate-900 flex flex-col items-center justify-center p-6 text-center">
        <AlertTriangle className="w-16 h-16 text-amber-500 mb-4" />
        <h2 className="text-2xl font-bold text-white mb-2">Exam Paused</h2>
        <p className="text-slate-300 mb-8 max-w-md">
          Your exam was paused because the app lost focus or the screen was turned off. You must return to full screen to continue your exam.
        </p>
        <button 
          onClick={async () => {
            try {
              if (document.fullscreenEnabled) {
                await document.documentElement.requestFullscreen().catch(() => {});
              }
              setNeedsResume(false);
              setIsFocused(true);
            } catch (e) {
              console.warn("Fullscreen request failed", e);
              setNeedsResume(false);
              setIsFocused(true);
            }
          }}
          className="px-8 py-4 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors tracking-wide uppercase"
        >
          Resume Exam
        </button>
      </div>
    );
  }

  if (loading) return <div className="h-screen flex items-center justify-center bg-slate-900 text-white font-sans text-sm font-medium tracking-widest uppercase">Starting securely...</div>;

  if (!hasStarted) {
    const isUpcoming = waitingTimeLeft > 0;
    
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
        <div className="max-w-2xl w-full bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 md:p-8 border-b border-slate-100">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2">{examInfo?.title}</h1>
            <p className="text-slate-500">{examInfo?.description || 'Please read the instructions carefully before starting.'}</p>
            {examInfo?.start_time && (
              <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-50 border border-indigo-100 rounded-lg text-xs font-semibold text-indigo-700">
                <Calendar className="w-3.5 h-3.5" />
                <span>Scheduled Start (IST): {formatDateTimeIST(examInfo.start_time)}</span>
              </div>
            )}
          </div>
          <div className="p-6 md:p-8 bg-slate-50/50 space-y-6">
            {/* Camera Proctoring Verification (Only shown if proctored for this student) */}
            {proctored && (
              <div className="p-4 md:p-5 bg-indigo-50/70 rounded-xl border border-indigo-100 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                      <Camera className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm md:text-base">Camera Verification Required</h3>
                        <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 font-semibold text-[10px] rounded uppercase tracking-wider shrink-0">Proctored</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Your enrollment is monitored. Verify camera access here in the waiting room before starting.
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 self-start sm:self-auto ml-13 sm:ml-0">
                    {cameraReady ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold border border-emerald-200">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Camera Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-bold border border-amber-200">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Action Needed
                      </span>
                    )}
                  </div>
                </div>

                {cameraReady ? (
                  <div className="flex flex-col sm:flex-row items-start gap-4 bg-white p-3.5 md:p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="relative w-full sm:w-40 aspect-video sm:aspect-auto sm:h-28 bg-slate-900 rounded-lg overflow-hidden shrink-0 border border-slate-300">
                      <video
                        ref={waitingVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                        style={{ transform: 'scaleX(-1)' }}
                      />
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/60 text-[10px] text-white font-mono rounded">LIVE</span>
                    </div>
                    <div className="text-xs text-slate-600 space-y-2 mt-1 sm:mt-0">
                      <p className="font-bold text-slate-800 flex items-center gap-1.5 text-sm">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        Camera feed verified & ready!
                      </p>
                      <p className="text-slate-500 leading-relaxed">
                        Stay clearly positioned in front of your camera. When you start the exam, you will not receive browser permission interruptions.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white p-4 rounded-xl border border-slate-200 text-center space-y-3 shadow-sm">
                    {cameraPermission === 'denied' ? (
                      <div className="p-3 bg-rose-50 text-rose-700 rounded-lg text-xs font-medium text-left flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <div>
                          <p className="font-bold">Camera permission was denied in Chrome.</p>
                          <p className="text-rose-600/90 mt-0.5">Please click the lock/camera icon in Chrome's URL address bar, change Camera to <strong>Allow</strong>, and click 'Retry Camera Access' below.</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600">
                        Please grant camera access now to preview your video. Doing this outside the exam prevents focus-loss or auto-submit errors.
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={isRequestingCamera}
                      onClick={handleWaitingRoomRequestCamera}
                      className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                    >
                      {isRequestingCamera ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Requesting Camera...
                        </>
                      ) : (
                        <>
                          <Camera className="w-4 h-4" />
                          {cameraPermission === 'denied' ? 'Retry Camera Access' : 'Grant Camera Access & Preview'}
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div>
              <h2 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                Rules & Regulations
              </h2>
              <ul className="space-y-3 text-slate-600 text-sm">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0" />
                  <span>The exam will automatically submit when the timer ends. Duration: <strong className="text-slate-800">{examInfo?.duration_minutes} minutes</strong>.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0" />
                  <span>Do not exit full-screen mode. Exiting full-screen will result in immediate auto-submission.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0" />
                  <span>Do not switch tabs, minimize the browser, or open other applications.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0" />
                  <span>Right-clicking, copying, and keyboard shortcuts are disabled.</span>
                </li>
                {examInfo?.negative_marking_value > 0 && (
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                    <span className="font-semibold text-rose-700">This exam has negative marking. Each incorrect answer will deduct {examInfo.negative_marking_value} marks.</span>
                  </li>
                )}
              </ul>
            </div>
            
            <div className="pt-6 border-t border-slate-200">
              <div className="flex flex-col gap-3">
                {isUpcoming ? (
                  <div className="w-full py-3 md:py-4 px-2 bg-slate-100 text-slate-700 font-bold rounded-xl text-center border border-slate-200 text-sm md:text-lg uppercase tracking-wide md:tracking-wider flex items-center justify-center gap-2 md:gap-3">
                    <Clock className="w-4 h-4 md:w-5 md:h-5 text-indigo-500 animate-pulse shrink-0" />
                    <span className="truncate">Starts in: {Math.floor(waitingTimeLeft / 3600).toString().padStart(2, '0')}:
                    {Math.floor((waitingTimeLeft % 3600) / 60).toString().padStart(2, '0')}:
                    {(waitingTimeLeft % 60).toString().padStart(2, '0')}</span>
                  </div>
                ) : examInfo?.status === 'active' ? (
                  proctored && !cameraReady ? (
                    <button 
                      type="button"
                      onClick={handleWaitingRoomRequestCamera}
                      className="w-full py-3 md:py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm transition-all text-sm md:text-base uppercase tracking-wide flex items-center justify-center gap-2"
                    >
                      <Camera className="w-5 h-5 animate-pulse" />
                      Grant Camera Permission to Start Exam
                    </button>
                  ) : (
                    <button 
                      type="button"
                      onClick={initExam}
                      className="w-full py-3 md:py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm transition-all text-sm md:text-lg uppercase tracking-wide md:tracking-wider flex items-center justify-center gap-2 md:gap-3"
                    >
                      <Flag className="w-5 h-5" />
                      {examInfo?.attempt_status === 'in_progress' ? 'Resume Exam' : 'Start Exam'}
                    </button>
                  )
                ) : (
                  <div className="w-full py-3 md:py-4 px-2 bg-slate-100 text-slate-500 font-bold rounded-xl text-center border border-slate-200 text-sm md:text-base uppercase tracking-wide flex items-center justify-center gap-2 md:gap-3">
                    <span className="w-4 h-4 md:w-5 md:h-5 border-2 border-slate-300 border-t-slate-500 rounded-full animate-spin shrink-0" />
                    <span className="truncate">Waiting for Admin to start...</span>
                  </div>
                )}
                
                <button 
                  onClick={() => navigate('/student')}
                  className="w-full py-3 bg-white text-slate-600 border border-slate-300 hover:bg-slate-50 font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  Leave Waiting Room
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const questions = examState?.questions || [];
  const currentQ = questions[currentQIdx];

  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const attemptedCount = Object.keys(answers).filter(k => answers[k]).length;
  const skippedCount = Array.from(viewed).filter(idx => !answers[questions[idx]?.id]).length;
  const remainingCount = questions.length - attemptedCount - skippedCount;
  
  const unansweredIndices = questions.map((q: any, i: number) => answers[q.id] ? -1 : i).filter((i: number) => i !== -1);
  const hasOtherUnanswered = unansweredIndices.some((i: number) => i !== currentQIdx);
  const firstOtherUnanswered = unansweredIndices.find((i: number) => i !== currentQIdx);
  const isLastQuestion = currentQIdx === questions.length - 1;
  
  const isLowTime = timeLeft > 0 && timeLeft <= 300; // 5 minutes warning

  return (
    <div ref={containerRef} className="h-screen flex flex-col bg-slate-50 select-none overflow-hidden relative font-sans text-slate-900">
      <style>{`
  @media (max-width: 480px) {
    .question-card { padding: 12px !important; }
    .option-box { padding: 10px 12px !important; margin-bottom: 8px !important; margin-top: 0 !important; }
  }`}</style>
            {id && (
        <ProctoringLayer 
          examId={id} 
          onReady={() => setIsProctorReady(true)} 
          onFreeze={setIsFrozen} 
          existingStream={streamRef.current}
        />
      )}
      <FreezeOverlay visible={isFrozen} />
      {!isFocused && (
        <div onClick={() => { setIsFocused(true); enterFullscreen(); }} className="absolute inset-0 bg-black z-[9999] flex flex-col items-center justify-center text-white p-6 text-center cursor-pointer">
          <AlertTriangle className="w-16 h-16 text-rose-500 mb-4" />
          <h2 className="text-3xl font-bold mb-2">Focus Lost</h2>
          <p className="text-lg opacity-90 max-w-md">Please click here to return to your exam. Navigating away is a violation.</p>
        </div>
      )}
      {/* Dynamic Screen Watermark */}
      <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden select-none" aria-hidden="true">
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="watermark" x="0" y="0" width="250" height="100" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
              <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fill="#000000" opacity="0.08" fontSize="20" fontWeight="900" fontFamily="sans-serif">
                {user?.enrollment_number || user?.name || 'STUDENT'}
              </text>
            </pattern>
          </defs>
          <rect x="0" y="0" width="100%" height="100%" fill="url(#watermark)" />
        </svg>
      </div>

      {/* Header */}
      <header className="h-16 md:h-20 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-8 z-10 shrink-0 shadow-sm">
        <div className="flex flex-col">
          <h1 className="text-lg md:text-xl font-bold tracking-tight text-slate-900 line-clamp-1" onClick={handleSecretTap}>Exam in Progress</h1>
          {isLowTime && <span className="text-[10px] md:text-xs font-bold text-rose-600 uppercase tracking-widest animate-pulse line-clamp-1">Time is running out!</span>}
        </div>
        <div className="flex items-center gap-3 md:gap-6 shrink-0">
          <button 
            onClick={() => setIsMobileNavOpen(true)}
            className="lg:hidden p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <LayoutGrid className="w-5 h-5 md:w-6 md:h-6" />
          </button>
          <button 
            onClick={handleRefresh}
            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors"
            title="Refresh Connection"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          <div className={`flex items-center gap-2 md:gap-3 px-3 py-1.5 md:px-5 md:py-2 rounded-lg md:rounded-xl border shadow-sm font-bold font-mono text-base md:text-xl transition-colors ${
            isLowTime 
              ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse' 
              : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}>
            <Clock className={`w-5 h-5 ${isLowTime ? 'text-rose-600' : 'text-indigo-600'}`} />
            {formatTime(timeLeft)}
          </div>
        </div>
      </header>

      {!isProctorReady ? (
        <div className="flex flex-1 items-center justify-center z-10 relative bg-slate-50/50 backdrop-blur-sm">
           <div className="flex flex-col items-center justify-center text-slate-400">
              <div className="w-12 h-12 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin mb-4 shadow-sm"></div>
              <p className="text-sm font-bold uppercase tracking-widest">Initializing Secure Session...</p>
           </div>
        </div>
      ) : (
      <div className="flex flex-1 overflow-hidden z-10 relative">
        {/* Main Content */}
        <main className="flex-1 flex flex-col min-w-0 bg-slate-50/50">
          <div className="flex-1 overflow-y-auto p-6 md:p-8 lg:p-12">
            <div className="max-w-4xl mx-auto">
              {questions.length === 0 || !currentQ ? (
                <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-12 text-center flex flex-col items-center justify-center">
                  <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                    <FileText className="w-8 h-8 text-slate-400" />
                  </div>
                  <h2 className="text-xl font-bold text-slate-800 mb-2">No Questions Available</h2>
                  <p className="text-slate-500 max-w-md">The admin has not added any questions to this exam yet. Please try again later or contact your instructor.</p>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-6 md:p-10 question-card">
                <div className="flex justify-between items-center mb-6 md:mb-8 pb-6 border-b border-slate-100">
                <span className="text-sm font-bold text-slate-400 uppercase tracking-widest">Question {currentQIdx + 1} of {questions.length}</span>
                <span className="text-xs font-bold text-slate-600 uppercase tracking-widest bg-slate-100 px-3 py-1.5 rounded-md border border-slate-200">{currentQ.marks} Marks</span>
              </div>
              
              <ContentRenderer 
                text={currentQ.question_text} 
                className="text-base md:text-2xl font-bold text-slate-900 mb-6 md:mb-10 leading-snug md:leading-relaxed tracking-tight" 
              />

              <div className="space-y-3 md:space-y-4">
                {['A', 'B', 'C', 'D'].map((optKey) => {
                  const optVal = currentQ[`option_${optKey.toLowerCase()}`];
                  const isSelected = answers[currentQ.id] === optKey;
                  const isLucky = showLucky && currentQ._lucky === optKey;
                  return (
                    <button
                      key={optKey}
                      onClick={() => saveAnswer(currentQ.id, optKey)}
                      className={`option-box w-full min-w-0 text-left p-3 md:p-5 rounded-xl border-2 transition-all flex items-center gap-3 md:gap-5 group ${isSelected ? 'border-indigo-600 bg-indigo-50 shadow-sm' : isLucky ? 'border-emerald-500 bg-emerald-50 shadow-sm' : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50 hover:shadow-sm'}`}
                    >
                      <div className={`w-5 h-5 md:w-6 md:h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected ? 'border-indigo-600' : isLucky ? 'border-emerald-500' : 'border-slate-300 group-hover:border-indigo-400'}`}>
                        {isSelected && <div className="w-2 h-2 md:w-2.5 md:h-2.5 bg-indigo-600 rounded-full" />}
                        {isLucky && !isSelected && <div className="w-2 h-2 md:w-2.5 md:h-2.5 bg-emerald-500 rounded-full" />}
                      </div>
                      <ContentRenderer 
                        text={optVal} 
                        className={`text-slate-700 font-medium md:font-semibold text-sm md:text-lg ${isSelected ? 'text-indigo-900' : isLucky ? 'text-emerald-900' : ''}`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-end gap-2 md:gap-4">
                {hasOtherUnanswered && (
                  <button
                    onClick={() => {
                      let nextUnanswered = unansweredIndices.find((i) => i > currentQIdx);
                      if (nextUnanswered !== undefined) {
                        setCurrentQIdx(nextUnanswered);
                      } else if (firstOtherUnanswered !== undefined) {
                        setCurrentQIdx(firstOtherUnanswered);
                      }
                    }}
                    className="px-3 md:px-6 py-2 md:py-3 bg-amber-100 text-amber-700 font-bold rounded-xl text-[10px] sm:text-xs md:text-sm hover:bg-amber-200 transition-colors uppercase tracking-wider md:tracking-widest shrink-0"
                  >
                    Skip
                  </button>
                )}

                {(viewed.has(questions.length - 1) && unansweredIndices.length === 0) ? (
                  <button
                    onClick={() => setShowConfirm(true)}
                    className="flex items-center gap-1 md:gap-2 px-3 md:px-6 py-2 md:py-3 bg-indigo-600 border border-indigo-600 rounded-xl text-[10px] sm:text-xs md:text-sm font-bold text-white shadow-sm hover:bg-indigo-700 transition-colors uppercase tracking-wider md:tracking-widest whitespace-nowrap shrink-0"
                  >
                    Submit <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (currentQIdx === questions.length - 1) {
                        setCurrentQIdx(unansweredIndices[0]);
                      } else if (viewed.has(questions.length - 1)) {
                        let nextUnanswered = unansweredIndices.find((i) => i > currentQIdx);
                        if (nextUnanswered !== undefined) setCurrentQIdx(nextUnanswered);
                        else setCurrentQIdx(currentQIdx + 1);
                      } else {
                        setCurrentQIdx(currentQIdx + 1);
                      }
                    }}
                    className="flex items-center gap-1 md:gap-2 px-3 md:px-6 py-2 md:py-3 bg-white border border-slate-200 rounded-xl text-[10px] sm:text-xs md:text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors uppercase tracking-wider md:tracking-widest whitespace-nowrap shrink-0"
                  >
                    {currentQIdx === questions.length - 1 ? <span className="hidden sm:inline">Review Skipped</span> : <span className="inline">Next</span>} <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            )}
            </div>
          </div>
        </main>

        {/* Right Sidebar Nav Overlay for Mobile */}
        {isMobileNavOpen && (
          <div className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40 lg:hidden" onClick={() => setIsMobileNavOpen(false)} />
        )}
        {/* Right Sidebar Nav */}
        <aside className={`fixed inset-y-0 right-0 z-50 w-72 md:w-80 bg-white border-l border-slate-200 flex flex-col shadow-2xl transform transition-transform duration-300 lg:relative lg:transform-none lg:flex lg:shadow-sm ${isMobileNavOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}`}>
          <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-sm font-bold uppercase tracking-widest text-slate-600">
            <div className="flex items-center gap-3">
              <LayoutGrid className="w-4 h-4" /> Navigator
            </div>
            <button onClick={() => setIsMobileNavOpen(false)} className="lg:hidden text-slate-400 hover:text-slate-600 p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">
            <div className="grid grid-cols-4 gap-3">
              {questions.map((q: any, i: number) => {
                const isAnswered = !!answers[q.id];
                const isCurrent = i === currentQIdx;
                let stateClass = 'bg-white border-slate-200 text-slate-600 hover:border-slate-400 hover:shadow-sm';
                if (isAnswered) {
                  stateClass = 'bg-indigo-600 border-indigo-600 text-white shadow-sm';
                } else if (viewed.has(i)) {
                  stateClass = 'bg-amber-400 border-amber-400 text-white shadow-sm';
                }
                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      if (i >= currentQIdx) {
                        setCurrentQIdx(i);
                      }
                    }}
                    disabled={i < currentQIdx}
                    className={`aspect-square rounded-xl text-sm font-bold flex items-center justify-center transition-all border-2
                      ${isCurrent ? 'ring-2 ring-indigo-500 ring-offset-2' : ''}
                      ${i < currentQIdx ? 'opacity-50 cursor-not-allowed' : 'hover:scale-105'}
                      ${stateClass}`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="p-6 border-t border-slate-100 bg-slate-50 space-y-3">
            <div className="flex justify-between items-center text-xs font-bold uppercase tracking-widest text-slate-500">
              <div className="flex items-center gap-3">
                <div className="w-4 h-4 bg-indigo-600 rounded-md shrink-0 shadow-sm"></div> Attempted
              </div>
              <span className="text-slate-900">{attemptedCount}</span>
            </div>
            <div className="flex justify-between items-center text-xs font-bold uppercase tracking-widest text-slate-500">
              <div className="flex items-center gap-3">
                <div className="w-4 h-4 bg-amber-400 rounded-md shrink-0 shadow-sm"></div> Skipped
              </div>
              <span className="text-slate-900">{skippedCount}</span>
            </div>
            <div className="flex justify-between items-center text-xs font-bold uppercase tracking-widest text-slate-500">
              <div className="flex items-center gap-3">
                <div className="w-4 h-4 bg-white border-2 border-slate-300 rounded-md shrink-0"></div> Remaining
              </div>
              <span className="text-slate-900">{remainingCount}</span>
            </div>
          </div>
        </aside>
      </div>

      )}
      {/* Confirm Modal */}
      {showConfirm && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-3xl p-10 max-w-md w-full shadow-2xl border border-slate-200">
             <div className="flex items-center justify-center w-16 h-16 bg-rose-50 rounded-2xl mb-6">
               <AlertTriangle className="w-8 h-8 text-rose-500" />
             </div>
             <h3 className="text-2xl font-bold text-slate-900 mb-3 tracking-tight">Submit Exam?</h3>
             <p className="text-slate-600 mb-8 leading-relaxed font-medium">
               You are about to submit your exam. You have answered <strong className="text-slate-900 text-lg">{Object.keys(answers).filter(k=>answers[k]).length}</strong> out of <strong className="text-slate-900 text-lg">{questions.length}</strong> questions. This action cannot be undone.
             </p>
             <div className="flex gap-4">
               <button onClick={() => !submitting && setShowConfirm(false)} disabled={submitting} className="flex-1 px-4 py-3 border-2 border-slate-200 rounded-xl text-slate-700 font-bold hover:bg-slate-50 transition-colors tracking-wide uppercase text-sm disabled:opacity-50">
                 Cancel
               </button>
               <button onClick={submitExam} disabled={submitting} className="flex-1 px-4 py-3 bg-indigo-600 rounded-xl text-white font-bold hover:bg-indigo-700 transition-colors shadow-md tracking-wide uppercase text-sm disabled:opacity-75 flex items-center justify-center">
                 {submitting ? (
                   <><div className="w-4 h-4 border-2 border-indigo-200 border-t-white rounded-full animate-spin mr-2"></div> Submitting...</>
                 ) : 'Yes, Submit'}
               </button>
             </div>
           </div>
        </div>
      )}

      {submitting && (
        <div className="fixed inset-0 z-[99999] bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-16 h-16 border-4 border-indigo-400 border-t-white rounded-full animate-spin mb-6"></div>
          <h2 className="text-3xl font-bold mb-2">Submitting Exam...</h2>
          <p className="text-slate-300 max-w-md">Please do not close this window or navigate away while your exam is being securely submitted.</p>
        </div>
      )}
    </div>
  );
}
