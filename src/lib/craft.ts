// The bridge to the embedded Craft editors (GridCraft for spreadsheets, DeckCraft for slides), served from
// /apps/<app>/ on this site. The page frames the editor with ?host=parent and they talk over same-origin postMessage
// (storytold/craft-libs web-host contract): the editor says `<app>:ready`, the page sends `<app>:open` with the file's
// bytes, and every Save in the editor comes back as `<app>:save` with the new bytes.
export type CraftApp = 'gridcraft' | 'deckcraft';

export const editorUrl = (app: CraftApp) => `/apps/${app}/index.html?host=parent&chrome=none`;

/** Opens `bytes` in the framed editor once it is ready; calls onSave with each file it saves. Returns a cleanup. */
export function connectEditor(frame: HTMLIFrameElement, app: CraftApp, file: { name: string; bytes: Uint8Array } | null, on: { save?: (name: string, bytes: Uint8Array) => void; ready?: () => void; failed?: (e: string) => void; dirty?: (d: boolean) => void }) {
  let sent = false;
  const listener = (e: MessageEvent) => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
    const m = e.data as { type?: string; name?: string; bytes?: ArrayBuffer; dirty?: boolean; error?: string };
    if (!m?.type?.startsWith(`${app}:`)) return;
    const kind = m.type.slice(app.length + 1);
    if (kind === 'ready') {
      on.ready?.();
      if (file && !sent) {
        sent = true;
        const copy = file.bytes.slice().buffer;
        frame.contentWindow?.postMessage({ type: `${app}:open`, name: file.name, bytes: copy }, location.origin, [copy]);
      }
    } else if (kind === 'save' && m.bytes) on.save?.(m.name ?? `${app}.bin`, new Uint8Array(m.bytes));
    else if (kind === 'dirty') on.dirty?.(!!m.dirty);
    else if (kind === 'failed') on.failed?.(m.error ?? 'The editor could not start.');
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}

/** The editor's page command API (window.gridcraft / window.deckcraft), once the framed app has put it there. */
export async function craftApi(frame: HTMLIFrameElement, app: CraftApp, timeoutMs = 20000): Promise<{ execute: (command: string, params?: unknown) => Promise<unknown> }> {
  const t0 = Date.now();
  for (;;) {
    const api = (frame.contentWindow as unknown as Record<string, { execute?: (c: string, p?: unknown) => Promise<unknown> }> | null)?.[app];
    if (api?.execute) return api as { execute: (command: string, params?: unknown) => Promise<unknown> };
    if (Date.now() - t0 > timeoutMs) throw new Error(`The ${app} editor did not start.`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

export function download(name: string, bytes: Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
