import { readFile } from 'node:fs/promises';

export type FixtureName = 'valid-feed' | 'missing-date' | 'invalid';

/** Lit un flux XML d'exemple stocké dans test/fixtures. */
export function readFixture(name: FixtureName): Promise<string> {
  return readFile(new URL(`../fixtures/${name}.xml`, import.meta.url), 'utf8');
}
