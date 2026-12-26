export interface SheetStoryRecord {
  rowNumber: number; // 1-based sheet row number (row 1 is header)
  title: string;
  script: string;
  styleDirection: string;
  voice: string;
  pauseSeconds: number;
  lineCount: number;
  status: string;
  updatedAt: string;
}

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetNames: string[];
  activeSheetName: string;
}

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    const err = new Error('UNAUTHORIZED');
    throw err;
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const apiMessage =
      payload?.error?.message || `Google Sheets অনুরোধ ব্যর্থ হয়েছে (${res.status})।`;
    throw new Error(apiMessage);
  }

  return res.json() as Promise<T>;
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SheetMetadata> {
  const data = await sheetsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    accessToken
  );

  const sheetNames = (data.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  if (sheetNames.length === 0) {
    throw new Error('এই স্প্রেডশিটে কোনো ট্যাব পাওয়া যায়নি।');
  }

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    sheetNames,
    activeSheetName: sheetNames[0],
  };
}

export async function fetchStoryRows(
  spreadsheetId: string,
  sheetName: string,
  accessToken: string
): Promise<SheetStoryRecord[]> {
  const range = `${sheetName}!A1:H200`;
  const data = await sheetsFetch<{ values?: string[][] }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    accessToken
  );

  const rows = data.values ?? [];
  if (rows.length <= 1) {
    return [];
  }

  // Row 0 is header; real data starts at sheet row 2.
  return rows
    .slice(1)
    .map((cols, idx) => ({
      rowNumber: idx + 2,
      title: (cols[0] ?? '').trim(),
      script: (cols[1] ?? '').trim(),
      styleDirection: (cols[2] ?? '').trim(),
      voice: (cols[3] ?? 'Charon').trim(),
      pauseSeconds: Number.isFinite(Number(cols[4])) ? Number(cols[4]) : 0.9,
      lineCount: Number.isFinite(Number(cols[5])) ? Number(cols[5]) : 0,
      status: (cols[6] ?? 'Draft').trim(),
      updatedAt: (cols[7] ?? '').trim(),
    }))
    .filter((record) => record.title.length > 0 || record.script.length > 0);
}

export async function createStorySpreadsheet(
  title: string,
  accessToken: string
): Promise<SheetMetadata> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: 'গল্পসমূহ' } }],
    }),
  });

  const sheetName = created.sheets?.[0]?.properties?.title || 'গল্পসমূহ';

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(created.spreadsheetId)}/values/${encodeURIComponent(`${sheetName}!A1:H1`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [
            'শিরোনাম',
            'গল্পের স্ক্রিপ্ট',
            'কণ্ঠ নির্দেশনা',
            'ভয়েস',
            'বিরতি (সেকেন্ড)',
            'লাইন সংখ্যা',
            'অবস্থা',
            'হালনাগাদের সময়',
          ],
        ],
      }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || title,
    sheetNames: [sheetName],
    activeSheetName: sheetName,
  };
}

export async function appendStoryRow(
  spreadsheetId: string,
  sheetName: string,
  record: Omit<SheetStoryRecord, 'rowNumber'>,
  accessToken: string
): Promise<void> {
  const range = `${sheetName}!A:H`;
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
            record.title,
            record.script,
            record.styleDirection,
            record.voice,
            String(record.pauseSeconds),
            String(record.lineCount),
            record.status,
            record.updatedAt,
          ],
        ],
      }),
    }
  );
}

export async function updateStoryRow(
  spreadsheetId: string,
  sheetName: string,
  rowNumber: number,
  record: Omit<SheetStoryRecord, 'rowNumber'>,
  accessToken: string
): Promise<void> {
  const range = `${sheetName}!A${rowNumber}:H${rowNumber}`;
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [
            record.title,
            record.script,
            record.styleDirection,
            record.voice,
            String(record.pauseSeconds),
            String(record.lineCount),
            record.status,
            record.updatedAt,
          ],
        ],
      }),
    }
  );
}

export async function clearStoryRow(
  spreadsheetId: string,
  sheetName: string,
  rowNumber: number,
  accessToken: string
): Promise<void> {
  const range = `${sheetName}!A${rowNumber}:H${rowNumber}`;
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:clear`,
    accessToken,
    { method: 'POST' }
  );
}
