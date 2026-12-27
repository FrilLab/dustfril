import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PartialNotice } from './OperationNotice';
import { SummaryLine } from './SectionHeader';

describe('PartialNotice', () => {
  it('shows a single reason at once', () => {
    render(<PartialNotice title="Not everything was checked" reasons={['No access']} />);
    expect(screen.getByText('No access')).toBeVisible();
  });

  it('folds several reasons but keeps the title in view', () => {
    render(<PartialNotice title="Not everything was checked" reasons={['No access', 'Too large']} />);
    expect(screen.getByText('Not everything was checked')).toBeVisible();
    expect(screen.getByText('No access')).not.toBeVisible();
    expect(screen.getByText('Too large')).toBeInTheDocument();
  });
});

describe('SummaryLine', () => {
  it('names each number', () => {
    render(<SummaryLine label="Results" items={[{ label: 'Findings', value: 3 }]} />);
    expect(screen.getByRole('region', { name: 'Results' })).toHaveTextContent('Findings3');
  });
});
