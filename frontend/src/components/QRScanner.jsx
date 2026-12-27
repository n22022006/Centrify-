import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, AlertCircle, RefreshCw } from 'lucide-react';

export default function QRScanner({ onScanSuccess }) {
  const scannerRef = useRef(null);
  const hasScannedRef = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const stopScanner = async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      } catch {
        // Ignore cleanup errors on unmount
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  const startScanner = async () => {
    setError('');
    setStarting(true);
    hasScannedRef.current = false;

    try {
      await stopScanner();
      const html5QrCode = new Html5Qrcode('centrify-qr-reader');
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          if (hasScannedRef.current) return;
          hasScannedRef.current = true;
          stopScanner().finally(() => {
            onScanSuccess(decodedText);
          });
        },
        () => {
          // Suppress frequent non-match decode frames
        }
      );

      setScanning(true);
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
        setError('Camera permission was denied. Please allow camera access in your browser settings or enter the verification code manually.');
      } else if (msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('device')) {
        setError('No camera device was detected. Please use the manual verification code input instead.');
      } else {
        setError('Unable to start camera scanner. Ensure HTTPS or localhost is used, or enter the code manually.');
      }
      setScanning(false);
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-900">
        <div
          id="centrify-qr-reader"
          className={`w-full ${scanning ? 'min-h-[280px]' : 'min-h-[240px]'}`}
        />

        {!scanning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 px-6 text-center text-white">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-blue-300">
              <Camera className="h-7 w-7" />
            </div>
            <p className="mt-3 text-sm font-semibold">Camera QR Scanner</p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              Point your device camera at the QR code on the bottom-right corner of any DEI certificate.
            </p>
            <button
              type="button"
              onClick={startScanner}
              disabled={starting}
              className="btn-primary mt-5 px-5 py-2.5 text-sm"
            >
              {starting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Starting Camera...
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  Start Camera Scan
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {scanning && (
        <div className="flex items-center justify-between rounded-lg bg-blue-50 px-4 py-2.5 text-xs text-blue-800">
          <span className="flex items-center gap-2 font-medium">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#2563EB]" />
            Scanning for Centrify QR code...
          </span>
          <button
            type="button"
            onClick={stopScanner}
            className="inline-flex items-center gap-1 font-semibold text-blue-900 hover:underline"
          >
            <CameraOff className="h-3.5 w-3.5" />
            Stop
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
