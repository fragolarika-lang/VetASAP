import type { Journal, JournalGroup } from '../types';

// Source ids were checked against the OpenAlex API (Nov 2026).
// To add a journal: find it with https://api.openalex.org/sources?search=<name>
// and copy the "S…" id.
export const JOURNALS: Journal[] = [
  // General & clinical
  { id: 'S161638509', name: 'Journal of the American Veterinary Medical Association', short: 'JAVMA', issn: '0003-1488', publisher: 'AVMA', group: 'General & clinical' },
  { id: 'S69093139', name: 'Journal of Veterinary Internal Medicine', short: 'JVIM', issn: '0891-6640', publisher: 'Wiley', group: 'General & clinical' },
  { id: 'S23243006', name: 'Veterinary Record', short: 'Vet Rec', issn: '0042-4900', publisher: 'Wiley', group: 'General & clinical' },
  { id: 'S86367086', name: 'The Veterinary Journal', short: 'Vet J', issn: '1090-0233', publisher: 'Elsevier', group: 'General & clinical' },
  { id: 'S196975874', name: 'American Journal of Veterinary Research', short: 'AJVR', issn: '0002-9645', publisher: 'AVMA', group: 'General & clinical' },
  { id: 'S2594976040', name: 'Frontiers in Veterinary Science', short: 'Front Vet Sci', issn: '2297-1769', publisher: 'Frontiers', group: 'General & clinical' },
  { id: 'S197820984', name: 'BMC Veterinary Research', short: 'BMC Vet Res', issn: '1746-6148', publisher: 'BioMed Central', group: 'General & clinical' },
  { id: 'S159297636', name: 'Veterinary Quarterly', short: 'Vet Q', issn: '0165-2176', publisher: 'Taylor & Francis', group: 'General & clinical' },

  // Small animal
  { id: 'S79984219', name: 'Journal of Small Animal Practice', short: 'JSAP', issn: '0022-4510', publisher: 'Wiley', group: 'Small animal' },
  { id: 'S7204592', name: 'Journal of Feline Medicine and Surgery', short: 'JFMS', issn: '1098-612X', publisher: 'SAGE', group: 'Small animal' },

  // Equine & farm animal
  { id: 'S144352947', name: 'Equine Veterinary Journal', short: 'EVJ', issn: '0425-1644', publisher: 'Wiley', group: 'Equine & farm animal' },
  { id: 'S180849759', name: 'Journal of Equine Veterinary Science', short: 'J Equine Vet Sci', issn: '0737-0806', publisher: 'Elsevier', group: 'Equine & farm animal' },
  { id: 'S28349394', name: 'Journal of Dairy Science', short: 'J Dairy Sci', issn: '0022-0302', publisher: 'Elsevier', group: 'Equine & farm animal' },
  { id: 'S43044067', name: 'Theriogenology', short: 'Theriogenology', issn: '0093-691X', publisher: 'Elsevier', group: 'Equine & farm animal' },

  // Clinical specialties
  { id: 'S191178954', name: 'Veterinary Surgery', short: 'Vet Surg', issn: '0161-3499', publisher: 'Wiley', group: 'Clinical specialties' },
  { id: 'S51546934', name: 'Veterinary and Comparative Orthopaedics and Traumatology', short: 'VCOT', issn: '0932-0814', publisher: 'Thieme', group: 'Clinical specialties' },
  { id: 'S203482206', name: 'Veterinary Radiology & Ultrasound', short: 'VRU', issn: '1058-8183', publisher: 'Wiley', group: 'Clinical specialties' },
  { id: 'S148373282', name: 'Veterinary Anaesthesia and Analgesia', short: 'VAA', issn: '1467-2987', publisher: 'Elsevier', group: 'Clinical specialties' },
  { id: 'S190491254', name: 'Journal of Veterinary Emergency and Critical Care', short: 'JVECC', issn: '1476-4431', publisher: 'Wiley', group: 'Clinical specialties' },
  { id: 'S176126597', name: 'Journal of Veterinary Cardiology', short: 'J Vet Cardiol', issn: '1760-2734', publisher: 'Elsevier', group: 'Clinical specialties' },
  { id: 'S200673814', name: 'Veterinary and Comparative Oncology', short: 'VCO', issn: '1476-5810', publisher: 'Wiley', group: 'Clinical specialties' },
  { id: 'S79187626', name: 'Veterinary Dermatology', short: 'Vet Derm', issn: '0959-4493', publisher: 'Wiley', group: 'Clinical specialties' },
  { id: 'S42581992', name: 'Veterinary Ophthalmology', short: 'Vet Ophthalmol', issn: '1463-5216', publisher: 'Wiley', group: 'Clinical specialties' },
  { id: 'S23625584', name: 'Journal of Veterinary Pharmacology and Therapeutics', short: 'JVPT', issn: '0140-7783', publisher: 'Wiley', group: 'Clinical specialties' },

  // Pathology & diagnostics
  { id: 'S195318895', name: 'Veterinary Pathology', short: 'Vet Pathol', issn: '0300-9858', publisher: 'SAGE', group: 'Pathology & diagnostics' },
  { id: 'S113475689', name: 'Veterinary Clinical Pathology', short: 'Vet Clin Pathol', issn: '0275-6382', publisher: 'Wiley', group: 'Pathology & diagnostics' },
  { id: 'S206734468', name: 'Journal of Veterinary Diagnostic Investigation', short: 'JVDI', issn: '1040-6387', publisher: 'SAGE', group: 'Pathology & diagnostics' },

  // Infection, immunity & parasites
  { id: 'S91748803', name: 'Veterinary Microbiology', short: 'Vet Microbiol', issn: '0378-1135', publisher: 'Elsevier', group: 'Infection, immunity & parasites' },
  { id: 'S11852655', name: 'Veterinary Parasitology', short: 'Vet Parasitol', issn: '0304-4017', publisher: 'Elsevier', group: 'Infection, immunity & parasites' },
  { id: 'S134003780', name: 'Veterinary Research', short: 'Vet Res', issn: '0928-4249', publisher: 'BioMed Central', group: 'Infection, immunity & parasites' },
  { id: 'S194416120', name: 'Veterinary Immunology and Immunopathology', short: 'Vet Immunol', issn: '0165-2427', publisher: 'Elsevier', group: 'Infection, immunity & parasites' },
  { id: 'S91749377', name: 'Transboundary and Emerging Diseases', short: 'TBED', issn: '1865-1674', publisher: 'Wiley', group: 'Infection, immunity & parasites' },

  // Population health & production
  { id: 'S178566096', name: 'Preventive Veterinary Medicine', short: 'Prev Vet Med', issn: '0167-5877', publisher: 'Elsevier', group: 'Population health & production' },
];

export const JOURNAL_GROUPS: JournalGroup[] = [
  'General & clinical',
  'Small animal',
  'Equine & farm animal',
  'Clinical specialties',
  'Pathology & diagnostics',
  'Infection, immunity & parasites',
  'Population health & production',
];

/** Each group gets a colour and a mascot emoji, used on cards and chips. */
export const GROUP_STYLE: Record<JournalGroup, { color: string; soft: string; emoji: string }> = {
  'General & clinical': { color: '#0a8f7e', soft: '#dcf5f0', emoji: '🩺' },
  'Small animal': { color: '#e8590c', soft: '#ffe8d9', emoji: '🐶' },
  'Equine & farm animal': { color: '#8f5d16', soft: '#f7ead3', emoji: '🐴' },
  'Clinical specialties': { color: '#6741d9', soft: '#ebe4ff', emoji: '🔬' },
  'Pathology & diagnostics': { color: '#c2255c', soft: '#ffe3ec', emoji: '🧫' },
  'Infection, immunity & parasites': { color: '#2f9e44', soft: '#e1f6e4', emoji: '🦠' },
  'Population health & production': { color: '#1971c2', soft: '#dfeefe', emoji: '🐄' },
};

const FALLBACK_STYLE = { color: '#495057', soft: '#eef0f2', emoji: '📄' };

export function journalStyle(id?: string) {
  const j = id ? byId.get(id) : undefined;
  return j ? GROUP_STYLE[j.group] : FALLBACK_STYLE;
}

/** Top-tier clinical journals followed on first launch. */
export const DEFAULT_FOLLOWED = [
  'S161638509', // JAVMA
  'S69093139', // JVIM
  'S23243006', // Vet Rec
  'S86367086', // Vet J
  'S191178954', // Vet Surg
  'S144352947', // EVJ
  'S79984219', // JSAP
  'S7204592', // JFMS
  'S203482206', // VRU
  'S195318895', // Vet Pathol
  'S196975874', // AJVR
];

const byId = new Map(JOURNALS.map((j) => [j.id, j]));
export const journalById = (id?: string) => (id ? byId.get(id) : undefined);
export const ALL_JOURNAL_IDS = JOURNALS.map((j) => j.id);
