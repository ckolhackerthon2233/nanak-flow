export type Tone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

/** Tinted background + readable foreground for each tone (tokens in globals.css). */
export const TONE_CLASSES: Record<Tone, { soft: string; text: string; dot: string }> = {
  info: { soft: 'bg-info-soft', text: 'text-info', dot: 'bg-info' },
  success: { soft: 'bg-success-soft', text: 'text-success', dot: 'bg-success' },
  warning: { soft: 'bg-warning-soft', text: 'text-warning', dot: 'bg-warning' },
  danger: { soft: 'bg-danger-soft', text: 'text-danger', dot: 'bg-danger' },
  neutral: { soft: 'bg-muted', text: 'text-muted-foreground', dot: 'bg-muted-foreground' },
};
