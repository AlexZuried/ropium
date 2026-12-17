const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = (req.url || '/').split('?')[0];
      const filePath = path.join(rootDir, cleanPath === '/' ? 'index.html' : cleanPath);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function run() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error(`Missing built WASM dist directory at ${DIST_DIR}`);
  }
  const { server, port } = await startStaticServer(DIST_DIR);
  const url = `http://127.0.0.1:${port}/`;
  console.log(`[e2e-wasm] Serving dist at ${url}`);

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 820, height: 360 } });
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('Using exceptions for control flow')) {
          pageErrors.push(text);
        }
      }
    });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(
      () => document.querySelector('#bevy-canvas')?.dataset.ready === 'true',
      null,
      { timeout: 60000 }
    );
    await page.waitForTimeout(1500);

    // 1. Verify canvas dimensions & WebGL2 presence
    const canvasInfo = await page.evaluate(() => {
      const c = document.getElementById('bevy-canvas');
      return {
        width: c?.width || 0,
        height: c?.height || 0,
        errors: window.__ROPE_HERO_ERRORS__ || [],
      };
    });
    if (canvasInfo.width < 300 || canvasInfo.height < 200) {
      throw new Error(`Canvas did not initialize properly: ${JSON.stringify(canvasInfo)}`);
    }

    // 2. Test WASD movement + Space Jump + F Slam
    await page.mouse.click(410, 180);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(350);
    await page.keyboard.up('KeyW');
    await page.keyboard.press('Space');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(350);

    // 3. Test bottom-left Joystick drag gesture (simulating phone drag)
    const joyX = 86;
    const joyY = 360 - 82;
    await page.mouse.move(joyX, joyY);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(joyX + i * 3, joyY - i * 4);
      await page.waitForTimeout(30);
    }
    await page.mouse.up();
    await page.waitForTimeout(250);

    // 4. Test tapping top-right Mini-Radar MAP button, then fast-traveling to close modal
    await page.mouse.click(820 - 68, 64);
    await page.waitForTimeout(250);
    await page.mouse.click(410, 190);
    await page.waitForTimeout(400);

    // 5. Test tapping bottom-right SLAM button
    await page.mouse.click(820 - 141, 360 - 47);
    await page.waitForTimeout(300);

    const runtimeErrors = await page.evaluate(() => window.__ROPE_HERO_ERRORS__ || []);
    const allErrors = [...pageErrors, ...runtimeErrors];
    if (allErrors.length > 0) {
      throw new Error(`Runtime errors detected during WASM E2E test:\n${allErrors.join('\n')}`);
    }

    console.log('[e2e-wasm] PASSED: WASM booted, canvas active, WASD/Joystick/Map/Slam verified with 0 errors.');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
