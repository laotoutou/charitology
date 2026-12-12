// A stable, mutually exclusive scope for every indexed page. Specific
// subcollections win before their broader section.
export const scopes = [
  ['dossiers', 'Charity dossiers', ['/record/charity-dossiers/']],
  ['money', 'Registers and funding', ['/record/charity-financials/', '/record/charity-index/', '/record/funding-flows/']],
  ['record', 'Research and references', ['/record/', '/observations/', '/research-ledger/']],
  ['system', 'Diagnosis and method', ['/diagnosis/', '/method/', '/manifesto/']],
  ['problems', 'Open problems and forecasts', ['/open-problems/', '/forecasts/']],
  ['tools', 'Tools', ['/tools/']],
  ['programs', 'Programs', ['/programs/']],
  ['charities', 'For charities', ['/for-charities/', '/disasters/']],
  ['learning', 'Teaching and clubs', ['/learn/']],
  ['field', 'Other pages', ['/']],
] as const;

export function scopeForPath(path: string) {
  return scopes.find(([, , paths]) => paths.some(prefix => path.startsWith(prefix)))?.[0] ?? 'field';
}
