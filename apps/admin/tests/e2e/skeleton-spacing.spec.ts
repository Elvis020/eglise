import { expect, test } from '@playwright/test';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer } from 'vite';

let fixture: string;

// The prototype directory resolves synchronously, so render the real pending sections directly.
test.beforeAll(async () => {
  const server = await createServer({
    configFile: false,
    cacheDir: 'node_modules/.vite/skeleton-spacing',
    plugins: [svelte({ emitCss: false })],
    server: { middlewareMode: true, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true }
  });

  try {
    const [{ default: PageSkeleton }, { render }, { default: appCss }] = await Promise.all([
      server.ssrLoadModule('/src/lib/components/PageSkeleton.svelte'),
      server.ssrLoadModule('svelte/server'),
      server.ssrLoadModule('/src/app.css?inline')
    ]);
    const welfare = render(PageSkeleton, {
      props: { routeId: '/welfare/new', section: 'welfare-form' }
    });
    const feedback = render(PageSkeleton, {
      props: { routeId: '/feedback', section: 'feedback-thread' }
    });

    fixture = `<!doctype html><html><head><style>${appCss}</style>${welfare.head}</head><body>
      <form class="panel workflow-form">${welfare.body}</form>
      <div style="max-width: 640px">${feedback.body}</div>
    </body></html>`;
  } finally {
    await server.close();
  }
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`desktop welfare and feedback placeholders stay separated with ${reducedMotion} motion`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 1024, height: 620 });
    await page.emulateMedia({ reducedMotion });
    await page.setContent(fixture);

    const outgoing = page.locator('.thread-skeleton .outgoing');

    for (const group of [page.locator('.welfare-picker-bones'), outgoing]) {
      const lines = await group.locator(':scope > .bone').evaluateAll((bones) =>
        bones.map((bone) => {
          const { top, bottom, width, height } = bone.getBoundingClientRect();

          return { top, bottom, width, height };
        })
      );

      expect(lines).toHaveLength(3);
      for (const [index, line] of lines.entries()) {
        expect(line.width).toBeGreaterThan(0);
        expect(line.height).toBeGreaterThan(0);
        if (index > 0) expect(line.top - lines[index - 1].bottom).toBeGreaterThanOrEqual(8);
      }
    }

    if (reducedMotion === 'reduce') {
      const surface = await outgoing.evaluate(
        (element) => getComputedStyle(element).backgroundColor
      );

      await expect(outgoing.locator('.bone').first()).not.toHaveCSS('background-color', surface);
      await expect(outgoing.locator('.bone').first()).not.toHaveCSS(
        'background-color',
        'rgba(0, 0, 0, 0)'
      );
    }
  });
}
