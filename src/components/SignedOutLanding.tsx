import React, { useState } from 'react';
import { ArrowRight, FileSpreadsheet, Download, Mic } from 'lucide-react';
import { HERO_COURTYARD_IMG } from '../constants/story';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAInstallButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  onOpenStudioDirectly: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  onOpenStudioDirectly,
  isSigningIn,
  notice,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <main className="mx-auto flex min-h-[calc(100vh-65px)] max-w-[1200px] items-center px-5 py-10 md:px-8 md:py-14">
      <div className="grid w-full grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left editorial column */}
        <section className="flex flex-col justify-center lg:col-span-5">
          <p className="text-sm font-medium text-[#0F5132]">
            গ্রামবাংলার গল্পকথন · অডিও স্টুডিও
          </p>
          <h1
            className="font-display mt-3 text-[clamp(2rem,3.6vw,3.1rem)] font-bold leading-[1.2] tracking-tight text-[#141816]"
            style={{ textWrap: 'balance' }}
          >
            বাংলার গ্রামের গল্পের ভঙ্গিতে আবেগঘন ভয়েস তৈরি করুন
          </h1>
          <p className="mt-4 max-w-[52ch] text-[15px] leading-[1.7] text-[#56615B]">
            প্রমিত সংবাদ পাঠের মতো নয়—ধীরে, স্পষ্ট করে ও টানটান আবেগ দিয়ে
            আপনার গল্পের ন্যারেশন তৈরি করুন এবং সরাসরি WAV ফাইল হিসেবে ডাউনলোড
            করুন। স্ক্রিপ্ট ও অডিও রেকর্ড সংরক্ষণ করতে আপনার অনুমতি নিয়ে Google
            Sheets যুক্ত করুন।
          </p>

          <div className="mt-6 space-y-2.5 border-t border-[#DFE4DE] pt-5 text-sm text-[#313A35]">
            <div className="flex items-start gap-2.5">
              <Mic className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" aria-hidden="true" />
              <span>গ্রামীণ টান ও প্রতি লাইনের পর বিরতিসহ স্পষ্ট উচ্চারণ</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" aria-hidden="true" />
              <span>এক ক্লিকেই ২৪ kHz স্টুডিও মানের WAV ডাউনলোড</span>
            </div>
            <div className="flex items-start gap-2.5">
              <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5132]" aria-hidden="true" />
              <span>Google Sheets থেকে গল্পের স্ক্রিপ্ট পড়া, নতুন শিট তৈরি ও সংরক্ষণ</span>
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={isSigningIn}
              label={isSigningIn ? 'সংযুক্ত হচ্ছে...' : 'Sign in with Google'}
              className="w-full sm:w-auto"
            />
            <button
              type="button"
              onClick={onOpenStudioDirectly}
              className="inline-flex h-[44px] items-center justify-center gap-2 rounded-md border border-[#DFE4DE] bg-white px-5 text-sm font-semibold text-[#141816] transition-colors hover:bg-[#EFF2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] whitespace-nowrap shrink-0"
            >
              <span>সরাসরি স্টুডিও খুলুন</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <PWAInstallButton className="h-[44px] w-full rounded-md sm:w-auto" />
          </div>

          {notice && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-[#F0C8C5] bg-[#FEF3F2] px-3.5 py-2.5 text-sm text-[#912018]"
            >
              {notice}
            </p>
          )}
        </section>

        {/* Right atmospheric photography */}
        <div className="relative overflow-hidden rounded-xl border border-[#DFE4DE] bg-[#16241D] lg:col-span-7">
          {!imgFailed ? (
            <img
              src={HERO_COURTYARD_IMG}
              alt="সন্ধ্যায় বৃষ্টির পর বাংলাদেশের গ্রামের উঠানে হারিকেনের আলো ও কাঁসার থালা"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-72 w-full object-cover sm:h-96 lg:h-full"
            />
          ) : (
            <div className="flex h-72 w-full items-center justify-center bg-gradient-to-br from-[#0F5132] via-[#173326] to-[#141816] p-8 text-center text-white sm:h-96 lg:h-full">
              <p className="font-display text-2xl font-semibold">গল্পকথক স্টুডিও</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-6 pt-16 pb-6 text-white">
            <p className="text-xs font-medium tracking-wide text-white/85">
              বর্তমান স্ক্রিপ্ট প্রস্তুত · ১০ লাইন
            </p>
            <p className="font-display mt-1 text-lg font-semibold leading-snug text-white">
              “বিয়ের আসরে এক ভিখারিকে গলা ধাক্কা দেওয়া হলো...”
            </p>
          </div>
        </div>
      </div>
    </main>
  );
};
