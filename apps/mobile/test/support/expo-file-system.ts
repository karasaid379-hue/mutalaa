// expo-file-system on node:fs, with only the parts that the data layer uses and the same rules: addresses are
// percent-encoded file:// URIs, create() of an existing folder fails without `idempotent`, and a missing file throws.
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

type Part = string | File | Directory;

const pathOf = (part: Part): string => {
  if (typeof part !== 'string') return part.path;
  return part.startsWith('file:') ? fileURLToPath(part) : part;
};

abstract class Entry {
  path: string;

  constructor(...parts: Part[]) {
    this.path = join(...parts.map(pathOf));
  }

  get uri(): string {
    return pathToFileURL(this.path).href;
  }

  get name(): string {
    return basename(this.path);
  }

  get parentDirectory(): Directory {
    return new Directory(dirname(this.path));
  }
}

export class Directory extends Entry {
  get exists(): boolean {
    return fs.existsSync(this.path) && fs.statSync(this.path).isDirectory();
  }

  create(options: { intermediates?: boolean; idempotent?: boolean } = {}): void {
    if (this.exists) {
      if (options.idempotent) return;
      throw new Error('Directory already exists');
    }
    fs.mkdirSync(this.path, { recursive: options.intermediates === true });
  }

  delete(): void {
    if (!this.exists) throw new Error('Directory does not exist');
    fs.rmSync(this.path, { recursive: true });
  }

  list(): (Directory | File)[] {
    return fs
      .readdirSync(this.path, { withFileTypes: true })
      .map((entry) =>
        entry.isDirectory() ? new Directory(this, entry.name) : new File(this, entry.name),
      );
  }
}

export class File extends Entry {
  get exists(): boolean {
    return fs.existsSync(this.path) && fs.statSync(this.path).isFile();
  }

  get size(): number {
    return this.exists ? fs.statSync(this.path).size : 0;
  }

  delete(): void {
    fs.unlinkSync(this.path);
  }

  async copy(target: File): Promise<void> {
    fs.copyFileSync(this.path, target.path, fs.constants.COPYFILE_EXCL);
  }

  async move(target: File): Promise<void> {
    if (target.exists) throw new Error('Destination already exists');
    fs.renameSync(this.path, target.path);
    this.path = target.path;
  }

  async digest(algorithm: string): Promise<string> {
    if (algorithm !== 'SHA-256') throw new Error(`Unsupported algorithm: ${algorithm}`);
    return createHash('sha256').update(fs.readFileSync(this.path)).digest('hex');
  }
}

const roots: string[] = [];

export const Paths = {
  get document(): Directory {
    const root = roots.at(-1);
    if (root === undefined) throw new Error('newDocumentRoot() cagrilmadi.');
    return new Directory(root);
  },
};

/** Points Paths.document to a new empty folder. The space and the letters check the percent-encoding. */
export function newDocumentRoot(): string {
  const root = fs.mkdtempSync(join(tmpdir(), 'mutalaa a23 ığ-'));
  roots.push(root);
  return root;
}

export function removeDocumentRoots(): void {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
