import { readFileSync, writeFileSync } from 'node:fs';
import { sha256, type Asset } from './rules.ts';

/** Adds a file to assets.json. Earlier entries stay, because earlier files are still in the history. */
export function listAsset(path: string, origin: string, license: string): void {
  const manifest = JSON.parse(readFileSync('assets.json', 'utf8')) as { assets: Asset[] };
  const hash = sha256(readFileSync(path));
  if (manifest.assets.some((asset) => asset.sha256 === hash)) return;
  manifest.assets.push({ path, sha256: hash, origin, license });
  writeFileSync('assets.json', `${JSON.stringify(manifest, null, 2)}\n`);
}
