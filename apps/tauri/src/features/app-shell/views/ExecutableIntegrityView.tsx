import { useMemo, useState } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { StoppedNotice } from '../../../components/OperationNotice';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatDate } from '../../../lib/format';
import type {
  IntegrityCheck,
  IntegrityStatus,
  SignatureReport,
  SignatureStatus,
} from '../../../types/workflow';
import {
  defaultIntegrityTools,
  type ExecutableIntegrityState,
} from '../hooks/useExecutableIntegrity';

const integrityStatusLabels: Record<IntegrityStatus, string> = {
  newBaseline: 'New baseline',
  unchanged: 'Unchanged',
  contentChanged: 'Content changed',
  resolvedPathChanged: 'Resolved path changed',
  missing: 'Missing',
  inspectionFailed: 'Inspection failed',
};

const signatureStatusLabels: Record<SignatureStatus, string> = {
  valid: 'Valid',
  unsigned: 'Unsigned',
  invalid: 'Invalid',
  unsupported: 'Unsupported',
  inspectionFailed: 'Inspection failed',
};

const signaturePlatformLabels = {
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  other: 'Other',
} as const;

export function ExecutableIntegrityView({
  integrity,
}: {
  integrity: ExecutableIntegrityState;
}) {
  const t = useTranslate();
  const [selectedTools, setSelectedTools] = useState(defaultIntegrityTools);
  const [customTool, setCustomTool] = useState('');

  const toolChoices = useMemo(
    () => [
      ...defaultIntegrityTools,
      ...selectedTools.filter((tool) => !defaultIntegrityTools.includes(tool)),
    ],
    [selectedTools],
  );

  function toggleTool(tool: string) {
    setSelectedTools((current) =>
      current.includes(tool) ? current.filter((value) => value !== tool) : [...current, tool],
    );
  }

  function addCustomTool() {
    const tool = customTool.trim();
    if (!tool) {
      return;
    }

    setSelectedTools((current) => (current.includes(tool) ? current : [...current, tool]));
    setCustomTool('');
  }

  return (
    <div className="view-scroll integrity-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>{t('Executable Integrity')}</h1>
          <p className="view-subtitle">
            {t(
              'Compare developer tools with the local baseline. DustFril looks in PATH and the usual install folders. Reads metadata and bytes only; never launches a tool.',
            )}
          </p>
        </div>
        <div className="view-header-actions">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSelectedTools(defaultIntegrityTools)}
            disabled={integrity.busy}
          >
            {t('Restore defaults')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void integrity.scan(selectedTools)}
            disabled={integrity.busy || selectedTools.length === 0}
          >
            {t(integrity.busy ? 'Scanning…' : 'Run integrity scan')}
          </Button>
        </div>
      </header>

      <section className="integrity-tool-bar" aria-label={t('Executable integrity scan controls')}>
        <div className="view-section-header">
          <span className="control-label">{t('Tools to inspect')}</span>
          <span className="view-section-meta">
            {countLabel(t, selectedTools.length, '{count} tool selected', '{count} tools selected')}
          </span>
        </div>

        <div className="integrity-tool-grid">
          {toolChoices.map((tool) => (
            <label className="integrity-tool-option" key={tool}>
              <input
                type="checkbox"
                checked={selectedTools.includes(tool)}
                onChange={() => toggleTool(tool)}
                disabled={integrity.busy}
              />
              <span>{tool}</span>
            </label>
          ))}
        </div>

        <div className="integrity-custom-row">
          <label htmlFor="integrity-custom-tool" className="control-label">
            {t('Additional tool name or path')}
          </label>
          <input
            id="integrity-custom-tool"
            value={customTool}
            onChange={(event) => setCustomTool(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addCustomTool();
              }
            }}
            placeholder={t('/path/to/tool or tool-name')}
            disabled={integrity.busy}
            spellCheck={false}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={addCustomTool}
            disabled={integrity.busy || !customTool.trim()}
          >
            {t('Add')}
          </Button>
        </div>
      </section>

      <IntegrityScanContent integrity={integrity} />
    </div>
  );
}

function IntegrityScanContent({ integrity }: { integrity: ExecutableIntegrityState }) {
  const t = useTranslate();
  const { operation, result } = integrity;
  if (!result && operation.status === 'idle') {
    return (
      <AsyncStatePanel
        status="idle"
        title="Ready to inspect"
        description="Run an explicit scan to establish or compare the local executable-integrity baseline."
      />
    );
  }

  if (!result && operation.status === 'loading') {
    return (
      <AsyncStatePanel
        status="loading"
        title="Inspecting developer tools"
        description="DustFril is resolving paths, reading metadata, hashing bytes, and collecting supported signature evidence."
      />
    );
  }

  if (!result && operation.status === 'stopped') {
    return <StoppedNotice hasPrevious={false} />;
  }

  if (!result && operation.status === 'error') {
    return (
      <AsyncStatePanel
        status="error"
        title="Integrity scan failed"
        description="The executable-integrity scan could not be completed."
        error={operation.error}
      />
    );
  }

  if (!result || result.checks.length === 0) {
    return (
      <AsyncStatePanel
        status="empty"
        title="No tools inspected"
        description="Select at least one supported developer tool and run the scan again."
      />
    );
  }

  return (
    <section className="view-section view-section-first" aria-label={t('Executable integrity results')}>
      {operation.status === 'loading' ? (
        <StatusBanner tone="info" role="status">
          {t('Comparing a new scan with the previous result…')}
        </StatusBanner>
      ) : null}
      {operation.status === 'stopped' ? <StoppedNotice hasPrevious /> : null}
      {operation.status === 'error' ? (
        <StatusBanner tone="danger" role="status">
          {t(
            'The latest scan failed: {error}. The result below is from the previous completed scan.',
            { error: translateMessage(t, operation.error) },
          )}
        </StatusBanner>
      ) : null}

      {integrity.acceptError ? (
        <StatusBanner tone="danger" role="alert">
          {t('The change was not accepted: {error}', {
            error: translateMessage(t, integrity.acceptError),
          })}
        </StatusBanner>
      ) : null}

      <IntegritySummary checks={result.checks} />

      <StatusBanner tone="neutral" role="status">
        {t(
          'A changed path or hash is integrity evidence for review, not proof of malware or compromise. Unsigned, invalid, and unsupported signature states are reported as evidence only. A change is reported again on every scan until you accept it.',
        )}
      </StatusBanner>

      <div className="disclosure-list">
        {result.checks.map((check) => (
          <IntegrityCheckRow
            check={check}
            busy={integrity.busy}
            onAccept={integrity.accept}
            key={`${check.requestedTool}-${check.observation?.resolvedPath ?? check.status}`}
          />
        ))}
      </div>
    </section>
  );
}

function IntegritySummary({ checks }: { checks: IntegrityCheck[] }) {
  const t = useTranslate();
  const changed = checks.filter(
    (check) => check.status === 'contentChanged' || check.status === 'resolvedPathChanged',
  ).length;
  const unavailable = checks.filter(
    (check) => check.status === 'missing' || check.status === 'inspectionFailed',
  ).length;
  const signatureReview = checks.filter(
    (check) =>
      check.signature &&
      ['unsigned', 'invalid', 'inspectionFailed'].includes(check.signature.status),
  ).length;

  return (
    <div className="summary-strip" aria-live="polite">
      <div className="summary-cell">
        <span className="summary-cell-label">{t('Checked')}</span>
        <strong className="summary-cell-value">
          {countLabel(t, checks.length, '{count} tool checked', '{count} tools checked')}
        </strong>
      </div>
      <div className="summary-cell">
        <span className="summary-cell-label">{t('Path / content changes')}</span>
        <strong className="summary-cell-value">{changed}</strong>
      </div>
      <div className="summary-cell">
        <span className="summary-cell-label">{t('Unavailable')}</span>
        <strong className="summary-cell-value">{unavailable}</strong>
      </div>
      <div className="summary-cell">
        <span className="summary-cell-label">{t('Signature review')}</span>
        <strong className="summary-cell-value">{signatureReview}</strong>
      </div>
    </div>
  );
}

function IntegrityCheckRow({
  check,
  busy,
  onAccept,
}: {
  check: IntegrityCheck;
  busy: boolean;
  onAccept: ExecutableIntegrityState['accept'];
}) {
  const t = useTranslate();
  const current = check.observation;
  const previous = check.previousObservation;
  const changed = check.status === 'contentChanged' || check.status === 'resolvedPathChanged';
  const needsAttention =
    changed ||
    check.status === 'inspectionFailed' ||
    check.signature?.status === 'invalid';

  return (
    <details className="disclosure-item" open={needsAttention}>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <h2 className="mono" style={{ margin: 0, fontSize: '13px', fontWeight: 600 }}>
            {check.requestedTool}
          </h2>
          <span className="disclosure-summary-sub mono">
            {current?.resolvedPath ?? t('Not resolved')}
          </span>
        </span>
        <span className="disclosure-summary-meta">
          <Badge tone={integrityTone(check.status)}>{t(integrityStatusLabels[check.status])}</Badge>
          {check.signature ? (
            <Badge tone={signatureTone(check.signature.status)}>
              {t(signatureStatusLabels[check.signature.status])}
            </Badge>
          ) : null}
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>

      <div className="disclosure-body">
        <dl className="kv-grid">
          <Evidence label="Resolved path" value={current?.resolvedPath ?? t('Not resolved')} mono />
          <Evidence label="Canonical target" value={current?.canonicalPath ?? t('Not available')} mono />
          {current?.symlinkTarget ? (
            <Evidence label="Symlink target" value={current.symlinkTarget} mono />
          ) : null}
          {previous ? (
            <Evidence label="Previous resolved path" value={previous.resolvedPath} mono />
          ) : null}
          {current ? <Evidence label="Observed at" value={formatDate(Date.parse(current.observedAt), t)} /> : null}
          {current ? <Evidence label="Size" value={formatBytes(current.sizeBytes)} /> : null}
        </dl>

        {current ? (
          <div>
            <span className="control-label">{t('Current SHA-256')}</span>
            <code className="evidence-code" title={current.sha256}>
              {current.sha256}
            </code>
          </div>
        ) : null}

        {previous ? (
          <div>
            <span className="control-label">{t('Previous SHA-256')}</span>
            <code className="evidence-code" title={previous.sha256}>
              {previous.sha256}
            </code>
          </div>
        ) : null}

        {check.failure ? (
          <StatusBanner tone="warning" role="status">
            <strong>{check.failure.kind}:</strong> {translateMessage(t, check.failure.message)}
          </StatusBanner>
        ) : null}

        {changed && current ? (
          <div className="integrity-accept">
            <p className="muted-copy">
              {t(
                'Accept it only if you know why it changed, for example after an update. This path and hash become the new baseline.',
              )}
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void onAccept(current)}
              disabled={busy}
              aria-label={t('Accept the change of {tool}', { tool: check.requestedTool })}
            >
              {t('Accept this change')}
            </Button>
          </div>
        ) : null}

        <SignatureEvidence report={check.signature} />
      </div>
    </details>
  );
}

function SignatureEvidence({ report }: { report?: SignatureReport }) {
  const t = useTranslate();
  if (!report) {
    return (
      <p className="muted-copy">
        {t('No signature result is available because the target could not be inspected.')}
      </p>
    );
  }

  return (
    <div className="view-section">
      <div className="view-section-header">
        <span className="control-label">
          {t('Signature evidence')} · {t(signaturePlatformLabels[report.platform])}
        </span>
        <Badge tone={signatureTone(report.status)}>{t(signatureStatusLabels[report.status])}</Badge>
      </div>
      <dl className="kv-grid">
        {report.signer ? <Evidence label="Signer / publisher" value={report.signer} /> : null}
        {report.teamIdentifier ? (
          <Evidence label="Team identifier" value={report.teamIdentifier} mono />
        ) : null}
        {report.verificationCode !== undefined ? (
          <Evidence label="Verification code" value={String(report.verificationCode)} mono />
        ) : null}
        {report.verificationMessage ? (
          <Evidence label="Verifier message" value={translateMessage(t, report.verificationMessage)} />
        ) : null}
      </dl>
      {report.failure ? (
        <p className="muted-copy">
          {report.failure.kind}: {translateMessage(t, report.failure.message)}
        </p>
      ) : null}
    </div>
  );
}

function Evidence({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  const t = useTranslate();
  return (
    <div className="kv-item">
      <dt>{t(label)}</dt>
      <dd className={mono ? 'mono' : undefined}>{value}</dd>
    </div>
  );
}

function integrityTone(status: IntegrityStatus): BadgeTone {
  switch (status) {
    case 'unchanged':
      return 'success';
    case 'newBaseline':
      return 'info';
    case 'contentChanged':
    case 'resolvedPathChanged':
      return 'warning';
    case 'missing':
      return 'neutral';
    case 'inspectionFailed':
      return 'danger';
  }
}

function signatureTone(status: SignatureStatus): BadgeTone {
  switch (status) {
    case 'valid':
      return 'success';
    case 'unsigned':
      return 'warning';
    case 'invalid':
    case 'inspectionFailed':
      return 'danger';
    case 'unsupported':
      return 'neutral';
  }
}
