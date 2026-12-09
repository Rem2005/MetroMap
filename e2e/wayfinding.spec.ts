import { expect, test } from '@playwright/test';

test.describe('MetroMap Production E2E Verification', () => {
  test('initial load, destination selection, non-ground route generation, and floor transitions', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'MetroMap' })).toBeVisible();
    await expect(page.getByText('Online')).toBeVisible();

    // Select starting floor L2 (non-Ground) and Ramwadi Platform
    await page.getByRole('button', { name: 'L2', exact: true }).click();
    await page.getByRole('button', { name: /Ramwadi Platform/i }).click();

    // Select destination Swargate (B2)
    await page.getByLabel('Where to go').selectOption('swargate');
    await page.getByRole('button', { name: 'Show Way!' }).click();

    await expect(page.getByRole('heading', { name: 'Route to Swargate' })).toBeVisible();
    await expect(page.getByText('Step 1 of 5')).toBeVisible();
    await expect(page.getByText(/Floor map — L2/)).toBeVisible();

    // Step through floor transitions L2 -> L1 -> G -> B1 -> B2
    const nextBtn = page.getByRole('button', { name: 'Next Step' });
    await nextBtn.click();
    await expect(page.getByText('Step 2 of 5')).toBeVisible();
    await expect(page.getByText(/Floor map — L1/)).toBeVisible();

    await nextBtn.click();
    await expect(page.getByText('Step 3 of 5')).toBeVisible();
    await expect(page.getByText(/Floor map — G/)).toBeVisible();

    await nextBtn.click();
    await expect(page.getByText('Step 4 of 5')).toBeVisible();
    await expect(page.getByText(/Floor map — B1/)).toBeVisible();

    await nextBtn.click();
    await expect(page.getByText('Step 5 of 5')).toBeVisible();
    await expect(page.getByText(/Floor map — B2/)).toBeVisible();
  });

  test('offline navigation, network recovery, page refresh persistence, and service worker registration', async ({
    page,
    context,
  }) => {
    await page.goto('/');

    // Wait for service worker installation & activation
    const swScope = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return null;
      const reg = await navigator.serviceWorker.ready;
      return reg.active ? reg.scope : null;
    });
    expect(swScope).toBeTruthy();

    // Go offline
    await context.setOffline(true);
    await expect(page.getByText('Offline', { exact: true })).toBeVisible();

    // Select B2 -> Vanaz with Lift-First enabled while offline
    await page.getByLabel('Where to go').selectOption('vanaz');
    await page.getByRole('switch', { name: 'Lift-First Mode' }).click();
    await page.getByRole('button', { name: 'B2', exact: true }).click();
    await page.getByRole('button', { name: /Swargate Platform/i }).click();

    await expect(page.getByRole('heading', { name: 'Route to Vanaz' })).toBeVisible();
    await expect(page.getByText('Offline route')).toBeVisible();
    await expect(page.getByText(/Floor map — B2/)).toBeVisible();
    await expect(page.getByText('Step 1 of 5')).toBeVisible();

    // Reload while still offline (verifies SW precache + full localStorage persistence)
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Route to Vanaz' })).toBeVisible();
    await expect(page.getByText('Saved route')).toBeVisible();
    await expect(page.getByLabel('Where to go')).toHaveValue('vanaz');
    await expect(page.getByRole('switch', { name: 'Lift-First Mode' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByText(/Floor map — B2/)).toBeVisible();

    // Recover network and verify AI/API route request path resumes
    await page.route('**/api/navigate', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          detectedStation: 'district-court',
          detectedLevel: 'L1',
          detectedLandmarkId: 'lift-l1',
          confidence: 0.94,
          plainLanguageLocation: 'You are at the lift one floor above the street.',
          routeId: 'dc-vanaz-lift',
          steps: [],
          warning: null,
          feederTip: null,
        }),
      });
    });

    await context.setOffline(false);
    await expect(page.getByText('Online', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show Way!' }).click();
    await expect(page.getByText('AI route')).toBeVisible();
    await expect(page.getByText(/Floor map — L1/)).toBeVisible();
  });

  test('recovers gracefully from corrupted localStorage state without crashing', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('metromap_active_route', '{broken-json');
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'MetroMap' })).toBeVisible();
  });

  test('3D isometric view, filters, and Escape-key modal closing work cleanly', async ({
    page,
  }) => {
    await page.goto('/');

    // Open CameraModal and close with Escape
    await page.getByRole('button', { name: 'Snap Signboard' }).click();
    await expect(page.getByRole('dialog', { name: 'Snap a signboard' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Snap a signboard' })).toBeHidden();

    // Generate route and switch to 3D Isometric view
    await page.getByRole('button', { name: 'Show Way!' }).click();
    await expect(page.getByRole('heading', { name: 'Route to Swargate' })).toBeVisible();

    await page.getByRole('button', { name: '3D Isometric' }).click();
    await expect(page.getByRole('heading', { name: /3D Isometric —/ })).toBeVisible();

    // Toggle filter chips and floor isolation
    await page.getByRole('button', { name: 'Lifts' }).click();
    await page.getByRole('button', { name: 'This Floor' }).click();
    await expect(page.getByRole('button', { name: 'Nearby Floors' })).toBeVisible();

    // Expand fullscreen 3D modal and close with Escape
    await page.getByRole('button', { name: 'Expand 3D View' }).click();
    await expect(page.getByRole('dialog', { name: '3D Isometric' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '3D Isometric' })).toBeHidden();
  });

  test('displays fare-gate instructions, route summary, localized controls, and 2-column desktop layout', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Station map explorer is immediately visible before generating a route
    await expect(page.getByText(/Floor map — G/)).toBeVisible();

    // Default Entry / Exit Gate (unpaid) -> Swargate (paid) crosses East Fare Gates
    await page.getByRole('button', { name: 'Show Way!' }).click();
    await expect(page.getByRole('region', { name: 'Route summary' })).toBeVisible();
    await expect(page.getByText('Fare gate scan')).toBeVisible();
    await expect(page.getByText(/Photo\/voice AI is unavailable right now/i)).toBeVisible();
    await expect(
      page.getByText(/scan your ticket or QR code at the fare gates/i).first(),
    ).toBeVisible();

    // Verify 2-column desktop placement: station selector (left) vs route summary (right)
    const stationBox = await page.getByLabel('Station you are at').boundingBox();
    const summaryBox = await page.getByRole('region', { name: 'Route summary' }).boundingBox();
    expect(stationBox).not.toBeNull();
    expect(summaryBox).not.toBeNull();
    expect(summaryBox!.x).toBeGreaterThan(stationBox!.x + stationBox!.width - 20);

    // Changing destination dropdown updates active route immediately
    await page.getByLabel('Where to go').selectOption('vanaz');
    await expect(page.getByRole('heading', { name: 'Route to Vanaz' })).toBeVisible();

    // Touch-target audit: zoom controls and floor tabs are >= 40px tall
    const zoomInBox = await page.getByRole('button', { name: 'Zoom in' }).boundingBox();
    const tabL2Box = await page.getByRole('tab', { name: 'L2' }).boundingBox();
    expect(zoomInBox!.height).toBeGreaterThanOrEqual(40);
    expect(tabL2Box!.height).toBeGreaterThanOrEqual(44);

    // Next / Previous navigation synchronization
    await page.getByRole('button', { name: 'Next Step' }).click();
    await expect(page.getByText('Step 2 of 3')).toBeVisible();
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(page.getByText('Step 1 of 3')).toBeVisible();

    // Corrected L1 landmarks render and compute lift-first route cleanly
    await page.getByRole('switch', { name: 'Lift-First Mode' }).click();
    await page.getByRole('button', { name: 'L1', exact: true }).click();
    await page.getByRole('button', { name: 'North Lift', exact: true }).click();
    await expect(page.getByText('Lift accessible')).toBeVisible();
    await expect(page.getByText(/Floor map — L1/)).toBeVisible();

    // Localized Marathi UI translates Reset button cleanly
    await page.getByLabel('Language').selectOption('mr');
    await expect(page.getByRole('button', { name: 'रीसेट' })).toBeVisible();
  });
});
