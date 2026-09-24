import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { setAuthToken, setAuthUser } from '../utils';
import { AlertCircle, Loader2 } from 'lucide-react';

export default function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(true);
  const [maintenanceMessage, setMaintenanceMessage] = useState<string | null>(null);
  const keysPressed = useRef(new Set<string>());
  const spacePressCount = useRef(0);
  const spaceResetTimeout = useRef<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetch('/api/status')
      .then(res => res.json().catch(() => ({})))
      .then(data => {
        if (data.maintenanceMode) setMaintenanceMessage(data.message);
        setChecking(false);
      })
      .catch(() => setChecking(false));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.code === 'Space') {
        if (maintenanceMessage) {
          e.preventDefault();
          spacePressCount.current += 1;
          if (spaceResetTimeout.current) clearTimeout(spaceResetTimeout.current);
          spaceResetTimeout.current = setTimeout(() => {
            spacePressCount.current = 0;
          }, 3000);

          if (spacePressCount.current >= 5) {
            spacePressCount.current = 0;
            setMaintenanceMessage(null);
          }
        }
      } else {
        keysPressed.current.add((e.key || "").toLowerCase());
        if (
          keysPressed.current.has('control') &&
          keysPressed.current.has('shift') &&
          keysPressed.current.has('a')
        ) {
          setMaintenanceMessage(null);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => keysPressed.current.delete((e.key || "").toLowerCase());
    const clearKeys = () => keysPressed.current.clear();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
      if (spaceResetTimeout.current) clearTimeout(spaceResetTimeout.current);
    };
  }, [maintenanceMessage]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      });
      
      const data = await res.json().catch(() => ({}));
      
      if (!res.ok) {
        if (res.status === 503 && data.maintenance) {
          setMaintenanceMessage(data.message || 'System is under maintenance. Please check back shortly.');
          return;
        }
        throw new Error(data.error || 'Invalid credentials');
      }
      
      if (!data?.user || !data?.token) {
        throw new Error(data?.error || 'Invalid credentials');
      }

      setAuthToken(data.token);
      setAuthUser(data.user);
      const isUserAdmin = data.user.role === 'admin' || data.user.role === 'SuperAdmin' || (!!data.user.email && !data.user.enrollment_number);
      navigate(isUserAdmin ? '/admin' : '/student');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (maintenanceMessage) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-amber-200 overflow-hidden text-center p-8">
           <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
           <h2 className="text-xl font-bold text-slate-900 mb-2">System Maintenance</h2>
           <p className="text-slate-600">{maintenanceMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans text-slate-900">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-8">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mb-2">LJ University Exam Portal</h1>
            <p className="text-sm text-slate-500">Sign in to continue to your account.</p>
          </div>
          
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Enrollment Number / Email
              </label>
              <input
                type="text"
                required
                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                placeholder="Enrollment Number or Admin Email"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            
            {error && <p className="text-sm text-rose-600 font-medium">{error}</p>}
            
            <button
              type="submit"
              className="w-full bg-indigo-600 text-white font-semibold py-2.5 rounded-lg hover:bg-indigo-700 transition-colors focus:ring-4 focus:ring-indigo-100"
            >
              Sign In
            </button>
          </form>
          <div className="mt-6 text-center">
             <button type="button" onClick={() => navigate('/results')} className="text-indigo-600 hover:text-indigo-700 font-medium text-sm transition-colors">
               Want to check your exam results?
             </button>
          </div>

        </div>
      </div>
    </div>
  );
}
