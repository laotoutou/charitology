export interface DossierResult {
  country: string;
  name: string;
  id: string;
  idLabel: string;
  period: string;
  incomingLabel: string;
  incoming: string;
  spendingLabel: string | null;
  spending: string | null;
  /** Public dossier path including the anchor to its exact figures. */
  path: string;
  aliases?: string[];
}

// Fold common Latin spellings without discarding voicing marks from Japanese names.
function normalize(input: string) {
  return input.toLowerCase().normalize('NFKD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
    .replaceAll('ł', 'l').replaceAll('ø', 'o').replaceAll('ß', 'ss').replaceAll('æ', 'ae')
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
}

export function prepareDossiers(rows: DossierResult[]) {
  return rows.map((row) => ({
    row,
    name: normalize([row.name, ...(row.aliases ?? [])].join(' ')),
    id: normalize(row.id).replaceAll(' ', ''),
    labelledId: normalize(row.idLabel + row.id).replaceAll(' ', ''),
  }));
}

export type DossierIndex = ReturnType<typeof prepareDossiers>;

export function filterDossiers(rows: DossierIndex, query: string, country: string, requireSpending: boolean) {
  const terms = normalize(query);
  if (query.trim() && !terms) return [];
  const compact = terms.replaceAll(' ', '');
  const words = terms.split(' ');
  // Keep the publisher names in alphabetical order. An ID may refer to
  // different entities in different registers, so never merge name or ID hits.
  return rows.filter(({ row, name, id, labelledId }) => {
    if (country && row.country !== country) return false;
    if (requireSpending && row.spending === null) return false;
    return !terms || id.includes(compact) || labelledId === compact || words.every((word) => name.includes(word));
  }).map(({ row }) => row);
}
