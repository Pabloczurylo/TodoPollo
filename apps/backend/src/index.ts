import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Prisma, TipoMovimientoStock as PrismaMovimientoTipo } from '@prisma/client';
import { prisma } from './db.js';
import {
  CreateCajonDto,
  CreatePedidoDto,
  CreateGastoDto,
  ApiResponse,
  DashboardStats,
  EstadoPedido,
  TipoHamburguesa,
  MetodoPago,
  RegistrarRendimientoDto,
  UpdateCajaDto,
} from '@todopolloyplus/shared';

// Constante local para iterar sobre los tipos (evita problemas de resolución ESM)
const TIPOS_HAMBURGUESA: TipoHamburguesa[] = ['JAMON_QUESO', 'ESPINACA_QUESO', 'ZANAHORIA_QUESO'];

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Helper: asegura que StockPorTipo tenga una fila por cada tipo
async function ensureStockPorTipo(tx: Prisma.TransactionClient) {
  for (const tipo of TIPOS_HAMBURGUESA) {
    await tx.stockPorTipo.upsert({
      where: { tipo },
      create: { tipo, cantidadActual: 0 },
      update: {},
    });
  }
}

function isMetodoPagoValido(val: unknown): val is MetodoPago {
  return val === 'EFECTIVO' || val === 'TRANSFERENCIA';
}

// Helper: asegura que exista la fila única de Caja
async function ensureCaja(tx: Prisma.TransactionClient) {
  let caja = await tx.caja.findFirst();
  if (!caja) {
    caja = await tx.caja.create({
      data: { efectivo: 0, transferencia: 0 },
    });
  }
  return caja;
}

// Helper: suma o resta un monto en efectivo o transferencia dentro de una transacción
async function ajustarCajaPorMetodo(
  tx: Prisma.TransactionClient,
  metodoPago: MetodoPago,
  delta: number
) {
  const caja = await ensureCaja(tx);
  const data =
    metodoPago === 'EFECTIVO'
      ? { efectivo: Number((caja.efectivo + delta).toFixed(2)) }
      : { transferencia: Number((caja.transferencia + delta).toFixed(2)) };

  return tx.caja.update({
    where: { id: caja.id },
    data,
  });
}

// ============================================================
// HEALTH CHECK
// ============================================================
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    service: 'TodoPollo y Más Backend API',
  });
});

// ============================================================
// DASHBOARD STATS
// ============================================================
app.get('/api/dashboard/stats', async (_req: Request, res: Response) => {
  try {
    const stock = await prisma.stock.findFirst();
    const stockActual = stock?.cantidadActual ?? 0;

    const cajones = await prisma.cajon.findMany();
    const cajonesMes = cajones.length;
    const hamburguesasProducidasMes = cajones.reduce((sum, c) => sum + (c.unidadesRendidas ?? 0), 0);
    const costoTotalProducido = cajones.reduce((sum, c) => sum + c.costoTotal, 0);
    const costoPromedioPorHamburguesa =
      hamburguesasProducidasMes > 0
        ? costoTotalProducido / hamburguesasProducidasMes
        : 0;

    const pedidosPendientesLista = await prisma.pedido.findMany({
      where: {
        estado: { in: ['PENDIENTE', 'EN_PREPARACION'] },
      },
    });
    const pedidosPendientes = pedidosPendientesLista.length;
    const hamburguesasPendientesEntrega = pedidosPendientesLista.reduce(
      (sum, p) => sum + p.cantidadHamburguesas,
      0
    );

    const pedidosEntregados = await prisma.pedido.findMany({
      where: { estado: 'ENTREGADO' },
    });
    const totalVentasMes = pedidosEntregados.reduce((sum, p) => sum + p.precioTotal, 0);

    const gastos = await prisma.gasto.findMany();
    const totalGastosMes = gastos.reduce((sum, g) => sum + g.monto, 0);

    const gananciaNetaEstimada = totalVentasMes - costoTotalProducido - totalGastosMes;
    const caja = await ensureCaja(prisma);

    const stats: DashboardStats = {
      stockActual,
      cajonesMes,
      hamburguesasProducidasMes,
      costoPromedioPorHamburguesa,
      pedidosPendientes,
      hamburguesasPendientesEntrega,
      totalVentasMes,
      totalGastosMes,
      gananciaNetaEstimada,
      cajaEfectivo: caja.efectivo,
      cajaTransferencia: caja.transferencia,
    };

    const response: ApiResponse<DashboardStats> = {
      success: true,
      data: stats,
    };
    res.json(response);
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({
      success: false,
      error: 'Error al obtener estadísticas del dashboard',
    });
  }
});

// ============================================================
// STOCK
// ============================================================
app.get('/api/stock', async (_req: Request, res: Response) => {
  try {
    let stock = await prisma.stock.findFirst();
    if (!stock) {
      stock = await prisma.stock.create({
        data: { cantidadActual: 0 },
      });
    }

    // Stock desglosado por tipo
    await ensureStockPorTipo(prisma);
    const stockPorTipo = await prisma.stockPorTipo.findMany({
      orderBy: { tipo: 'asc' },
    });

    const ultimosMovimientos = await prisma.movimientoStock.findMany({
      take: 20,
      orderBy: { createdAt: 'desc' },
      include: {
        cajon: true,
        pedido: true,
      },
    });

    res.json({
      success: true,
      data: {
        stock,
        stockPorTipo,
        movimientos: ultimosMovimientos,
      },
    });
  } catch (error) {
    console.error('Error fetching stock:', error);
    res.status(500).json({ success: false, error: 'Error al consultar stock' });
  }
});

// ============================================================
// CAJA (EFECTIVO Y TRANSFERENCIA)
// ============================================================
app.get('/api/caja', async (_req: Request, res: Response) => {
  try {
    const caja = await ensureCaja(prisma);
    res.json({ success: true, data: caja });
  } catch (error) {
    console.error('Error fetching caja:', error);
    res.status(500).json({ success: false, error: 'Error al consultar la caja' });
  }
});

app.put('/api/caja', async (req: Request, res: Response) => {
  try {
    const { efectivo, transferencia } = req.body as UpdateCajaDto;
    if (
      typeof efectivo !== 'number' ||
      !Number.isFinite(efectivo) ||
      typeof transferencia !== 'number' ||
      !Number.isFinite(transferencia)
    ) {
      return res.status(400).json({
        success: false,
        error: 'Los montos de efectivo y transferencia deben ser números válidos',
      });
    }

    const caja = await ensureCaja(prisma);
    const cajaActualizada = await prisma.caja.update({
      where: { id: caja.id },
      data: {
        efectivo: Number(efectivo.toFixed(2)),
        transferencia: Number(transferencia.toFixed(2)),
      },
    });

    res.json({ success: true, data: cajaActualizada });
  } catch (error) {
    console.error('Error updating caja:', error);
    res.status(500).json({ success: false, error: 'Error al actualizar la caja' });
  }
});

// ============================================================
// PRODUCCIÓN (CAJONES DE PECHUGAS)
// ============================================================
app.get('/api/cajones', async (_req: Request, res: Response) => {
  try {
    const cajones = await prisma.cajon.findMany({
      orderBy: { fecha: 'desc' },
      include: { rendimientoPorTipo: true },
    });
    res.json({ success: true, data: cajones });
  } catch (error) {
    console.error('Error fetching cajones:', error);
    res.status(500).json({ success: false, error: 'Error al obtener cajones' });
  }
});

app.post('/api/cajones', async (req: Request, res: Response) => {
  try {
    const data: CreateCajonDto = req.body;

    if (!data.metodoPago || !isMetodoPagoValido(data.metodoPago)) {
      return res.status(400).json({
        success: false,
        error: 'Seleccioná si el cajón se pagó en efectivo o transferencia',
      });
    }

    const nuevoCajon = await prisma.$transaction(async (tx) => {
      const cajon = await tx.cajon.create({
        data: {
          costoTotal: data.costoTotal,
          proveedor: data.proveedor ?? null,
          notas: data.notas ?? null,
          metodoPago: data.metodoPago,
          fecha: data.fecha ? new Date(data.fecha as string) : new Date(),
        },
        include: { rendimientoPorTipo: true },
      });

      await ajustarCajaPorMetodo(tx, data.metodoPago!, -data.costoTotal);

      return cajon;
    });

    res.status(201).json({ success: true, data: nuevoCajon });
  } catch (error) {
    console.error('Error creating cajon:', error);
    res.status(500).json({ success: false, error: 'Error al registrar el cajón' });
  }
});

// Registrar/actualizar distribución de hamburguesas por tipo para un cajón
app.patch('/api/cajones/:id/rendimiento', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { distribucion } = req.body as RegistrarRendimientoDto;

    const cajonPrevio = await prisma.cajon.findUnique({
      where: { id },
      include: { rendimientoPorTipo: true },
    });
    if (!cajonPrevio) {
      return res.status(404).json({ success: false, error: 'Cajón no encontrado' });
    }

    // Calcular totales: nuevo total vs total previo
    const nuevoTotal = Object.values(distribucion).reduce((s, n) => s + n, 0);
    const totalPrevio = cajonPrevio.unidadesRendidas ?? 0;
    const diff = nuevoTotal - totalPrevio;

    // Distribución previa por tipo
    const prevPorTipo: Record<string, number> = {};
    for (const r of cajonPrevio.rendimientoPorTipo) {
      prevPorTipo[r.tipo] = r.cantidad;
    }

    const result = await prisma.$transaction(async (tx) => {
      // Upsert rendimiento por tipo en el cajón
      for (const tipo of TIPOS_HAMBURGUESA) {
        const cantidad = distribucion[tipo] ?? 0;
        await tx.cajonRendimientoPorTipo.upsert({
          where: { cajonId_tipo: { cajonId: id, tipo } },
          create: { cajonId: id, tipo, cantidad },
          update: { cantidad },
        });
      }

      // Actualizar unidades rendidas totales en el cajón
      const cajonActualizado = await tx.cajon.update({
        where: { id },
        data: { unidadesRendidas: nuevoTotal },
        include: { rendimientoPorTipo: true },
      });

      // Actualizar stock total
      let stock = await tx.stock.findFirst();
      if (!stock) {
        stock = await tx.stock.create({ data: { cantidadActual: 0 } });
      }

      if (diff !== 0) {
        const balancePosterior = stock.cantidadActual + diff;
        await tx.stock.update({
          where: { id: stock.id },
          data: { cantidadActual: balancePosterior },
        });

        await tx.movimientoStock.create({
          data: {
            tipo: 'INGRESO_PRODUCCION',
            cantidad: diff,
            balancePosterior,
            cajonId: id,
            motivo: `Ingreso por producción: ${Object.entries(distribucion)
              .filter(([, v]) => v > 0)
              .map(([k, v]) => `${v} ${k.replace('_', '/')}`)
              .join(', ')}`,
          },
        });
      }

      // Actualizar stock por tipo
      await ensureStockPorTipo(tx);
      for (const tipo of TIPOS_HAMBURGUESA) {
        const nuevaCantidadTipo = distribucion[tipo] ?? 0;
        const prevCantidadTipo = prevPorTipo[tipo] ?? 0;
        const diffTipo = nuevaCantidadTipo - prevCantidadTipo;
        if (diffTipo !== 0) {
          await tx.stockPorTipo.update({
            where: { tipo },
            data: { cantidadActual: { increment: diffTipo } },
          });
        }
      }

      return cajonActualizado;
    });

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error updating cajon rendimiento:', error);
    res.status(500).json({ success: false, error: 'Error al actualizar el rendimiento del cajón' });
  }
});

app.delete('/api/cajones/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const cajon = await prisma.cajon.findUnique({
      where: { id },
      include: { rendimientoPorTipo: true },
    });
    if (!cajon) {
      return res.status(404).json({ success: false, error: 'Cajón no encontrado' });
    }

    await prisma.$transaction(async (tx) => {
      // Si tenía rendimiento, descontar del stock
      if (cajon.unidadesRendidas && cajon.unidadesRendidas > 0) {
        const stock = await tx.stock.findFirst();
        if (stock) {
          await tx.stock.update({
            where: { id: stock.id },
            data: { cantidadActual: { decrement: cajon.unidadesRendidas! } },
          });
        }
        // Descontar por tipo
        for (const r of cajon.rendimientoPorTipo) {
          await tx.stockPorTipo.update({
            where: { tipo: r.tipo },
            data: { cantidadActual: { decrement: r.cantidad } },
          });
        }
      }

      // Si tenía medio de pago registrado, reintegrar a la caja
      if (cajon.metodoPago) {
        await ajustarCajaPorMetodo(tx, cajon.metodoPago as MetodoPago, cajon.costoTotal);
      }

      await tx.cajon.delete({ where: { id } });
    });

    res.json({ success: true, data: null });
  } catch (error) {
    console.error('Error deleting cajon:', error);
    res.status(500).json({ success: false, error: 'Error al eliminar el cajón' });
  }
});

// ============================================================
// PEDIDOS
// ============================================================
app.get('/api/pedidos', async (_req: Request, res: Response) => {
  try {
    const pedidos = await prisma.pedido.findMany({
      orderBy: { createdAt: 'desc' },
      include: { items: true },
    });
    res.json({ success: true, data: pedidos });
  } catch (error) {
    console.error('Error fetching pedidos:', error);
    res.status(500).json({ success: false, error: 'Error al obtener pedidos' });
  }
});

app.post('/api/pedidos', async (req: Request, res: Response) => {
  try {
    const data: CreatePedidoDto = req.body;

    // Validar que venga al menos un ítem con cantidad > 0
    const itemsValidos = (data.items ?? []).filter((i) => i.cantidad > 0);
    if (itemsValidos.length === 0) {
      return res.status(400).json({ success: false, error: 'El pedido debe tener al menos un tipo de hamburguesa' });
    }

    const cantidadTotal = itemsValidos.reduce((s, i) => s + i.cantidad, 0);

    const nuevoPedido = await prisma.pedido.create({
      data: {
        clienteNombre: data.clienteNombre,
        cantidadHamburguesas: cantidadTotal,
        precioTotal: data.precioTotal,
        estado: data.estado ?? 'PENDIENTE',
        fechaEntrega: data.fechaEntrega ? new Date(data.fechaEntrega as string) : null,
        notas: data.notas ?? null,
        items: {
          create: itemsValidos.map((i) => ({
            tipo: i.tipo,
            cantidad: i.cantidad,
          })),
        },
      },
      include: { items: true },
    });

    res.status(201).json({ success: true, data: nuevoPedido });
  } catch (error) {
    console.error('Error creating pedido:', error);
    res.status(500).json({ success: false, error: 'Error al registrar el pedido' });
  }
});

app.patch('/api/pedidos/:id/estado', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { estado, metodoPago } = req.body as { estado: EstadoPedido; metodoPago?: MetodoPago };

    const pedidoPrevio = await prisma.pedido.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!pedidoPrevio) {
      return res.status(404).json({ success: false, error: 'Pedido no encontrado' });
    }

    if (estado === 'ENTREGADO' && pedidoPrevio.estado !== 'ENTREGADO') {
      if (!metodoPago || !isMetodoPagoValido(metodoPago)) {
        return res.status(400).json({
          success: false,
          error: 'Seleccioná si la venta fue en efectivo o transferencia',
        });
      }
    }

    if (metodoPago !== undefined && !isMetodoPagoValido(metodoPago)) {
      return res.status(400).json({
        success: false,
        error: 'Medio de pago inválido',
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const pasaAEntregado = estado === 'ENTREGADO' && pedidoPrevio.estado !== 'ENTREGADO';
      const cambiaMetodoEnEntregado =
        estado === 'ENTREGADO' &&
        pedidoPrevio.estado === 'ENTREGADO' &&
        metodoPago !== undefined &&
        metodoPago !== pedidoPrevio.metodoPago;

      const pedidoActualizado = await tx.pedido.update({
        where: { id },
        data: {
          estado,
          fechaEntrega: pasaAEntregado ? new Date() : pedidoPrevio.fechaEntrega,
          ...(metodoPago !== undefined && { metodoPago }),
        },
        include: { items: true },
      });

      // Si pasa a ENTREGADO y antes no lo estaba, restar de stock y sumar a caja
      if (pasaAEntregado) {
        let stock = await tx.stock.findFirst();
        if (!stock) {
          stock = await tx.stock.create({ data: { cantidadActual: 0 } });
        }

        const balancePosterior = stock.cantidadActual - pedidoPrevio.cantidadHamburguesas;
        await tx.stock.update({
          where: { id: stock.id },
          data: { cantidadActual: balancePosterior },
        });

        await tx.movimientoStock.create({
          data: {
            tipo: 'EGRESO_PEDIDO',
            cantidad: -pedidoPrevio.cantidadHamburguesas,
            balancePosterior,
            pedidoId: pedidoActualizado.id,
            motivo: `Entrega de pedido a ${pedidoPrevio.clienteNombre}`,
          },
        });

        // Descontar por tipo de hamburguesa
        await ensureStockPorTipo(tx);
        for (const item of pedidoPrevio.items) {
          await tx.stockPorTipo.update({
            where: { tipo: item.tipo },
            data: { cantidadActual: { decrement: item.cantidad } },
          });
        }

        // Sumar cobro a la caja según medio de pago
        await ajustarCajaPorMetodo(tx, metodoPago!, pedidoPrevio.precioTotal);
      } else if (cambiaMetodoEnEntregado && pedidoPrevio.metodoPago) {
        // Si ya estaba entregado con un medio de pago y se corrige el medio de pago, mover monto entre cuentas
        await ajustarCajaPorMetodo(tx, pedidoPrevio.metodoPago as MetodoPago, -pedidoPrevio.precioTotal);
        await ajustarCajaPorMetodo(tx, metodoPago!, pedidoPrevio.precioTotal);
      }

      return pedidoActualizado;
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    console.error('Error updating pedido estado:', error);
    res.status(500).json({ success: false, error: 'Error al actualizar el estado del pedido' });
  }
});

app.delete('/api/pedidos/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const pedido = await prisma.pedido.findUnique({ where: { id } });
    if (!pedido) {
      return res.status(404).json({ success: false, error: 'Pedido no encontrado' });
    }

    await prisma.$transaction(async (tx) => {
      if (pedido.estado === 'ENTREGADO' && pedido.metodoPago) {
        await ajustarCajaPorMetodo(tx, pedido.metodoPago as MetodoPago, -pedido.precioTotal);
      }
      await tx.pedido.delete({ where: { id } });
    });

    res.json({ success: true, data: null });
  } catch (error) {
    console.error('Error deleting pedido:', error);
    res.status(500).json({ success: false, error: 'Error al eliminar el pedido' });
  }
});

// ============================================================
// GASTOS (COSTOS EXTRA)
// ============================================================
app.get('/api/gastos', async (_req: Request, res: Response) => {
  try {
    const gastos = await prisma.gasto.findMany({
      orderBy: { fecha: 'desc' },
    });
    res.json({ success: true, data: gastos });
  } catch (error) {
    console.error('Error fetching gastos:', error);
    res.status(500).json({ success: false, error: 'Error al obtener gastos' });
  }
});

app.post('/api/gastos', async (req: Request, res: Response) => {
  try {
    const data: CreateGastoDto = req.body;

    if (!data.metodoPago || !isMetodoPagoValido(data.metodoPago)) {
      return res.status(400).json({
        success: false,
        error: 'Seleccioná si el gasto fue en efectivo o transferencia',
      });
    }

    const nuevoGasto = await prisma.$transaction(async (tx) => {
      const gasto = await tx.gasto.create({
        data: {
          concepto: data.concepto,
          monto: data.monto,
          categoria: (data.categoria as any) ?? 'OTROS',
          metodoPago: data.metodoPago,
          fecha: data.fecha ? new Date(data.fecha as string) : new Date(),
          notas: data.notas ?? null,
        },
      });

      await ajustarCajaPorMetodo(tx, data.metodoPago!, -data.monto);

      return gasto;
    });

    res.status(201).json({ success: true, data: nuevoGasto });
  } catch (error) {
    console.error('Error creating gasto:', error);
    res.status(500).json({ success: false, error: 'Error al registrar el gasto' });
  }
});

app.patch('/api/gastos/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { concepto, monto, categoria, metodoPago } = req.body as {
      concepto?: string;
      monto?: number;
      categoria?: string;
      metodoPago?: MetodoPago;
    };

    if (metodoPago !== undefined && !isMetodoPagoValido(metodoPago)) {
      return res.status(400).json({ success: false, error: 'Medio de pago inválido' });
    }

    const gasto = await prisma.gasto.findUnique({ where: { id } });
    if (!gasto) {
      return res.status(404).json({ success: false, error: 'Gasto no encontrado' });
    }

    const gastoActualizado = await prisma.$transaction(async (tx) => {
      const prevMetodo = gasto.metodoPago as MetodoPago | null;
      const prevMonto = gasto.monto;
      const nextMetodo = metodoPago !== undefined ? metodoPago : prevMetodo;
      const nextMonto = monto !== undefined ? monto : prevMonto;

      const updated = await tx.gasto.update({
        where: { id },
        data: {
          ...(concepto !== undefined && { concepto }),
          ...(monto !== undefined && { monto }),
          ...(categoria !== undefined && { categoria: categoria as any }),
          ...(metodoPago !== undefined && { metodoPago }),
        },
      });

      // Ajustar diferencia en caja si el gasto original impactó en caja
      if (prevMetodo) {
        await ajustarCajaPorMetodo(tx, prevMetodo, prevMonto);
        if (nextMetodo) {
          await ajustarCajaPorMetodo(tx, nextMetodo, -nextMonto);
        }
      }

      return updated;
    });

    res.json({ success: true, data: gastoActualizado });
  } catch (error) {
    console.error('Error updating gasto:', error);
    res.status(500).json({ success: false, error: 'Error al actualizar el gasto' });
  }
});

app.delete('/api/gastos/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const gasto = await prisma.gasto.findUnique({ where: { id } });
    if (!gasto) {
      return res.status(404).json({ success: false, error: 'Gasto no encontrado' });
    }

    await prisma.$transaction(async (tx) => {
      if (gasto.metodoPago) {
        await ajustarCajaPorMetodo(tx, gasto.metodoPago as MetodoPago, gasto.monto);
      }
      await tx.gasto.delete({ where: { id } });
    });

    res.json({ success: true, data: null });
  } catch (error) {
    console.error('Error deleting gasto:', error);
    res.status(500).json({ success: false, error: 'Error al eliminar el gasto' });
  }
});

// ============================================================
// CONSUMO INTERNO (hamburguesas consumidas por el equipo)
// ============================================================
app.post('/api/stock/consumo-interno', async (req: Request, res: Response) => {
  try {
    const { distribucion, notas } = req.body as {
      distribucion: Partial<Record<TipoHamburguesa, number>>;
      notas?: string;
    };

    // Validar que al menos un tipo tenga cantidad > 0
    const itemsValidos = Object.entries(distribucion).filter(([, v]) => v && v > 0) as [TipoHamburguesa, number][];
    if (itemsValidos.length === 0) {
      return res.status(400).json({ success: false, error: 'Ingresá al menos una hamburguesa para registrar el consumo.' });
    }

    const totalConsumo = itemsValidos.reduce((s, [, v]) => s + v, 0);

    const result = await prisma.$transaction(async (tx) => {
      // Verificar stock suficiente
      let stock = await tx.stock.findFirst();
      if (!stock) {
        stock = await tx.stock.create({ data: { cantidadActual: 0 } });
      }

      if (stock.cantidadActual < totalConsumo) {
        throw new Error(`Stock insuficiente. Tenés ${stock.cantidadActual} hamburguesas disponibles y querés consumir ${totalConsumo}.`);
      }

      // Verificar stock suficiente por tipo
      await ensureStockPorTipo(tx);
      for (const [tipo, cantidad] of itemsValidos) {
        const stockTipo = await tx.stockPorTipo.findUnique({ where: { tipo } });
        if (!stockTipo || stockTipo.cantidadActual < cantidad) {
          throw new Error(`Stock insuficiente de ${tipo}. Disponible: ${stockTipo?.cantidadActual ?? 0}, requerido: ${cantidad}.`);
        }
      }

      // Descontar stock total
      const balancePosterior = stock.cantidadActual - totalConsumo;
      await tx.stock.update({
        where: { id: stock.id },
        data: { cantidadActual: balancePosterior },
      });

      // Registrar movimiento
      const motivoDesc = itemsValidos
        .map(([k, v]) => `${v} ${k.replace('_', '/')}`)
        .join(', ');
      await tx.movimientoStock.create({
        data: {
          tipo: PrismaMovimientoTipo.CONSUMO_INTERNO,
          cantidad: -totalConsumo,
          balancePosterior,
          motivo: `Consumo interno: ${motivoDesc}${notas ? ` — ${notas}` : ''}`,
        },
      });

      // Descontar por tipo
      for (const [tipo, cantidad] of itemsValidos) {
        await tx.stockPorTipo.update({
          where: { tipo },
          data: { cantidadActual: { decrement: cantidad } },
        });
      }

      return { cantidadActual: balancePosterior, totalConsumido: totalConsumo };
    });

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error registrando consumo interno:', error);
    const message = error instanceof Error ? error.message : 'Error al registrar el consumo interno';
    res.status(400).json({ success: false, error: message });
  }
});

// ============================================================
// AJUSTE MANUAL DE STOCK (fija la cantidad real por tipo)
// ============================================================
app.put('/api/stock/ajuste', async (req: Request, res: Response) => {
  try {
    const { distribucion, notas } = req.body as {
      distribucion: Partial<Record<TipoHamburguesa, number>>;
      notas?: string;
    };

    // Validar valores: enteros >= 0 (solo se ajustan los tipos enviados)
    const nuevos: [TipoHamburguesa, number][] = [];
    for (const tipo of TIPOS_HAMBURGUESA) {
      const valor = distribucion?.[tipo];
      if (valor === undefined || valor === null) continue;
      if (!Number.isInteger(valor) || valor < 0) {
        return res.status(400).json({
          success: false,
          error: `Cantidad inválida para ${tipo}. Debe ser un número entero mayor o igual a 0.`,
        });
      }
      nuevos.push([tipo, valor]);
    }
    if (nuevos.length === 0) {
      return res.status(400).json({ success: false, error: 'Indicá la cantidad de al menos un tipo de hamburguesa.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      let stock = await tx.stock.findFirst();
      if (!stock) {
        stock = await tx.stock.create({ data: { cantidadActual: 0 } });
      }
      await ensureStockPorTipo(tx);

      const cambios: string[] = [];
      const filasPrevias = await tx.stockPorTipo.findMany();
      const cantidades = new Map<string, number>(filasPrevias.map((f) => [f.tipo, f.cantidadActual]));
      const updates = [];
      for (const [tipo, nuevaCantidad] of nuevos) {
        const previa = cantidades.get(tipo) ?? 0;
        if (previa !== nuevaCantidad) {
          cambios.push(`${tipo.replace('_', '/')}: ${previa} → ${nuevaCantidad}`);
          cantidades.set(tipo, nuevaCantidad);
          updates.push(tx.stockPorTipo.update({ where: { tipo }, data: { cantidadActual: nuevaCantidad } }));
        }
      }
      await Promise.all(updates);

      // El total siempre se recalcula como la suma de los tipos
      const nuevoTotal = Array.from(cantidades.values()).reduce((s, n) => s + n, 0);
      const diferencia = nuevoTotal - stock.cantidadActual;

      await tx.stock.update({ where: { id: stock.id }, data: { cantidadActual: nuevoTotal } });

      if (cambios.length > 0 || diferencia !== 0) {
        await tx.movimientoStock.create({
          data: {
            tipo: PrismaMovimientoTipo.AJUSTE_MANUAL,
            cantidad: diferencia,
            balancePosterior: nuevoTotal,
            motivo: `Ajuste manual de stock: ${cambios.join(', ') || 'recálculo del total'}${notas ? ` — ${notas}` : ''}`,
          },
        });
      }

      return { cantidadActual: nuevoTotal, diferencia };
    });

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error ajustando stock:', error);
    const message = error instanceof Error ? error.message : 'Error al ajustar el stock';
    res.status(400).json({ success: false, error: message });
  }
});

// Escucha solo en desarrollo local; en Vercel el runtime importa el handler directamente
if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`🍗 TodoPollo y Más API corriendo en http://localhost:${PORT}`);
  });
}

export default app;
