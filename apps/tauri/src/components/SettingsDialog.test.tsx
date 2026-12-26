import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { ThemeProvider } from '../theme/ThemeProvider';
import { SettingsDialog } from './SettingsDialog';

vi.mock('../lib/tauri', () => ({
  exportReport: vi.fn(),
  loadDiagnostics: vi.fn().mockResolvedValue(null),
}));

afterEach(() => localStorage.clear());

function open() {
  render(
    <LanguageProvider>
      <ThemeProvider>
        <SettingsDialog
          preferences={{ workspaces: [], exclusions: [], kept: [], thresholds: [] }}
          error={null}
          onChange={vi.fn()}
          onClose={vi.fn()}
        />
      </ThemeProvider>
    </LanguageProvider>,
  );
}

it('switches between light and dark themes', () => {
  open();
  const theme = screen.getByRole('combobox', { name: 'Color theme' });
  fireEvent.change(theme, { target: { value: 'dark' } });
  expect(document.documentElement.dataset.theme).toBe('dark');
  fireEvent.change(theme, { target: { value: 'light' } });
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('changes the language of the app at once', () => {
  open();
  fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), {
    target: { value: 'ko' },
  });
  expect(screen.getByRole('heading', { name: '설정' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: '언어' }), { target: { value: 'en' } });
  expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
});
