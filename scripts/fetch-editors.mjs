#!/usr/bin/env node
// Puts the pinned web builds of GridCraft (spreadsheets) and DeckCraft (slides) under public/apps/, so the site serves
// them from its own address (their host bridge only talks to a same-origin page). Both are MIT OR Apache-2.0, by
// storytold; their LICENSE and NOTICE files ship with them. The folders are git-ignored; this runs before dev and
// build and does nothing when the pinned version is already there.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const EDITORS = [
  { app: 'gridcraft', version: '0.19.1' },
  { app: 'deckcraft', version: '0.18.1' },
];

/** The files of a zip archive (stored or deflated entries), read from its central directory. */
function unzip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extra = buf.readUInt16LE(at + 30);
    const comment = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString('utf8');
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    if (!name.endsWith('/')) out.push({ name, data: method === 0 ? raw : inflateRawSync(raw) });
    at += 46 + nameLen + extra + comment;
  }
  return out;
}

for (const { app, version } of EDITORS) {
  const dir = join(ROOT, 'public', 'apps', app);
  const stamp = join(dir, '.version');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === version) continue;
  const url = `https://github.com/storytold/${app}/releases/download/v${version}/${app}-web-${version}.zip`;
  process.stdout.write(`editors: fetching ${app} ${version}… `);
  const r = await fetch(url);
  if (!r.ok) {
    console.warn(`failed (${r.status}). The ${app} editor will be unavailable; everything else works.`);
    continue;
  }
  const files = unzip(Buffer.from(await r.arrayBuffer()));
  rmSync(dir, { recursive: true, force: true });
  for (const f of files) {
    // Strip the archive's top folder; refuse any path that would leave the target folder.
    const rel = f.name.split('/').slice(1).join('/');
    if (!rel || rel.split('/').includes('..')) continue;
    const path = join(dir, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, f.data);
  }
  writeFileSync(stamp, version);
  console.log(`${files.length} files`);
}
