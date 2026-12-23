import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly officialSource?: string;
  readonly catalogId?: string;
  readonly checkedUtc: string;
  readonly note: string;
}

const READING = JSON.parse(readFileSync(new URL('./reading.json', import.meta.url), 'utf8')) as ReadingRecord[];
const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/** The exhibit names a label may use, and the panel each one names. */
const EXHIBITS: Record<string, string> = {
  'Factor N': 'panel-race',
  'Weak N Forge': 'panel-forge',
  Trace: 'panel-trace',
  'The Ladder': 'panel-ladder',
  'Shor & RSA Rules': 'panel-shor',
  'Shared Primes': 'panel-corpus',
  Challenge: 'panel-challenge',
};

describe('Factor Forge Further reading data', () => {
  it('pins the reviewed records and verified identifiers in reading order', () => {
    expect(READING.map(({ catalogId }) => catalogId ?? null)).toEqual([
      'CL17214',
      'CL18626',
      null,
      'EP2023-0026',
      null,
      null,
      'CL18223',
      'CL21358',
    ]);
    expect(READING.map(({ doi }) => doi)).toEqual([
      '10.1007/3-540-39757-4_17',
      '10.2307/1971363',
      '10.1007/BF01933667',
      null,
      '10.1017/S0305004100049252',
      '10.1090/S0025-5718-1982-0658227-7',
      '10.1109/SFCS.1994.365700',
      null,
    ]);
    for (const record of READING) {
      expect(record.checkedUtc).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (!record.doi) expect(record.officialSource).toMatch(/^https:\/\//);
    }
  });

  it('names only real exhibits, each with a note of its own', () => {
    expect(HTML).toContain('id="challenge"');
    for (const { label, note } of READING) {
      for (const exhibit of label.split(', ')) {
        expect(Object.keys(EXHIBITS)).toContain(exhibit);
        expect(HTML).toContain(`id="${EXHIBITS[exhibit]}"`);
        expect(note).toContain(`${exhibit}: `);
      }
    }
  });

  it('keeps decimal DOI text in links, not note prose', () => {
    for (const doi of ['10.1007/3-540-39757-4_17', '10.2307/1971363', '10.1109/SFCS.1994.365700']) {
      expect(HTML).toContain(`>doi:${doi}</a>`);
    }
    for (const { doi } of READING) if (doi) expect(HTML).toContain(`href="https://doi.org/${doi}"`);
    for (const { note } of READING) expect(note).not.toMatch(/\d+\.\d+/);
  });
});
