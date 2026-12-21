import test from 'node:test';
import assert from 'node:assert/strict';
import { buildComparisonHtml } from './printPage.js';
import { buildRoleInsights } from './roleInsights.js';
import { zoriRows, fmrRows } from './sections/rents.js';

function candidate(i, { missing = false, area = false } = {}) {
  const zip = String(75201 + i);
  const tract = String(48113000001 + i);
  const date = i === 1 ? '2026-09-30' : '2026-10-31';
  const rents = missing
    ? []
    : zoriRows({ zip, latest: { value: 1700 + i, date } });
  const hud = fmrRows({
    smallArea: !area,
    zip,
    areaName: 'Example area',
    year: 2026,
    rents: { twoBr: 1200 },
    liveVerified: true,
  });
  const section = (id, values) => ({ id, label: id, status: 'ready', values });
  return {
    site: { address: 'Site ' + i, zip },
    generatedAt: '2026-12-01T00:00:00Z',
    sections: [
      section('demographics', [
        ...Array.from({ length: 12 }, (_, n) => ({
          label: 'Population group ' + n,
          value: n + 1,
        })),
        {
          label: `Median gross rent (tract ${tract})`,
          value: 1100,
          unit: 'USD/month',
        },
      ]),
      section('rents', [...rents, ...hud]),
      section('jobs', [{ label: 'Jobs within 1 mi', value: 450 }]),
    ],
  };
}
const rows = (html) => html.match(/<tr><th scope="row">.*?<\/tr>/g);

test('Full demographics still leave room for rents and jobs in seven investor rows', () => {
  const sections = candidate(0).sections.map((result) => ({
    id: result.id,
    result,
    status: result.status,
  }));
  const market = buildRoleInsights({ sections }).groups.find(
    (g) => g.id === 'market',
  );
  assert.ok(market.items.length <= 7);
  for (const name of ['ZORI', 'Jobs within', 'Median gross rent', 'HUD'])
    assert.ok(
      market.items.some((x) => x.label.includes(name)),
      name,
    );
});

test('Two and five sites align the index by ZIP scope and keep dates inside cells', () => {
  for (const size of [2, 5]) {
    const table = rows(
      buildComparisonHtml(Array.from({ length: size }, (_, i) => candidate(i))),
    );
    const indices = table.filter((r) => r.includes('ZORI'));
    assert.equal(indices.length, size === 2 ? 1 : 2);
    for (const row of indices) {
      assert.doesNotMatch(row, /No result saved|HUD|Median gross rent/);
      assert.match(row, /<td>[^<]*ZIP 75201, Oct 2026/);
    }
    assert.match(indices[0], /<td>[^<]*ZIP 75202, Sep 2026/);
    if (size === 5) assert.match(indices[1], /<td>[^<]*ZIP 75205/);
    assert.equal(
      table.filter((r) => r.includes('Median gross rent')).length,
      indices.length,
    );
    assert.equal(
      table.filter((r) => r.includes('HUD Fair Market Rent')).length,
      indices.length,
    );
  }
});

test('Missing index leaves a gap and area FMR stays separate from ZIP FMR', () => {
  const table = rows(
    buildComparisonHtml([
      candidate(0),
      candidate(1, { missing: true, area: true }),
    ]),
  );
  assert.match(
    table.find((r) => r.includes('ZORI')),
    /<td>No result saved<\/td>/,
  );
  assert.equal(
    table.filter((r) => r.includes('HUD Fair Market Rent')).length,
    2,
  );
});
