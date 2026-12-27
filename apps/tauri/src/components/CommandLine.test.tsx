import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isCommand } from '../model/command';
import { ManualAction } from './CommandLine';

const writeText = vi.fn();

describe('ManualAction', () => {
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  });

  it('copies exactly the command and says so', async () => {
    render(<ManualAction action="pnpm store prune" />);
    expect(screen.getByText('pnpm store prune').tagName).toBe('CODE');

    fireEvent.click(screen.getByRole('button', { name: 'Copy command pnpm store prune' }));
    expect(writeText).toHaveBeenCalledExactlyOnceWith('pnpm store prune');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('says when the command could not be copied', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    render(<ManualAction action="pnpm store prune" />);
    fireEvent.click(screen.getByRole('button', { name: /^Copy command/ }));
    expect(await screen.findByText('Failed')).toBeInTheDocument();
  });

  it('keeps what is not a command as text', () => {
    render(<ManualAction action="Android Studio > Device Manager" />);
    expect(screen.getByText(/Android Studio > Device Manager/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['go clean -modcache', true],
    ['sdkmanager --uninstall <package>', true],
    ['Xcode > Window > Organizer', false],
    ['Finder, after you checked its contents', false],
  ])('tells whether %s is a command', (action, expected) => {
    expect(isCommand(action)).toBe(expected);
  });
});
