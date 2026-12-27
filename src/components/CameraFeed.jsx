import React, { useEffect, useRef, useState } from 'react';
import { CameraOff, Loader2, RefreshCw } from 'lucide-react';

/**
 * Reusable mobile-friendly webcam component using front camera (facingMode: "user")
 * with playsInline, muted, and autoPlay so it works smoothly on iOS Safari and Android Chrome.
 */
export default function CameraFeed({
  active = true,
  overlayCanvasRef = null,
  onVideoReady = null,
  className = '',
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | starting | ready | error
  const [errorMessage, setErrorMessage] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    function stopTracks() {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    }

    async function startCamera() {
      if (!active) {
        stopTracks();
        setStatus('idle');
        setErrorMessage('');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error');
        setErrorMessage(
          'Camera access is not supported in this browser or requires a secure HTTPS connection.'
        );
        return;
      }

      setStatus('starting');
      setErrorMessage('');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          if (!cancelled) {
            setStatus('ready');
            if (typeof onVideoReady === 'function') {
              onVideoReady(videoRef.current);
            }
          }
        }
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setErrorMessage(
            'Camera permission was denied. Please allow camera access in your browser settings and retry.'
          );
        } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
          setErrorMessage('No camera was found on this device.');
        } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
          setErrorMessage(
            'Your camera is currently being used by another app or tab. Close it and retry.'
          );
        } else {
          setErrorMessage(
            err?.message || 'Unable to start the camera. Make sure you are on HTTPS or localhost.'
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopTracks();
    };
  }, [active, retryCount, onVideoReady]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 ${className}`}
    >
      {/* Keep aspect ratio synced with the video stream so overlay boxes line up accurately */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`block w-full h-auto scale-x-[-1] transition-opacity duration-200 ${
          status === 'ready' ? 'opacity-100 min-h-[220px]' : 'opacity-0 min-h-[240px]'
        }`}
      />

      {/* Optional overlay canvas for bounding boxes and recognized names */}
      {overlayCanvasRef && (
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}

      {status === 'starting' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900 text-white">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          <p className="text-sm font-medium">Starting camera…</p>
        </div>
      )}

      {status === 'idle' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900 px-6 text-center text-slate-300">
          <CameraOff className="h-8 w-8 text-slate-400" />
          <p className="text-sm">Camera is currently paused.</p>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900 px-6 text-center text-white">
          <CameraOff className="h-8 w-8 text-red-400" />
          <p className="max-w-sm text-sm text-slate-200">{errorMessage}</p>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
          >
            <RefreshCw className="h-4 w-4" />
            Retry Camera
          </button>
        </div>
      )}
    </div>
  );
}
