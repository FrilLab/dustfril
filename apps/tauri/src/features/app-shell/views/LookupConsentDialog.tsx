import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount } from '../../../lib/format';
import { cancelOperation, previewVulnerabilityLookup } from '../../../lib/tauri';
import { relativePath } from '../../../model/presentation';
import type { RunOptions } from '../../../types/workflow';
import type {
  ResolvedPackage,
  VulnerabilityLookupConsent,
  VulnerabilityLookupPreview,
  WithheldReason,
} from '../../../types/vulnerability';

const withheldLabels: Record<WithheldReason, string> = {
  otherSource: 'From Git, a URL, or another registry',
  privateRegistry: 'Your settings name another registry',
  unknownRegistry: 'The registry in your settings could not be determined',
  ownScope: 'Same scope as your project, so possibly private',
};

/** Shows exactly what a lookup sends. Opening it sends nothing. */
export function LookupConsentDialog({
  options,
  onAgree,
  onClose,
}: {
  options: RunOptions;
  onAgree: (consent: VulnerabilityLookupConsent) => void;
  onClose: () => void;
}) {
  const t = useTranslate();
  const [preview, setPreview] = useState<VulnerabilityLookupPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const operationId = crypto.randomUUID();
    let current = true;
    previewVulnerabilityLookup(options, operationId)
      .then((result) => current && setPreview(result))
      .catch((invokeError) => current && setError(String(invokeError)));
    return () => {
      current = false;
      void cancelOperation(operationId).catch(() => undefined);
    };
  }, []);

  const groups = useMemo(() => groupPackages(preview?.packages ?? []), [preview]);
  const sent = groups.filter(([group]) => !leftOut.has(group));
  const count = sent.reduce((total, [, packages]) => total + packages.length, 0);

  function agree() {
    if (preview && count) {
      // The same name can be on both registries, so each one is named with its own.
      const kept = new Map(
        groups
          .filter(([group]) => leftOut.has(group))
          .flatMap(([, packages]) => packages)
          .map(({ ecosystem, name }) => [`${ecosystem} ${name}`, { ecosystem, name }]),
      );
      onAgree({
        fingerprint: preview.fingerprint,
        leaveOut: [...kept.values()],
      });
    }
  }

  return (
    <Dialog labelledBy="lookup-consent-title" alert onClose={onClose}>
      <div className="dialog-header">
        <h2 id="lookup-consent-title">{t('Check what is sent to OSV.dev')}</h2>
      </div>
      <p className="dialog-copy">
        {t(
          'OSV.dev is a public vulnerability database on the internet. It receives the ecosystem, name, and version of the packages you agree to below, but no code and no paths. Nothing has been sent yet.',
        )}
      </p>
      {error ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, error)}
        </StatusBanner>
      ) : preview ? (
        <>
          {groups.length ? (
            <div className="dialog-paths">
              {groups.map(([group, packages]) => (
                <PackageGroup
                  key={group}
                  name={group}
                  packages={packages}
                  checked={!leftOut.has(group)}
                  onChange={(checked) =>
                    setLeftOut((current) => {
                      const next = new Set(current);
                      if (checked) {
                        next.delete(group);
                      } else {
                        next.add(group);
                      }
                      return next;
                    })
                  }
                />
              ))}
            </div>
          ) : (
            <StatusBanner tone="neutral">
              {t('No package that is known to be public was found, so there is nothing to look up.')}
            </StatusBanner>
          )}
          {preview.withheld.length ? (
            <details className="lookup-group">
              <summary>
                {t('Never sent: {count}', { count: formatCount(preview.withheld.length) })}
              </summary>
              <ul>
                {preview.withheld.map(({ ecosystem, name, version, reason }) => (
                  <li key={`${ecosystem}-${name}-${version}`}>
                    <span className="mono">{`${name}@${version}`}</span>
                    <small>{t(withheldLabels[reason])}</small>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {preview.unchecked.length ? (
            <details className="lookup-group">
              <summary>
                {t('Not read: {count}', { count: formatCount(preview.unchecked.length) })}
              </summary>
              <ul>
                {preview.unchecked.map((notice, index) => (
                  <li key={`${notice.path}-${index}`}>
                    <span className="mono" title={notice.path}>
                      {relativePath(options.root ?? '', notice.path)}
                    </span>
                    <small>{translateMessage(t, notice.reason)}</small>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : (
        <p className="muted-copy" role="status">
          {t('Reading lockfiles…')}
        </p>
      )}
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose} data-autofocus>
          {t('Cancel')}
        </Button>
        <Button variant="primary" onClick={agree} disabled={!count}>
          {t('Agree and send ({count})', { count: formatCount(count) })}
        </Button>
      </div>
    </Dialog>
  );
}

function PackageGroup({
  name,
  packages,
  checked,
  onChange,
}: {
  name: string;
  packages: ResolvedPackage[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  // A lockfile can hold thousands of packages.
  const [open, setOpen] = useState(false);

  return (
    <div className="lookup-group">
      <input
        type="checkbox"
        aria-label={name}
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <span className="mono">{name}</span> ({formatCount(packages.length)})
        </summary>
        {open ? (
          <ul>
            {packages.map(({ name: packageName, version }) => (
              <li key={`${packageName}-${version}`}>
                <span className="mono">{`${packageName}@${version}`}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </details>
    </div>
  );
}

/** Scopes tell the most about an owner, so each one can be left out. */
function groupPackages(packages: ResolvedPackage[]): [string, ResolvedPackage[]][] {
  const groups = new Map<string, ResolvedPackage[]>();
  for (const item of packages) {
    const group = item.name.startsWith('@') ? `${item.name.split('/')[0]}/…` : item.ecosystem;
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  return [...groups];
}
