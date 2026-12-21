import test from 'node:test';
import assert from 'node:assert/strict';
import { createDossierController } from './dossierController.js';
import { rentsSection } from './sections/rents.js';
import { buildDossierExport } from './export.js';
import { buildDossierCsv } from './exportCsv.js';
import { comparisonCsv } from './workspace.js';
import { buildComparisonHtml, buildPrintHtml } from './printPage.js';

test('All reports distinguish retained data after a failed refresh from a current result', async () => {
  const site = { address: 'Sample A', lat: 32.8, lon: -96.8, zip: '75201' };
  const now = () => new Date('2026-12-20T00:00:00Z');
  let offline = true;
  const controller = createDossierController({
    sections: [rentsSection],
    now,
    fetchImpl: async () =>
      offline
        ? new Response(null, { status: 503 })
        : Response.json({
            retrievedAt: '2026-12-01T00:00:00Z',
            data: {
              zoriStatus: 'ready',
              zori: {
                zip: site.zip,
                latest: { value: 1800, date: '2026-10-31' },
              },
            },
          }),
  });
  async function refresh() {
    await controller.run(site, { refresh: true });
    return buildDossierExport(controller.getSnapshot(), { now: now() });
  }
  const empty = await refresh();
  assert.equal(empty.sections[0].status, 'unavailable');
  offline = false;
  const fresh = await refresh();
  offline = true;
  const stale = await refresh();
  assert.equal(stale.sections[0].refresh.status, 'failed');
  assert.equal(stale.sections[0].values[0].value, 1800);
  offline = false;
  const recovered = await refresh();
  const renderers = [
    buildDossierCsv,
    buildPrintHtml,
    (d) => comparisonCsv([fresh, d]),
    (d) => buildComparisonHtml([fresh, d]),
  ];
  for (const render of renderers) {
    const report = render(stale);
    assert.match(report, /Refresh failed.*2026-12-20.*2026-12-01/);
    assert.doesNotMatch(render(recovered), /Refresh failed/);
    assert.match(render(empty), /unavailable/i);
  }
});
