import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const removeToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'success') => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, type }]);
      const timer = setTimeout(() => removeToast(id), 4500);
      timersRef.current.set(id, timer);
    },
    [removeToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2">
        {toasts.map((t) => {
          const styles =
            t.type === 'error'
              ? 'border-[#E91D27]/40 bg-[#680D11] text-white shadow-[0_14px_32px_-10px_rgba(233,29,39,0.45)]'
              : t.type === 'info'
              ? 'border-[#E4E4E4] bg-white text-[#171717] shadow-[0_14px_32px_-10px_rgba(23,23,23,0.18)]'
              : 'border-white/10 bg-[#171717] text-white shadow-[0_14px_32px_-10px_rgba(23,23,23,0.4)]';
          const Icon = t.type === 'error' ? AlertCircle : t.type === 'info' ? Info : CheckCircle2;
          return (
            <div
              key={t.id}
              className={`animate-slide-up-fade flex items-start gap-3 rounded-xl border px-4 py-3 text-sm font-medium backdrop-blur-xl ${styles}`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#E91D27]" />
              <span className="flex-1">{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => removeToast(t.id)}
                className="opacity-70 transition hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
