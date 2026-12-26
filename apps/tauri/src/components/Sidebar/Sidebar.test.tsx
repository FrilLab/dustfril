import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { Sidebar, type SidebarEntry } from './Sidebar';

const entries: SidebarEntry[] = [
  {
    key: 'overview',
    title: 'Overview',
    description: 'Summary',
    count: null,
  },
  {
    key: 'workspace',
    title: 'Workspace',
    description: 'Artifacts',
    count: 2,
  },
  {
    key: 'caches',
    title: 'Caches',
    description: 'Developer caches',
    count: null,
  },
  {
    key: 'history',
    title: 'History',
    description: 'Activity',
    count: 3,
  },
];

describe('Sidebar information hierarchy', () => {
  it('renders primary navigation without a permanent Trash guidance note', () => {
    render(
      <ThemeProvider>
        <Sidebar
          entries={entries}
          activeCategory="workspace"
          onCategoryChange={vi.fn()} onOpenPalette={vi.fn()} onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Workspace/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByText('Trash is the default cleanup mode.')).not.toBeInTheDocument();
  });

  it('keeps the Workspace destination inactive while Caches is open', () => {
    render(
      <ThemeProvider>
        <Sidebar
          entries={entries}
          activeCategory="caches"
          onCategoryChange={vi.fn()} onOpenPalette={vi.fn()} onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(screen.getByRole('button', { name: 'Caches' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /^Workspace/ })).not.toHaveAttribute('aria-current');
  });

  it('switches between light and dark themes via the theme controls', () => {
    render(
      <ThemeProvider>
        <Sidebar
          entries={entries}
          activeCategory="overview"
          onCategoryChange={vi.fn()} onOpenPalette={vi.fn()} onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
