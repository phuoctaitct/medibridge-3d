import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URL = process.env.APP_URL || 'http://localhost:4312';
const CHROME_PATH =
  process.env.CHROMIUM_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();

  const pageErrors = [];
  const requestErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('requestfailed', (r) => {
    const url = r.url();
    if (!url.includes('favicon')) {
      requestErrors.push(`${url} -> ${r.failure()?.errorText}`);
    }
  });

  console.log(`Opening ${APP_URL} ...`);
  await page.goto(APP_URL, { waitUntil: 'networkidle' });

  // 1. Verify 3D GLB loads cleanly
  await page.waitForSelector('[data-testid="anatomy-3d-viewer"]');
  await page.waitForSelector('.status-badge.loaded', { timeout: 25000 });
  const canvasBox = await page.locator('canvas').boundingBox();
  assert.ok(canvasBox && canvasBox.width > 200 && canvasBox.height > 200, '3D canvas visible');
  console.log('✓ 3D GLB model loaded & WebGL canvas active');

  // 1b. Test clean uncluttered UI (hidden prompts collapsed by default) + two-way Doctor ↔ Patient voice dialogue
  assert.equal(await page.locator('[data-testid="predicted-questions"]').count(), 0, 'Hidden prompts drawer should start collapsed');
  await page.locator('[data-testid="da-thua-launch"]').click();
  await page.waitForSelector('[data-testid="doctor-live-bubble"] [data-speaker="doctor"]');
  assert.match(await page.locator('[data-testid="doctor-live-bubble"]').innerText(), /Dạ thưa bác/);

  // Patient speaks back by tapping a natural reply button -> triggers BOTH Patient bubble & Doctor follow-up!
  await page.locator('[data-testid="patient-reply-stage"] [data-patient-reply="no"]').click();
  await page.waitForSelector('[data-testid="doctor-live-bubble"] [data-speaker="patient"]');
  assert.ok((await page.locator('[data-testid="doctor-live-bubble"] [data-speaker="patient"]').count()) >= 1);

  // Test patient proactive speaking drawer ("Người bệnh chủ động nói thêm")
  await page.locator('[data-testid="toggle-patient-speak"]').click();
  await page.waitForSelector('[data-testid="patient-extra-drawer"]');
  await page.locator('[data-testid="toggle-patient-speak"]').click();

  // Test opening & closing hidden prompts drawer
  await page.locator('[data-testid="toggle-hidden-prompts"]').click();
  const predCount = await page.locator('[data-testid="predicted-questions"] .predicted-card').count();
  assert.ok(predCount >= 4, 'Predicted doctor questions visible when expanded');
  await page.locator('[data-testid="toggle-hidden-prompts"]').click();
  console.log(`✓ Uncluttered two-way Doctor ↔ Patient dialogue & ${predCount} hidden predicted prompts verified`);

  // Verify initial orientation HUD (Anterior -> P / R on left, T / L on right)
  assert.equal(await page.locator('[data-testid="hud-left"]').innerText(), 'P / R');
  assert.equal(await page.locator('[data-testid="hud-right"]').innerText(), 'T / L');

  // Test lifelike grab-and-drag orbit (dragging MUST rotate without triggering false pain selection)
  const dragBox = await page.locator('canvas').boundingBox();
  await page.mouse.move(dragBox.x + dragBox.width * 0.5, dragBox.y + dragBox.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(dragBox.x + dragBox.width * 0.78, dragBox.y + dragBox.height * 0.48, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.marker-item').count(), 0, 'Dragging to orbit must NOT create a false click marker');
  console.log('✓ Lifelike grab-and-drag orbit verified (zero false clicks)');

  // Capture sculpted 3D Muscle Atlas (front & back) + 3D Realistic Skin views
  await page.locator('[data-view="front"]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="hud-left"]')?.textContent === 'P / R',
    null,
    { timeout: 10000 }
  );
  await page.waitForTimeout(900);
  await page.screenshot({
    path: path.resolve(__dirname, '../../docs/preview-3d-muscle-front.png'),
    fullPage: false,
  });
  await page.locator('[data-view="back"]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="hud-left"]')?.textContent === 'T / L',
    null,
    { timeout: 10000 }
  );
  await page.waitForTimeout(900);
  await page.screenshot({
    path: path.resolve(__dirname, '../../docs/preview-3d-muscle-back.png'),
    fullPage: false,
  });

  // Switch to Realistic 3D Skin mode and capture
  await page.locator('[data-surface="skin"]').click();
  await page.locator('[data-view="front"]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="hud-left"]')?.textContent === 'P / R',
    null,
    { timeout: 10000 }
  );
  await page.waitForTimeout(900);
  await page.screenshot({
    path: path.resolve(__dirname, '../../docs/preview-3d-skin-front.png'),
    fullPage: false,
  });
  // Switch back to Muscle Atlas for main desktop shot
  await page.locator('[data-surface="muscle"]').click();
  await page.waitForTimeout(400);

  // Toggle internal BodyParts3D complete layers (81-bone skeleton + 25 organs) + open 3D tools drawer for bilingual pins & focus
  await page.locator('[data-layer="organs"]').click();
  await page.locator('[data-layer="skeleton"]').click();
  await page.locator('[data-testid="toggle-3d-tools"]').click();
  await page.locator('[data-testid="toggle-3d-pins"]').click();
  await page.waitForTimeout(2000);
  await page.screenshot({
    path: path.resolve(__dirname, '../../docs/preview-3d-layers.png'),
    fullPage: false,
  });
  // Test 1-tap Abdomen close-up focus zone
  await page.locator('[data-focus="abdomen"]').click();
  await page.waitForTimeout(1200);
  await page.screenshot({
    path: path.resolve(__dirname, '../../docs/preview-3d-abdomen-focus.png'),
    fullPage: false,
  });
  await page.locator('[data-focus="full"]').click();
  await page.locator('[data-testid="toggle-3d-pins"]').click();
  await page.locator('[data-testid="toggle-3d-tools"]').click();
  // Turn layers back off for clean surface view
  await page.locator('[data-layer="organs"]').click();
  await page.locator('[data-layer="skeleton"]').click();

  // Switch to Female 3D model and wait for load
  await page.locator('[data-sex="female"]').click();
  await page.waitForSelector('.status-badge.loaded', { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.locator('[data-sex="male"]').click();
  await page.waitForSelector('.status-badge.loaded', { timeout: 20000 });
  await page.waitForTimeout(500);

  // Rotate camera to Back preset and confirm HUD flips to T / L on left
  await page.locator('[data-view="back"]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="hud-left"]')?.textContent === 'T / L',
    null,
    { timeout: 10000 }
  );
  assert.equal(await page.locator('[data-testid="hud-left"]').innerText(), 'T / L');
  console.log('✓ 3D camera rotation updates patient orientation HUD accurately');

  // Rotate back to Front and test raycast click on 3D torso
  await page.locator('[data-view="front"]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="hud-left"]')?.textContent === 'P / R',
    null,
    { timeout: 10000 }
  );
  await page.waitForTimeout(1000);
  await page.locator('canvas').scrollIntoViewIfNeeded();
  const box = await page.locator('canvas').boundingBox();
  await page.mouse.click(box.x + box.width * 0.48, box.y + box.height * 0.46);
  await page.waitForTimeout(600);
  const markerCountAfter3DClick = await page.locator('.marker-item').count();
  assert.ok(markerCountAfter3DClick >= 1, '3D raycast click selected a region');
  console.log(`✓ 3D raycast click selected ${markerCountAfter3DClick} region(s)`);

  // Screenshot main 3D desktop view
  await page.screenshot({
    path: path.resolve(__dirname, '../../docs/preview-3d-desktop.png'),
    fullPage: true,
  });

  // 2. Test 2D Fallback mode & exact laterality landmarks (r_lower_abd front + r_flank back)
  await page.locator('[data-testid="mode-2d"]').click();
  await page.waitForSelector('[data-testid="body-map-2d"]');
  const rlqBtn = page.locator('[data-region="r_lower_abd"]');
  if ((await rlqBtn.getAttribute('aria-pressed')) !== 'true') {
    await rlqBtn.click();
  }
  assert.match(await page.locator('#summaryEn').innerText(), /Right lower abdomen/);
  await page.locator('[data-view="back"]').click();
  assert.equal(await page.locator('[data-testid="orientation-left"]').innerText(), 'T / L');
  await page.locator('[data-region="r_flank"]').click();
  assert.match(await page.locator('#summaryEn').innerText(), /Right flank/);
  console.log('✓ 2D fallback mode & bilateral landmark selection verified');

  // 3. Test NRS severity (0 vs Unknown vs 8/10 escalation notice)
  await page.locator('[data-testid="sev-zero"]').click();
  assert.match(await page.locator('#summaryEn').innerText(), /0\/10 \(No pain\)/);
  await page.locator('[data-testid="sev-unknown"]').click();
  assert.match(await page.locator('#summaryEn').innerText(), /Pain severity \(NRS\): Unknown/);
  await page.locator('#severityRange').fill('8');
  await page.locator('#severityRange').dispatchEvent('input');
  await page.waitForSelector('[data-testid="escalation-banner"]');
  console.log('✓ NRS 0 vs Unknown and 8/10 non-diagnostic safety banner verified');

  // 4. Test 12 Symptom Cards
  await page.locator('[data-tab="symptom"]').click();
  assert.equal(await page.locator('.symptom-card').count(), 12);
  await page.locator('[data-symptom="fever"]').click();
  assert.match(await page.locator('#summaryEn').innerText(), /Fever/);
  await page.locator('[data-testid="sx-none"]').click();
  assert.match(await page.locator('#summaryEn').innerText(), /Patient confirmed no other symptoms/);
  console.log('✓ 12 symptom cards & explicit None vs Unknown verified');

  // 5. Test 108-item Interview Library & Bidirectional Safety Guard
  await page.locator('[data-tab="phrases"]').click();
  assert.ok((await page.locator('.phrase-card').count()) >= 100, 'Expected >= 100 clinical phrases');
  await page.locator('#phraseSearch').fill('allergic to any medicines');
  await page.locator('.phrase-card button', { hasText: 'Không / No' }).first().click();
  assert.match(await page.locator('#summaryEn').innerText(), /allergic to any medicines\? — No/);

  // Test safety guard catches dropped negation
  await page.locator('#srcUtterance').fill('Bác không bị dị ứng thuốc nào.');
  await page.locator('#tgtUtterance').fill('Patient has a medicine allergy.');
  await page.waitForSelector('[data-testid="fidelity-warning"]');
  console.log('✓ 108-phrase library & clinical negation fidelity guard verified');

  // 6. Test Confirmation Gate before Export
  assert.equal(await page.locator('[data-testid="copy-summary-btn"]').isDisabled(), true);
  await page.locator('[data-testid="confirm-summary-btn"]').click();
  assert.equal(await page.locator('[data-testid="copy-summary-btn"]').isDisabled(), false);
  console.log('✓ Mandatory patient confirmation gate verified');

  // 7. Test Simulation Mode & Synthetic Analytics
  await page.locator('[data-tab="simulation"]').click();
  await page.locator('[data-sim-start="sim_zero_pain"]').click();
  await page.locator('[data-tab="simulation"]').click();
  await page.waitForSelector('[data-testid="active-simulation"]');
  await page.locator('[data-testid="submit-sim-attempt"]').click();
  assert.match(await page.locator('[data-testid="synthetic-analytics"]').innerText(), /Case 4/);
  console.log('✓ Simulation mode & synthetic analytics verified');

  // 8. Test Student Mode (EN) toggle & Mobile Viewport (390x844) no horizontal overflow
  await page.locator('#studentMode').click();
  assert.equal(await page.locator('#introTitle').innerText(), 'How are you feeling today?');
  await page.locator('#patientMode').click();
  await page.locator('[data-tab="pain"]').click();
  await page.locator('[data-surface="muscle"]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  const noOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1
  );
  assert.equal(noOverflow, true, 'Mobile 390px viewport must not horizontally overflow');
  await page.screenshot({
    path: path.resolve(__dirname, '../../docs/preview-3d-mobile.png'),
    fullPage: true,
  });
  console.log('✓ Mobile responsive check (390×844, zero overflow) verified');

  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(requestErrors, [], `Unexpected failed requests: ${requestErrors.join('; ')}`);
  await context.close();

  // 9. Test GLB failure resilience -> automatic 2D fallback with explicit "3D model not loaded"
  // Use a fresh context with serviceWorkers blocked so offline PWA cache does not serve male.glb
  const fallbackContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    serviceWorkers: 'block',
  });
  const fallbackPage = await fallbackContext.newPage();
  await fallbackPage.route('**/*.glb', (route) => route.abort('failed'));
  await fallbackPage.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  await fallbackPage.waitForSelector('[data-testid="fallback-status"]', { timeout: 30000 });
  assert.match(
    await fallbackPage.locator('[data-testid="fallback-status"]').innerText(),
    /3D model not loaded/
  );
  await fallbackContext.close();
  console.log('✓ GLB network failure gracefully activates 2D fallback with "3D model not loaded"');

  await browser.close();
  console.log('ALL PLAYWRIGHT E2E CHECKS PASSED!');
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
