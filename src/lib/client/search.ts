// Full-text search over the built site with Pagefind. The index is generated
// at build time (npm run build), so search works on the deployed site and in
// `npm run preview`, but not in `npm run dev`.

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export interface Hit {
  url: string;
  title: string;
  excerpt: string;
  section: string;
  sectionHref: string;
  code?: string;
  symbol?: string;
  tone?: string;
}

let loaded: Promise<any | null> | undefined;

function load(): Promise<any | null> {
  loaded ??= (async () => {
    try {
      const pf = await import(/* @vite-ignore */ `${BASE}/pagefind/pagefind.js`);
      await pf.options({ baseUrl: `${BASE}/`, excerptLength: 36 });
      return pf;
    } catch {
      return null;
    }
  })();
  return loaded;
}

const SECTIONS: [string, string, string?][] = [
  ['/diagnosis/', 'Diagnosis'],
  ['/open-problems/', 'Open Problems'],
  ['/programs/', 'Programs'],
  ['/tools/', 'Tools'],
  ['/forecasts/', 'Forecasts'],
  ['/record/charity-dossiers/', 'Charity dossiers'],
  ['/record/funding-flows/', 'Funding flows'],
  ['/record/charity-index/', 'Global Charity Index'],
  ['/record/charity-financials/', 'Charity financial filings'],
  ['/record/countries/', 'Country profiles', '/record/country-profiles/'],
  ['/record/country-profiles/', 'Country profiles'],
  ['/record/interventions/', 'Intervention Database'],
  ['/record/case-studies/', 'Case Studies'],
  ['/record/encyclopedia/', 'Encyclopedia'],
  ['/record/principles/', 'Principles'],
  ['/record/myths/', 'Myths'],
  ['/record/disagreements/', 'Disagreements'],
  ['/record/traditions/', 'Traditions'],
  ['/record/', 'Record'],
  ['/for-charities/fundraising/', 'Fundraising'],
  ['/for-charities/networks/', 'Charity networks'],
  ['/for-charities/', 'For charities'],
  ['/learn/', 'Teach and learn'],
  ['/observations/', 'Sourced observations'],
  ['/disasters/', 'Disaster Desk'],
  ['/research-ledger/', 'Research Ledger'],
  ['/method/', 'Method'],
  ['/manifesto/', 'Manifesto'],
];

function resultIdentity(url: string) {
  const path = url.startsWith(BASE) ? url.slice(BASE.length) : url;
  const [prefix, section, href = prefix] = SECTIONS.find(([prefix]) => path.startsWith(prefix))
    ?? ['/', 'Charitology'];
  return { section, sectionHref: BASE + href };
}

interface Result {
  data(): Promise<{ url: string; meta?: Record<string, string>; excerpt?: string }>;
}

export async function searchPage(query: string, scope = '', page = 1, size = 12) {
  const pf = await load();
  if (!pf) {
    loaded = undefined;
    return null;
  }
  const res = await pf.search(query || null, scope ? { filters: { section: scope } } : {});
  const results: Result[] = res.results;
  const pages = Math.max(1, Math.ceil(results.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  const data = await Promise.all(results.slice(start, start + size).map(r => r.data()));
  const hits: Hit[] = data.map(d => ({
    url: d.url, title: d.meta?.title || d.url, excerpt: d.excerpt ?? '',
    code: d.meta?.record_code, symbol: d.meta?.record_symbol, tone: d.meta?.record_tone,
    ...resultIdentity(d.url),
  }));
  return { hits, page: current, pages, start, total: results.length };
}

/** Retain the compact result format used by Ask the Record. */
export async function searchSite(query: string, limit = 12): Promise<Hit[] | null> {
  return (await searchPage(query, '', 1, limit))?.hits ?? null;
}
