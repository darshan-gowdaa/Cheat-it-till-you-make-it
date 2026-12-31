// Desktop attachments join the tray and reveal the overlay. The attachment
// helper still accepts quiet events so an existing quiet item remains safe.
//
// The decision is executed here; the main → renderer wiring is React state and
// an AppState method, so it is pinned by its call sites. Platform-agnostic:
// no platform branch is involved, the same path runs on macOS and Windows.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { revealsOverlay, addAttachment } from '../attachmentTray.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const between = (src, start, end) => {
  const i = src.indexOf(start);
  assert.ok(i >= 0, `missing: ${start}`);
  const j = src.indexOf(end, i + start.length);
  assert.ok(j > i, `missing end after: ${start}`);
  return src.slice(i, j);
};

describe('revealsOverlay', () => {
  test('a desktop capture shows the overlay unless marked quiet', () => {
    assert.equal(revealsOverlay({}), true);
    assert.equal(revealsOverlay({ quiet: false }), true);
    assert.equal(revealsOverlay({ quiet: undefined }), true);
    assert.equal(revealsOverlay({ quiet: true }), false);
  });

  test('a quiet image still joins the tray', () => {
    const tray = addAttachment([], { path: '/s/image.jpg', preview: '' });
    assert.deepEqual(tray.map((s) => s.path), ['/s/image.jpg']);
  });
});

describe('wiring', () => {
  const main = read('electron/main.ts');

  test('desktop pastes and drops stay loud', () => {
    for (const fn of ['public async attachClipboardImage(', 'public async attachLocalImageFile(']) {
      const body = between(main, fn, '\n  }\n');
      assert.match(body, /sendAttachedImage\(imagePath\)/);
    }
  });

  test('sendAttachedImage broadcasts desktop attachments with their preview', () => {
    const body = between(main, 'private async sendAttachedImage(', '\n  }\n');
    assert.match(body, /const payload = \{ path: imagePath, preview \}/);
    assert.match(body, /this\.sendToWindow\(win, 'screenshot-attached', payload\)/);
  });

  test('the overlay expands only when revealsOverlay says so, and keeps quiet out of the tray', () => {
    const ui = read('src/components/NativelyInterface.tsx');
    const handler = between(ui, 'const handleScreenshotAttach = (', '\n  };\n');
    assert.match(handler, /const \{ quiet, \.\.\.item \} = data;/);
    assert.match(handler, /if \(revealsOverlay\(\{ quiet \}\)\) setIsExpanded\(true\);/);
    assert.match(handler, /addAttachment\(prev, item\)/);
    assert.doesNotMatch(handler, /^\s*setIsExpanded\(true\);/m);
  });
});
