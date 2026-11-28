import "server-only";
import ExcelJS from "exceljs";
import { formatDateBo } from "@/lib/fechas";
import { PAYMENT_LABEL } from "@/lib/labels";
import { RATE_SCALE } from "@/lib/money/money";
import type { Balances } from "./balances";
import type { Report } from "./build";

const MONEY = "#,##0.00";
const RATE = "0.0000";
const TINTA = "FF1D232B";
const BANCO = "FFEFEBE4";

/** Centavos → número para la celda (solo al escribir; los cálculos se hicieron en centavos). */
const n = (cents: number) => cents / 100;
const tc = (rateE4: number) => rateE4 / RATE_SCALE;
const moneda = (c: string) => (c === "USD" ? "$us" : "Bs");

function addTable(ws: ExcelJS.Worksheet, columns: { header: string; width: number; fmt?: string }[], rows: unknown[][], total?: unknown[]) {
  ws.columns = columns.map((c) => ({ header: c.header, width: c.width, style: c.fmt ? { numFmt: c.fmt } : {} }));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TINTA } };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 30;
  for (const r of rows) ws.addRow(r);
  if (total) {
    const row = ws.addRow(total);
    row.font = { bold: true };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BANCO } };
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

export async function reportToExcel(
  report: Report,
  desde: string,
  hasta: string,
  saldos?: { porCobrar: Balances; porPagar: Balances },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Motores · Ventas y compras";
  wb.created = new Date();
  const periodo = `${formatDateBo(new Date(`${desde}T12:00:00-04:00`))} al ${formatDateBo(new Date(`${hasta}T12:00:00-04:00`))}`;
  const t = report.totales;

  // Resumen
  const resumen = wb.addWorksheet("Resumen");
  resumen.columns = [{ width: 34 }, { width: 18, style: { numFmt: MONEY } }, { width: 18, style: { numFmt: MONEY } }];
  resumen.addRow(["Reporte de ventas, compras y margen"]).font = { bold: true, size: 14 };
  resumen.addRow([`Período: ${periodo}`]);
  resumen.addRow(["Cada monto se convierte con el tipo de cambio de su propia operación (Bs por 1 $us)."]).font = { italic: true, color: { argb: "FF4A5461" } };
  resumen.addRow([]);
  const head = resumen.addRow(["", "Bolivianos (Bs)", "Dólares ($us)"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TINTA } };
  resumen.addRow([`Ventas (${t.cantidadVentas})`, n(t.ventas.bobCents), n(t.ventas.usdCents)]);
  resumen.addRow(["Costo de lo vendido", n(t.costoVendido.bobCents), n(t.costoVendido.usdCents)]);
  const margen = resumen.addRow(["Margen", n(t.margen.bobCents), n(t.margen.usdCents)]);
  margen.font = { bold: true };
  resumen.addRow([`Compras con costos extra (${t.cantidadCompras})`, n(t.compras.bobCents), n(t.compras.usdCents)]);
  resumen.addRow(["  de eso, costos extra (flete, aduana…)", n(t.costosExtra.bobCents), n(t.costosExtra.usdCents)]);
  resumen.addRow([]);
  resumen.addRow([
    "Si el tipo de cambio cambió entre la compra y la venta, el margen en Bs y en $us no es proporcional: esa diferencia es la diferencia cambiaria.",
  ]).font = { italic: true, color: { argb: "FF4A5461" } };

  addTable(
    wb.addWorksheet("Ventas"),
    [
      { header: "N.º", width: 8 },
      { header: "Fecha", width: 12 },
      { header: "Cliente", width: 30 },
      { header: "Forma de pago", width: 14 },
      { header: "Moneda", width: 9 },
      { header: "Total (moneda original)", width: 16, fmt: MONEY },
      { header: "Tipo de cambio", width: 11, fmt: RATE },
      { header: "Total Bs", width: 15, fmt: MONEY },
      { header: "Total $us", width: 15, fmt: MONEY },
      { header: "Costo Bs", width: 15, fmt: MONEY },
      { header: "Costo $us", width: 15, fmt: MONEY },
      { header: "Margen Bs", width: 15, fmt: MONEY },
      { header: "Margen $us", width: 15, fmt: MONEY },
    ],
    report.ventas.map((v) => [
      `V-${v.numero}`,
      formatDateBo(v.fecha),
      v.cliente,
      PAYMENT_LABEL[v.formaPago] ?? v.formaPago,
      moneda(v.moneda),
      n(v.totalCents),
      tc(v.tcE4),
      n(v.totalBobCents),
      n(v.totalUsdCents),
      n(v.costoBobCents),
      n(v.costoUsdCents),
      n(v.margenBobCents),
      n(v.margenUsdCents),
    ]),
    ["Total", "", "", "", "", "", "", n(t.ventas.bobCents), n(t.ventas.usdCents), n(t.costoVendido.bobCents), n(t.costoVendido.usdCents), n(t.margen.bobCents), n(t.margen.usdCents)],
  );

  addTable(
    wb.addWorksheet("Compras"),
    [
      { header: "N.º", width: 8 },
      { header: "Fecha", width: 12 },
      { header: "Proveedor", width: 32 },
      { header: "Moneda", width: 9 },
      { header: "Total (moneda original)", width: 16, fmt: MONEY },
      { header: "Tipo de cambio", width: 11, fmt: RATE },
      { header: "Mercadería Bs", width: 15, fmt: MONEY },
      { header: "Mercadería $us", width: 15, fmt: MONEY },
      { header: "Costos extra Bs", width: 15, fmt: MONEY },
      { header: "Costos extra $us", width: 15, fmt: MONEY },
      { header: "Costo total Bs", width: 15, fmt: MONEY },
      { header: "Costo total $us", width: 15, fmt: MONEY },
    ],
    report.compras.map((c) => [
      `C-${c.numero}`,
      formatDateBo(c.fecha),
      c.proveedor,
      moneda(c.moneda),
      n(c.totalCents),
      tc(c.tcE4),
      n(c.totalBobCents),
      n(c.totalUsdCents),
      n(c.extrasBobCents),
      n(c.extrasUsdCents),
      n(c.costoTotalBobCents),
      n(c.costoTotalUsdCents),
    ]),
    [
      "Total",
      "",
      "",
      "",
      "",
      "",
      n(t.compras.bobCents - t.costosExtra.bobCents),
      n(t.compras.usdCents - t.costosExtra.usdCents),
      n(t.costosExtra.bobCents),
      n(t.costosExtra.usdCents),
      n(t.compras.bobCents),
      n(t.compras.usdCents),
    ],
  );

  addTable(
    wb.addWorksheet("Margen por artículo"),
    [
      { header: "Venta", width: 8 },
      { header: "Fecha", width: 12 },
      { header: "Cliente", width: 26 },
      { header: "Artículo", width: 40 },
      { header: "Cant.", width: 7 },
      { header: "Venta Bs", width: 14, fmt: MONEY },
      { header: "Costo Bs", width: 14, fmt: MONEY },
      { header: "Margen Bs", width: 14, fmt: MONEY },
      { header: "Venta $us", width: 14, fmt: MONEY },
      { header: "Costo $us", width: 14, fmt: MONEY },
      { header: "Margen $us", width: 14, fmt: MONEY },
    ],
    report.margen.map((m) => [
      `V-${m.venta}`,
      formatDateBo(m.fecha),
      m.cliente,
      m.articulo,
      m.cantidad,
      n(m.ventaBobCents),
      n(m.costoBobCents),
      n(m.margenBobCents),
      n(m.ventaUsdCents),
      n(m.costoUsdCents),
      n(m.margenUsdCents),
    ]),
  );

  if (saldos) {
    const filas = (titulo: string, quien: string, prefijo: string, b: Balances) => [
      [titulo],
      ["N.º", "Fecha", quien, "Vence", "Moneda", "Total", "Pagado", "Saldo", "Saldo Bs", "Saldo $us", "Estado"],
      ...b.filas.map((f) => [
        `${prefijo}-${f.numero}`,
        formatDateBo(f.fecha),
        f.nombre,
        f.vence ? formatDateBo(f.vence) : "",
        moneda(f.moneda),
        n(f.totalCents),
        n(f.pagadoCents),
        n(f.saldoCents),
        n(f.saldoBobCents),
        n(f.saldoUsdCents),
        f.vencida ? "Vencida" : "",
      ]),
      ["Total", "", "", "", "", "", "", "", n(b.total.bobCents), n(b.total.usdCents), ""],
      [],
    ];
    const ws = wb.addWorksheet("Saldos");
    ws.columns = [
      { width: 8 },
      { width: 12 },
      { width: 30 },
      { width: 12 },
      { width: 9 },
      ...Array.from({ length: 5 }, () => ({ width: 15, style: { numFmt: MONEY } })),
      { width: 10 },
    ];
    ws.addRow([`Saldos pendientes al ${formatDateBo(new Date())} (no dependen del período)`]).font = { bold: true, size: 13 };
    ws.addRow([]);
    for (const row of [...filas("Por cobrar a clientes", "Cliente", "V", saldos.porCobrar), ...filas("Por pagar a proveedores", "Proveedor", "C", saldos.porPagar)]) {
      const r = ws.addRow(row);
      if (row.length === 1) r.font = { bold: true, size: 12 };
      if (row[0] === "N.º") {
        r.font = { bold: true, color: { argb: "FFFFFFFF" } };
        r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TINTA } };
      }
      if (row[0] === "Total") {
        r.font = { bold: true };
        r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BANCO } };
      }
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
