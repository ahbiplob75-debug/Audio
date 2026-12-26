import React, { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'নিশ্চিত করুন',
  cancelLabel = 'বাতিল',
  destructive = false,
  isBusy = false,
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        if (!isBusy) onCancel();
      }}
      className="fixed inset-0 m-auto w-[min(92vw,440px)] rounded-xl border border-[#DFE4DE] bg-white p-6 text-[#141816] shadow-2xl backdrop:bg-[#141816]/45"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
    >
      <h2
        id="confirm-dialog-title"
        className="font-display text-xl font-semibold text-[#141816]"
      >
        {title}
      </h2>
      <p
        id="confirm-dialog-desc"
        className="mt-2 text-sm leading-relaxed text-[#56615B]"
      >
        {description}
      </p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={isBusy}
          className="rounded-lg border border-[#DFE4DE] bg-white px-4 py-2 text-sm font-medium text-[#141816] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isBusy}
          className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 whitespace-nowrap shrink-0 ${
            destructive
              ? 'bg-[#B42318] hover:bg-[#912018] focus-visible:outline-[#B42318]'
              : 'bg-[#0F5132] hover:bg-[#0B3D25] focus-visible:outline-[#0F5132]'
          }`}
        >
          {isBusy ? 'কাজ চলছে...' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
};
