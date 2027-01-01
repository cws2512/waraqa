import { z } from "zod";
import { NeedsConsent } from "./mirrorDrive";
import { GUIDE_ROWS, GUIDE_TAB, memoaRange, REQUESTS_TAB, type MemoaCells } from "./requestSheet";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

/** The Google Sheets API isn't turned on in the app's Google Cloud project (console → APIs → enable). */
export class SheetsApiOff extends Error {
  constructor() {
    super("sheets_api_off");
  }
}

type Options = { fetch: typeof globalThis.fetch; token: (force: boolean) => Promise<string> };

const Tabs = z.object({
  sheets: z
    .array(
      z.object({
        properties: z.object({ sheetId: z.number().int(), title: z.string(), index: z.number().int().optional() }),
      }),
    )
    .catch([]),
});

const Cell = z.union([z.string(), z.number(), z.boolean()]);

const Values = z.object({ values: z.array(z.array(Cell)).optional() });

/**
 * The request sheet through the Sheets API, with the same `drive.file` sign-in as the mirror: Google
 * lets Memoa open only the sheet it made. Writes only the guide tab and columns K–N of request rows.
 */
export function requestSheetApi({ fetch, token }: Options) {
  async function call(url: string, init: RequestInit = {}, retried = false): Promise<Response> {
    const res = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${await token(retried)}` },
    });

    if (res.status === 401 && !retried) {
      return call(url, init, true);
    }

    if (res.status === 403) {
      const text = await res.clone().text();

      if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project|is disabled/i.test(text)) {
        throw new SheetsApiOff();
      }

      if (/insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT|scope/i.test(text)) {
        throw new NeedsConsent();
      }
    }

    if (!res.ok) {
      throw new Error(`Google Sheets request failed: HTTP ${res.status}`, { cause: await res.text() });
    }

    return res;
  }

  const json = { "Content-Type": "application/json" };

  const sheet = (id: string) => `${SHEETS}/${encodeURIComponent(id)}`;

  return {
    /**
     * Makes sure the sheet has its two tabs: `requests` (the first tab, renamed if Drive gave it
     * another name when it made the sheet) and `guide`, which is (re)written with the current guide.
     * Never touches the rows of `requests`.
     */
    async setup(id: string): Promise<void> {
      const tabs = Tabs.parse(
        await (
          await call(`${sheet(id)}?fields=${encodeURIComponent("sheets.properties(sheetId,title,index)")}`)
        ).json(),
      ).sheets.map((s) => s.properties);

      const requests: object[] = [];

      if (!tabs.some((t) => t.title === REQUESTS_TAB)) {
        const first = [...tabs].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).find((t) => t.title !== GUIDE_TAB);

        requests.push(
          first
            ? {
                updateSheetProperties: { properties: { sheetId: first.sheetId, title: REQUESTS_TAB }, fields: "title" },
              }
            : { addSheet: { properties: { title: REQUESTS_TAB, index: 0 } } },
        );
      }

      if (!tabs.some((t) => t.title === GUIDE_TAB)) {
        requests.push({ addSheet: { properties: { title: GUIDE_TAB } } });
      }

      if (requests.length > 0) {
        await call(`${sheet(id)}:batchUpdate`, { method: "POST", headers: json, body: JSON.stringify({ requests }) });
      }

      const range = `${GUIDE_TAB}!A1:B${GUIDE_ROWS.length}`;

      await call(`${sheet(id)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`, {
        method: "PUT",
        headers: json,
        body: JSON.stringify({ range, majorDimension: "ROWS", values: GUIDE_ROWS }),
      });
    },

    /** Every row of the requests tab, A–N, as Sheets shows them (row 1 is the header). */
    async read(id: string): Promise<z.infer<typeof Cell>[][]> {
      const range = `${REQUESTS_TAB}!A1:N`;

      const res = await call(`${sheet(id)}/values/${encodeURIComponent(range)}?majorDimension=ROWS`);

      return Values.parse(await res.json()).values ?? [];
    },

    /** Writes columns K–N of the given rows, and nothing else, in one request. */
    async write(id: string, rows: { row: number; cells: MemoaCells }[]): Promise<void> {
      if (rows.length === 0) {
        return;
      }

      await call(`${sheet(id)}/values:batchUpdate`, {
        method: "POST",
        headers: json,
        body: JSON.stringify({
          valueInputOption: "RAW",
          data: rows.map(({ row, cells }) => ({ range: memoaRange(row), majorDimension: "ROWS", values: [cells] })),
        }),
      });
    },
  };
}
