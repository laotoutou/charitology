import { $, h } from './dom';
import { filterDossiers, prepareDossiers, type DossierIndex, type DossierResult } from '../dossier-finder';

const PAGE_SIZE = 10;
const count = (n: number) => n.toLocaleString('en-US');

export function mountDossierFinder(root: HTMLElement) {
  const form = $<HTMLFormElement>('form', root);
  const input = $<HTMLInputElement>('#df-name', root);
  const country = $<HTMLSelectElement>('#df-country', root);
  const spending = $<HTMLInputElement>('#df-spending', root);
  const submit = $<HTMLButtonElement>('button[type=submit]', root);
  const status = $('.finder-status', root);
  const results = $('.finder-list', root);
  const pager = $('nav', root);
  const pageText = $('[data-page]', root);
  const previous = $<HTMLButtonElement>('[data-previous]', root);
  const next = $<HTMLButtonElement>('[data-next]', root);
  let index: DossierIndex | undefined;
  let pending: Promise<DossierIndex> | undefined;
  let page = 0;
  let active = false;
  let revision = 0;
  const hasFilter = () => !!(input.value.trim() || country.value || spending.checked);
  const finderPath = '/record/charity-dossiers/';

  async function load() {
    const response = await fetch(root.dataset.source!);
    if (!response.ok) throw new Error('Missing dossier file');
    const rows: DossierResult[] = await response.json();
    if (!Array.isArray(rows) || rows.length !== Number(root.dataset.count) ||
      rows.some((row) => !row.path.startsWith(finderPath) || !/^[a-z0-9/-]+#[a-z0-9-]+$/.test(row.path))) {
      throw new Error('Unexpected dossier file');
    }
    return prepareDossiers(rows);
  }

  function result(row: DossierResult) {
    const path = root.dataset.base + row.path.slice(finderPath.length);
    const dossier = path.split('#')[0];
    const link = (href: string, label: string) => h('a', { href },
      label, h('span', { class: 'visually-hidden' }, ' for ' + row.name));
    return h('li', {},
      h('h3', {}, h('a', { href: dossier, dir: 'auto' }, row.name)),
      h('p', {}, row.country + ' · ' + row.idLabel + ' ', h('bdi', {}, row.id)),
      row.aliases?.length && input.value.trim() ? h('p', {}, 'Also listed as ', h('bdi', {}, row.aliases.join(' · '))) : null,
      h('p', {}, row.period),
      h('dl', {},
        h('div', {}, h('dt', {}, row.incomingLabel), h('dd', {}, row.incoming)),
        h('div', {}, h('dt', {}, row.spendingLabel ?? 'Spending'),
          h('dd', {}, row.spending ?? (row.spendingLabel ? 'Not supplied' : 'Outside this selection')))),
      h('div', { class: 'finder-links' }, link(path, 'See published figures'), link(dossier + '#limits', 'Sources and limits')));
  }

  async function search(showAll = false, requestedPage = 0, focus = false) {
    const current = ++revision;
    active = showAll || hasFilter();
    submit.textContent = hasFilter() ? 'Search' : 'Browse all dossiers';
    pager.hidden = true;
    results.replaceChildren();
    if (!active) {
      status.textContent = '';
      return;
    }
    if (!index) {
      status.textContent = 'Loading the dossier index…';
      try {
        pending ??= load().finally(() => { pending = undefined; });
        index = await pending;
      } catch {
        if (current !== revision) return;
        status.textContent = 'The dossier index could not load. Try again or choose a register below.';
        submit.textContent = 'Try again';
        return;
      }
      if (current !== revision) return;
    }
    const rows = filterDossiers(index, input.value, country.value, spending.checked);
    const total = rows.length;
    const pages = Math.ceil(total / PAGE_SIZE);
    page = Math.max(0, Math.min(requestedPage, pages - 1));
    const start = page * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, total);
    status.textContent = total
      ? (total === 1 ? '1 matching dossier' : count(start + 1) + '–' + count(end) + ' of ' + count(total) + ' dossiers, alphabetically')
      : 'No matching dossier. Try fewer words, clear a filter or search the wider registers below.';
    results.replaceChildren(...rows.slice(start, end).map(result));
    pager.hidden = pages < 2;
    previous.disabled = page === 0;
    next.disabled = page >= pages - 1;
    pageText.textContent = 'Page ' + count(page + 1) + ' of ' + count(pages);
    if (focus) status.focus();
  }

  input.addEventListener('input', () => { void search(); });
  country.addEventListener('change', () => { void search(true); });
  spending.addEventListener('change', () => { void search(true); });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void search(true, 0, true);
  });
  form.addEventListener('reset', (event) => {
    event.preventDefault();
    input.value = '';
    country.value = '';
    spending.checked = false;
    void search();
    input.focus();
  });
  previous.addEventListener('click', () => { void search(true, page - 1, true); });
  next.addEventListener('click', () => { void search(true, page + 1, true); });
  // Keep search terms out of HTTP requests. Preserve the previous screen when
  // the reader returns from a record, without adding an entry for each key.
  window.addEventListener('pagehide', () => {
    const dossier = { text: input.value, country: country.value, spending: spending.checked, page, active };
    history.replaceState({ ...history.state, dossier }, '');
  });
  form.hidden = false;
  const saved = history.state?.dossier;
  const incoming = new URLSearchParams(location.hash.slice(1)).get('q')?.trim().slice(0, 160);
  if (saved?.active) {
    input.value = saved.text;
    country.value = saved.country;
    spending.checked = saved.spending;
    void search(true, saved.page);
  } else if (incoming && !saved) {
    input.value = incoming;
    $('#find-dossier', root).focus();
    void search();
  }
}
