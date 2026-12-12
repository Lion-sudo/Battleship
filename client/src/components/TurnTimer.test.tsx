import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TurnTimer } from './TurnTimer';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('TurnTimer', () => {
  it('renders the 10 second deadline pushed by the server', () => {
    render(<TurnTimer endsAt={Date.now() + 10_000} totalMs={10_000} />);

    const timer = screen.getByRole('timer');
    expect(timer).toHaveAttribute('aria-label', expect.stringContaining('10 seconds left'));
    expect(screen.getByText('10s')).toBeInTheDocument();
  });

  it('counts down as the clock advances', () => {
    render(<TurnTimer endsAt={Date.now() + 10_000} totalMs={10_000} />);

    act(() => {
      vi.advanceTimersByTime(4_000);
    });

    expect(screen.getByText('6s')).toBeInTheDocument();
  });

  it('marks the last seconds as urgent', () => {
    render(<TurnTimer endsAt={Date.now() + 10_000} totalMs={10_000} />);

    act(() => {
      vi.advanceTimersByTime(8_500);
    });

    expect(screen.getByRole('timer').className).toContain('turn-timer--urgent');
  });

  it('renders nothing without a deadline', () => {
    const { container } = render(<TurnTimer endsAt={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
