#!/usr/bin/env node
/**
 * File WhatsApp exports into the Dadmin data folder.
 *
 *   node scripts/file-whatsapp-exports.mjs [--from <dir>] [--dry-run]
 *
 * Looks in <Downloads>/Dadmin WhatsApp (where tools/whatsapp-export saves) and in Downloads itself for
 * WhatsApp's own "WhatsApp Chat - <name>.zip". For each export:
 *   - unzips it and writes the chat text to <data folder>/whatsapp/<group>/chat.txt (and chat.md if present),
 *     using the existing group folder when the name matches, otherwise a new one
 *   - keeps the zip in <data folder>/whatsapp/<group>/archive/ with its timestamped name
 *   - removes it from Downloads
 * Older exports of the same group never overwrite a newer one. Prints one line per export: group and time only.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { getPaths, parseArgs } from './lib/paths.mjs';
import { parseExportName, matchGroupFolder, safeFolder, readZip, chatTextOf } from './lib/whatsapp-files.mjs';

const args = parseArgs();
const dry = !!args['dry-run'];
const downloads = path.join(os.homedir(), 'Downloads');
const sources = args.from ? [args.from] : [path.join(downloads, 'Dadmin WhatsApp'), downloads];

let data;
try { data = getPaths({}).data; } catch (e) { console.error(e.message); process.exit(1); }
if (!data || !fs.existsSync(data)) { console.error(`Dadmin data folder not found (${data}). Run scripts/install-paths.mjs first.`); process.exit(1); }
const root = path.join(data, 'whatsapp');
fs.mkdirSync(root, { recursive: true });

const found = [];
for (const dir of sources) {
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (!fs.statSync(full).isFile()) continue;
    const parsed = parseExportName(name, fs.statSync(full).mtime);
    if (parsed && parsed.ext === 'zip') found.push({ full, name, ...parsed });
  }
}
found.sort((a, b) => a.stamp.localeCompare(b.stamp)); // oldest first, so the newest export is written last

let filed = 0;
for (const f of found) {
  let entries;
  try { entries = readZip(fs.readFileSync(f.full)); } catch (e) { console.log(`skipped ${f.name}: ${e.message}`); continue; }
  const txt = chatTextOf(entries);
  if (!txt) { console.log(`skipped ${f.name}: no chat text inside`); continue; }
  const folders = fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  const group = matchGroupFolder(f.chat, folders) || safeFolder(f.chat);
  const gdir = path.join(root, group), adir = path.join(gdir, 'archive');
  const stampFile = path.join(gdir, '.exported');
  const newerOnFile = fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8').trim() > f.stamp;
  const archived = `${safeFolder(f.chat)}__${f.stamp}.zip`;
  if (dry) { console.log(`would file ${f.stamp} into ${group}${newerOnFile ? ' (archive only: a newer export is filed)' : ''}`); continue; }
  fs.mkdirSync(adir, { recursive: true });
  if (!newerOnFile) {
    fs.writeFileSync(path.join(gdir, 'chat.txt'), txt.data);
    const md = entries.find(e => /\.md$/i.test(e.name));
    if (md) fs.writeFileSync(path.join(gdir, 'chat.md'), md.data);
    fs.writeFileSync(stampFile, f.stamp + '\n');
  }
  fs.copyFileSync(f.full, path.join(adir, archived));
  fs.rmSync(f.full);
  filed++;
  console.log(`filed ${group} (${f.stamp})${newerOnFile ? ', archive only: a newer export is already filed' : ''}`);
}
if (!found.length) console.log('no WhatsApp exports waiting');
else console.log(`${filed} of ${found.length} export(s) filed into ${root}`);
