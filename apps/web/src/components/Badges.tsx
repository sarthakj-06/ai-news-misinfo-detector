import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Scale,
  HelpCircle,
  MinusCircle,
  Clock,
  Loader2,
  Ban,
} from 'lucide-react';
import { Badge } from './ui';

type Tone = 'supported' | 'contradicted' | 'partial' | 'disputed' | 'insufficient' | 'info' | 'neutral';

const STATUS_META: Record<string, { tone: Tone; icon?: typeof Clock }> = {
  QUEUED: { tone: 'insufficient', icon: Clock },
  PROCESSING: { tone: 'info', icon: Loader2 },
  COMPLETED: { tone: 'supported', icon: CheckCircle2 },
  PARTIAL: { tone: 'partial', icon: AlertTriangle },
  FAILED: { tone: 'contradicted', icon: XCircle },
  CANCELLED: { tone: 'neutral', icon: Ban },
  INTERRUPTED: { tone: 'partial', icon: AlertTriangle },
};

const LABEL_META: Record<string, { tone: Tone; icon: typeof CheckCircle2 }> = {
  SUPPORTED: { tone: 'supported', icon: CheckCircle2 },
  CONTRADICTED: { tone: 'contradicted', icon: XCircle },
  PARTIALLY_SUPPORTED: { tone: 'partial', icon: AlertTriangle },
  DISPUTED: { tone: 'disputed', icon: Scale },
  INSUFFICIENT_EVIDENCE: { tone: 'insufficient', icon: HelpCircle },
  NOT_VERIFIABLE: { tone: 'neutral', icon: MinusCircle },
};

const REL_TONE: Record<string, Tone> = {
  SUPPORTS: 'supported',
  CONTRADICTS: 'contradicted',
  CONTEXT: 'info',
};

const STRENGTH_TONE: Record<string, Tone> = {
  HIGH: 'supported',
  MODERATE: 'partial',
  LOW: 'insufficient',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const meta = STATUS_META[status] ?? { tone: 'neutral' as Tone };
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone}>
      {Icon && (
        <Icon
          className={`w-3.5 h-3.5 shrink-0 ${status === 'PROCESSING' ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
      )}
      {t(`investigation.status.${status}`, status)}
    </Badge>
  );
}

export function LabelBadge({ label, size = 'sm' }: { label: string; size?: 'sm' | 'md' }) {
  const { t } = useTranslation();
  const meta = LABEL_META[label] ?? { tone: 'neutral' as Tone, icon: HelpCircle };
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone} size={size}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {t(`assessment.label.${label}`, label)}
    </Badge>
  );
}

export function StrengthBadge({ strength }: { strength: string }) {
  const { t } = useTranslation();
  return (
    <Badge tone={STRENGTH_TONE[strength] ?? 'neutral'}>
      {t(`assessment.strength.${strength}`, strength)}
    </Badge>
  );
}

export function RelationshipBadge({ relationship }: { relationship: string }) {
  const { t } = useTranslation();
  return (
    <Badge tone={REL_TONE[relationship] ?? 'neutral'}>
      {t(`evidence.relationship.${relationship}`, relationship)}
    </Badge>
  );
}
