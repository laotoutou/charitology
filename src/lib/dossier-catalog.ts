// Build only. Reuse each register's verified records, paths and display methods.
// Tax allocations, incoming donations and expense lines stay distinct.
import { dayLabel, einLabel, ewDossierPath, gbp, monthLabel, usDossierPath, usd, wave1 } from './registry-wave1';
import { aud, auDossierPath, cad, caDossierPath, scDossierPath, wave1b } from './registry-wave1b';
import { DOSSIER_KEYS, wave1c, type DossierKey } from './registry-wave1c';
import { W1D_KEYS, wave1d } from './registry-wave1d';
import type { DossierResult } from './dossier-finder';

function pretty(value: string | null, format: (value: string) => string) {
  return value === null ? null : format(value);
}

const spendingLines: Record<DossierKey, string | null> = {
  nz: 'totalExpenditure', ni: 'totalSpending', jp: 'ordinaryExpenses', mx: 'gas_opera_nal',
  se: null, sk: null, pl: null,
};

function buildCatalog() {
  const w = wave1();
  const b = wave1b();
  const c = wave1c();
  const d = wave1d();
  const rows: DossierResult[] = [];
  function add(row: DossierResult, ...names: (string | null | undefined)[]) {
    const aliases = [...new Set(names.filter((name): name is string => !!name && name !== row.name))];
    if (aliases.length) row.aliases = aliases;
    rows.push(row);
  }
  for (const { name, ein, periods: [p] } of w.us) {
    add({
      country: 'United States', name, id: einLabel(ein), idLabel: 'EIN',
      period: 'Tax period ending ' + monthLabel(p.taxPeriod),
      incomingLabel: 'Total revenue', incoming: pretty(p.totalRevenue, usd) ?? 'Not supplied',
      spendingLabel: 'Total functional expenses', spending: pretty(p.functionalExpenses, usd),
      path: usDossierPath(ein) + '#form-990',
    });
  }
  for (const { name, number, editionName, periods: [p] } of w.ew) {
    add({
      country: 'England and Wales', name, id: number, idLabel: 'Charity number',
      period: 'Year ending ' + dayLabel(p.end),
      incomingLabel: 'Gross income', incoming: pretty(p.grossIncome, gbp) ?? 'Not supplied',
      spendingLabel: 'Gross expenditure', spending: pretty(p.grossExpenditure, gbp),
      path: ewDossierPath(number) + '#annual-returns',
    }, editionName);
  }
  for (const { name, number, editionName, knownAs, periods: [p] } of b.sc) {
    add({
      country: 'Scotland', name, id: number, idLabel: 'Charity number',
      period: 'Year ending ' + dayLabel(p.end),
      incomingLabel: 'Gross income', incoming: gbp(p.grossIncome),
      spendingLabel: 'Gross expenditure', spending: gbp(p.grossExpenditure),
      path: scDossierPath(number) + '#annual-returns',
    }, editionName, knownAs);
  }
  for (const { name, abn, editionName, otherNames, periods: [p] } of b.au) {
    add({
      country: 'Australia', name, id: abn, idLabel: 'ABN',
      period: 'Reporting period ending ' + dayLabel(p.end),
      incomingLabel: 'Total revenue', incoming: pretty(p.totalRevenue, aud) ?? 'Not supplied',
      spendingLabel: 'Total expenses', spending: pretty(p.totalExpenses, aud),
      path: auDossierPath(abn) + '#ais',
    }, editionName, otherNames);
  }
  for (const { name, bn, identificationName, accountName, periods: [p] } of b.ca) {
    add({
      country: 'Canada', name, id: bn, idLabel: 'BN',
      period: 'Fiscal period ending ' + dayLabel(p.end),
      incomingLabel: 'Total revenue (4700)', incoming: pretty(p.totalRevenue, cad) ?? 'Not supplied',
      spendingLabel: 'Total expenditures (5100)', spending: pretty(p.totalExpenditures, cad),
      path: caDossierPath(bn) + '#t3010',
    }, identificationName, accountName);
  }
  for (const key of DOSSIER_KEYS) {
    const def = c.D[key];
    const incoming = key === 'mx' ? def.lines.find((line) => line.key === 'dona_efe_nal')! : def.lines[0];
    const spending = def.lines.find((line) => line.key === spendingLines[key]);
    for (const record of c.sorted[key]) {
      const p = c.latest(record);
      add({
        country: def.country, name: record.name, id: key === 'ni' ? record.facts.nic : record.id, idLabel: def.idLabel,
        period: def.periodHeading(p),
        incomingLabel: incoming.label, incoming: c.cell(key, p, incoming.key),
        spendingLabel: spending?.label ?? null,
        spending: spending && p.values[spending.key] != null ? c.cell(key, p, spending.key) : null,
        path: c.dossierPath(key, record) + '#figures',
      }, record.facts.otherName, record.facts.kana);
    }
  }
  for (const key of W1D_KEYS) {
    const def = d.D[key];
    const incoming = def.lines.find((line) => line.key === d.sel[key].threshold.line)!;
    const spending = def.lines.find((line) => line.key === 'expenses');
    for (const record of d.sorted[key]) {
      const p = d.latest(record);
      add({
        country: def.country, name: record.name, id: record.id, idLabel: def.idLabel,
        period: def.periodHeading(p),
        incomingLabel: incoming.label, incoming: d.cell(key, p, incoming.key),
        spendingLabel: spending?.label ?? null,
        // This source uses zero for blanks. Never count an ambiguous zero as reported spending.
        spending: spending && !p.expensesPublishedZero && p.values[spending.key] != null
          ? d.cell(key, p, spending.key) : null,
        path: d.dossierPath(key, record) + '#figures',
      }, record.facts.enName);
    }
  }
  const collator = new Intl.Collator('en', { sensitivity: 'base' });
  rows.sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.path, b.path));
  return rows;
}

let catalog: DossierResult[] | undefined;
export function dossierCatalog() {
  return catalog ??= buildCatalog();
}
