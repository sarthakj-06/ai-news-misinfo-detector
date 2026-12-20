import { useTranslation } from 'react-i18next';

const STATUS_STYLES: Record<string, string> = {
  QUEUED: 'bg-slate-100 text-slate-700 border-slate-200',
  PROCESSING: 'bg-blue-50 text-blue-700 border-blue-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  INTERRUPTED: 'bg-orange-50 text-orange-700 border-orange-200',
};

const LABEL_STYLES: Record<string, string> = {
  SUPPORTED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CONTRADICTED: 'bg-red-50 text-red-800 border-red-200',
  PARTIALLY_SUPPORTED: 'bg-amber-50 text-amber-800 border-amber-200',
  DISPUTED: 'bg-purple-50 text-purple-800 border-purple-200',
  INSUFFICIENT_EVIDENCE: 'bg-slate-100 text-slate-700 border-slate-200',
  NOT_VERIFIABLE: 'bg-zinc-100 text-zinc-700 border-zinc-200',
};

const REL_STYLES: Record<string, string> = {
  SUPPORTS: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CONTRADICTS: 'bg-red-50 text-red-700 border-red-200',
  CONTEXT: 'bg-sky-50 text-sky-700 border-sky-200',
};

const STRENGTH_STYLES: Record<string, string> = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MODERATE: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_STYLES[status] ?? 'bg-muted text-foreground border-border'}`}>
      {t(`investigation.status.${status}`, status)}
    </span>
  );
}

export function LabelBadge({ label }: { label: string }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${LABEL_STYLES[label] ?? 'bg-muted text-foreground border-border'}`}>
      {t(`assessment.label.${label}`, label)}
    </span>
  );
}

export function StrengthBadge({ strength }: { strength: string }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${STRENGTH_STYLES[strength] ?? 'bg-muted text-foreground border-border'}`}>
      {t(`assessment.strength.${strength}`, strength)}
    </span>
  );
}

export function RelationshipBadge({ relationship }: { relationship: string }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${REL_STYLES[relationship] ?? 'bg-muted text-foreground border-border'}`}>
      {t(`evidence.relationship.${relationship}`, relationship)}
    </span>
  );
}
