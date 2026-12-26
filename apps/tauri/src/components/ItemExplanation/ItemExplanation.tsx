import { useTranslate } from '../../i18n/language';
import { openWebPage } from '../../lib/tauri';
import type { Explanation } from '../../types/review';
import { BookIcon } from '../icons';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

/** What an item is, where it is used, and what removing it leads to. */
export function ItemExplanation({ explanation }: { explanation: Explanation }) {
  const t = useTranslate();
  const rows = [
    ['What it is', explanation.what],
    ['Used for', explanation.usedFor],
    ['After removing it', explanation.afterRemoval],
    ['How to remove it', explanation.howToRemove],
  ] as const;

  return (
    <section
      className="item-explanation"
      aria-label={t('About {name}', { name: explanation.name })}
    >
      <p className="item-explanation-title">
        <strong>{explanation.name}</strong> <span>{explanation.maker}</span>
        {explanation.nameOnly ? <Badge tone="warning">{t('Only the name matches')}</Badge> : null}
      </p>
      <dl>
        {rows.map(([label, text]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>{t(text)}</dd>
          </div>
        ))}
      </dl>
      <Button
        variant="ghost"
        size="xs"
        title={explanation.source}
        onClick={() => void openWebPage(explanation.source)}
      >
        <BookIcon />
        {t('Source, checked on {date}', { date: explanation.checked })}
      </Button>
    </section>
  );
}
