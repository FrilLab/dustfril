import { useEffect } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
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

it('closes with a press beside it, unless it asks for a decision or is locked', () => {
  const onClose = vi.fn();
  const press = (start: Element, end: Element) => {
    fireEvent.pointerDown(start);
    fireEvent.click(end);
  };
  const dialog = (props: { alert?: boolean; locked?: boolean }) => (
    <Dialog labelledBy="title" onClose={onClose} {...props}>
      <h2 id="title">Title</h2>
    </Dialog>
  );
  const { rerender } = render(dialog({ alert: true }));
  const title = screen.getByText('Title');
  const beside = document.querySelector('.dialog-backdrop')!;

  press(beside, beside);
  rerender(dialog({ locked: true }));
  press(beside, beside);
  rerender(dialog({}));
  press(title, title);
  // Text that is marked with the mouse can end beside the dialog.
  press(title, beside);
  expect(onClose).not.toHaveBeenCalled();

  press(beside, beside);
  expect(onClose).toHaveBeenCalledTimes(1);
});
