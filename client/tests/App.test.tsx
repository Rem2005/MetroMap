// @vitest-environment jsdom
import { registerStationGraph, unregisterStationGraph, type StationGraph } from '@metromap/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

describe('MetroMap App integration', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('.svg')) {
          return new Response('<svg viewBox="0 0 1241 795"></svg>', { status: 200 });
        }
        return new Response(
          JSON.stringify({
            detectedStation: 'district-court',
            detectedLevel: 'L2',
            detectedLandmarkId: 'platform-l2-ramwadi',
            confidence: 0.95,
            plainLanguageLocation: 'You are at the Ramwadi platform on L2.',
            routeId: 'dc-swargate-standard',
            steps: ['L2 step', 'L1 step', 'G step', 'B1 step', 'B2 step'],
            warning: null,
            feederTip: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );
  });

  afterEach(() => {
    cleanup();
    unregisterStationGraph('synthetic-hub');
    vi.unstubAllGlobals();
  });

  it('synchronizes detectedLevel and landmarkId from AI response and renders aligned steps', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Show Way!' }));

    await waitFor(() => {
      expect(screen.getByText('Route to Swargate')).toBeTruthy();
    });

    // MapViewer heading should sync to detectedLevel (L2) instead of staying stuck on G
    expect(screen.getByText(/Floor map — L2/)).toBeTruthy();
    expect(screen.getByText('Step 1 of 5')).toBeTruthy();
  });

  it('falls back to deterministic offline graph route when offline', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'L2' }));
    fireEvent.click(screen.getByRole('button', { name: /Ramwadi Platform/i }));

    await waitFor(() => {
      expect(screen.getByText('Offline route')).toBeTruthy();
    });

    expect(screen.getByText(/Floor map — L2/)).toBeTruthy();
    expect(screen.getByText('Step 1 of 5')).toBeTruthy();

    // Toggling Lift-First immediately recalculates to lift-accessible route across floors
    fireEvent.click(screen.getByRole('switch', { name: 'Lift-First Mode' }));
    await waitFor(() => {
      expect(screen.getAllByText(/take the lift down/i).length).toBeGreaterThan(0);
    });
  });

  it('switches UI and route instructions to Marathi', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Entry \/ Exit Gate/i }));

    await waitFor(() => {
      expect(screen.getByText('Route to Swargate')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'mr' } });

    await waitFor(() => {
      expect(screen.getAllByText(/तुम्ही येथे आहात/).length).toBeGreaterThan(0);
    });
  });

  it('restores full persisted navigation state (destination, landmark, liftFirst, language) on reload', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const firstRender = render(<App />);
    fireEvent.change(screen.getByLabelText('Where to go'), { target: { value: 'vanaz' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Lift-First Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'B2' }));
    fireEvent.click(screen.getByRole('button', { name: /Swargate Platform/i }));

    await waitFor(() => {
      expect(screen.getByText('Route to Vanaz')).toBeTruthy();
    });
    firstRender.unmount();

    // Simulate page reload
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Route to Vanaz')).toBeTruthy();
      expect(screen.getByText('Saved route')).toBeTruthy();
    });
    expect((screen.getByLabelText('Where to go') as HTMLSelectElement).value).toBe('vanaz');
    expect(
      screen.getByRole('switch', { name: 'Lift-First Mode' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(screen.getByText(/Floor map — B2/)).toBeTruthy();
  });

  it('switches stations cleanly, resets dependent state, and falls back to 2D-only when 3D scene is absent', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const synthetic: StationGraph = {
      schemaVersion: 2,
      station: {
        id: 'synthetic-hub',
        lines: ['aqua'],
        defaultEntryLandmarkId: 'sh-gate',
        label: { en: 'Synthetic Hub', mr: 'सिंथेटिक हब', hi: 'सिंथेटिक हब' },
      },
      floors: [
        {
          level: 'S1',
          rank: 1,
          viewBox: [800, 400],
          svgAsset: '/maps/synthetic-hub-s1.svg',
          plainName: { en: 'the hub concourse', mr: 'हब मजला', hi: 'हब तल' },
        },
      ],
      destinations: [
        {
          id: 'sh-platform',
          station: 'synthetic-hub',
          goalNodeIds: ['sh-plat'],
          expectedZone: 'paid',
          label: { en: 'Hub Platform', mr: 'हब प्लॅटफॉर्म', hi: 'हब प्लेटफ़ॉर्म' },
          arrivalInstruction: {
            en: 'Train awaits ahead.',
            mr: 'ट्रेन पुढे आहे.',
            hi: 'ट्रेन आगे है।',
          },
          routeIdPrefix: 'sh-plat',
          warning: null,
          feederTip: null,
        },
      ],
      landmarks: [
        {
          id: 'sh-gate',
          nodeId: 'sh-gate',
          station: 'synthetic-hub',
          level: 'S1',
          category: 'gate',
          line: 'neutral',
          zone: 'unpaid',
          pin: [100, 200],
          label: { en: 'Hub Gate', mr: 'हब गेट', hi: 'हब गेट' },
          plainLanguageLocation: {
            en: 'You are at Hub Gate.',
            mr: 'तुम्ही हब गेटजवळ आहात.',
            hi: 'आप हब गेट पर हैं।',
          },
        },
        {
          id: 'sh-plat',
          nodeId: 'sh-plat',
          station: 'synthetic-hub',
          level: 'S1',
          category: 'station',
          line: 'aqua',
          zone: 'paid',
          pin: [700, 200],
          label: { en: 'Hub Platform', mr: 'हब प्लॅटफॉर्म', hi: 'हब प्लेटफ़ॉर्म' },
          plainLanguageLocation: {
            en: 'You are at Hub Platform.',
            mr: 'तुम्ही हब प्लॅटफॉर्मवर आहात.',
            hi: 'आप हब प्लेटफ़ॉर्म पर हैं।',
          },
        },
      ],
      nodes: [
        {
          id: 'sh-gate',
          station: 'synthetic-hub',
          level: 'S1',
          x: 100,
          y: 200,
          kind: 'landmark',
          zone: 'unpaid',
          label: { en: 'Hub Gate', mr: 'हब गेट', hi: 'हब गेट' },
        },
        {
          id: 'sh-plat',
          station: 'synthetic-hub',
          level: 'S1',
          x: 700,
          y: 200,
          kind: 'landmark',
          zone: 'paid',
          label: { en: 'Hub Platform', mr: 'हब प्लॅटफॉर्म', hi: 'हब प्लेटफ़ॉर्म' },
        },
      ],
      edges: [
        {
          from: 'sh-gate',
          to: 'sh-plat',
          mode: 'fare-gate',
          cost: 3,
          bidirectional: true,
          accessible: true,
        },
      ],
    };

    registerStationGraph(synthetic);

    render(<App />);
    // Start a District Court route first
    fireEvent.click(screen.getByRole('button', { name: /Entry \/ Exit Gate/i }));
    await waitFor(() => {
      expect(screen.getByText('Route to Swargate')).toBeTruthy();
    });

    // Switch station -> District Court route clears, S1 floor appears, and Hub Gate works
    fireEvent.change(screen.getByLabelText('Station you are at'), {
      target: { value: 'synthetic-hub' },
    });

    await waitFor(() => {
      expect(screen.queryByText('Route to Swargate')).toBeNull();
      expect(screen.getByRole('button', { name: 'S1' })).toBeTruthy();
      expect((screen.getByLabelText('Where to go') as HTMLSelectElement).value).toBe('sh-platform');
    });

    fireEvent.click(screen.getByRole('button', { name: /Hub Gate/i }));

    await waitFor(() => {
      expect(screen.getByText('Route to Hub Platform')).toBeTruthy();
    });
    expect(screen.getByText(/Floor map — S1/)).toBeTruthy();
    // 2D/3D switcher is hidden when station lacks a 3D model
    expect(screen.queryByRole('group', { name: 'Map view mode' })).toBeNull();
  });

  it('displays route summary metadata, localized reset/prev controls, and low-confidence fallback alert', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('.svg')) {
          return new Response('<svg viewBox="0 0 1241 795"></svg>', { status: 200 });
        }
        return new Response(
          JSON.stringify({
            detectedStation: 'district-court',
            detectedLevel: 'G',
            detectedLandmarkId: 'gate-g-main',
            confidence: 0.25,
            plainLanguageLocation: 'Location could not be confirmed.',
            routeId: 'dc-swargate-standard',
            steps: [],
            warning: null,
            feederTip: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Show Way!' }));

    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Route summary' })).toBeTruthy();
    });

    expect(screen.getByText(/Signboard match had low confidence/i)).toBeTruthy();
    expect(screen.getByText('3 floors')).toBeTruthy();
    expect(screen.getByText('Escalator & stairs')).toBeTruthy();

    // Step Prev / Next buttons synchronize step banner and localize in Marathi
    fireEvent.click(screen.getByRole('button', { name: 'Next Step' }));
    await waitFor(() => {
      expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    await waitFor(() => {
      expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'mr' } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'रीसेट' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'मागील' })).toBeTruthy();
    });
  }, 15_000);

  it('immediately recalculates active route on destination change and surfaces online AI fallback reason + fare gate badge', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('.svg')) {
          return new Response('<svg viewBox="0 0 1241 795"></svg>', { status: 200 });
        }
        return new Response(JSON.stringify({ error: 'GEMINI_API_KEY is not configured' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Show Way!' }));

    await waitFor(() => {
      expect(screen.getByText('Route to Swargate')).toBeTruthy();
    });

    // Surfaces honest AI unavailability notice and fare-gate badge
    expect(screen.getByText(/Photo\/voice AI is unavailable right now/i)).toBeTruthy();
    expect(screen.getByText('Fare gate scan')).toBeTruthy();

    // Changing destination immediately recalculates active route without pressing Show Way again
    fireEvent.change(screen.getByLabelText('Where to go'), { target: { value: 'vanaz' } });
    await waitFor(() => {
      expect(screen.getByText('Route to Vanaz')).toBeTruthy();
    });
  }, 15_000);
});
