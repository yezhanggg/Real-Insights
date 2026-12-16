// A scenario in a link and in the browser: ?sc= holds the op list (JSON, deflated with CompressionStream, base64url;
// "j." + plain base64url JSON where CompressionStream is missing), so a shared link opens the same scenario marked
// as a proposal. Named scenarios are kept in localStorage under clm.scenarios.
import type { Op } from "./ops";
import { sanitize } from "./ops";

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = (s: string) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** Rounded op list (cm) so links stay short. */
const compact = (ops: Op[]) => JSON.stringify(ops, (_, v) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v));

export async function encodeOps(ops: Op[]): Promise<string> {
  const json = new TextEncoder().encode(compact(ops));
  if (typeof CompressionStream === "undefined") return "j." + b64url(json);
  return "z." + b64url(await pipe(json, new CompressionStream("deflate-raw")));
}

export async function decodeOps(s: string, nBuildings: number): Promise<Op[]> {
  try {
    const [kind, body] = s.includes(".") ? [s.slice(0, s.indexOf(".")), s.slice(s.indexOf(".") + 1)] : ["z", s];
    const bytes = unb64url(body);
    const json = kind === "j" ? bytes : await pipe(bytes, new DecompressionStream("deflate-raw"));
    return sanitize(JSON.parse(new TextDecoder().decode(json)), nBuildings);
  } catch {
    return [];
  }
}

/** The scenario in the address now (?sc=), or null. */
export const urlScenario = () => (typeof location === "undefined" ? null : new URLSearchParams(location.search).get("sc"));

let seq = 0;
/** Write the op list to ?sc= (or take it out when empty), replacing the history entry. */
export async function writeUrl(ops: Op[]) {
  const mine = ++seq;
  const sc = ops.length ? await encodeOps(ops) : null;
  if (mine !== seq) return; // a newer write is on its way
  const url = new URL(location.href);
  if (sc) url.searchParams.set("sc", sc);
  else url.searchParams.delete("sc");
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

// ---------------------------------------------------------------- named scenarios (this browser)

export type Saved = { name: string; ops: Op[]; saved: string };
const KEY = "clm.scenarios";

export function listSaved(): Saved[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r): r is Saved => !!r && typeof r === "object" && typeof (r as Saved).name === "string")
      .map((r) => ({ name: r.name.slice(0, 80), ops: sanitize(r.ops, 0), saved: typeof r.saved === "string" ? r.saved : "" }));
  } catch {
    return [];
  }
}

export function saveNamed(name: string, ops: Op[]) {
  const list = listSaved().filter((s) => s.name !== name);
  list.unshift({ name, ops, saved: new Date().toISOString() });
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30)));
}

export function deleteNamed(name: string) {
  localStorage.setItem(KEY, JSON.stringify(listSaved().filter((s) => s.name !== name)));
}
