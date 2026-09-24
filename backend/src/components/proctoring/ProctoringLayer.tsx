import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useProctoringGate } from './useProctoringGate';
import { useProctorCamera } from './useProctorCamera';
import { useObstructionDetection } from './useObstructionDetection';
import { usePhoneDetection } from '../../hooks/usePhoneDetection';
import { getAuthToken } from '../../utils';
import { Camera, AlertCircle, GripHorizontal, ShieldCheck } from 'lucide-react';

interface Props {
  examId: string;
  onReady: () => void;
  onFreeze: (isFrozen: boolean) => void;
  existingStream?: MediaStream | null;
}

export default function ProctoringLayer({ examId, onReady, onFreeze, existingStream }: Props) {
  const navigate = useNavigate();
  const { proctored, config } = useProctoringGate(examId);
  const { videoRef, permission, requestCamera, streamRef } = useProctorCamera();
  const [sessionStarted, setSessionStarted] = useState(false);
  const [isSubmittingViolation, setIsSubmittingViolation] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));

  // Attach existingStream if passed from waiting room
  useEffect(() => {
    if (existingStream && existingStream.active) {
      streamRef.current = existingStream;
      if (videoRef.current && videoRef.current.srcObject !== existingStream) {
        videoRef.current.srcObject = existingStream;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [existingStream, videoRef, streamRef]);

  // Dragging state for camera preview PIP
  const [position, setPosition] = useState({ x: -16, y: -16 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef({ startX: 0, startY: 0, startPosX: 0, startPosY: 0 });
  const pipRef = useRef<HTMLDivElement>(null);
  const onReadyCalled = useRef(false);

  // Periodic Snapshot logic
  useEffect(() => {
    if (!sessionStarted || permission !== 'granted' || !config) return;

    const intervalSec = config.snapshotIntervalSec || 60;
    const interval = setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      canvas.width = 320;
      canvas.height = 240;
      ctx.drawImage(videoRef.current, 0, 0, 320, 240);
      const imageBase64 = canvas.toDataURL('image/jpeg', 0.6);

      try {
        await fetch('/api/proctoring/snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
          body: JSON.stringify({ examId, imageBase64 })
        });
      } catch (e) {
        // snapshot failure should not interrupt student
      }
    }, intervalSec * 1000);

    return () => clearInterval(interval);
  }, [sessionStarted, permission, config, examId, videoRef]);

  // Shutter / Obstruction detection
  useObstructionDetection(
    videoRef,
    {
      thresholdSec: config?.obstructionThresholdSec || 1,
      onFreeze: () => {
        onFreeze(true);
        fetch('/api/proctoring/freeze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
          body: JSON.stringify({ examId })
        }).catch(() => {});
      },
      onResume: () => {
        onFreeze(false);
        fetch('/api/proctoring/resume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
          body: JSON.stringify({ examId })
        }).catch(() => {});
      }
    },
    sessionStarted
  );

  const handleViolation = async (payload: any) => {
    if (isSubmittingViolation) return;
    setIsSubmittingViolation(true);

    try {
      // Fire fetch concurrently so we don't block on the alert
      fetch('/api/proctoring/violation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ examId, ...payload })
      }).catch(() => {});

      if (payload.type === 'phone_detected') {
        alert('MALPRACTICE DETECTED: Mobile phone detected in camera view! Your exam is being automatically submitted.');
      } else if (payload.type === 'tab_switch') {
        alert('MALPRACTICE DETECTED: Tab switch / minimizing browser detected! Your exam is being automatically submitted.');
      }

      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      document.body.classList.remove('exam-in-progress');
      navigate('/student');
    } catch (e) {
      console.error('Failed to report violation', e);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      document.body.classList.remove('exam-in-progress');
      navigate('/student');
    }
  };

  // Phone Detection (0.5s sustain threshold, guarded by sessionStarted)
  usePhoneDetection(videoRef, { sustainSec: 0.5, onViolation: handleViolation, enabled: sessionStarted });

  // Auto-start proctoring session on mount if proctoring is active
  useEffect(() => {
    if (proctored === true && !sessionStarted) {
      requestCamera()
        .then(() => {
          fetch('/api/proctoring/session/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
            body: JSON.stringify({ examId })
          }).catch(() => {});
          setSessionStarted(true);
          onReady();
        })
        .catch(() => {
          // Fallback if camera was somehow not yet granted
        });
    }
  }, [proctored, sessionStarted, examId, onReady, requestCamera]);

  const handleStartProctoring = async () => {
    try {
      await requestCamera();
      await fetch('/api/proctoring/session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ examId })
      }).catch(() => {});
      setSessionStarted(true);
      onReady();
    } catch (e) {
      // Camera permission denied by user or browser. 
      // The UI already handles this by showing the 'denied' state banner.
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPosX: position.x,
      startPosY: position.y
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPosition({
      x: dragRef.current.startPosX + dx,
      y: dragRef.current.startPosY + dy
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  // Fire onReady once if proctoring is explicitly disabled
  useEffect(() => {
    if (proctored === false && !onReadyCalled.current) {
      onReadyCalled.current = true;
      onReady();
    }
  }, [proctored, onReady]);

  if (proctored === null) return null; // Loading proctoring status
  if (proctored === false) return null;

  return (
    <>
      {!sessionStarted && (
        <div className="fixed inset-0 z-50 bg-slate-900/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center shadow-2xl border border-slate-100">
            <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Camera className="w-8 h-8" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold mb-3 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" /> AI Proctoring Active
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-3">AI Proctoring Verification</h2>
            <p className="text-slate-600 text-sm mb-6 leading-relaxed">
              This exam is actively monitored for academic integrity. 
              <br />
              <strong className="text-slate-800">1.</strong> Shutter closure will pause your exam.
              <br />
              <strong className="text-slate-800">2.</strong> Mobile phones detected in frame will terminate and auto-submit the exam.
            </p>
            {permission === 'denied' && (
              <div className="mb-6 p-4 bg-rose-50 text-rose-700 rounded-xl flex items-start gap-3 text-left text-xs font-medium">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p>Camera access was denied. Please allow camera permissions in your browser's address bar to proceed.</p>
              </div>
            )}
            <button
              onClick={handleStartProctoring}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-6 rounded-xl transition-all shadow-md hover:shadow-indigo-200 active:scale-[0.98]"
            >
              {permission === 'denied' ? 'Retry Camera Access' : 'Enable Camera & Enter Exam'}
            </button>
          </div>
        </div>
      )}
      
      <div 
        ref={pipRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ transform: `translate(${position.x}px, ${position.y}px)` }}
        className={`fixed bottom-0 right-0 z-40 bg-black rounded-xl overflow-hidden shadow-2xl border-2 border-slate-700 cursor-move transition-opacity duration-300 ${!sessionStarted ? 'opacity-0 pointer-events-none' : 'opacity-100 hover:border-indigo-400'}`}
      >
        <div className="absolute top-0 left-0 right-0 bg-gradient-to-b from-black/80 to-transparent h-8 z-10 flex items-start justify-center pt-1.5 opacity-0 hover:opacity-100 transition-opacity">
          <GripHorizontal className="w-4 h-4 text-white/80" />
        </div>
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          className="w-20 h-16 md:w-36 md:h-28 object-cover" 
          style={{ transform: 'scaleX(-1)' }} 
        />
        <div className="absolute bottom-1 right-1.5 z-10 flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-[10px] font-bold text-white/90 drop-shadow">PROCTOR</span>
        </div>
      </div>
    </>
  );
}
