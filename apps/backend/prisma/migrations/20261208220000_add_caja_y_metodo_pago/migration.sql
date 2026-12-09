-- CreateEnum
CREATE TYPE "MetodoPago" AS ENUM ('EFECTIVO', 'TRANSFERENCIA');

-- AlterTable
ALTER TABLE "cajones" ADD COLUMN "metodo_pago" "MetodoPago";

-- AlterTable
ALTER TABLE "pedidos" ADD COLUMN "metodo_pago" "MetodoPago";

-- AlterTable
ALTER TABLE "gastos" ADD COLUMN "metodo_pago" "MetodoPago";

-- CreateTable
CREATE TABLE "caja" (
    "id" TEXT NOT NULL,
    "efectivo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "transferencia" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caja_pkey" PRIMARY KEY ("id")
);
