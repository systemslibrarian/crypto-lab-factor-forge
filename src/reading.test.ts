import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { readingEntries, renderReadingSection } from 'crypto-lab-hidden-bit/experiments';

import { READING_DATA } from './reading';

describe('Factor Forge Further reading data', () => {
  it('pins the five reviewed library records and verified identifiers', () => {
    expect(Object.values(READING_DATA.papers).map(({ library }) => library)).toEqual([
      'CL17214',
      'CL18626',
      'CL21358',
      'EP2023-0026',
      'CL18223',
    ]);
    expect(Object.values(READING_DATA.papers).map((paper) => 'doi' in paper ? paper.doi : null)).toEqual([
      '10.1007/3-540-39757-4_17',
      '10.2307/1971363',
      null,
      null,
      '10.1109/SFCS.1994.365700',
    ]);
  });

  it('names only real exhibit ids and renders papers in pinned first-use order', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const id of Object.keys(READING_DATA.exhibits).filter((id) => id !== 'challenge')) {
      expect(html).toContain(`id="panel-${id}"`);
    }
    expect(html).toContain('id="challenge"');
    expect(readingEntries(READING_DATA, [
      'race', 'forge', 'trace', 'ladder', 'shor', 'corpus', 'challenge',
    ]).map(({ paper }) => paper.library)).toEqual([
      'CL17214',
      'CL18626',
      'EP2023-0026',
      'CL18223',
      'CL21358',
    ]);
  });

  it('keeps decimal DOI text in links, not card-note prose', () => {
    const markup = renderReadingSection(READING_DATA);
    expect(markup).toContain('doi:10.1007/3-540-39757-4_17');
    expect(markup).toContain('doi:10.2307/1971363');
    expect(markup).toContain('doi:10.1109/SFCS.1994.365700');
    for (const notes of Object.values(READING_DATA.exhibits)) {
      for (const note of notes) expect(note.why).not.toMatch(/\d+\.\d+/);
    }
  });
});
