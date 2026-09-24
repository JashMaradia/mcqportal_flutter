import { useState, useEffect } from 'react';
import { getAuthToken, getAuthUser } from '../../utils';

export function useProctoringGate(examId: string) {
  const [proctored, setProctored] = useState<boolean | null>(null);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!examId) {
      setProctored(false);
      setLoading(false);
      return;
    }

    const user = getAuthUser();
    const enrollment = user?.enrollment_number || user?.id || '';

    setLoading(true);
    fetch(`/api/proctoring/status/${examId}?enrollment=${encodeURIComponent(enrollment)}`, {
      headers: {
        Authorization: `Bearer ${getAuthToken()}`,
        'x-enrollment-number': enrollment
      }
    })
      .then(res => {
        if (!res.ok) throw new Error('API Error');
        return res.json();
      })
      .then(data => {
        setProctored(data.proctored === true);
        if (data.config) {
          setConfig(data.config);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error("Proctoring gate error:", err);
        setProctored(false);
        setLoading(false);
      });
  }, [examId]);

  return { proctored, config, loading };
}

