// Looks for the KFGQPC font where it must never be (K-57 item 10): the exported bundles and the git index.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import kfgqpc from './kfgqpc.cjs';
import { git, mobileDir, repoRoot } from './repo.mjs';

const isFont = (path, file) => kfgqpc.isKfgqpcPath(path) || kfgqpc.isKfgqpcFont(readFileSync(file));

/** The fonts among all files below `folder`; the exported assets have no extension, so every file is read. */
export function kfgqpcFontsBelow(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => isFont(file.replaceAll('\\', '/'), file));
}

/** The fonts among the files of the git index of `root`; a file that is gone from the disk is judged by its name. */
export function trackedKfgqpcFonts(root = repoRoot) {
  return git(['ls-files', '-z'], { cwd: root })
    .split('\0')
    .filter((path) => {
      if (kfgqpc.isKfgqpcPath(path)) return true;
      const file = join(root, path);
      return /\.(ttf|otf|ttc)$/i.test(path) && existsSync(file) && isFont(path, file);
    });
}

/** `folders` are relative to apps/mobile. */
export function findKfgqpcFonts(folders) {
  return [
    ...folders.flatMap((folder) => kfgqpcFontsBelow(join(mobileDir, folder))),
    ...trackedKfgqpcFonts(),
  ];
}
