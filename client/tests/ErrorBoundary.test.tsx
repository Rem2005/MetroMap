// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../src/components/ErrorBoundary';

function Boom({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Synthetic 3D render failure');
  }
  return <p>Recovered child</p>;
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('catches render errors, shows accessible alert fallback, and recovers on retry', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;

    const { rerender } = render(
      <ErrorBoundary fallbackTitle="3D Map unavailable" fallbackMessage="Switch back to 2D.">
        <Boom shouldThrow={shouldThrow} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('3D Map unavailable')).toBeTruthy();
    expect(screen.getByText('Switch back to 2D.')).toBeTruthy();

    shouldThrow = false;
    rerender(
      <ErrorBoundary fallbackTitle="3D Map unavailable" fallbackMessage="Switch back to 2D.">
        <Boom shouldThrow={shouldThrow} />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Recovered child')).toBeTruthy();
  });
});
