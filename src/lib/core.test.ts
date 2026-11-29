import { describe, expect, it } from 'vitest';
import type { Paper } from '../types';
import { abstractFromInvertedIndex, bareDoi, bareOrcid, cleanAbstract, extractEmail, extractKeyphrases, tokenize } from './text';
import { affinity, emptyProfile, HIDE_BELOW, learn, rank } from './recommender';
import { isResearchPaper } from './openalex';
import { mergeUserData } from './account';
import { defaultUserData } from '../store';

const today = new Date().toISOString().slice(0, 10);

function paper(id: string, title: string, keywords: string[], abstract = '', topic = 'T1'): Paper {
  return {
    id,
    title,
    date: today,
    journalName: 'J',
    authors: [{ name: 'A B', affiliations: [] }, { name: 'C D', affiliations: [] }],
    abstract,
    keywords,
    topics: [{ id: topic, name: topic }],
  };
}

describe('text helpers', () => {
  it('rebuilds abstracts from an OpenAlex inverted index', () => {
    const idx = { Background: [0], Dogs: [1], with: [2], mitral: [3], valve: [4], disease: [5], were: [6], enrolled: [7], in: [8], a: [9], trial: [10] };
    expect(abstractFromInvertedIndex(idx)).toBe('Dogs with mitral valve disease were enrolled in a trial');
  });

  it('strips JATS tags and short junk', () => {
    expect(cleanAbstract('<jats:p>Abstract: Cats with chronic kidney disease were followed for two years.</jats:p>')).toBe(
      'Cats with chronic kidney disease were followed for two years.',
    );
    expect(cleanAbstract('Too short')).toBeUndefined();
  });

  it('normalises DOIs, ORCIDs and e-mails', () => {
    expect(bareDoi('https://doi.org/10.1002/VETR.1')).toBe('10.1002/VETR.1');
    expect(bareOrcid('https://orcid.org/0000-0002-1825-009x')).toBe('0000-0002-1825-009X');
    expect(extractEmail('Royal Vet College, London, UK. jdoe@rvc.ac.uk.')).toBe('jdoe@rvc.ac.uk');
  });

  it('derives keywords for untagged papers from title and abstract', () => {
    const kws = extractKeyphrases(
      'Quadratus lumborum block for omphalophlebectomy in neonatal foals',
      'Perioperative analgesia in foals undergoing umbilical surgery. The quadratus lumborum block was performed in foals. The quadratus lumborum block reduced rescue analgesia.',
    );
    expect(kws.length).toBeGreaterThanOrEqual(3);
    expect(kws).toContain('quadratus lumborum');
  });

  it('tokenizes without stop words and merges plurals', () => {
    expect(tokenize('The dogs and cats in this study')).toEqual(['dog', 'cat']);
  });
});

describe('recommender', () => {
  const cardio = paper('W1', 'Pimobendan in dogs with mitral valve disease', ['mitral valve disease', 'pimobendan'], 'Echocardiography of the mitral valve in dogs.', 'Tcardio');
  const cardio2 = paper('W2', 'Mitral valve repair outcomes in dogs', ['mitral valve disease', 'surgery'], 'Echocardiography follow up.', 'Tcardio');
  const derm = paper('W3', 'Atopic dermatitis in cats treated with oclacitinib', ['atopic dermatitis', 'oclacitinib'], 'Pruritus scores in cats.', 'Tderm');

  it('ranks papers similar to a favorite higher', () => {
    const profile = learn(emptyProfile(), cardio, 3);
    expect(affinity(cardio2, profile)).toBeGreaterThan(affinity(derm, profile));
    const order = rank([derm, cardio2], profile).map((r) => r.paper.id);
    expect(order).toEqual(['W2', 'W3']);
  });

  it('pushes disliked topics below the hide threshold', () => {
    let profile = emptyProfile();
    for (let i = 0; i < 3; i++) profile = learn(profile, derm, -2);
    const r = rank([derm], profile)[0];
    expect(r.affinity).toBeLessThan(HIDE_BELOW);
  });

  it('keeps newest-first order with an empty profile', () => {
    const old = { ...derm, date: '2020-01-01' };
    expect(rank([old, cardio], emptyProfile()).map((r) => r.paper.id)).toEqual(['W1', 'W3']);
  });

  it('un-favoriting partly reverses a favorite', () => {
    const liked = learn(emptyProfile(), cardio, 3);
    const undone = learn(liked, cardio, -1);
    expect(affinity(cardio, undone)).toBeLessThan(affinity(cardio, liked));
    expect(affinity(cardio, undone)).toBeGreaterThan(0);
  });
});

describe('research paper filter', () => {
  it('drops news items and keeps papers', () => {
    const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
    expect(isResearchPaper(paper('W1', 't', [], words(150)))).toBe(true);
    expect(isResearchPaper({ ...paper('W2', 'news', [], words(150)), authors: [] })).toBe(false);
    expect(isResearchPaper(paper('W3', 't', [], words(60)))).toBe(false);
  });
});

describe('account merge', () => {
  it('unions favorites and keeps the newest settings', () => {
    const local = { ...defaultUserData(), followedJournals: ['A'], favorites: { W1: { paper: paper('W1', 'x', []), savedAt: '1' } }, updatedAt: 10 };
    const remote = { ...defaultUserData(), followedJournals: ['B'], favorites: { W2: { paper: paper('W2', 'y', []), savedAt: '2' } }, updatedAt: 20 };
    const m = mergeUserData(local, remote);
    expect(Object.keys(m.favorites).sort()).toEqual(['W1', 'W2']);
    expect(m.followedJournals).toEqual(['B']);
  });
});

describe('shared cache format', () => {
  it('normalizes works that carry a plain-text abstract instead of the inverted index', async () => {
    const { normalizeWork } = await import('./openalex');
    const abstract = 'Dogs with chronic enteropathy were enrolled in a prospective trial of a hydrolysed diet over twelve weeks.';
    const p = normalizeWork({
      id: 'https://openalex.org/W1',
      display_name: 'Hydrolysed diet in canine chronic enteropathy',
      publication_date: '2026-11-20',
      abstract,
      authorships: [],
      primary_location: { source: { id: 'https://openalex.org/S69093139', display_name: 'JVIM' } },
    });
    expect(p.abstract).toBe(abstract);
    expect(p.journalName).toBe('Journal of Veterinary Internal Medicine');
    expect(p.keywords.length).toBeGreaterThan(0);
  });
});

describe('supabase url', () => {
  it('keeps only the project origin from pasted dashboard addresses', async () => {
    const { cleanSupabaseUrl } = await import('./supabase');
    expect(cleanSupabaseUrl('https://abc.supabase.co/rest/v1/  ')).toBe('https://abc.supabase.co');
    expect(cleanSupabaseUrl(' abc.supabase.co ')).toBe('https://abc.supabase.co');
    expect(cleanSupabaseUrl('')).toBeUndefined();
  });
});
