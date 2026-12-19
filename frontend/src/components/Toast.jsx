import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ message, type = 'success', onClose, duration = 3000 }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  const icons = {
    success: <CheckCircle2 className="size-4 text-sage shrink-0" aria-hidden="true" />,
    error: <AlertCircle className="size-4 text-ochre shrink-0" aria-hidden="true" />,
    info: <Info className="size-4 text-ink-soft shrink-0" aria-hidden="true" />
  };

  const bgStyles = {
    success: 'bg-paper border-sage/30 text-ink shadow-card',
    error: 'bg-ochre-soft border-ochre/30 text-ochre shadow-card',
    info: 'bg-paper border-hairline text-ink shadow-card'
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      <div className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl border text-xs font-medium ${bgStyles[type]}`}>
        {icons[type]}
        <span>{message}</span>
        <button
          type="button"
          onClick={onClose}
          className="ml-2 text-ink-soft hover:text-ink size-5 flex items-center justify-center rounded-full transition-colors"
          aria-label="Dismiss notification"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
