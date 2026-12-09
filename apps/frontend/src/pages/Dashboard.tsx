
import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  Package,
  Wallet,
  Edit3,
  Check,
  X,
  Layers,
  ShoppingBag,
  Receipt,
  TrendingUp,
  Clock,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import {
  formatCurrency,
  formatDate,
  getTipoHamburguesaLabel,
  getTipoHamburguesaEmoji,
  getMetodoPagoLabel,
} from '@todopolloyplus/shared';
import type { TipoHamburguesa } from '@todopolloyplus/shared';
import { actualizarCaja } from '../api/client';
import { ReporteSeguimiento } from '../components/dashboard/ReporteSeguimiento';
import { Graficos } from '../components/dashboard/Graficos';
import type { AppDataContextType } from '../components/layout/Layout';

export function Dashboard() {
  const {
    cajones,
    pedidos,
    gastos,
    caja,
    totalVentas,
    totalGastos,
    pedidosPendientesCount,
    stockActual,
    stockPorTipo,
    reservadoPorTipo,
    fetchAll,
    showAlert,
  } = useOutletContext<AppDataContextType>();

  const totalReservado = Object.values(reservadoPorTipo).reduce((s, n) => s + n, 0);

  const navigate = useNavigate();

  // Edición de Caja
  const [editandoCaja, setEditandoCaja] = useState(false);
  const [editEfectivo, setEditEfectivo] = useState('');
  const [editTransferencia, setEditTransferencia] = useState('');
  const [guardandoCaja, setGuardandoCaja] = useState(false);

  const abrirEdicionCaja = () => {
    setEditEfectivo(String(caja.efectivo));
    setEditTransferencia(String(caja.transferencia));
    setEditandoCaja(true);
  };

  const handleGuardarCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    const efectivoNum = editEfectivo.trim() === '' ? 0 : parseFloat(editEfectivo);
    const transferenciaNum = editTransferencia.trim() === '' ? 0 : parseFloat(editTransferencia);

    if (Number.isNaN(efectivoNum) || Number.isNaN(transferenciaNum)) {
      showAlert('Monto inválido', 'Ingresá números válidos para efectivo y transferencia.', 'error');
      return;
    }

    setGuardandoCaja(true);
    try {
      await actualizarCaja({
        efectivo: efectivoNum,
        transferencia: transferenciaNum,
      });
      await fetchAll();
      setEditandoCaja(false);
      showAlert('Caja Actualizada', 'Se actualizaron los saldos de efectivo y transferencia.', 'success');
    } catch (err: unknown) {
      showAlert('Error', err instanceof Error ? err.message : 'No se pudo actualizar la caja.', 'error');
    } finally {
      setGuardandoCaja(false);
    }
  };

  const totalEnCaja = caja.efectivo + caja.transferencia;
  const previewTotalCaja =
    (parseFloat(editEfectivo) || 0) + (parseFloat(editTransferencia) || 0);

  const totalCajones = cajones.reduce((acc, c) => acc + c.costoTotal, 0);
  const balanceNeto = totalVentas - totalCajones - totalGastos;
  const balancePositivo = balanceNeto >= 0;

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Tarjetas Principales: Stock y Caja */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Tarjeta de Stock Principal */}
        <div className="bg-gradient-to-br from-amber-500 to-amber-600 rounded-2xl p-5 text-white shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-[-10px] top-[-10px] opacity-10 pointer-events-none">
            <Package size={140} />
          </div>
          <div>
            <div className="flex items-center justify-between text-amber-100 text-xs font-semibold uppercase tracking-wider mb-1">
              <span>Stock Actual Disponible</span>
              <span className="bg-white/20 px-2 py-0.5 rounded text-[11px]">Inventario</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-extrabold tracking-tight">{stockActual}</span>
              <span className="text-lg text-amber-100 font-medium">hamburguesas</span>
            </div>
            <p className="text-xs text-amber-100/90 mt-2 flex items-center gap-1">
              <TrendingUp size={14} />{' '}
              {totalReservado > 0
                ? `${totalReservado} reservadas en pedidos pendientes · ${stockActual - totalReservado} libres`
                : 'Listo para despachar y tomar nuevos pedidos'}
            </p>
          </div>
          {/* Breakdown por tipo */}
          {stockPorTipo.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-amber-400/40">
              {stockPorTipo.map((s) => (
                <div key={s.tipo} className="bg-white/15 rounded-xl px-2 py-2 text-center">
                  <p className="text-xl leading-none">{getTipoHamburguesaEmoji(s.tipo as TipoHamburguesa)}</p>
                  <p className="text-xl font-extrabold mt-1">{s.cantidadActual}</p>
                  <p className="text-[9px] text-amber-100 leading-tight mt-0.5">
                    {getTipoHamburguesaLabel(s.tipo as TipoHamburguesa)}
                  </p>
                  {(reservadoPorTipo[s.tipo as TipoHamburguesa] ?? 0) > 0 && (
                    <p className="text-[10px] font-bold bg-white/25 rounded-full px-1.5 py-0.5 mt-1 inline-block">
                      🔒 {reservadoPorTipo[s.tipo as TipoHamburguesa]} reserv.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tarjeta de Caja (Efectivo y Transferencia) */}
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-2xl p-5 text-white shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-[-10px] top-[-10px] opacity-10 pointer-events-none">
            <Wallet size={140} />
          </div>

          {!editandoCaja ? (
            <>
              <div>
                <div className="flex items-center justify-between text-emerald-100 text-xs font-semibold uppercase tracking-wider mb-1">
                  <span>Dinero en Caja</span>
                  <button
                    type="button"
                    onClick={abrirEdicionCaja}
                    className="bg-white/20 hover:bg-white/30 active:scale-95 transition px-2.5 py-1 rounded-lg text-[11px] text-white font-bold flex items-center gap-1"
                  >
                    <Edit3 size={12} />
                    <span>Editar</span>
                  </button>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl md:text-4xl font-extrabold tracking-tight">
                    {formatCurrency(totalEnCaja)}
                  </span>
                </div>
                <p className="text-xs text-emerald-100/90 mt-2">
                  Se actualiza con ventas, gastos y compra de cajones
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 mt-4 pt-3 border-t border-emerald-400/30">
                <div className="bg-white/15 rounded-xl px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-emerald-100 text-[11px] font-semibold">
                    <span>💵</span>
                    <span>Efectivo</span>
                  </div>
                  <p className="text-lg md:text-xl font-extrabold mt-1 tracking-tight">
                    {formatCurrency(caja.efectivo)}
                  </p>
                </div>

                <div className="bg-white/15 rounded-xl px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-emerald-100 text-[11px] font-semibold">
                    <span>🏦</span>
                    <span>Transferencia</span>
                  </div>
                  <p className="text-lg md:text-xl font-extrabold mt-1 tracking-tight">
                    {formatCurrency(caja.transferencia)}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <form onSubmit={handleGuardarCaja} className="space-y-3 relative z-10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                  Editar Saldos en Caja
                </span>
                <span className="text-xs font-bold bg-white/15 px-2 py-0.5 rounded">
                  Total: {formatCurrency(previewTotalCaja)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-100 mb-1">
                    💵 Efectivo ($)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={editEfectivo}
                    onChange={(e) => setEditEfectivo(e.target.value)}
                    placeholder="0"
                    className="w-full text-sm font-bold text-slate-800 px-3 py-2 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-300"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-emerald-100 mb-1">
                    🏦 Transferencia ($)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={editTransferencia}
                    onChange={(e) => setEditTransferencia(e.target.value)}
                    placeholder="0"
                    className="w-full text-sm font-bold text-slate-800 px-3 py-2 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-300"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={guardandoCaja}
                  className="flex-1 bg-white text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 font-bold text-xs py-2.5 rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition active:scale-95"
                >
                  <Check size={15} />
                  <span>{guardandoCaja ? 'Guardando…' : 'Guardar Caja'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditandoCaja(false)}
                  className="bg-white/15 hover:bg-white/25 text-white font-semibold text-xs px-3 py-2.5 rounded-lg flex items-center justify-center gap-1 transition"
                >
                  <X size={15} />
                  <span>Cancelar</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Accesos Rápidos Mobile */}
      <div className="grid grid-cols-3 gap-2 md:hidden">
        <button
          onClick={() => navigate('/produccion')}
          className="bg-white p-3 rounded-xl shadow-sm border border-slate-200 text-center flex flex-col items-center gap-1 active:scale-95 transition"
        >
          <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
            <Layers size={18} />
          </div>
          <span className="text-xs font-bold text-slate-700">+ Cajón</span>
        </button>

        <button
          onClick={() => navigate('/pedidos')}
          className="bg-white p-3 rounded-xl shadow-sm border border-slate-200 text-center flex flex-col items-center gap-1 active:scale-95 transition"
        >
          <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
            <ShoppingBag size={18} />
          </div>
          <span className="text-xs font-bold text-slate-700">+ Pedido</span>
        </button>

        <button
          onClick={() => navigate('/gastos')}
          className="bg-white p-3 rounded-xl shadow-sm border border-slate-200 text-center flex flex-col items-center gap-1 active:scale-95 transition"
        >
          <div className="w-9 h-9 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
            <Receipt size={18} />
          </div>
          <span className="text-xs font-bold text-slate-700">+ Gasto</span>
        </button>
      </div>

      {/* Métricas principales */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {/* Ventas */}
        <div className="bg-white p-4 md:p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-1.5 mb-1">
            <div className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-xs text-slate-500 font-medium">Ventas</span>
          </div>
          <div className="text-lg md:text-2xl font-bold text-emerald-600">
            {formatCurrency(totalVentas)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Pedidos entregados</div>
        </div>

        {/* Gasto cajones */}
        <div className="bg-white p-4 md:p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-1.5 mb-1">
            <div className="w-2 h-2 rounded-full bg-orange-400" />
            <span className="text-xs text-slate-500 font-medium">Cajones</span>
          </div>
          <div className="text-lg md:text-2xl font-bold text-orange-500">
            {formatCurrency(totalCajones)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {cajones.length} cajón{cajones.length !== 1 ? 'es' : ''} comprado
            {cajones.length !== 1 ? 's' : ''}
          </div>
        </div>

        {/* Insumos */}
        <div className="bg-white p-4 md:p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-1.5 mb-1">
            <div className="w-2 h-2 rounded-full bg-rose-500" />
            <span className="text-xs text-slate-500 font-medium">Insumos</span>
          </div>
          <div className="text-lg md:text-2xl font-bold text-rose-600">
            {formatCurrency(totalGastos)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Bolsas, separadores…</div>
        </div>

        {/* Balance neto */}
        <div
          className={`p-4 md:p-5 rounded-xl border shadow-sm ${
            balancePositivo ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <div
              className={`w-2 h-2 rounded-full ${balancePositivo ? 'bg-emerald-500' : 'bg-rose-500'}`}
            />
            <span className="text-xs text-slate-500 font-medium">Balance Neto</span>
          </div>
          <div
            className={`text-lg md:text-2xl font-bold ${
              balancePositivo ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {balanceNeto >= 0 ? '+' : ''}
            {formatCurrency(balanceNeto)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Ventas − cajones − insumos</div>
        </div>
      </div>

      {/* Reporte de Seguimiento */}
      <ReporteSeguimiento cajones={cajones} pedidos={pedidos} gastos={gastos} />

      {/* Gráficos y métricas */}
      <Graficos
        cajones={cajones}
        pedidos={pedidos}
        gastos={gastos}
        stockPorTipo={stockPorTipo}
        reservadoPorTipo={reservadoPorTipo}
      />

      {/* Alerta de pedidos pendientes */}
      {pedidosPendientesCount > 0 && (
        <div
          onClick={() => navigate('/pedidos')}
          className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl flex items-center justify-between cursor-pointer active:bg-amber-100 transition"
        >
          <div className="flex items-center gap-2.5">
            <Clock className="text-amber-600" size={20} />
            <div>
              <p className="text-xs font-bold text-amber-900">
                {pedidosPendientesCount}{' '}
                {pedidosPendientesCount === 1 ? 'pedido pendiente' : 'pedidos pendientes'}
              </p>
              <p className="text-[11px] text-amber-700">Toca para revisar y marcar entregado</p>
            </div>
          </div>
          <span className="text-xs font-bold text-amber-700 bg-amber-200/70 px-2 py-1 rounded-md">
            Ver
          </span>
        </div>
      )}

      {/* Actividad Reciente */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          Actividad Reciente
        </h3>
        <div className="space-y-2.5">
          {[
            ...cajones.slice(0, 3).map((c) => ({
              tipo: 'cajon' as const,
              label: `Cajón comprado${c.proveedor ? ` — ${c.proveedor}` : ''}`,
              sub: `Costo: ${formatCurrency(c.costoTotal)}${c.metodoPago ? ` · ${getMetodoPagoLabel(c.metodoPago)}` : ''}`,
              fecha: String(c.fecha),
              id: c.id,
            })),
            ...pedidos
              .filter((p) => p.estado === 'ENTREGADO')
              .slice(0, 3)
              .map((p) => ({
                tipo: 'entrega' as const,
                label: `Entrega a ${p.clienteNombre}`,
                sub: `${p.cantidadHamburguesas} hamburguesas · ${formatCurrency(p.precioTotal)}${p.metodoPago ? ` · ${getMetodoPagoLabel(p.metodoPago)}` : ''}`,
                fecha: String(p.fechaPedido),
                id: p.id,
              })),
          ]
            .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
            .slice(0, 5)
            .map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between text-xs border-b border-slate-50 pb-2 last:border-0 last:pb-0"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`p-1 rounded-full ${
                      item.tipo === 'cajon'
                        ? 'bg-orange-100 text-orange-600'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {item.tipo === 'cajon' ? (
                      <ArrowDownLeft size={13} />
                    ) : (
                      <ArrowUpRight size={13} />
                    )}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-800">{item.label}</p>
                    <p className="text-[10px] text-slate-400">{item.sub}</p>
                  </div>
                </div>
                <span className="text-[10px] text-slate-400">{formatDate(item.fecha)}</span>
              </div>
            ))}
          {cajones.length === 0 && pedidos.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-2">
              Sin actividad registrada aún
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
