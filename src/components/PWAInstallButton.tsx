import React, { useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (showGuide && !dialog.open) {
      dialog.showModal();
    } else if (!showGuide && dialog.open) {
      dialog.close();
    }
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#DFE4DE] bg-white px-4 text-sm font-semibold text-[#141816] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] whitespace-nowrap shrink-0 ${className}`}
      >
        <Smartphone className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
        <span>অ্যাপ ইনস্টল করুন</span>
      </button>

      {showGuide && (
        <dialog
          ref={dialogRef}
          onCancel={() => setShowGuide(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowGuide(false);
            }
          }}
          className="fixed inset-0 m-auto w-[min(92vw,420px)] rounded-xl border border-[#DFE4DE] bg-white p-6 text-left text-[#141816] shadow-2xl backdrop:bg-[#141816]/45"
          aria-labelledby="pwa-guide-title"
        >
          <h2
            id="pwa-guide-title"
            className="font-display text-xl font-bold text-[#141816]"
          >
            মোবাইল বা কম্পিউটারে অ্যাপ ইনস্টল করুন
          </h2>
          {isIOS ? (
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[#56615B]">
              <li>Safari ব্রাউজারের নিচে থাকা <strong>Share</strong> আইকনে চাপ দিন।</li>
              <li>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।</li>
              <li>উপরে ডানে <strong>Add</strong> চাপলেই হোম স্ক্রিনে অ্যাপ আইকন চলে আসবে।</li>
            </ol>
          ) : (
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[#56615B]">
              <li>Android Chrome-এ এই লিংকটি খুলে উপরে ডানের <strong>⋮ মেনু</strong> চাপুন।</li>
              <li><strong>Add to Home screen</strong> অথবা <strong>Install app</strong> বাটনে ক্লিক করুন।</li>
              <li>কম্পিউটারের Chrome/Edge-এ ঠিকানার বারের ডানদিকে ইনস্টল আইকনে ক্লিক করুন।</li>
            </ol>
          )}
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="mt-5 h-10 w-full rounded-lg bg-[#0F5132] text-sm font-semibold text-white transition-colors hover:bg-[#0B3D25] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
          >
            বুঝেছি
          </button>
        </dialog>
      )}
    </>
  );
};
