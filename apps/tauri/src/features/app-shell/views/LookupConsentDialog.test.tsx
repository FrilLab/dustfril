import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LookupConsentDialog } from './LookupConsentDialog';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn().mockResolvedValue(undefined),
  previewVulnerabilityLookup: vi.fn().mockResolvedValue({
    packages: [
      { ecosystem: 'npm', name: 'uuid', version: '9.0.0', lockfiles: [] },
      { ecosystem: 'crates.io', name: 'uuid', version: '1.8.0', lockfiles: [] },
    ],
    withheld: [],
    lockfiles: [],
    unchecked: [],
    fingerprint: 'list-1',
  }),
}));

it('keeps back a package of one registry when the other has the same name', async () => {
  const onAgree = vi.fn();
  render(<LookupConsentDialog options={{ root: '/workspace', ecosystems: [] }} onAgree={onAgree} onClose={vi.fn()} />);

  fireEvent.click(await screen.findByRole('checkbox', { name: 'npm' }));
  fireEvent.click(screen.getByRole('button', { name: 'Agree and send (1)' }));

  expect(onAgree).toHaveBeenCalledExactlyOnceWith({
    fingerprint: 'list-1',
    leaveOut: [{ ecosystem: 'npm', name: 'uuid' }],
  });
});
