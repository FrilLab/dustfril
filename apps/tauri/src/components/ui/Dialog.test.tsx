import { useEffect } from 'react';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Dialog } from './Dialog';

it('holds the focus before anything can react to the page', () => {
  let focused: Element | null = null;
  function Content() {
    // Effects of the content run before those of the dialog around it.
    useEffect(() => {
      focused = document.activeElement;
    }, []);
    return (
      <button type="button" data-autofocus>
        Cancel
      </button>
    );
  }

  const { getByRole } = render(
    <Dialog labelledBy="title" onClose={() => undefined}>
      <h2 id="title">Title</h2>
      <Content />
    </Dialog>,
  );

  expect(focused).toBe(getByRole('button', { name: 'Cancel' }));
});
