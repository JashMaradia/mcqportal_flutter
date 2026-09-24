import React from 'react';
import { AlertTriangle } from 'lucide-react';

export default function FreezeOverlay({ visible }: { visible: boolean }) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center shadow-2xl border border-rose-100">
        <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-6 animate-pulse">
          <AlertTriangle className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-bold text-slate-800 mb-4">Exam Paused</h2>
        <p className="text-slate-600 mb-2 font-medium">Your camera view appears to be blocked.</p>
        <p className="text-slate-500 text-sm">
          Please uncover your camera and ensure your face is clearly visible. 
          The exam timer has been paused and will automatically resume once the view is clear.
        </p>
      </div>
    </div>
  );
}
