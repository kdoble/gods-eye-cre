import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION } from './appVersion.js';
import { buildExportRows } from './exportCsv.js';
import { comparisonCsv } from './workspace.js';
import { loadRentsSection } from './sections/rents.js';
import pkg from '../../package.json' with { type: 'json' };

test('CSV version agrees with package and release tag when supplied', () => {
  const version = buildExportRows({}, { appVersion: APP_VERSION })[5][1];
  assert.equal(version, pkg.version);
  const tag =
    process.env.RELEASE_TAG ||
    (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME);
  if (tag) assert.equal('v' + version, tag);
});

test('Both CSVs identify each rent provider, observation period and geography', async () => {
  const site = { address: 'Sample', lat: 32.8, lon: -96.8, zip: '75201' };
  const zori = {
    zip: site.zip,
    latest: { value: 1800, date: '2026-10-31' },
    change12mPct: 2,
    value12MonthsAgo: 1765,
  };
  const hud = {
    status: 'ready',
    year: 2026,
    smallArea: true,
    zip: site.zip,
    rents: { twoBr: 1700 },
  };
  for (const [zillow, fmr] of [
    [zori, hud],
    [null, { ...hud, smallArea: false, areaName: 'Metro A' }],
    [zori, null],
  ]) {
    const section = await loadRentsSection(site, {
      fetchImpl: async () =>
        Response.json({
          data: {
            zip: site.zip,
            zoriStatus: zillow ? 'ready' : 'unavailable',
            zori: zillow,
            fmr,
          },
        }),
    });
    const doc = { site, sections: [section] };
    const rows = buildExportRows(doc).slice(9);
    const lines = comparisonCsv([doc]).split('\r\n').slice(1);
    // Original snapshots stored ZIP and area in display text, and only
    // the level (not either change) carried the Zillow observation date.
    const legacy = structuredClone(doc);
    legacy.sections[0].values = section.values.map(
      ({ source, sourceUrls, geography, observationDate, ...value }) =>
        value.label.startsWith('Zillow rent index')
          ? { ...value, observationDate }
          : value,
    );
    const before = structuredClone(legacy);
    assert.deepEqual(buildExportRows(legacy).slice(9), rows);
    assert.deepEqual(comparisonCsv([legacy]).split('\r\n').slice(1), lines);
    assert.deepEqual(legacy, before);
    assert.equal(rows.length, (zillow ? 2 : 0) + (fmr ? 1 : 0));
    assert.equal(lines.length, rows.length);
    for (const [i, row] of rows.entries()) {
      const isHud = row[1].startsWith('HUD');
      const geo = isHud && !fmr.smallArea ? 'FMR area Metro A' : 'ZIP 75201';
      const period = isHud ? 'FY2026' : '2026-10-31';
      const provider = isHud ? 'HUD' : 'Zillow';
      const url = isHud
        ? 'https://www.huduser.gov/portal/datasets/fmr.html'
        : 'https://www.zillow.com/research/data/';
      assert.equal(row[4], geo);
      assert.equal(row[5], period);
      assert.ok(row[6].startsWith(provider));
      assert.equal(row[7], url);
      for (const field of [geo, period, row[6], url])
        assert.ok(lines[i].includes('"' + field + '"'), field);
    }
  }
});

test('Legacy metadata recognition is limited to exact rent labels and preserves overrides', () => {
  const row = {
    label: 'HUD Fair Market Rent (FMR), 2BR',
    value: 1500,
    note: 'Small Area FMR, ZIP 75201, FY2026;',
  };
  const custom = {
    source: 'Custom',
    sourceUrls: ['https://example.org/'],
    geography: 'metro',
  };
  for (const [id, item] of [
    ['other', row],
    ['rents', { ...row, label: row.label + ' custom' }],
    ['rents', { ...row, ...custom }],
  ]) {
    const doc = { site: {}, sections: [{ id, values: [item] }] };
    assert.doesNotMatch(comparisonCsv([doc]), /huduser\.gov/);
    assert.doesNotMatch(buildExportRows(doc)[9][7], /huduser\.gov/);
  }
});
