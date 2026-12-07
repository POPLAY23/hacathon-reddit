import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

// Compile real src/game/parallax.ts to a temp ESM file so we test the exact production code!
const outFile = path.join(os.tmpdir(), `dbb-parallax-test-${Date.now()}.mjs`);
await build({
  entryPoints: [path.resolve('src/game/parallax.ts')],
  bundle: true,
  format: 'esm',
  outfile: outFile,
  platform: 'neutral',
});

const { ParallaxLayer, posMod, PARALLAX_PROFILES } = await import(pathToFileURL(outFile).href);
fs.unlinkSync(outFile);

const TEST_SCROLLS = [0, 0.08, 0.27, 0.6, 1, 1.45];

// -----------------------------------------------------------------------------
// 1. 100 px camera move -> screen slide = scroll * 100 px (within 0.001 px)
// -----------------------------------------------------------------------------
for (const scroll of TEST_SCROLLS) {
  const layer = new ParallaxLayer({ id: `s_${scroll}`, scroll, chunkWidth: 64, ahead: 2, stripWidth: 256 });
  layer.update({ centerX: 160, viewWidth: 320, zoom: 1 });
  const beforeScreenX = layer.localToScreenX(128);

  layer.update({ centerX: 260, viewWidth: 320, zoom: 1 });
  const afterScreenX = layer.localToScreenX(128);

  const slidLeft = beforeScreenX - afterScreenX;
  const expected = scroll * 100;
  assert.ok(
    Math.abs(slidLeft - expected) < 0.001,
    `Scroll ${scroll}: expected slide ${expected}, got ${slidLeft}`
  );
}
console.log('PASS [1/6]: 100 px camera move slides layers by 0, 8, 27, 60, 100, 145 px (within 0.001 px)');

// -----------------------------------------------------------------------------
// 2. Repeat-strip formula vs chunk-recycled placement match within 0.01 px (mod stripWidth)
// -----------------------------------------------------------------------------
for (const scroll of TEST_SCROLLS) {
  const stripWidth = 256;
  const layer = new ParallaxLayer({ id: `rep_${scroll}`, scroll, chunkWidth: 64, ahead: 2, stripWidth });
  const cam = { centerX: 913.5, viewWidth: 320, zoom: 1 };
  layer.update(cam);
  const camLeft = cam.centerX - cam.viewWidth / 2;

  // Repeat version places strip pixel 0 at layer.x - camLeft = -camLeft * scroll (mod stripWidth)
  const repeatOriginScreenX = posMod(-camLeft * scroll, stripWidth);

  for (const ch of layer.getOrderedChunks()) {
    const chunkScreenX = layer.localToScreenX(ch.localX);
    const repeatScreenX = posMod(repeatOriginScreenX + ch.u, stripWidth);
    const chunkModX = posMod(chunkScreenX, stripWidth);
    const diff = Math.min(
      Math.abs(chunkModX - repeatScreenX),
      stripWidth - Math.abs(chunkModX - repeatScreenX)
    );
    assert.ok(
      diff < 0.01,
      `Scroll ${scroll} chunk ${ch.index}: repeat vs chunk mismatch (${diff}px)`
    );
  }
}
console.log('PASS [2/6]: Repeat-strip and chunk-recycled placement match within 0.01 px (mod stripWidth)');

// -----------------------------------------------------------------------------
// 3 & 5. Sweep centerX 0 -> 3,997 -> 0 in 7 px steps (1,144 steps)
//        64 px chunks, 320 px view, ahead = 2:
//        - Always exact 10 chunks, zero gaps, >= 128 px spare on both sides
//        - Every chunk spawned on way out is freed on way back
//        - After initial fill, scroll 0, 1, 1.45 spawn exact 0, 124, 180 chunks!
// -----------------------------------------------------------------------------
const sweepLayers = TEST_SCROLLS.map(
  (scroll) => new ParallaxLayer({ id: `sweep_${scroll}`, scroll, chunkWidth: 64, ahead: 2, stripWidth: 256 })
);

const positions = [];
for (let cx = 0; cx <= 3997; cx += 7) positions.push(cx);
for (let cx = 3997; cx >= 0; cx -= 7) positions.push(cx);
assert.equal(positions.length, 1144, `Expected 1,144 sweep steps, got ${positions.length}`);

for (const layer of sweepLayers) {
  let initialKeys = null;
  for (const cx of positions) {
    layer.update({ centerX: cx, viewWidth: 320, zoom: 1 });
    const ordered = layer.getOrderedChunks();

    if (initialKeys === null) {
      initialKeys = ordered.map((c) => c.index).join(',');
    }

    // Exact 10 chunks every step
    assert.equal(
      ordered.length,
      10,
      `Scroll ${layer.scroll} at cx=${cx}: expected 10 chunks, got ${ordered.length}`
    );

    // Zero gaps between consecutive chunks
    for (let i = 1; i < ordered.length; i++) {
      assert.equal(
        ordered[i].index,
        ordered[i - 1].index + 1,
        `Scroll ${layer.scroll} at cx=${cx}: gap between chunks`
      );
      assert.equal(ordered[i].localX, ordered[i - 1].localX + 64);
    }

    // At least 2 chunks (128 px) past both edges of the view
    const leftEdge = ordered[0].localX;
    const rightEdge = ordered[ordered.length - 1].localX + 64;
    assert.ok(
      leftEdge <= layer.layerLeft - 128 + 1e-6,
      `Scroll ${layer.scroll} at cx=${cx}: left spare < 128px (${layer.layerLeft - leftEdge})`
    );
    assert.ok(
      rightEdge >= layer.layerRight + 128 - 1e-6,
      `Scroll ${layer.scroll} at cx=${cx}: right spare < 128px (${rightEdge - layer.layerRight})`
    );
  }

  // Returned to start: exact same 10 chunks, every chunk spawned after init was freed!
  const finalKeys = layer.getOrderedChunks().map((c) => c.index).join(',');
  assert.equal(finalKeys, initialKeys, `Scroll ${layer.scroll}: final chunk set differs from initial`);
  assert.equal(
    layer.stats.spawnedAfterInit,
    layer.stats.freedAfterInit,
    `Scroll ${layer.scroll}: spawnedAfterInit (${layer.stats.spawnedAfterInit}) !== freedAfterInit (${layer.stats.freedAfterInit})`
  );
}

const byScroll = new Map(sweepLayers.map((l) => [l.scroll, l.stats.spawnedAfterInit]));
assert.equal(byScroll.get(0), 0, `Expected 0 spawns for scroll 0, got ${byScroll.get(0)}`);
assert.equal(byScroll.get(1), 124, `Expected 124 spawns for scroll 1, got ${byScroll.get(1)}`);
assert.equal(byScroll.get(1.45), 180, `Expected 180 spawns for scroll 1.45, got ${byScroll.get(1.45)}`);
console.log('PASS [3/6]: 1,144-step sweep (0->3997->0) holds exact 10 chunks, zero gaps, >=128px spare both sides');
console.log('PASS [4/6]: Chunk recycling counts after initial fill match exact 0, 124, and 180 (all freed on return)');

// -----------------------------------------------------------------------------
// 4. Zoom 1.75x: growth = 1.00, 1.06, 1.20, 1.45, 1.75, 2.09x; center pixel pinned; view covered
// -----------------------------------------------------------------------------
const expectedGrowAt175 = [1.0, 1.06, 1.2025, 1.45, 1.75, 2.0875];
for (let i = 0; i < TEST_SCROLLS.length; i++) {
  const scroll = TEST_SCROLLS[i];
  const layer = new ParallaxLayer({ id: `z_${scroll}`, scroll, chunkWidth: 64, ahead: 2, stripWidth: 256 });
  layer.update({ centerX: 500, viewWidth: 320, zoom: 1 });
  const centerPixelAt1x = (500 - 160) * scroll + 160;
  assert.ok(Math.abs(layer.localToScreenX(centerPixelAt1x) - 160) < 0.001);

  layer.update({ centerX: 500, viewWidth: 320, zoom: 1.75 });
  assert.ok(
    Math.abs(layer.screenGrow - expectedGrowAt175[i]) < 0.005,
    `Zoom 1.75x scroll ${scroll}: expected grow ${expectedGrowAt175[i]}, got ${layer.screenGrow}`
  );
  // Layer pixel under screen center stays pinned at x = 160
  assert.ok(
    Math.abs(layer.localToScreenX(centerPixelAt1x) - 160) < 0.001,
    `Zoom 1.75x scroll ${scroll}: center pixel drifted!`
  );
  // Chunks still fully cover the zoomed view with spare margin
  const ordered = layer.getOrderedChunks();
  assert.ok(ordered[0].localX <= layer.layerLeft - 64);
  assert.ok(ordered[ordered.length - 1].localX + 64 >= layer.layerRight + 64);
}
console.log('PASS [5/6]: Zoom 1.75x grows by 1.00, 1.06, 1.20, 1.45, 1.75, 2.09x with center pixel pinned');

// -----------------------------------------------------------------------------
// 6. All scroll speeds set to 1 -> layers move identically like ordinary world sprites
// -----------------------------------------------------------------------------
const worldLayers = [0, 1, 2].map(
  (i) => new ParallaxLayer({ id: `w_${i}`, scroll: 1, chunkWidth: 64, ahead: 2, stripWidth: 256 })
);
for (const l of worldLayers) l.update({ centerX: 480, viewWidth: 960, zoom: 1 });
const worldBefore = worldLayers.map((l) => l.localToScreenX(300));
for (const l of worldLayers) l.update({ centerX: 630, viewWidth: 960, zoom: 1 });
const worldAfter = worldLayers.map((l) => l.localToScreenX(300));
for (let i = 0; i < worldLayers.length; i++) {
  assert.ok(Math.abs(worldBefore[i] - worldAfter[i] - 150) < 0.001);
}
// Also sanity-check every boss profile has chunkWidth dividing stripWidth cleanly
for (const [boss, layers] of Object.entries(PARALLAX_PROFILES)) {
  for (const cfg of layers) {
    assert.equal(
      (cfg.stripWidth ?? cfg.chunkWidth) % cfg.chunkWidth,
      0,
      `Boss ${boss} layer ${cfg.id}: chunkWidth (${cfg.chunkWidth}) must divide stripWidth (${cfg.stripWidth})`
    );
  }
}
console.log('PASS [6/6]: scroll=1 matches ordinary world sprites & all boss profiles have exact strip divisibility');
console.log('\nALL PARALLAX TESTS PASSED!');
