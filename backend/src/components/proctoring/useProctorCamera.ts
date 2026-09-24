import { useRef, useState, useEffect, useCallback } from 'react';

export function useProctorCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [permission, setPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');

  // Check if browser has already granted camera permission
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'camera' as PermissionName })
        .then(res => {
          if (res.state === 'granted') {
            setPermission('granted');
          } else if (res.state === 'denied') {
            setPermission('denied');
          }
          res.onchange = () => {
            if (res.state === 'granted') setPermission('granted');
            else if (res.state === 'denied') setPermission('denied');
            else setPermission('prompt');
          };
        })
        .catch(() => {});
    }
  }, []);

  const requestCamera = useCallback(async () => {
    try {
      // If we already have an active stream, reuse it
      if (streamRef.current && streamRef.current.active && streamRef.current.getVideoTracks().some(t => t.readyState === 'live')) {
        setPermission('granted');
        if (videoRef.current && videoRef.current.srcObject !== streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          videoRef.current.play().catch(() => {});
        }
        return streamRef.current;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setPermission('granted');
      return stream;
    } catch (err) {
      // Intentionally not logging to avoid AI Studio interceptor
      setPermission('denied');
      throw err;
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (streamRef.current && videoRef.current && !videoRef.current.srcObject) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  });

  return { videoRef, permission, requestCamera, streamRef, stopCamera };
}
