import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatDateBo } from "@/lib/fechas";
import { formatMoney, formatRate } from "@/lib/money/money";
import type { Report } from "./build";

const TINTA = "#1d232b";
const SUAVE = "#4a5461";
const FILETE = "#d9d3c8";
const BANCO = "#efebe4";
const ACEITE = "#b45309";

const s = StyleSheet.create({
  page: { padding: 28, fontSize: 8.5, fontFamily: "Helvetica", color: TINTA },
  marca: { fontSize: 7, color: ACEITE, letterSpacing: 1.5, textTransform: "uppercase" },
  titulo: { fontSize: 16, fontFamily: "Helvetica-Bold", marginTop: 4 },
  sub: { fontSize: 9, color: SUAVE, marginTop: 2 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 6 },
  resumen: { flexDirection: "row", borderWidth: 1, borderColor: FILETE, marginTop: 12 },
  celdaResumen: { flex: 1, padding: 8, borderRightWidth: 1, borderRightColor: FILETE },
  rotulo: { fontSize: 7.5, color: SUAVE },
  cifra: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 2 },
  cifraSub: { fontSize: 8.5, color: SUAVE },
  fila: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: FILETE, paddingVertical: 3.5 },
  cabecera: { flexDirection: "row", backgroundColor: TINTA, color: "#ffffff", paddingVertical: 4, fontFamily: "Helvetica-Bold" },
  total: { flexDirection: "row", backgroundColor: BANCO, paddingVertical: 4, fontFamily: "Helvetica-Bold", borderTopWidth: 1, borderTopColor: TINTA },
  c: { paddingHorizontal: 3 },
  num: { paddingHorizontal: 3, textAlign: "right" },
  nota: { fontSize: 7.5, color: SUAVE, marginTop: 10 },
  pie: { position: "absolute", bottom: 16, left: 28, right: 28, fontSize: 7, color: SUAVE, flexDirection: "row", justifyContent: "space-between" },
});

type Col = { h: string; w: number; num?: boolean };

function Tabla({ cols, rows, total }: { cols: Col[]; rows: string[][]; total?: string[] }) {
  return (
    <View>
      <View style={s.cabecera} fixed>
        {cols.map((c) => (
          <Text key={c.h} style={[c.num ? s.num : s.c, { width: `${c.w}%` }]}>
            {c.h}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.fila} wrap={false}>
          {r.map((v, j) => (
            <Text key={j} style={[cols[j].num ? s.num : s.c, { width: `${cols[j].w}%` }]}>
              {v}
            </Text>
          ))}
        </View>
      ))}
      {total && (
        <View style={s.total} wrap={false}>
          {total.map((v, j) => (
            <Text key={j} style={[cols[j].num ? s.num : s.c, { width: `${cols[j].w}%` }]}>
              {v}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const bs = (c: number) => formatMoney(c, "BOB");
const us = (c: number) => formatMoney(c, "USD");

function ReportePdf({ report, periodo, generado }: { report: Report; periodo: string; generado: string }) {
  const t = report.totales;
  return (
    <Document title={`Reporte ${periodo}`} author="Motores · Ventas y compras" language="es-BO">
      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={s.marca}>Motores · Ventas y compras</Text>
        <Text style={s.titulo}>Reporte de ventas, compras y margen</Text>
        <Text style={s.sub}>
          Período: {periodo}. Cada monto se convierte con el tipo de cambio de su propia operación (Bs por 1 $us).
        </Text>

        <View style={s.resumen}>
          {[
            { k: `Ventas (${t.cantidadVentas})`, v: t.ventas },
            { k: "Costo de lo vendido", v: t.costoVendido },
            { k: "Margen", v: t.margen },
            { k: `Compras (${t.cantidadCompras})`, v: t.compras },
          ].map((d, i) => (
            <View key={d.k} style={[s.celdaResumen, i === 3 ? { borderRightWidth: 0 } : {}]}>
              <Text style={s.rotulo}>{d.k}</Text>
              <Text style={s.cifra}>{bs(d.v.bobCents)}</Text>
              <Text style={s.cifraSub}>{us(d.v.usdCents)}</Text>
            </View>
          ))}
        </View>

        <Text style={s.h2}>Ventas</Text>
        {report.ventas.length === 0 ? (
          <Text style={s.sub}>Sin ventas en el período.</Text>
        ) : (
          <Tabla
            cols={[
              { h: "N.º", w: 6 },
              { h: "Fecha", w: 8 },
              { h: "Cliente", w: 20 },
              { h: "Total", w: 11, num: true },
              { h: "TC", w: 6, num: true },
              { h: "Total Bs", w: 10, num: true },
              { h: "Total $us", w: 9, num: true },
              { h: "Costo Bs", w: 10, num: true },
              { h: "Margen Bs", w: 10, num: true },
              { h: "Margen $us", w: 10, num: true },
            ]}
            rows={report.ventas.map((v) => [
              `V-${v.numero}`,
              formatDateBo(v.fecha),
              v.cliente,
              formatMoney(v.totalCents, v.moneda),
              formatRate(v.tcE4),
              bs(v.totalBobCents),
              us(v.totalUsdCents),
              bs(v.costoBobCents),
              bs(v.margenBobCents),
              us(v.margenUsdCents),
            ])}
            total={["Total", "", "", "", "", bs(t.ventas.bobCents), us(t.ventas.usdCents), bs(t.costoVendido.bobCents), bs(t.margen.bobCents), us(t.margen.usdCents)]}
          />
        )}

        <Text style={s.h2}>Compras</Text>
        {report.compras.length === 0 ? (
          <Text style={s.sub}>Sin compras en el período.</Text>
        ) : (
          <Tabla
            cols={[
              { h: "N.º", w: 7 },
              { h: "Fecha", w: 10 },
              { h: "Proveedor", w: 33 },
              { h: "Total", w: 14, num: true },
              { h: "TC", w: 8, num: true },
              { h: "Total Bs", w: 14, num: true },
              { h: "Total $us", w: 14, num: true },
            ]}
            rows={report.compras.map((c) => [
              `C-${c.numero}`,
              formatDateBo(c.fecha),
              c.proveedor,
              formatMoney(c.totalCents, c.moneda),
              formatRate(c.tcE4),
              bs(c.totalBobCents),
              us(c.totalUsdCents),
            ])}
            total={["Total", "", "", "", "", bs(t.compras.bobCents), us(t.compras.usdCents)]}
          />
        )}

        <Text style={s.h2} break={report.margen.length > 8}>
          Margen por artículo
        </Text>
        {report.margen.length === 0 ? (
          <Text style={s.sub}>Sin artículos vendidos en el período.</Text>
        ) : (
          <Tabla
            cols={[
              { h: "Venta", w: 6 },
              { h: "Artículo", w: 28 },
              { h: "Cant.", w: 5, num: true },
              { h: "Venta Bs", w: 10, num: true },
              { h: "Costo Bs", w: 10, num: true },
              { h: "Margen Bs", w: 11, num: true },
              { h: "Venta $us", w: 10, num: true },
              { h: "Costo $us", w: 10, num: true },
              { h: "Margen $us", w: 10, num: true },
            ]}
            rows={report.margen.map((m) => [
              `V-${m.venta}`,
              m.articulo,
              String(m.cantidad),
              bs(m.ventaBobCents),
              bs(m.costoBobCents),
              bs(m.margenBobCents),
              us(m.ventaUsdCents),
              us(m.costoUsdCents),
              us(m.margenUsdCents),
            ])}
          />
        )}

        <Text style={s.nota}>
          El costo de cada artículo es el que quedó guardado al venderlo: el de la compra del motor (con el tipo de cambio de esa
          compra) o el costo promedio del repuesto. Si el tipo de cambio cambió entre la compra y la venta, el margen en Bs y en $us
          no es proporcional: esa diferencia es la diferencia cambiaria. Las operaciones anuladas no se incluyen.
        </Text>

        <View style={s.pie} fixed>
          <Text>Generado el {generado}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function reportToPdf(report: Report, desde: string, hasta: string): Promise<Buffer> {
  const periodo = `${formatDateBo(new Date(`${desde}T12:00:00-04:00`))} al ${formatDateBo(new Date(`${hasta}T12:00:00-04:00`))}`;
  return renderToBuffer(<ReportePdf report={report} periodo={periodo} generado={formatDateBo(new Date())} />);
}
