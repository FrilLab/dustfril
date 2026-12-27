import { useMemo, useState } from 'react';
import { IconButton } from '../../../components/ui/IconButton';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ChevronDownIcon, PlusIcon, UndoIcon } from '../../../components/icons';
import { ItemRow } from '../../../components/ItemRow';
import { PathActions } from '../../../components/PathActions';
import { StoppedNotice } from '../../../components/OperationNotice';
import { ScanHeader } from '../../../components/ScanHeader';
import { SummaryLine } from '../../../components/SectionHeader';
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
import { OPERATION_CANCELLED } from '../../../model/async';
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
      <ScanHeader
        titleId="executable-integrity-title"
        title="Executable Integrity"
        hint="Compare developer tools with the local baseline. DustFril looks in PATH and the usual install folders. Reads metadata and bytes only; never launches a tool."
        action="Run integrity scan"
        idle="Run an explicit scan to establish or compare the local executable-integrity baseline."
        scan={{
          review: integrity.result,
          running: integrity.busy,
          error: integrity.operation.status === 'stopped' ? OPERATION_CANCELLED : null,
        }}
        disabled={integrity.busy || selectedTools.length === 0}
        summary={
          integrity.result?.checks.length ? (
            <IntegritySummary checks={integrity.result.checks} />
          ) : null
        }
        onScan={() => void integrity.scan(selectedTools)}
      />

      <details className="integrity-tool-bar">
        <summary>
          <ChevronDownIcon />
          {t('Tools to inspect')}
          <span className="view-section-meta">
            {countLabel(t, selectedTools.length, '{count} tool selected', '{count} tools selected')}
          </span>
        </summary>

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
          <IconButton
            label={t('Add')}
            icon={<PlusIcon />}
            onClick={addCustomTool}
            disabled={integrity.busy || !customTool.trim()}
          />
          <IconButton
            label={t('Restore defaults')}
            icon={<UndoIcon />}
            onClick={() => setSelectedTools(defaultIntegrityTools)}
            disabled={integrity.busy}
          />
        </div>
      </details>

      <IntegrityScanContent integrity={integrity} />
    </div>
  );
}

function IntegrityScanContent({ integrity }: { integrity: ExecutableIntegrityState }) {
  const t = useTranslate();
  const { operation, result } = integrity;
  if (!result && operation.status === 'idle') {
    return null;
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
    return <StoppedNotice />;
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

      {result.checks.some(needsAttention) ? (
        <StatusBanner tone="neutral" role="status">
          {t(
            'A changed path or hash is integrity evidence for review, not proof of malware or compromise. Unsigned, invalid, and unsupported signature states are reported as evidence only. A change is reported again on every scan until you accept it.',
          )}
        </StatusBanner>
      ) : null}

      <div className="review-table">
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
  const changed = checks.filter(isChanged).length;
  const unavailable = checks.filter(
    (check) => check.status === 'missing' || check.status === 'inspectionFailed',
  ).length;
  const signatureReview = checks.filter(
    (check) =>
      check.signature &&
      ['unsigned', 'invalid', 'inspectionFailed'].includes(check.signature.status),
  ).length;

  return (
    <SummaryLine
      label="Executable integrity summary"
      items={[
        { label: 'Checked', value: checks.length },
        { label: 'Path / content changes', value: changed },
        { label: 'Unavailable', value: unavailable },
        { label: 'Signature review', value: signatureReview },
      ]}
    />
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
  const signature = check.signature?.status;

  return (
    <ItemRow
      title={<h2 className="mono">{check.requestedTool}</h2>}
      note={
        <span className="mono">
          {current?.resolvedPath ??
            (check.failure ? translateMessage(t, check.failure.message) : t('Not resolved'))}
        </span>
      }
      meta={
        <>
          {check.status === 'unchanged' || check.status === 'newBaseline' ? (
            <small>{t(integrityStatusLabels[check.status])}</small>
          ) : (
            <Badge tone={integrityTone(check.status)}>
              {t(integrityStatusLabels[check.status])}
            </Badge>
          )}
          {/* A valid signature is in the details. Only the others need a look. */}
          {signature && signature !== 'valid' && signature !== 'unsupported' ? (
            <Badge tone={signatureTone(signature)}>{t(signatureStatusLabels[signature])}</Badge>
          ) : null}
        </>
      }
      // An executable is only shown. Opening it would run it.
      actions={current ? <PathActions path={current.resolvedPath} /> : null}
    >
      <dl className="kv-grid">
        {/* The path on the row says it already when nothing differs from it. */}
        {current && current.canonicalPath !== current.resolvedPath ? (
          <Evidence label="Canonical target" value={current.canonicalPath} mono />
        ) : null}
        {current?.symlinkTarget ? (
          <Evidence label="Symlink target" value={current.symlinkTarget} mono />
        ) : null}
        {previous && previous.resolvedPath !== current?.resolvedPath ? (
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

      {check.failure && current ? (
        <StatusBanner tone="warning" role="status">
          <strong>{check.failure.kind}:</strong> {translateMessage(t, check.failure.message)}
        </StatusBanner>
      ) : null}

      {isChanged(check) && current ? (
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
    </ItemRow>
  );
}

function isChanged({ status }: IntegrityCheck) {
  return status === 'contentChanged' || status === 'resolvedPathChanged';
}

function needsAttention(check: IntegrityCheck) {
  return isChanged(check) || check.signature?.status === 'invalid';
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
          <Evidence label="Verification code" value={String(report.verificationCode)} />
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
