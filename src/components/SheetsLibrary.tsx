import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FolderOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  type SheetMetadata,
  type SheetStoryRecord,
} from '../services/sheetsApi';
import { formatBengaliNumber } from '../utils/storyParser';
import { parseSpreadsheetId } from '../utils/wavEncoder';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmDialog } from './ConfirmDialog';

interface SheetsLibraryProps {
  isSignedIn: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  sheetMeta: SheetMetadata | null;
  rows: SheetStoryRecord[];
  isLoadingRows: boolean;
  sheetsError: string | null;
  onConnectSpreadsheet: (spreadsheetId: string) => Promise<void>;
  onSelectSheetTab: (sheetName: string) => Promise<void>;
  onCreateSpreadsheet: (title: string) => Promise<void>;
  onRefreshRows: () => Promise<void>;
  onAppendCurrentStory: () => Promise<void>;
  onLoadRowIntoStudio: (row: SheetStoryRecord) => void;
  onUpdateRowWithCurrentStory: (row: SheetStoryRecord) => Promise<void>;
  onDeleteRow: (row: SheetStoryRecord) => Promise<void>;
  isMutating: boolean;
  currentStoryTitle: string;
}

export const SheetsLibrary: React.FC<SheetsLibraryProps> = ({
  isSignedIn,
  isSigningIn,
  authNotice,
  onSignIn,
  sheetMeta,
  rows,
  isLoadingRows,
  sheetsError,
  onConnectSpreadsheet,
  onSelectSheetTab,
  onCreateSpreadsheet,
  onRefreshRows,
  onAppendCurrentStory,
  onLoadRowIntoStudio,
  onUpdateRowWithCurrentStory,
  onDeleteRow,
  isMutating,
  currentStoryTitle,
}) => {
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [newSheetTitle, setNewSheetTitle] = useState('গল্পকথক স্ক্রিপ্ট লাইব্রেরি');
  const [inputError, setInputError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingUpdateRow, setPendingUpdateRow] = useState<SheetStoryRecord | null>(
    null
  );
  const [pendingDeleteRow, setPendingDeleteRow] = useState<SheetStoryRecord | null>(
    null
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.script.toLowerCase().includes(q) ||
        r.voice.toLowerCase().includes(q)
    );
  }, [rows, searchQuery]);

  if (!isSignedIn) {
    return (
      <main className="mx-auto max-w-[900px] px-5 py-12 md:px-8">
        <div className="rounded-xl border border-[#DFE4DE] bg-white p-8 text-center md:p-12">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F5132]/10 text-[#0F5132]">
            <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display mt-5 text-2xl font-bold text-[#141816]">
            Google Sheets লাইব্রেরি যুক্ত করুন
          </h1>
          <p className="mx-auto mt-2.5 max-w-[50ch] text-sm leading-relaxed text-[#56615B]">
            আপনার অনুমতি নিয়ে Google Sheets সংযুক্ত করলে গল্পের স্ক্রিপ্টগুলো
            নিরাপদে সংরক্ষণ করতে পারবেন, আগের যেকোনো গল্প সরাসরি স্টুডিওতে
            খুলতে পারবেন এবং অডিও তৈরির রেকর্ড রাখতে পারবেন।
          </p>
          <div className="mt-6 flex justify-center">
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={isSigningIn}
              label={isSigningIn ? 'সংযুক্ত হচ্ছে...' : 'Sign in with Google'}
            />
          </div>
          {authNotice && (
            <p
              role="alert"
              className="mx-auto mt-4 max-w-md rounded-lg border border-[#F0C8C5] bg-[#FEF3F2] px-3.5 py-2.5 text-sm text-[#912018]"
            >
              {authNotice}
            </p>
          )}
        </div>
      </main>
    );
  }

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);
    const id = parseSpreadsheetId(sheetUrlInput);
    if (!id) {
      setInputError('সঠিক Google Sheets লিংক অথবা স্প্রেডশিট আইডি দিন।');
      return;
    }
    await onConnectSpreadsheet(id);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);
    const trimmed = newSheetTitle.trim();
    if (!trimmed) {
      setInputError('নতুন স্প্রেডশিটের একটি নাম লিখুন।');
      return;
    }
    await onCreateSpreadsheet(trimmed);
  };

  return (
    <main className="mx-auto max-w-[1200px] px-5 py-8 md:px-8">
      <div className="mb-7 flex flex-col gap-3 border-b border-[#DFE4DE] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141816]">
            Google Sheets স্ক্রিপ্ট লাইব্রেরি
          </h1>
          <p className="mt-1 text-sm text-[#56615B]">
            {sheetMeta
              ? `${sheetMeta.title} · ${sheetMeta.activeSheetName}`
              : 'একটি বিদ্যমান স্প্রেডশিট যুক্ত করুন অথবা নতুন স্প্রেডশিট তৈরি করুন।'}
          </p>
        </div>
        {sheetMeta && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onRefreshRows()}
              disabled={isLoadingRows || isMutating}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#DFE4DE] bg-white px-3.5 text-sm font-medium text-[#141816] transition-colors hover:bg-[#EFF2EE] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoadingRows ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>রিফ্রেশ</span>
            </button>
            <button
              type="button"
              onClick={() => void onAppendCurrentStory()}
              disabled={isMutating}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F5132] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D25] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>বর্তমান গল্প যোগ করুন</span>
            </button>
          </div>
        )}
      </div>

      {/* Connect / Create panel */}
      <div className="mb-7 grid grid-cols-1 gap-5 md:grid-cols-2">
        <form
          onSubmit={handleConnectSubmit}
          className="rounded-xl border border-[#DFE4DE] bg-white p-5"
        >
          <label
            htmlFor="sheet-url-input"
            className="block text-sm font-semibold text-[#141816]"
          >
            বিদ্যমান Google Sheet যুক্ত করুন
          </label>
          <p className="mt-1 text-xs text-[#56615B]">
            স্প্রেডশিটের পুরো URL অথবা আইডি পেস্ট করুন।
          </p>
          <div className="mt-3 flex gap-2">
            <input
              id="sheet-url-input"
              type="text"
              value={sheetUrlInput}
              onChange={(e) => setSheetUrlInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="h-10 min-w-0 flex-1 rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] px-3 text-sm text-[#141816] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
            />
            <button
              type="submit"
              disabled={isLoadingRows || isMutating}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#DFE4DE] bg-[#EFF2EE] px-4 text-sm font-semibold text-[#141816] transition-colors hover:bg-[#E4E8E2] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              <span>খুলুন</span>
            </button>
          </div>
        </form>

        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-[#DFE4DE] bg-white p-5"
        >
          <label
            htmlFor="new-sheet-title"
            className="block text-sm font-semibold text-[#141816]"
          >
            নতুন গল্পের স্প্রেডশিট তৈরি করুন
          </label>
          <p className="mt-1 text-xs text-[#56615B]">
            আপনার Google অ্যাকাউন্টে নতুন একটি প্রস্তুত শিট তৈরি হবে।
          </p>
          <div className="mt-3 flex gap-2">
            <input
              id="new-sheet-title"
              type="text"
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] px-3 text-sm text-[#141816] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
            />
            <button
              type="submit"
              disabled={isLoadingRows || isMutating}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#141816] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F5132] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>তৈরি করুন</span>
            </button>
          </div>
        </form>
      </div>

      {(inputError || sheetsError) && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-[#F0C8C5] bg-[#FEF3F2] px-4 py-3 text-sm text-[#912018]"
        >
          {inputError || sheetsError}
        </div>
      )}

      {/* Active spreadsheet table */}
      {sheetMeta && (
        <section className="rounded-xl border border-[#DFE4DE] bg-white">
          <div className="flex flex-col gap-3 border-b border-[#DFE4DE] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="sheet-tab-select" className="text-xs font-medium text-[#56615B]">
                ট্যাব:
              </label>
              <select
                id="sheet-tab-select"
                value={sheetMeta.activeSheetName}
                onChange={(e) => void onSelectSheetTab(e.target.value)}
                className="h-9 rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] px-2.5 text-sm font-medium text-[#141816] focus:border-[#0F5132] focus:outline-none"
              >
                {sheetMeta.sheetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-[#56615B] tabular-nums">
                {formatBengaliNumber(filteredRows.length)}টি গল্প
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#56615B]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="গল্প খুঁজুন..."
                aria-label="সংরক্ষিত গল্প খুঁজুন"
                className="h-9 w-full rounded-lg border border-[#DFE4DE] bg-[#FBFDFB] pr-3 pl-9 text-sm text-[#141816] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
          </div>

          {isLoadingRows ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 animate-pulse rounded-lg bg-[#EFF2EE]"
                />
              ))}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-display text-lg font-semibold text-[#141816]">
                এই শিটে এখনো কোনো গল্প সংরক্ষিত নেই
              </p>
              <p className="mt-1 text-sm text-[#56615B]">
                স্টুডিওর বর্তমান গল্পটি প্রথম সারি হিসেবে যোগ করতে নিচের বাটনে ক্লিক করুন।
              </p>
              <button
                type="button"
                onClick={() => void onAppendCurrentStory()}
                disabled={isMutating}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#0F5132] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D25] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>বর্তমান গল্প যোগ করুন</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-[#DFE4DE] bg-[#F6F7F5] text-xs font-semibold text-[#56615B]">
                  <tr>
                    <th className="px-4 py-3">শিরোনাম</th>
                    <th className="px-4 py-3">ভয়েস</th>
                    <th className="px-4 py-3 text-right">লাইন</th>
                    <th className="px-4 py-3 text-right">বিরতি</th>
                    <th className="px-4 py-3">অবস্থা</th>
                    <th className="px-4 py-3 text-right">কাজ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE4DE]">
                  {filteredRows.map((row) => (
                    <tr
                      key={`${row.rowNumber}-${row.title}`}
                      className="transition-colors hover:bg-[#F8FAF8]"
                    >
                      <td className="max-w-[300px] px-4 py-3">
                        <p className="font-display truncate font-semibold text-[#141816]">
                          {row.title || `সারি ${row.rowNumber}`}
                        </p>
                        <p className="truncate text-xs text-[#56615B]">
                          {row.script.split(/\r?\n/)[0]}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#313A35]">
                        {row.voice}
                      </td>
                      <td className="font-mono-tabular px-4 py-3 text-right text-xs text-[#313A35]">
                        {row.lineCount}
                      </td>
                      <td className="font-mono-tabular px-4 py-3 text-right text-xs text-[#313A35]">
                        {row.pauseSeconds.toFixed(1)}s
                      </td>
                      <td className="px-4 py-3 text-xs text-[#56615B]">
                        {row.status || 'Draft'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onLoadRowIntoStudio(row)}
                            className="inline-flex h-8 items-center rounded-md border border-[#DFE4DE] bg-white px-2.5 text-xs font-medium text-[#141816] hover:bg-[#EFF2EE] whitespace-nowrap"
                          >
                            স্টুডিওতে খুলুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingUpdateRow(row)}
                            aria-label={`সারি ${row.rowNumber} আপডেট করুন`}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#DFE4DE] bg-white text-[#0F5132] hover:bg-[#EFF2EE]"
                            title="বর্তমান গল্প দিয়ে আপডেট করুন"
                          >
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteRow(row)}
                            aria-label={`সারি ${row.rowNumber} মুছুন`}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#DFE4DE] bg-white text-[#B42318] hover:bg-[#FEF3F2]"
                            title="সারিটি মুছুন"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Mandatory explicit confirmation dialog for overwriting a row */}
      <ConfirmDialog
        open={Boolean(pendingUpdateRow)}
        title="Google Sheets সারি আপডেট করবেন?"
        description={
          pendingUpdateRow
            ? `সারি ${pendingUpdateRow.rowNumber} ("${pendingUpdateRow.title}")-এর তথ্য বর্তমান স্টুডিওর গল্প "${currentStoryTitle}" দিয়ে প্রতিস্থাপন করা হবে।`
            : ''
        }
        confirmLabel="আপডেট নিশ্চিত করুন"
        isBusy={isMutating}
        onCancel={() => setPendingUpdateRow(null)}
        onConfirm={async () => {
          if (!pendingUpdateRow) return;
          await onUpdateRowWithCurrentStory(pendingUpdateRow);
          setPendingUpdateRow(null);
        }}
      />

      {/* Mandatory explicit confirmation dialog for deleting/clearing a row */}
      <ConfirmDialog
        open={Boolean(pendingDeleteRow)}
        title="Google Sheets সারি মুছে ফেলবেন?"
        description={
          pendingDeleteRow
            ? `সারি ${pendingDeleteRow.rowNumber} ("${pendingDeleteRow.title}")-এর সমস্ত তথ্য স্প্রেডশিট থেকে মুছে যাবে। এই কাজটি ফিরিয়ে আনা যাবে না।`
            : ''
        }
        confirmLabel="মুছে ফেলুন"
        destructive
        isBusy={isMutating}
        onCancel={() => setPendingDeleteRow(null)}
        onConfirm={async () => {
          if (!pendingDeleteRow) return;
          await onDeleteRow(pendingDeleteRow);
          setPendingDeleteRow(null);
        }}
      />
    </main>
  );
};
