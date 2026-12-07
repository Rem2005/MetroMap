// @vitest-environment jsdom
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
});
