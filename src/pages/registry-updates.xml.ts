import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLOBAL_CHARITY_INDEX_PANELS, US_IRS_REGISTRY_SUMMARY } from '../lib/global-index-catalog';
import { absolute } from '../lib/site';

const escapeXml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Fingerprint source editions instead of build times. Rebuilding the site,
// editing a label or deploying a new feature must not repeat alerts.
export const GET: APIRoute = ({ site }) => {
  const items = GLOBAL_CHARITY_INDEX_PANELS.map(panel => {
    const hash = createHash('sha256');
    const paths = panel.manifest ? [join('public', panel.manifest)] : [];
    if (panel.id === 'kenya') paths.push('src/data/kenya-pbo-directory-coverage.json');
    if (panel.id === 'united-states') paths.push(join('public', US_IRS_REGISTRY_SUMMARY.manifest));
    if (!paths.length) throw new Error('No registry edition source for ' + panel.id);
    for (const path of paths) hash.update(readFileSync(path)).update('\0');
    const date = panel.date ?? '';
    const title = panel.name + (date ? ' · ' + date : '');
    const link = absolute('/record/charity-index/coverage/#' + panel.id, site);
    return { date, xml: `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="false">charitology:registry:${panel.id}:${hash.digest('hex')}</guid>
      <category>${escapeXml(panel.name)}</category>
      <description>${escapeXml([panel.source, panel.coverage, panel.boundary].filter(Boolean).join(' '))}</description>
    </item>` };
  }).sort((a, b) => b.date.localeCompare(a.date));
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Charitology registry editions</title>
    <link>${escapeXml(absolute('/record/charity-index/coverage/', site))}</link>
    <description>Latest registry edition tracked for each jurisdiction. Dates describe source coverage or capture. A new item appears when the underlying edition manifest changes.</description>
    <language>en-us</language>
${items.map(item => item.xml).join('\n')}
  </channel>
</rss>
`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
