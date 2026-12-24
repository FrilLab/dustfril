import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openWebPage } from '../../lib/tauri';
import { canLookUp } from '../../model/review';
import { reviewCandidate } from '../../test/review';
import { WebLookup } from './WebLookup';

vi.mock('../../lib/tauri', () => ({ openWebPage: vi.fn() }));

const openForm = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Look it up on the web… Product' }));

beforeEach(() => {
  vi.mocked(openWebPage).mockReset().mockResolvedValue(undefined);
});

describe('WebLookup', () => {
  it('sends nothing before the words were shown and confirmed', () => {
    render(<WebLookup name="Product" words="Product macOS" />);
    openForm();
    expect(screen.getByRole('textbox', { name: 'Search words' })).toHaveValue('Product macOS');
    expect(openWebPage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Search in the browser' }));
    expect(openWebPage).toHaveBeenCalledExactlyOnceWith(
      'https://duckduckgo.com/?q=Product%20macOS',
    );
  });

  it('sends the words the user changed and nothing about the item', () => {
    render(<WebLookup name="Product" words="Product macOS" />);
    openForm();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: ' a&b=c #1 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search in the browser' }));
    expect(openWebPage).toHaveBeenCalledExactlyOnceWith(
      'https://duckduckgo.com/?q=a%26b%3Dc%20%231',
    );
  });

  it('needs words, and closing it sends nothing', () => {
    render(<WebLookup name="Product" words="" />);
    openForm();
    expect(screen.getByRole('button', { name: 'Search in the browser' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(openWebPage).not.toHaveBeenCalled();
  });

  it('is offered only without a clear verdict and an explanation', () => {
    const judged = (verdict: 'safe' | 'checkFirst' | 'unknown' | 'keep', explained = false) =>
      canLookUp(
        reviewCandidate({
          judgement: { kind: 'support', verdict, reason: '' },
          explanations: explained
            ? [
                {
                  name: 'Product',
                  maker: '',
                  what: '',
                  usedFor: '',
                  afterRemoval: '',
                  howToRemove: '',
                  source: '',
                  checked: '',
                  nameOnly: false,
                },
              ]
            : undefined,
        }),
      );
    expect(judged('unknown') && judged('checkFirst')).toBe(true);
    expect(judged('safe') || judged('keep') || judged('unknown', true)).toBe(false);
    expect(canLookUp(reviewCandidate())).toBe(false);
  });
});
