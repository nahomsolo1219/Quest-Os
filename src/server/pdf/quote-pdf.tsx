// Branded one-page price quote for a client (D720). Rendered on the server with @react-pdf/renderer.
// Kept simple on purpose: greeting, one big price, three plan facts, what's included, how to start.
// Shows only what the client pays: no costs, no margins.
import path from "node:path";
import { Circle, Document, Image, Page, Path, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { CONTACT } from "@/lib/contact";
import { DELIVERY_LABEL } from "@/components/ops/labels";
import { formatDate } from "@/domain/time";
import type { quoteDocument } from "@/server/services/ops";

type QuoteDoc = Awaited<ReturnType<typeof quoteDocument>>;

const FOREST = "#11301A";
const LIME = "#8BC53F";
const MIST = "#F3F9EB";
const OAT = "#E4DFD0";
const SOFT = "#5B6B5F";

const s = StyleSheet.create({
  page: { padding: 48, paddingBottom: 0, fontFamily: "Helvetica", fontSize: 11, color: FOREST, backgroundColor: "#FFFFFF" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { width: 110 },
  ref: { fontSize: 8.5, color: SOFT, textAlign: "right", lineHeight: 1.5 },
  hello: { fontSize: 30, fontFamily: "Helvetica-Bold", marginTop: 46, lineHeight: 1.15 },
  helloSub: { fontSize: 12, color: SOFT, marginTop: 8 },
  card: { marginTop: 30, backgroundColor: FOREST, borderRadius: 14, paddingVertical: 30, paddingHorizontal: 30, overflow: "hidden", position: "relative" },
  ring: { position: "absolute", right: -60, top: -60 },
  priceLabel: { fontSize: 9, color: LIME, letterSpacing: 1.2, textTransform: "uppercase" },
  price: { fontSize: 44, fontFamily: "Helvetica-Bold", color: "#FFFFFF", marginTop: 8 },
  per: { fontSize: 16, fontFamily: "Helvetica", color: "#C9D8C0" },
  priceSub: { fontSize: 11, color: "#C9D8C0", marginTop: 8 },
  facts: { flexDirection: "row", marginTop: 18, gap: 10 },
  fact: { flex: 1, backgroundColor: MIST, borderRadius: 10, padding: 14 },
  factK: { fontSize: 8.5, color: SOFT, letterSpacing: 0.8, textTransform: "uppercase" },
  factV: { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 5 },
  factS: { fontSize: 9.5, color: SOFT, marginTop: 2 },
  incl: { marginTop: 26 },
  inclH: { fontSize: 12, fontFamily: "Helvetica-Bold", marginBottom: 10 },
  item: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  tick: { width: 16, height: 16, marginRight: 10 },
  cta: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: OAT, paddingVertical: 24, paddingHorizontal: 48 },
  ctaH: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  ctaT: { fontSize: 11, marginTop: 5, color: FOREST },
  ctaContact: { fontSize: 9, color: SOFT, marginTop: 12 },
});

const n = (v: number) => v.toLocaleString("en-US");

function QuotePdf({ q }: { q: QuoteDoc }) {
  const included = [
    "Meals weighed to your calories and protein",
    `Up to ${q.pkg.swapLimit} meal swaps a week`,
    "A weekly check-in with our nutritionist",
    ...(q.pkg.coaching ? [q.pkg.coaching] : []),
  ];
  return (
    <Document title={`Quest Meals quote ${q.ref}`} author="Quest Meals">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          {/* react-pdf images take no alt text */}
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image style={s.logo} src={path.join(process.cwd(), "public", "brand", "logo-horizontal.png")} />
          <Text style={s.ref}>{`Quote ${q.ref}\nValid until ${formatDate(q.validUntil, "long")}`}</Text>
        </View>

        <Text style={s.hello}>{`Hi ${q.client.firstName},\nhere's your plan.`}</Text>
        <Text style={s.helloSub}>Fresh meals, weighed for you, delivered in Addis.</Text>

        <View style={s.card}>
          <Svg style={s.ring} width={220} height={220} viewBox="0 0 220 220">
            <Circle cx={110} cy={110} r={90} stroke={LIME} strokeWidth={22} strokeOpacity={0.18} fill="none" />
          </Svg>
          <Text style={s.priceLabel}>Your price</Text>
          <Text style={s.price}>{n(q.planPrice)} birr <Text style={s.per}>/ month</Text></Text>
          <Text style={s.priceSub}>{`That's ${n(q.priceDayBirr)} birr a day · VAT included`}</Text>
        </View>

        <View style={s.facts}>
          <View style={s.fact}><Text style={s.factK}>Package</Text><Text style={s.factV}>{q.pkg.name}</Text></View>
          <View style={s.fact}><Text style={s.factK}>Meal size</Text><Text style={s.factV}>{q.size.label}</Text>
            <Text style={s.factS}>{`${n(q.size.kcal)} kcal · ${q.size.proteinG} g protein`}</Text></View>
          <View style={s.fact}><Text style={s.factK}>Delivery</Text><Text style={s.factV}>{DELIVERY_LABEL[q.deliveryOption] ?? q.deliveryOption}</Text>
            <Text style={s.factS}>{q.quickStart ? "Starts tomorrow" : "Starts next Monday"}</Text></View>
        </View>

        <View style={s.incl}>
          <Text style={s.inclH}>{"What's included"}</Text>
          {included.map((t) => <View key={t} style={s.item}><Svg style={s.tick} viewBox="0 0 16 16"><Circle cx={8} cy={8} r={8} fill={LIME} /><Path d="M4.5 8.3 L7 10.6 L11.5 5.6" stroke={FOREST} strokeWidth={1.8} fill="none" /></Svg><Text>{t}</Text></View>)}
        </View>

        <View style={s.cta}>
          <Text style={s.ctaH}>Ready to start?</Text>
          <Text style={s.ctaT}>{`Reply to us on WhatsApp at ${CONTACT.whatsappLabel}.`}</Text>
          <Text style={s.ctaContact}>{`${CONTACT.email}  ·  Instagram @${CONTACT.instagram}  ·  Quest Meals, Addis Ababa`}</Text>
        </View>
      </Page>
    </Document>
  );
}

export function renderQuotePdf(q: QuoteDoc): Promise<Buffer> {
  return renderToBuffer(<QuotePdf q={q} />);
}
