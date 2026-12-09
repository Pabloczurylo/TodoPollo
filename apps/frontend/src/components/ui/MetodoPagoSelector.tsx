import type { MetodoPago } from '@todopolloyplus/shared';
import { getMetodoPagoEmoji, getMetodoPagoLabel } from '@todopolloyplus/shared';

interface MetodoPagoSelectorProps {
  value: MetodoPago;
  onChange: (metodo: MetodoPago) => void;
  size?: 'sm' | 'md';
}

export function MetodoPagoSelector({ value, onChange, size = 'md' }: MetodoPagoSelectorProps) {
  const pyClass = size === 'sm' ? 'py-1.5 text-xs' : 'py-2.5 text-xs';

  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => onChange('EFECTIVO')}
        className={`flex items-center justify-center gap-1.5 rounded-lg border font-bold transition active:scale-[0.98] px-3 ${pyClass} ${
          value === 'EFECTIVO'
            ? 'bg-emerald-50 border-emerald-500 text-emerald-800 ring-1 ring-emerald-500 shadow-sm'
            : 'bg-white border-slate-300 text-slate-500 hover:bg-slate-50'
        }`}
      >
        <span>{getMetodoPagoEmoji('EFECTIVO')}</span>
        <span>{getMetodoPagoLabel('EFECTIVO')}</span>
      </button>

      <button
        type="button"
        onClick={() => onChange('TRANSFERENCIA')}
        className={`flex items-center justify-center gap-1.5 rounded-lg border font-bold transition active:scale-[0.98] px-3 ${pyClass} ${
          value === 'TRANSFERENCIA'
            ? 'bg-sky-50 border-sky-500 text-sky-800 ring-1 ring-sky-500 shadow-sm'
            : 'bg-white border-slate-300 text-slate-500 hover:bg-slate-50'
        }`}
      >
        <span>{getMetodoPagoEmoji('TRANSFERENCIA')}</span>
        <span>{getMetodoPagoLabel('TRANSFERENCIA')}</span>
      </button>
    </div>
  );
}

interface MetodoPagoBadgeProps {
  metodo?: MetodoPago | null;
  onClick?: () => void;
  title?: string;
}

export function MetodoPagoBadge({ metodo, onClick, title }: MetodoPagoBadgeProps) {
  if (!metodo) return null;

  const isEfectivo = metodo === 'EFECTIVO';
  const baseClass = `inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
    isEfectivo
      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      : 'bg-sky-50 text-sky-700 border border-sky-200'
  }`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`${baseClass} hover:brightness-95 active:scale-95 transition cursor-pointer`}
      >
        <span>{getMetodoPagoEmoji(metodo)}</span>
        <span>{getMetodoPagoLabel(metodo)}</span>
      </button>
    );
  }

  return (
    <span className={baseClass}>
      <span>{getMetodoPagoEmoji(metodo)}</span>
      <span>{getMetodoPagoLabel(metodo)}</span>
    </span>
  );
}
