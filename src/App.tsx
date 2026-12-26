import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { LogOut } from 'lucide-react';
import {
  DEFAULT_STORY_TEXT,
  DEFAULT_STORY_TITLE,
  DEFAULT_STYLE_DIRECTION,
} from './constants/story';
import { googleSignIn, initAuth, logout } from './services/auth';
import {
  appendStoryRow,
  clearStoryRow,
  createStorySpreadsheet,
  fetchSpreadsheetMetadata,
  fetchStoryRows,
  updateStoryRow,
  type SheetMetadata,
  type SheetStoryRecord,
} from './services/sheetsApi';
import { parseStoryLines } from './utils/storyParser';
import { SignedOutLanding } from './components/SignedOutLanding';
import {
  VoiceStudio,
  type GeneratedAudioState,
  type StudioDraftState,
} from './components/VoiceStudio';
import { SheetsLibrary } from './components/SheetsLibrary';
import { OfflineIndicator } from './components/OfflineIndicator';

type ActiveRoute = 'landing' | 'studio' | 'sheets';

const INITIAL_DRAFT: StudioDraftState = {
  title: DEFAULT_STORY_TITLE,
  script: DEFAULT_STORY_TEXT,
  stylePrompt: DEFAULT_STYLE_DIRECTION,
  voice: 'Charon',
  dialogueVoice: 'Fenrir',
  twoSpeaker: false,
  pace: 'slow',
  pauseSeconds: 0.9,
  generationMode: 'single',
  ttsModel: 'gemini-3.8-flash-lite-tts',
};

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [route, setRoute] = useState<ActiveRoute>(() => {
    const view = new URLSearchParams(window.location.search).get('view');
    return view === 'studio' || view === 'sheets' ? view : 'landing';
  });
  const [draft, setDraft] = useState<StudioDraftState>(INITIAL_DRAFT);
  const [generatedAudio, setGeneratedAudio] =
    useState<GeneratedAudioState | null>(null);

  // Google Sheets state (real API data only — zero mock rows)
  const [sheetMeta, setSheetMeta] = useState<SheetMetadata | null>(null);
  const [sheetRows, setSheetRows] = useState<SheetStoryRecord[]>([]);
  const [isLoadingRows, setIsLoadingRows] = useState(false);
  const [isMutatingSheet, setIsMutatingSheet] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const showToast = (message: string) => setToastMessage(message);

  const handleUnauthorized = () => {
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setAuthNotice('আপনার Google সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার সাইন ইন করুন।');
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
      if (route === 'landing') {
        setRoute('studio');
      }
      showToast('Google Sheets সফলভাবে সংযুক্ত হয়েছে।');
    } catch {
      setAuthNotice(
        'সাইন-ইন বাতিল হয়েছে অথবা পপ-আপ ব্লক করা আছে। পপ-আপ চালু করে আবার চেষ্টা করুন।'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setSheetMeta(null);
    setSheetRows([]);
    setSheetsError(null);
  };

  const handleChangeDraft = (patch: Partial<StudioDraftState>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const buildSheetPayload = () => {
    const lines = parseStoryLines(draft.script, draft.pace);
    return {
      title: draft.title.trim() || DEFAULT_STORY_TITLE,
      script: draft.script.trim(),
      styleDirection: draft.stylePrompt.trim(),
      voice: draft.voice,
      pauseSeconds: draft.pauseSeconds,
      lineCount: lines.length,
      status: generatedAudio ? 'Audio Ready' : 'Draft',
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
  };

  const loadSheetRows = async (
    spreadsheetId: string,
    sheetName: string,
    accessToken: string
  ) => {
    setIsLoadingRows(true);
    setSheetsError(null);
    try {
      const rows = await fetchStoryRows(spreadsheetId, sheetName, accessToken);
      setSheetRows(rows);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        handleUnauthorized();
        return;
      }
      setSheetsError(
        err instanceof Error ? err.message : 'স্প্রেডশিটের তথ্য লোড করা যায়নি।'
      );
    } finally {
      setIsLoadingRows(false);
    }
  };

  const handleConnectSpreadsheet = async (spreadsheetId: string) => {
    if (!token) {
      handleUnauthorized();
      return;
    }
    setIsLoadingRows(true);
    setSheetsError(null);
    try {
      const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
      setSheetMeta(meta);
      const rows = await fetchStoryRows(
        meta.spreadsheetId,
        meta.activeSheetName,
        token
      );
      setSheetRows(rows);
      showToast(`"${meta.title}" যুক্ত হয়েছে।`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        handleUnauthorized();
        return;
      }
      setSheetsError(
        err instanceof Error ? err.message : 'স্প্রেডশিট খোলা যায়নি।'
      );
    } finally {
      setIsLoadingRows(false);
    }
  };

  const handleSelectSheetTab = async (sheetName: string) => {
    if (!token || !sheetMeta) return;
    setSheetMeta((prev) => (prev ? { ...prev, activeSheetName: sheetName } : null));
    await loadSheetRows(sheetMeta.spreadsheetId, sheetName, token);
  };

  const handleCreateSpreadsheet = async (title: string) => {
    if (!token) {
      handleUnauthorized();
      return;
    }
    setIsMutatingSheet(true);
    setSheetsError(null);
    try {
      const meta = await createStorySpreadsheet(title, token);
      setSheetMeta(meta);
      setSheetRows([]);
      showToast(`নতুন শিট "${meta.title}" তৈরি হয়েছে।`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        handleUnauthorized();
        return;
      }
      setSheetsError(
        err instanceof Error ? err.message : 'নতুন স্প্রেডশিট তৈরি করা যায়নি।'
      );
    } finally {
      setIsMutatingSheet(false);
    }
  };

  const handleAppendCurrentStory = async () => {
    if (!token || !sheetMeta) {
      setRoute('sheets');
      return;
    }
    setIsMutatingSheet(true);
    setSheetsError(null);
    try {
      await appendStoryRow(
        sheetMeta.spreadsheetId,
        sheetMeta.activeSheetName,
        buildSheetPayload(),
        token
      );
      await loadSheetRows(sheetMeta.spreadsheetId, sheetMeta.activeSheetName, token);
      showToast('গল্পটি Google Sheets-এ সংরক্ষিত হয়েছে।');
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        handleUnauthorized();
        return;
      }
      setSheetsError(
        err instanceof Error ? err.message : 'শিটে তথ্য যোগ করা যায়নি।'
      );
    } finally {
      setIsMutatingSheet(false);
    }
  };

  const handleUpdateRow = async (row: SheetStoryRecord) => {
    if (!token || !sheetMeta) return;
    setIsMutatingSheet(true);
    setSheetsError(null);
    try {
      await updateStoryRow(
        sheetMeta.spreadsheetId,
        sheetMeta.activeSheetName,
        row.rowNumber,
        buildSheetPayload(),
        token
      );
      await loadSheetRows(sheetMeta.spreadsheetId, sheetMeta.activeSheetName, token);
      showToast(`সারি ${row.rowNumber} আপডেট করা হয়েছে।`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        handleUnauthorized();
        return;
      }
      setSheetsError(
        err instanceof Error ? err.message : 'সারি আপডেট করা যায়নি।'
      );
    } finally {
      setIsMutatingSheet(false);
    }
  };

  const handleDeleteRow = async (row: SheetStoryRecord) => {
    if (!token || !sheetMeta) return;
    setIsMutatingSheet(true);
    setSheetsError(null);
    try {
      await clearStoryRow(
        sheetMeta.spreadsheetId,
        sheetMeta.activeSheetName,
        row.rowNumber,
        token
      );
      await loadSheetRows(sheetMeta.spreadsheetId, sheetMeta.activeSheetName, token);
      showToast(`সারি ${row.rowNumber} মুছে ফেলা হয়েছে।`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        handleUnauthorized();
        return;
      }
      setSheetsError(
        err instanceof Error ? err.message : 'সারি মুছতে সমস্যা হয়েছে।'
      );
    } finally {
      setIsMutatingSheet(false);
    }
  };

  const handleLoadRowIntoStudio = (row: SheetStoryRecord) => {
    setDraft((prev) => ({
      ...prev,
      title: row.title || prev.title,
      script: row.script || prev.script,
      stylePrompt: row.styleDirection || prev.stylePrompt,
      voice: row.voice || prev.voice,
      pauseSeconds: row.pauseSeconds || prev.pauseSeconds,
    }));
    setRoute('studio');
    showToast(`"${row.title}" স্টুডিওতে খোলা হয়েছে।`);
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F5]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#DFE4DE] border-t-[#0F5132]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-[#141816]">
      {/* Strict 3-zone top bar contract */}
      <header className="sticky top-0 z-30 border-b border-[#DFE4DE] bg-[#F6F7F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2.5 px-3.5 sm:gap-5 sm:px-5 md:gap-8 md:px-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setRoute(needsAuth ? 'landing' : 'studio')}
            className="font-display text-lg font-bold tracking-tight text-[#141816] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] sm:text-xl"
          >
            গল্পকথক
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="প্রধান মেনু"
            className="flex items-center gap-3 text-xs font-medium text-[#56615B] sm:gap-6 sm:text-sm"
          >
            <button
              type="button"
              onClick={() => setRoute('studio')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                route === 'studio'
                  ? 'border-[#0F5132] text-[#141816]'
                  : 'border-transparent hover:text-[#141816]'
              }`}
            >
              ভয়েস স্টুডিও
            </button>
            <button
              type="button"
              onClick={() => setRoute('sheets')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                route === 'sheets'
                  ? 'border-[#0F5132] text-[#141816]'
                  : 'border-transparent hover:text-[#141816]'
              }`}
            >
              Google Sheets
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex shrink-0 items-center">
            {!needsAuth && user ? (
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="সাইন আউট করুন"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DFE4DE] bg-white px-2.5 text-xs font-semibold text-[#141816] transition-colors hover:bg-[#EFF2EE] whitespace-nowrap shrink-0 sm:px-3"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>সাইন আউট</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleLogin()}
                disabled={isLoggingIn}
                className="inline-flex h-9 items-center rounded-lg bg-[#0F5132] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0B3D25] disabled:opacity-60 whitespace-nowrap shrink-0 sm:px-4"
              >
                {isLoggingIn ? 'সংযুক্ত...' : 'সাইন ইন'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main view */}
      {route === 'landing' && needsAuth ? (
        <SignedOutLanding
          onSignIn={() => void handleLogin()}
          onOpenStudioDirectly={() => setRoute('studio')}
          isSigningIn={isLoggingIn}
          notice={authNotice}
        />
      ) : route === 'sheets' ? (
        <SheetsLibrary
          isSignedIn={!needsAuth && Boolean(token)}
          isSigningIn={isLoggingIn}
          authNotice={authNotice}
          onSignIn={() => void handleLogin()}
          sheetMeta={sheetMeta}
          rows={sheetRows}
          isLoadingRows={isLoadingRows}
          sheetsError={sheetsError}
          onConnectSpreadsheet={handleConnectSpreadsheet}
          onSelectSheetTab={handleSelectSheetTab}
          onCreateSpreadsheet={handleCreateSpreadsheet}
          onRefreshRows={() =>
            sheetMeta && token
              ? loadSheetRows(sheetMeta.spreadsheetId, sheetMeta.activeSheetName, token)
              : Promise.resolve()
          }
          onAppendCurrentStory={handleAppendCurrentStory}
          onLoadRowIntoStudio={handleLoadRowIntoStudio}
          onUpdateRowWithCurrentStory={handleUpdateRow}
          onDeleteRow={handleDeleteRow}
          isMutating={isMutatingSheet}
          currentStoryTitle={draft.title}
        />
      ) : (
        <VoiceStudio
          draft={draft}
          onChangeDraft={handleChangeDraft}
          generatedAudio={generatedAudio}
          onGeneratedAudio={setGeneratedAudio}
          isSignedIn={!needsAuth && Boolean(token)}
          hasActiveSheet={Boolean(sheetMeta)}
          onQuickSaveToSheet={() => void handleAppendCurrentStory()}
          onRequestOpenSheets={() => setRoute('sheets')}
          isSavingSheet={isMutatingSheet}
        />
      )}

      {/* Subtle status toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-40 rounded-lg bg-[#141816] px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
