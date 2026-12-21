import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { cva, type VariantProps } from 'class-variance-authority';
import { X, AlertCircle, RotateCcw, Sun, Moon, Languages, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import { useTheme } from '../../lib/theme';

/* ── Brand Mark ─────────────────────────────────────────────── */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-primary-foreground shadow-sm shrink-0',
        className,
      )}
      aria-hidden="true"
    >
      <ShieldCheck className="w-5 h-5" />
    </span>
  );
}

/* ── Button ─────────────────────────────────────────────────── */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors whitespace-nowrap ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ' +
    'disabled:pointer-events-none disabled:opacity-50 select-none',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:opacity-90 shadow-sm',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        outline: 'border border-border bg-card text-foreground hover:bg-muted',
        ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
        destructive: 'bg-destructive text-destructive-foreground hover:opacity-90 shadow-sm',
      },
      size: {
        sm: 'min-h-[44px] sm:min-h-[36px] px-3 text-sm sm:text-xs',
        md: 'min-h-[44px] px-4 text-base sm:text-sm',
        lg: 'min-h-[48px] px-6 text-base',
        icon: 'min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

/* ── Card ───────────────────────────────────────────────────── */
export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('bg-card text-card-foreground border border-border rounded-xl shadow-soft', className)}
      {...props}
    />
  ),
);
Card.displayName = 'Card';

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-4 sm:p-5 border-b border-border', className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-base font-semibold tracking-tight text-foreground', className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm text-muted-foreground mt-0.5', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-4 sm:p-5', className)} {...props} />;
}

/* ── Form Controls ──────────────────────────────────────────── */
const fieldBase =
  'w-full rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground ' +
  'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={cn(fieldBase, 'min-h-[44px] px-3.5 py-2 text-base sm:text-sm', className)} {...props} />
  ),
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(fieldBase, 'px-3.5 py-2.5 text-base sm:text-sm min-h-[110px]', className)} {...props} />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select ref={ref} className={cn(fieldBase, 'min-h-[44px] px-3 py-2 text-base sm:text-sm', className)} {...props} />
));
Select.displayName = 'Select';

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('block text-sm font-medium text-foreground mb-1.5', className)} {...props} />;
}

/* ── Badge ──────────────────────────────────────────────────── */
export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap leading-none',
  {
    variants: {
      tone: {
        neutral: 'bg-muted text-foreground border-border',
        primary: 'bg-accent text-accent-foreground border-primary/20',
        supported: 'tone-supported',
        contradicted: 'tone-contradicted',
        partial: 'tone-partial',
        disputed: 'tone-disputed',
        insufficient: 'tone-insufficient',
        info: 'tone-info',
      },
      size: {
        sm: 'px-2.5 py-1 text-xs',
        md: 'px-3 py-1.5 text-xs',
      },
    },
    defaultVariants: {
      tone: 'neutral',
      size: 'sm',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, size, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone, size }), className)} {...props} />;
}

/* ── Modal (Radix Dialog) ───────────────────────────────────── */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] animate-fade-in" />
        <DialogPrimitive.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 ' +
              'bg-card text-card-foreground border border-border rounded-2xl shadow-elevated p-5 sm:p-6 ' +
              'max-h-[90vh] overflow-y-auto focus:outline-none animate-fade-in',
            className,
          )}
        >
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-lg font-bold text-foreground">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-sm text-muted-foreground mt-1">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label={t('app.close')}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mt-2 -mr-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="w-5 h-5" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* ── Skeleton Loaders ───────────────────────────────────────── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} aria-hidden="true" />;
}

export function StatsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={cn('grid gap-4', count === 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3')}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="p-5 space-y-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-3 w-28" />
        </Card>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Card className="divide-y divide-border overflow-hidden">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="p-4 sm:px-5 flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1 min-w-0">
            <Skeleton className="h-4 w-3/4 max-w-sm" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full shrink-0" />
        </div>
      ))}
    </Card>
  );
}

export function ReportSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading report">
      <div className="space-y-3">
        <Skeleton className="h-5 w-28 rounded-full" />
        <Skeleton className="h-8 w-3/4 max-w-lg" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-10 w-24" />
      </div>
      {[1, 2].map((i) => (
        <Card key={i} className="p-5 space-y-4">
          <div className="flex justify-between gap-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ── Empty & Error States ───────────────────────────────────── */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string | undefined }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'bg-card border border-dashed border-border rounded-xl p-8 text-center flex flex-col items-center justify-center gap-3',
        className,
      )}
    >
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
  className,
}: {
  title?: string;
  message?: string;
  onRetry: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className={cn(
        'tone-contradicted border rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
        className,
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">{title ?? t('app.error')}</p>
          {message && <p className="text-sm opacity-90 mt-0.5 break-words">{message}</p>}
        </div>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0 bg-card text-foreground">
        <RotateCcw className="w-4 h-4" />
        {t('app.retry')}
      </Button>
    </div>
  );
}

/* ── Theme & Language Toggles ───────────────────────────────── */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const label =
    resolvedTheme === 'dark'
      ? isHi ? 'लाइट मोड चालू करें' : 'Switch to light mode'
      : isHi ? 'डार्क मोड चालू करें' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-border bg-card text-foreground hover:bg-muted transition-colors shrink-0',
        className,
      )}
    >
      {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}

export function LanguageToggle({ className }: { className?: string }) {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const next = isHi ? 'en' : 'hi';
  return (
    <button
      type="button"
      onClick={() => void i18n.changeLanguage(next)}
      aria-label={isHi ? 'Switch language to English' : 'भाषा हिन्दी में बदलें'}
      title={isHi ? 'Switch to English' : 'हिन्दी में बदलें'}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-border bg-card text-foreground hover:bg-muted transition-colors text-xs font-semibold shrink-0',
        className,
      )}
    >
      <Languages className="w-4 h-4" />
      <span>{isHi ? 'HI' : 'EN'}</span>
    </button>
  );
}

/* ── Toast helper ───────────────────────────────────────────── */
export const notify = {
  success: (msg: string) => toast.success(msg),
  error: (msg: string) => toast.error(msg),
  info: (msg: string) => toast.info(msg),
};
