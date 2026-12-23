import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { reviewCandidate } from '../test/review';
import { DiskSize } from './DiskSize';

const { footprint } = reviewCandidate();

describe('DiskSize', () => {
  it('says when a folder could not be measured completely', () => {
    render(<DiskSize bytes={44} footprint={{ ...footprint, partial: true }} />);
    expect(screen.getByText('Not fully measured')).toBeInTheDocument();
  });

  it('shows the disk use of many small files and nothing for usual sizes', () => {
    const { container, rerender } = render(
      <DiskSize bytes={18432} footprint={{ ...footprint, allocatedBytes: 73728000 }} />,
    );
    expect(screen.getByText('70 MB on disk')).toBeInTheDocument();
    rerender(<DiskSize bytes={4096} footprint={footprint} />);
    expect(container).toBeEmptyDOMElement();
  });
});
