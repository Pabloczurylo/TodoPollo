import { useState, useEffect, useCallback } from 'react';
import type { Cajon, Pedido, Gasto, StockPorTipo, Caja } from '@todopolloyplus/shared';
import {
  fetchStock,
  fetchCaja,
  fetchCajones,
  fetchPedidos,
  fetchGastos,
} from '../api/client';

export function useAppData() {
  const [stockActual, setStockActual] = useState(0);
  const [stockPorTipo, setStockPorTipo] = useState<StockPorTipo[]>([]);
  const [caja, setCaja] = useState<Pick<Caja, 'efectivo' | 'transferencia'>>({
    efectivo: 0,
    transferencia: 0,
  });
  const [cajones, setCajones] = useState<Cajon[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stockData, cajaData, cajonesData, pedidosData, gastosData] = await Promise.all([
        fetchStock(),
        fetchCaja(),
        fetchCajones(),
        fetchPedidos(),
        fetchGastos(),
      ]);
      setStockActual(stockData.cantidadActual);
      setStockPorTipo(stockData.stockPorTipo ?? []);
      setCaja({
        efectivo: cajaData.efectivo ?? 0,
        transferencia: cajaData.transferencia ?? 0,
      });
      setCajones(cajonesData);
      setPedidos(pedidosData);
      setGastos(gastosData);
    } catch {
      setError(
        'No se pudo conectar con el servidor. ¿Está corriendo el backend en el puerto 3001?'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Derived values
  const totalVentas = pedidos
    .filter((p) => p.estado === 'ENTREGADO')
    .reduce((acc, p) => acc + p.precioTotal, 0);

  const totalGastos = gastos.reduce((acc, g) => acc + g.monto, 0);

  const pedidosPendientesCount = pedidos.filter((p) => p.estado === 'PENDIENTE').length;

  return {
    // Raw state
    stockActual,
    stockPorTipo,
    caja,
    cajones,
    pedidos,
    gastos,
    loading,
    error,
    // Actions
    fetchAll,
    // Derived
    totalVentas,
    totalGastos,
    pedidosPendientesCount,
  };
}
