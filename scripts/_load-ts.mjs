/**
 * Loads TypeScript modules from src/ directly in Node ESM scripts & tests
 * using the project's already-installed esbuild dependency.
 * Zero extra packages, 100% CRLF-safe on Windows/macOS/Linux.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

export async function loadTsModule(relOrAbsPath, { externalPackages = true } = {}) {
  const entry = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : path.resolve(process.cwd(), relOrAbsPath);

  const cacheRoot = path.join(process.cwd(), 'node_modules', '.cache', 'gridsheet-ts');
  fs.mkdirSync(cacheRoot, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(cacheRoot, 'run-'));
  const outFile = path.join(tmpDir, 'mod.mjs');

  try {
    await esbuild.build({
      entryPoints: [entry],
      outfile: outFile,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'silent',
      packages: externalPackages ? 'external' : 'bundle',
    });
    const mod = await import(`${pathToFileURL(outFile).href}?t=${Date.now()}`);
    return mod;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
