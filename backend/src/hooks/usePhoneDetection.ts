import React, { useEffect, useRef } from "react";
import * as tf from "@tensorflow/tfjs";
import * as cocoSsd from "@tensorflow-models/coco-ssd";

const PHONE_CLASSES = new Set([
  "cell phone",
  "remote",
  "mobile phone",
  "telephone",
  "electronics",
]);

export function usePhoneDetection(
  videoRef: React.RefObject<HTMLVideoElement>,
  {
    sustainSec = 1.5,
    onViolation,
    enabled = true,
  }: { sustainSec?: number; onViolation: (payload: any) => void; enabled?: boolean },
) {
  const modelRef = useRef<cocoSsd.ObjectDetection | null>(null);
  const detectSinceRef = useRef<number | null>(null);
  const clearSinceRef = useRef<number | null>(null);
  const hasFiredRef = useRef<boolean>(false);
  const isRunningRef = useRef<boolean>(false);

  useEffect(() => {
    let isCancelled = false;

    const initModel = async () => {
      try {
        await tf.ready();
        const loadedModel = await cocoSsd.load({ base: "lite_mobilenet_v2" });
        if (!isCancelled) {
          modelRef.current = loadedModel;
        }
      } catch (err) {
        // Phone detection model initialization warning
      }
    };

    initModel();

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

      const interval = setInterval(async () => {
      if (hasFiredRef.current || isRunningRef.current) return;
      const video = videoRef.current;
      if (!modelRef.current || !video) return;
      if (
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0 ||
        video.paused
      )
        return;

      isRunningRef.current = true;
      try {
        const predictions = await modelRef.current.detect(video);

        // Filter specifically for cell phone with robust confidence
        const phone = predictions.find(
          (p: any) =>
            PHONE_CLASSES.has((p.class || "").toLowerCase()) && p.score >= 0.50,
        );

        const now = Date.now();
        if (phone) {
          clearSinceRef.current = null;
          if (!detectSinceRef.current) {
            detectSinceRef.current = now;
          }
          const heldFor = (now - detectSinceRef.current) / 1000;

          if (heldFor >= sustainSec && !hasFiredRef.current) {
            hasFiredRef.current = true;

            // Capture evidence image
            let evidence = "";
            try {
              const canvas = document.createElement("canvas");
              canvas.width = video.videoWidth || 320;
              canvas.height = video.videoHeight || 240;
              const ctx = canvas.getContext("2d");
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                evidence = canvas.toDataURL("image/jpeg", 0.6);
              }
            } catch (snapErr) {
              // snapshot evidence failure
            }

            onViolation({
              type: "phone_detected",
              details: `Detected ${phone.class} with confidence ${Math.round(phone.score * 100)}%`,
              evidenceSnapshot: evidence,
            });
          }
        } else {
          if (!clearSinceRef.current) {
            clearSinceRef.current = now;
          }
          const clearFor = (now - clearSinceRef.current) / 1000;
          if (clearFor >= 0.5) {
            detectSinceRef.current = null;
          }
        }
      } catch (e) {
        // Ignore single frame inference error
      } finally {
        isRunningRef.current = false;
      }
    }, 500);

    return () => clearInterval(interval);
  }, [enabled, sustainSec, onViolation, videoRef]);
}
