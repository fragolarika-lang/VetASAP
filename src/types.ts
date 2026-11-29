export type JournalGroup =
  | 'General & clinical'
  | 'Small animal'
  | 'Equine & farm animal'
  | 'Clinical specialties'
  | 'Pathology & diagnostics'
  | 'Infection, immunity & parasites'
  | 'Population health & production';

export interface Journal {
  /** OpenAlex source id, e.g. "S69093139" */
  id: string;
  name: string;
  /** Short label used on filter chips */
  short: string;
  issn: string;
  publisher: string;
  group: JournalGroup;
}

export interface Affiliation {
  /** Full affiliation text as printed in the paper (department, institution, city). */
  name: string;
  /** ISO 3166-1 alpha-2 country code */
  country?: string;
  institutionId?: string;
}

export interface Author {
  /** OpenAlex author id, e.g. "A5133978564" */
  id?: string;
  name: string;
  /** Bare ORCID iD, e.g. "0000-0002-1825-0097" */
  orcid?: string;
  affiliations: Affiliation[];
  corresponding?: boolean;
  email?: string;
}

export interface Topic {
  id: string;
  name: string;
}

export interface Paper {
  /** OpenAlex work id, e.g. "W4400000000" */
  id: string;
  /** Bare DOI, e.g. "10.1002/vetr.71375" */
  doi?: string;
  title: string;
  /** ISO date (YYYY-MM-DD) the paper went online */
  date: string;
  journalId?: string;
  journalName: string;
  authors: Author[];
  abstract?: string;
  keywords: string[];
  topics: Topic[];
  /** Landing page on the publisher's site */
  url?: string;
  openAccess?: boolean;
  type?: string;
  /** Set on papers the recommender pulled in from outside the followed journals */
  suggested?: boolean;
}

export type AlertKind = 'keyword' | 'author' | 'journal' | 'topic';

export interface AlertRule {
  id: string;
  kind: AlertKind;
  /** What the user sees, e.g. "canine lymphoma" or "Jane Smith" */
  label: string;
  /** Search term, or the OpenAlex id for author / journal / topic rules */
  value: string;
  enabled: boolean;
  createdAt: string;
}

export interface InboxItem {
  paper: Paper;
  ruleIds: string[];
  receivedAt: string;
  read: boolean;
}

export interface Interest {
  /** "kw:<phrase>" for keywords, "topic:<id>" for OpenAlex topics */
  key: string;
  label: string;
  /** +1 followed, -1 shown less */
  dir: 1 | -1;
  at: string;
}

export interface InterestProfile {
  /** term -> weight learned from favorites and swipes */
  terms: Record<string, number>;
  /** OpenAlex topic id -> weight */
  topics: Record<string, number>;
}
