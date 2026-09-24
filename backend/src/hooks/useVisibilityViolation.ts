import { useEffect, useRef } from 'react';

export function useVisibilityViolation({ onViolation, maxViolations = 1 }: { onViolation: (payload: any) => void, maxViolations?: number }) {
  const violationCount = useRef(0);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        violationCount.current++;
        if (violationCount.current >= maxViolations) {
          onViolation({ type: 'tab_switch' });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [onViolation, maxViolations]);
}
