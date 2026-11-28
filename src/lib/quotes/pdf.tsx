import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatDateBo } from "@/lib/fechas";
import { convertCents, formatMoney, formatRate, type Currency } from "@/lib/money/money";

const TINTA = "#1d232b";
const SUAVE = "#4a5461";
const FILETE = "#d9d3c8";
const BANCO = "#efebe4";
const ACEITE = "#b45309";

const s = StyleSheet.create({
  page: { padding: 36, fontSize: 9.5, fontFamily: "Helvetica", color: TINTA },
  cabecera: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 2, borderBottomColor: TINTA, paddingBottom: 10 },
  negocio: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  dato: { fontSize: 8.5, color: SUAVE, marginTop: 1.5 },
  marca: { fontSize: 8, color: ACEITE, letterSpacing: 1.5, textTransform: "uppercase", textAlign: "right" },
  numero: { fontSize: 18, fontFamily: "Helvetica-Bold", textAlign: "right", marginTop: 2 },
  bloque: { flexDirection: "row", gap: 16, marginTop: 14 },
  caja: { flex: 1, borderWidth: 1, borderColor: FILETE, padding: 8 },
  rotulo: { fontSize: 7.5, color: SUAVE, textTransform: "uppercase", letterSpacing: 0.8 },
  valor: { fontSize: 10, marginTop: 2 },
  tabla: { marginTop: 16 },
  filaCab: { flexDirection: "row", backgroundColor: TINTA, color: "#ffffff", paddingVertical: 5, fontFamily: "Helvetica-Bold" },
  fila: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: FILETE, paddingVertical: 6 },
  c: { paddingHorizontal: 4 },
  n: { paddingHorizontal: 4, textAlign: "right" },
  totales: { marginTop: 10, alignSelf: "flex-end", width: "48%" },
  totalFila: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  totalGrande: { flexDirection: "row", justifyContent: "space-between", backgroundColor: BANCO, padding: 6, marginTop: 2 },
  nota: { marginTop: 16, fontSize: 8.5, color: SUAVE, lineHeight: 1.4 },
  pie: { position: "absolute", bottom: 24, left: 36, right: 36, fontSize: 7.5, color: SUAVE, textAlign: "center" },
});

export type QuotePdfData = {
  negocio: { name: string; nit: string | null; phone: string | null; address: string | null; city: string | null; quoteFooter: string | null };
  number: number;
  date: Date;
  validUntil: Date;
  customerName: string;
  customerPhone: string | null;
  currency: Currency;
  rateE4: number;
  totalCents: number;
  notes: string | null;
  items: { description: string; quantity: number; unitPriceCents: number; subtotalCents: number; warrantyDays: number | null }[];
};

const COLS = [
  { h: "Descripción", w: "50%" },
  { h: "Cant.", w: "8%", num: true },
  { h: "Precio unit.", w: "16%", num: true },
  { h: "Subtotal", w: "16%", num: true },
  { h: "Garantía", w: "10%", num: true },
] as const;

function CotizacionPdf({ q }: { q: QuotePdfData }) {
  const otra: Currency = q.currency === "USD" ? "BOB" : "USD";
  const equivalente = convertCents(q.totalCents, q.currency, otra, q.rateE4);
  const contacto = [q.negocio.phone, q.negocio.address, q.negocio.city].filter(Boolean).join(" · ");
  return (
    <Document title={`Cotización P-${q.number}`} author={q.negocio.name} language="es-BO">
      <Page size="A4" style={s.page}>
        <View style={s.cabecera}>
          <View style={{ maxWidth: "60%" }}>
            <Text style={s.negocio}>{q.negocio.name}</Text>
            {q.negocio.nit && <Text style={s.dato}>NIT {q.negocio.nit}</Text>}
            {contacto && <Text style={s.dato}>{contacto}</Text>}
          </View>
          <View>
            <Text style={s.marca}>Cotización</Text>
            <Text style={s.numero}>P-{q.number}</Text>
            <Text style={[s.dato, { textAlign: "right" }]}>Fecha: {formatDateBo(q.date)}</Text>
          </View>
        </View>

        <View style={s.bloque}>
          <View style={s.caja}>
            <Text style={s.rotulo}>Para</Text>
            <Text style={s.valor}>{q.customerName}</Text>
            {q.customerPhone && <Text style={s.dato}>{q.customerPhone}</Text>}
          </View>
          <View style={s.caja}>
            <Text style={s.rotulo}>Válida hasta</Text>
            <Text style={s.valor}>{formatDateBo(q.validUntil)}</Text>
            <Text style={s.dato}>Precios en {q.currency === "USD" ? "dólares" : "bolivianos"}</Text>
          </View>
        </View>

        <View style={s.tabla}>
          <View style={s.filaCab}>
            {COLS.map((c) => (
              <Text key={c.h} style={["num" in c ? s.n : s.c, { width: c.w }]}>
                {c.h}
              </Text>
            ))}
          </View>
          {q.items.map((i, k) => (
            <View key={k} style={s.fila} wrap={false}>
              <Text style={[s.c, { width: COLS[0].w }]}>{i.description}</Text>
              <Text style={[s.n, { width: COLS[1].w }]}>{i.quantity}</Text>
              <Text style={[s.n, { width: COLS[2].w }]}>{formatMoney(i.unitPriceCents, q.currency)}</Text>
              <Text style={[s.n, { width: COLS[3].w }]}>{formatMoney(i.subtotalCents, q.currency)}</Text>
              <Text style={[s.n, { width: COLS[4].w }]}>{i.warrantyDays ? `${i.warrantyDays} días` : "—"}</Text>
            </View>
          ))}
        </View>

        <View style={s.totales}>
          <View style={s.totalGrande}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>Total</Text>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12 }}>{formatMoney(q.totalCents, q.currency)}</Text>
          </View>
          <View style={s.totalFila}>
            <Text style={{ color: SUAVE }}>Equivalente (TC {formatRate(q.rateE4)} Bs por 1 $us)</Text>
            <Text style={{ color: SUAVE }}>{formatMoney(equivalente, otra)}</Text>
          </View>
        </View>

        {q.notes && <Text style={s.nota}>{q.notes}</Text>}
        {q.negocio.quoteFooter && <Text style={s.nota}>{q.negocio.quoteFooter}</Text>}
        <Text style={s.nota}>
          La garantía corre desde la fecha de venta. Precios sujetos a disponibilidad del stock hasta la fecha de validez.
        </Text>

        <Text style={s.pie} fixed>
          {q.negocio.name} · Cotización P-{q.number} · {formatDateBo(q.date)}
        </Text>
      </Page>
    </Document>
  );
}

export async function quoteToPdf(q: QuotePdfData): Promise<Buffer> {
  return renderToBuffer(<CotizacionPdf q={q} />);
}
