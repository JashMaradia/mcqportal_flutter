import React, { useEffect, useRef } from "react";
import { analyzeFrame } from "./frameAnalysis";

interface ObstructionOptions {
  thresholdSec?: number;
  onFreeze: () => void;
  onResume: () => void;
}

  export function useObstructionDetection(
  videoRef: React.RefObject<HTMLVideoElement>,
  { thresholdSec = 1, onFreeze, onResume }: ObstructionOptions,
  enabled: boolean = true,
) {
  const darkSinceRef = useRef<number | null>(null);
  const clearSinceRef = useRef<number | null>(null);
  const isFrozenRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(document.createElement("canvas"));

  useEffect(() => {
    if (!enabled) return;

    const interval = setInterval(() => {
      if (!videoRef.current) return;
      const { obstructed } = analyzeFrame(videoRef.current, canvasRef.current);

      const now = Date.now();

      if (obstructed) {
        clearSinceRef.current = null;
        if (!darkSinceRef.current) {
          darkSinceRef.current = now;
        }

        const darkForSec = (now - darkSinceRef.current) / 1000;
        if (darkForSec >= thresholdSec && !isFrozenRef.current) {
          isFrozenRef.current = true;
          onFreeze();
        }
      } else {
        if (!clearSinceRef.current) {
          clearSinceRef.current = now;
        }

        // Resume after 0.5s of clear frames
        const clearForSec = (now - clearSinceRef.current) / 1000;
        if (clearForSec >= 0.5) {
          darkSinceRef.current = null;
          if (isFrozenRef.current) {
            isFrozenRef.current = false;
            onResume();
          }
        }
      }
    }, 500);

    return () => clearInterval(interval);
  }, [thresholdSec, onFreeze, onResume, enabled, videoRef]);
}
