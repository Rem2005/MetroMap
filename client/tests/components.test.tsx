// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CameraModal from '../src/components/CameraModal';
import VoiceButton from '../src/components/VoiceButton';

describe('CameraModal accessibility and Escape handling', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('closes on Escape key and restores focus to prior element', () => {
    const onClose = vi.fn();
    const trigger = document.createElement('button');
    trigger.textContent = 'Open';
    document.body.appendChild(trigger);
    trigger.focus();

    const { rerender } = render(
      <CameraModal language="en" open={true} busy={false} onClose={onClose} onCapture={vi.fn()} />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <CameraModal language="en" open={false} busy={false} onClose={onClose} onCapture={vi.fn()} />,
    );
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('shows offline warning inside CameraModal when offline', () => {
    render(
      <CameraModal
        language="en"
        open={true}
        busy={false}
        online={false}
        onClose={vi.fn()}
        onCapture={vi.fn()}
      />,
    );
    expect(screen.getByText(/You appear offline/i)).toBeTruthy();
  });
});

describe('VoiceButton resource & listener cleanup', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('aborts active speech recognition, removes voiceschanged listener, and cancels TTS on unmount', () => {
    const abort = vi.fn();
    const start = vi.fn();
    const MockRecognition = vi.fn(() => ({
      lang: '',
      continuous: false,
      interimResults: false,
      start,
      stop: vi.fn(),
      abort,
      onresult: null,
      onerror: null,
      onend: null,
    }));

    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    const cancel = vi.fn();

    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: MockRecognition,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [],
        addEventListener,
        removeEventListener,
        cancel,
        speak: vi.fn(),
      },
    });

    const { unmount } = render(
      <VoiceButton language="en" text="Step 1" disabled={false} onTranscript={vi.fn()} />,
    );

    expect(addEventListener).toHaveBeenCalledWith('voiceschanged', expect.any(Function));

    fireEvent.click(screen.getByRole('button', { name: 'Speak' }));
    expect(start).toHaveBeenCalledTimes(1);

    unmount();
    expect(abort).toHaveBeenCalledTimes(1);
    expect(removeEventListener).toHaveBeenCalledWith('voiceschanged', expect.any(Function));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('recovers cleanly if recognition.start() throws', () => {
    const MockRecognition = vi.fn(() => ({
      lang: '',
      continuous: false,
      interimResults: false,
      start: () => {
        throw new Error('NotAllowedError');
      },
      stop: vi.fn(),
      abort: vi.fn(),
      onresult: null,
      onerror: null,
      onend: null,
    }));

    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: MockRecognition,
    });

    render(<VoiceButton language="en" text="Step 1" disabled={false} onTranscript={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speak' }));
    expect(screen.getByRole('button', { name: 'Speak' })).toBeTruthy();
  });
});
