// Branded one-page price quote for a client (D720). Rendered on the server with @react-pdf/renderer.
// Kept simple on purpose: greeting, one big price, three plan facts, what's included, how to start.
// Shows only what the client pays: no costs, no margins.
import path from "node:path";
import { Circle, Document, Image, Link, Page, Path, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { CONTACT, whatsappUrl } from "@/lib/contact";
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
  page: { padding: 48, paddingTop: 34, paddingBottom: 0, fontFamily: "Helvetica", fontSize: 11, color: FOREST, backgroundColor: "#FFFFFF" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { width: 110 },
  ref: { fontSize: 8.5, color: SOFT, textAlign: "right", lineHeight: 1.5 },
  hello: { fontSize: 28, fontFamily: "Helvetica-Bold", marginTop: 22, lineHeight: 1.15 },
  helloSub: { fontSize: 12, color: SOFT, marginTop: 8 },
  card: { marginTop: 18, backgroundColor: FOREST, borderRadius: 14, paddingVertical: 24, paddingHorizontal: 28, overflow: "hidden", position: "relative" },
  ring: { position: "absolute", right: -60, top: -60 },
  priceLabel: { fontSize: 9, color: LIME, letterSpacing: 1.2, textTransform: "uppercase" },
  price: { fontSize: 44, fontFamily: "Helvetica-Bold", color: "#FFFFFF", marginTop: 8 },
  per: { fontSize: 16, fontFamily: "Helvetica", color: "#C9D8C0" },
  priceSub: { fontSize: 11, color: "#C9D8C0", marginTop: 8 },
  facts: { flexDirection: "row", marginTop: 12, gap: 10 },
  fact: { flex: 1, backgroundColor: MIST, borderRadius: 10, padding: 12 },
  factK: { fontSize: 8.5, color: SOFT, letterSpacing: 0.8, textTransform: "uppercase" },
  factV: { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 5 },
  factS: { fontSize: 9.5, color: SOFT, marginTop: 2 },
  incl: { marginTop: 14 },
  h: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 7 },
  macro: { flex: 1, borderWidth: 1, borderColor: "#D5E3C6", borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  macroV: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  macroK: { fontSize: 8.5, color: SOFT, marginTop: 2, letterSpacing: 0.6, textTransform: "uppercase" },
  line: { fontSize: 10.5, marginTop: 3 },
  inclH: { fontSize: 12, fontFamily: "Helvetica-Bold", marginBottom: 10 },
  item: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  tick: { width: 16, height: 16, marginRight: 10 },
  cta: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: OAT, paddingVertical: 18, paddingHorizontal: 48, flexDirection: "row", alignItems: "center" },
  ctaBtn: { alignSelf: "flex-start", marginTop: 8, backgroundColor: FOREST, color: "#FFFFFF", fontSize: 11, fontFamily: "Helvetica-Bold", textDecoration: "none", paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16 },
  qrBox: { alignItems: "center", marginLeft: 16 },
  qrPad: { backgroundColor: "#FFFFFF", borderRadius: 8, padding: 6 },
  qr: { width: 62, height: 62 },
  qrCap: { fontSize: 8, color: SOFT, marginTop: 4 },
  ctaH: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  ctaT: { fontSize: 11, marginTop: 5, color: FOREST },
  ctaContact: { fontSize: 9, color: SOFT, marginTop: 12 },
});

const n = (v: number) => v.toLocaleString("en-US");
/** Address plus area, without saying the area twice when the address already names it. */
function dropOff(address: string | null, area: string | null): string {
  const a = address?.trim() ?? "";
  if (!area || a.toLowerCase().includes(area.toLowerCase())) return a;
  return [a, area].filter(Boolean).join(", ");
}
const DAY = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** [1..6] → "Mon–Sat"; a gap → "Mon, Wed, Fri". */
function dayRange(days: number[]): string {
  const d = [...days].sort((a, b) => a - b);
  const consecutive = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  return consecutive && d.length > 2 ? `${DAY[d[0]]}–${DAY[d[d.length - 1]]}` : d.map((x) => DAY[x]).join(", ");
}

function QuotePdf({ q, qr, startUrl }: { q: QuoteDoc; qr: string; startUrl: string }) {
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
          <View style={s.fact}><Text style={s.factK}>Package</Text><Text style={s.factV}>{q.pkg.name}</Text>
            <Text style={s.factS}>{`Meal size ${q.size.label}`}</Text></View>
          <View style={s.fact}><Text style={s.factK}>Dates</Text><Text style={s.factV}>{formatDate(q.dates.start)}</Text>
            <Text style={s.factS}>{`to ${formatDate(q.dates.end)} · ${q.dates.termMonths} month${q.dates.termMonths === 1 ? "" : "s"}`}</Text></View>
          <View style={s.fact}><Text style={s.factK}>Meals</Text><Text style={s.factV}>{dayRange(q.dates.serviceDays)}</Text>
            <Text style={s.factS}>{DELIVERY_LABEL[q.deliveryOption] ?? q.deliveryOption}</Text></View>
        </View>

        <Text style={s.h}>Your daily targets</Text>
        <View style={s.facts}>
          {([[n(q.targets.kcal), "kcal"], [`${q.targets.proteinG} g`, "protein"], [`${q.targets.carbG} g`, "carbs"], [`${q.targets.fatG} g`, "fat"]] as const).map(([v, k]) => (
            <View key={k} style={s.macro}><Text style={s.macroV}>{v}</Text><Text style={s.macroK}>{k}</Text></View>
          ))}
        </View>

        <Text style={s.h}>{q.deliveryOption === "pickup" ? "Pick-up" : "Drop-off"}</Text>
        {q.deliveryOption === "pickup" ? <Text style={s.line}>Adorsi Cafe kitchen, Addis Ababa</Text> : (
          <>
            <Text style={s.line}>{dropOff(q.client.address, q.client.area) || "Address to confirm with us on WhatsApp"}</Text>
            {q.client.landmark ? <Text style={[s.line, { color: SOFT }]}>{`Near ${q.client.landmark}`}</Text> : null}
          </>
        )}

        <View style={s.incl}>
          <Text style={s.inclH}>{"What's included"}</Text>
          {included.map((t) => <View key={t} style={s.item}><Svg style={s.tick} viewBox="0 0 16 16"><Circle cx={8} cy={8} r={8} fill={LIME} /><Path d="M4.5 8.3 L7 10.6 L11.5 5.6" stroke={FOREST} strokeWidth={1.8} fill="none" /></Svg><Text>{t}</Text></View>)}
        </View>

        <View style={s.cta}>
          <View style={{ flex: 1 }}>
            <Text style={s.ctaH}>Ready to start?</Text>
            <Link src={startUrl} style={s.ctaBtn}>Tap here to say yes on WhatsApp</Link>
            <Text style={s.ctaContact}>{`WhatsApp ${CONTACT.whatsappLabel}  ·  ${CONTACT.email}  ·  Instagram @${CONTACT.instagram}`}</Text>
          </View>
          <View style={s.qrBox}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <View style={s.qrPad}><Image style={s.qr} src={qr} /></View>
            <Text style={s.qrCap}>or scan to start</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

/** The "yes" link: opens WhatsApp to us with the quote number already typed, so we know which quote they mean. */
export function quoteStartUrl(q: QuoteDoc): string {
  return whatsappUrl(`Hi Quest! I'd like to start my ${q.pkg.name} plan. Quote ${q.ref}`);
}

export async function renderQuotePdf(q: QuoteDoc): Promise<Buffer> {
  const startUrl = quoteStartUrl(q);
  const qr = await QRCode.toDataURL(startUrl, { margin: 0, width: 372, errorCorrectionLevel: "M", color: { dark: "#11301A", light: "#FFFFFF" } });
  return renderToBuffer(<QuotePdf q={q} qr={qr} startUrl={startUrl} />);
}
