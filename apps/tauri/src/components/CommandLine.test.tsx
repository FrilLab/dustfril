import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isCommand } from '../model/command';
import { typeInTerminal } from '../lib/tauri';
import { CommandLine, ManualAction } from './CommandLine';
import { ToastMessage } from './ToastMessage';

vi.mock('../lib/tauri', () => ({ typeInTerminal: vi.fn() }));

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

  it('types the command in a terminal, in its folder, and says that nothing runs yet', async () => {
    vi.mocked(typeInTerminal).mockReset().mockResolvedValue('typed');
    render(<CommandLine command="cargo machete" directory="/work" />);
    const button = screen.getByRole('button', { name: 'Type in a terminal cargo machete' });
    expect(button).toHaveAccessibleDescription('Nothing runs until you press Enter there.');
    fireEvent.click(button);
    await waitFor(() =>
      expect(typeInTerminal).toHaveBeenCalledExactlyOnceWith('cargo machete', '/work'),
    );
    // What the user copied stays as it is.
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies the command where the terminal could only be opened', async () => {
    vi.mocked(typeInTerminal).mockReset().mockResolvedValue('opened');
    render(
      <>
        <CommandLine command="pnpm store prune" />
        <ToastMessage />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Type in a terminal/ }));
    expect(await screen.findByText(/The command is copied, so paste it/)).toBeInTheDocument();
    expect(typeInTerminal).toHaveBeenCalledWith('pnpm store prune', null);
    expect(writeText).toHaveBeenCalledExactlyOnceWith('pnpm store prune');
  });

  it('says when no terminal could be opened', async () => {
    vi.mocked(typeInTerminal).mockReset().mockRejectedValue('No terminal');
    render(<CommandLine command="pnpm store prune" />);
    fireEvent.click(screen.getByRole('button', { name: /^Type in a terminal/ }));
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
