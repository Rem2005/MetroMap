import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import imageCompression from 'browser-image-compression';
import { strings } from '../utils/i18n';
import type { Language } from '../utils/offline';

interface Props {
  language: Language;
  open: boolean;
  busy: boolean;
  online?: boolean;
  onClose: () => void;
  onCapture: (base64: string) => void;
}

export default function CameraModal({
  language,
  open,
  busy,
  online = true,
  onClose,
  onCapture,
}: Props) {
  const [error, setError] = useState('');
  const [compressing, setCompressing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const s = strings(language);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setError('');
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setCompressing(true);
    try {
      const small = await imageCompression(file, {
        maxSizeMB: 0.15,
        maxWidthOrHeight: 800,
        fileType: 'image/jpeg',
        useWebWorker: true,
      });
      const reader = new FileReader();
      reader.onload = () => {
        setCompressing(false);
        const dataUrl = String(reader.result);
        onCapture(dataUrl.slice(dataUrl.indexOf(',') + 1));
      };
      reader.onerror = () => {
        setCompressing(false);
        setError(s.cameraError);
      };
      reader.readAsDataURL(small);
    } catch {
      setCompressing(false);
      setError(s.compressError);
    }
  };

  const disabled = busy || compressing;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md rounded-2xl border border-edge bg-card p-6 shadow-lg"
      >
        <h2 id="camera-modal-title" className="text-xl font-bold text-brand">
          {s.snapTitle}
        </h2>
        <p className="mt-2 text-sm text-slate-600">{s.snapHint}</p>
        {!online && (
          <p
            role="status"
            className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
          >
            {s.cameraOfflineHint}
          </p>
        )}
        <label
          className={`mt-5 block rounded-xl bg-brand px-5 py-4 text-center text-base font-extrabold text-white focus-within:ring-4 focus-within:ring-brand/30 ${
            disabled ? 'cursor-wait opacity-70' : 'cursor-pointer'
          }`}
        >
          {compressing ? s.preparingPhoto : busy ? s.findingRoute : s.choosePhoto}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFile}
            className="sr-only"
            disabled={disabled}
          />
        </label>
        {compressing && <p className="mt-3 text-sm font-semibold text-brand">{s.preparingPhoto}</p>}
        {busy && <p className="mt-3 text-sm font-semibold text-route-dark">{s.findingRoute}</p>}
        {error && <p className="mt-3 text-sm font-semibold text-danger">{error}</p>}
        <button
          ref={closeButtonRef}
          type="button"
          onClick={() => {
            setError('');
            onClose();
          }}
          className="mt-4 w-full rounded-xl border border-edge bg-surface px-5 py-3 text-base font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-brand"
        >
          {s.close}
        </button>
      </div>
    </div>
  );
}
