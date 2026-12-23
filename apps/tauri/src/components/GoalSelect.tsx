import { useState } from 'react';
import { useTranslate } from '../i18n/language';
import { formatBytes, formatCount } from '../lib/format';
import { suggestForGoal } from '../lib/tauri';
import { Button } from './ui/Button';

const GIB = 1024 ** 3;

type GoalSelectProps = {
  reviewId: string | null;
  disabled: boolean;
  onSelect: (candidateIds: string[]) => void;
};

/** Selects recommended items for a wanted amount. The user still reviews them. */
export function GoalSelect({ reviewId, disabled, onSelect }: GoalSelectProps) {
  const t = useTranslate();
  const [goal, setGoal] = useState('10');
  const [status, setStatus] = useState<string | null>(null);
  const bytes = Math.round(Number(goal) * GIB);
  const valid = Number.isFinite(bytes) && bytes > 0;

  async function select() {
    if (!reviewId || !valid) {
      return;
    }
    try {
      const { candidateIds, expectedBytes, missingBytes } = await suggestForGoal(reviewId, bytes);
      onSelect(candidateIds);
      const size = formatBytes(expectedBytes);
      setStatus(
        missingBytes
          ? t(
              'Recommended items free only about {size}. Newer, shared, or uncertain items are not selected for you.',
              { size },
            )
          : t('Selected {count} items that free about {size}.', {
              count: formatCount(candidateIds.length),
              size,
            }),
      );
    } catch (error) {
      setStatus(String(error));
    }
  }

  return (
    <form
      className="goal-select"
      onSubmit={(event) => {
        event.preventDefault();
        void select();
      }}
    >
      <label>
        <span className="control-label">{t('Free up')}</span>{' '}
        <input
          type="number"
          min="0.1"
          step="any"
          value={goal}
          onChange={(event) => setGoal(event.currentTarget.value)}
        />{' '}
        GB
      </label>
      <Button type="submit" variant="ghost" size="sm" disabled={disabled || !reviewId || !valid}>
        {t('Select')}
      </Button>
      <span className="scope-meta" role="status">
        {status}
      </span>
    </form>
  );
}
