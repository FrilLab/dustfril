import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import entries from '../../../../../crates/core/src/dictionary/entries.json';
import { ja, ko } from '../../i18n/dictionaries';
import { openWebPage } from '../../lib/tauri';
import { ItemExplanation } from './ItemExplanation';

vi.mock('../../lib/tauri', () => ({ openWebPage: vi.fn() }));

describe('ItemExplanation', () => {
  it('has a translation for every text of the dictionary', () => {
    const texts = entries.flatMap(({ what, usedFor, afterRemoval, howToRemove }) => [
      what,
      usedFor,
      afterRemoval,
      howToRemove,
    ]);
    for (const dictionary of [ko, ja]) {
      expect(texts.filter((text) => !(text in dictionary))).toEqual([]);
    }
  });

  it('says when only the name matches, and opens the source only when asked', () => {
    const { rerender } = render(<ItemExplanation explanation={{ ...entries[0], nameOnly: true }} />);
    expect(screen.getByText('Only the name matches')).toBeVisible();
    expect(screen.getByText(entries[0].what)).toBeVisible();
    expect(openWebPage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Source, checked on 2026-12-25' }));
    expect(openWebPage).toHaveBeenCalledWith(entries[0].source);

    rerender(<ItemExplanation explanation={{ ...entries[0], nameOnly: false }} />);
    expect(screen.queryByText('Only the name matches')).toBeNull();
  });
});
