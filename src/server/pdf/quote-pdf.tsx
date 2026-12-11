// Branded one-page price quote for a client (D720). Rendered on the server with @react-pdf/renderer.
// Shows only what the client pays: no costs, no margins.
import path from "node:path";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { CONTACT } from "@/lib/contact";
import { DELIVERY_LABEL } from "@/components/ops/labels";
import { formatDate } from "@/domain/time";
import type { quoteDocument } from "@/server/services/ops";

type QuoteDoc = Awaited<ReturnType<typeof quoteDocument>>;

const FOREST = "#11301A";
const LIME = "#8BC53F";
const MIST = "#F3F9EB";
const INK = "#1F2A22";
const SOFT = "#5B6B5F";

const s = StyleSheet.create({
  page: { padding: 40, paddingBottom: 70, fontFamily: "Helvetica", fontSize: 10.5, color: INK },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 14, borderBottomWidth: 2, borderBottomColor: LIME },
  logo: { width: 120 },
  meta: { alignItems: "flex-end" },
  metaLabel: { fontSize: 8, color: SOFT, textTransform: "uppercase", letterSpacing: 0.6 },
  metaValue: { fontSize: 10, fontFamily: "Helvetica-Bold", color: FOREST, marginBottom: 4 },
  title: { fontSize: 24, fontFamily: "Helvetica-Bold", color: FOREST, marginTop: 22 },
  subtitle: { fontSize: 11, color: SOFT, marginTop: 4 },
  priceBox: { flexDirection: "row", marginTop: 20, backgroundColor: FOREST, borderRadius: 8, padding: 18 },
  priceCol: { flex: 1 },
  priceLabel: { fontSize: 8.5, color: LIME, textTransform: "uppercase", letterSpacing: 0.6 },
  priceBig: { fontSize: 26, fontFamily: "Helvetica-Bold", color: "#FFFFFF", marginTop: 4 },
  priceSmall: { fontSize: 15, fontFamily: "Helvetica-Bold", color: "#FFFFFF", marginTop: 8 },
  priceNote: { fontSize: 8.5, color: "#C9D8C0", marginTop: 4 },
  section: { marginTop: 20 },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", color: FOREST, marginBottom: 8 },
  table: { borderWidth: 1, borderColor: "#D5E3C6", borderRadius: 6 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#E4EDDA", paddingVertical: 7, paddingHorizontal: 10 },
  rowLast: { flexDirection: "row", paddingVertical: 7, paddingHorizontal: 10 },
  cellK: { width: 150, color: SOFT },
  cellV: { flex: 1, fontFamily: "Helvetica-Bold", color: INK },
  bullet: { flexDirection: "row", marginBottom: 5 },
  dot: { width: 12, color: LIME, fontFamily: "Helvetica-Bold" },
  steps: { backgroundColor: MIST, borderRadius: 6, padding: 12, borderLeftWidth: 3, borderLeftColor: LIME },
  foot: { position: "absolute", left: 40, right: 40, bottom: 28, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#D5E3C6", paddingTop: 8, fontSize: 8.5, color: SOFT },
});

const birr = (n: number) => `${n.toLocaleString("en-US")} birr`;

function Row({ k, v, last }: { k: string; v: string; last?: boolean }) {
  return <View style={last ? s.rowLast : s.row}><Text style={s.cellK}>{k}</Text><Text style={s.cellV}>{v}</Text></View>;
}
function Bullet({ children }: { children: string }) {
  return <View style={s.bullet}><Text style={s.dot}>•</Text><Text style={{ flex: 1 }}>{children}</Text></View>;
}

function QuotePdf({ q }: { q: QuoteDoc }) {
  const name = `${q.client.firstName} ${q.client.lastName}`.trim();
  const included = [
    "Fresh meals cooked in our kitchen and weighed to your calorie and protein targets",
    `Up to ${q.pkg.swapLimit} meal swaps a week`,
    "A weekly check-in with our nutritionist, who adjusts your plan as you go",
    ...(q.pkg.coaching ? [q.pkg.coaching] : []),
  ];
  return (
    <Document title={`Quest Meals quote ${q.ref}`} author="Quest Meals">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          {/* react-pdf images take no alt text */}
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image style={s.logo} src={path.join(process.cwd(), "public", "brand", "logo-horizontal.png")} />
          <View style={s.meta}>
            <Text style={s.metaLabel}>Quote</Text><Text style={s.metaValue}>{q.ref}</Text>
            <Text style={s.metaLabel}>Valid until</Text><Text style={s.metaValue}>{formatDate(q.validUntil, "long")}</Text>
          </View>
        </View>

        <Text style={s.title}>Your meal plan, {q.client.firstName}</Text>
        <Text style={s.subtitle}>Prepared for {name} on {formatDate(q.issued, "long")}</Text>

        <View style={s.priceBox}>
          <View style={s.priceCol}>
            <Text style={s.priceLabel}>Per month</Text>
            <Text style={s.priceBig}>{birr(q.planPrice)}</Text>
            <Text style={s.priceNote}>Everything included, VAT included</Text>
          </View>
          <View style={s.priceCol}>
            <Text style={s.priceLabel}>Per day</Text>
            <Text style={s.priceSmall}>{birr(q.priceDayBirr)}</Text>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.h2}>Your plan</Text>
          <View style={s.table}>
            <Row k="Package" v={q.pkg.name} />
            <Row k="Meal size" v={`${q.size.label} · about ${q.size.kcal.toLocaleString("en-US")} kcal and ${q.size.proteinG} g protein a day`} />
            <Row k="Delivery" v={DELIVERY_LABEL[q.deliveryOption] ?? q.deliveryOption} />
            <Row k="Start" v={q.quickStart ? "Tomorrow (quick start)" : "Next Monday"} last />
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.h2}>{"What's included"}</Text>
          {included.map((t) => <Bullet key={t}>{t}</Bullet>)}
        </View>

        <View style={s.section}>
          <Text style={s.h2}>To start</Text>
          <View style={s.steps}>
            <Text>{`Reply to us on WhatsApp at ${CONTACT.whatsappLabel}. We'll send your invoice, and your first meals start on the date above.`}</Text>
          </View>
        </View>

        <View style={s.foot} fixed>
          <Text>Quest Meals · Addis Ababa</Text>
          <Text>WhatsApp {CONTACT.whatsappLabel} · {CONTACT.email} · @{CONTACT.instagram}</Text>
        </View>
      </Page>
    </Document>
  );
}

export function renderQuotePdf(q: QuoteDoc): Promise<Buffer> {
  return renderToBuffer(<QuotePdf q={q} />);
}
