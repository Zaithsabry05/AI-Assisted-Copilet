import { useEffect } from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';

const ConfirmDeleteModal = ({
  open,
  title = 'Confirm Delete',
  description = 'This action cannot be undone.',
  itemLabel = '',
  confirmLabel = 'Delete',
  loading = false,
  onConfirm,
  onCancel
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-modal-title"
    >
      <div className="card relative w-full max-w-md p-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-[#E91D27]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 id="confirm-delete-modal-title" className="text-lg font-bold text-[#000000]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1 text-[#747474] hover:bg-[#F4F4F4] hover:text-[#171717] disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-[#747474]">{description}</p>

        {itemLabel && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-[#680D11]">
            {itemLabel}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3 border-t border-[#E4E4E4] pt-4">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="btn-secondary disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E91D27] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#680D11] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            {loading ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDeleteModal;
