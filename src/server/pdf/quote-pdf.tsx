// Branded one-page price quote for a client (D720). Rendered on the server with @react-pdf/renderer.
// Kept simple on purpose: greeting, one big price, three plan facts, what's included, how to start.
// Shows only what the client pays: no costs, no margins.
import path from "node:path";
import { Circle, Document, Font, Image, Link, Page, Path, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { CONTACT, whatsappUrl } from "@/lib/contact";
import { DELIVERY_LABEL } from "@/components/ops/labels";
import { formatDate } from "@/domain/time";
import type { quoteDocument } from "@/server/services/ops";

type QuoteDoc = Awaited<ReturnType<typeof quoteDocument>>;
export type QuoteLang = "en" | "am";

const FOREST = "#11301A";
const LIME = "#8BC53F";
const MIST = "#F3F9EB";
const OAT = "#E4DFD0";
const SOFT = "#5B6B5F";

// Amharic text falls back to Noto Sans Ethiopic (assets/fonts, OFL); Latin text and numbers stay in Helvetica.
const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
Font.register({ family: "Ethiopic", fonts: [
  { src: path.join(FONT_DIR, "noto-sans-ethiopic-ethiopic-400-normal.woff") },
  { src: path.join(FONT_DIR, "noto-sans-ethiopic-ethiopic-700-normal.woff"), fontWeight: 700 },
] });
Font.registerHyphenationCallback((word) => [word]);
const REG = ["Helvetica", "Ethiopic"];
const BOLD: { fontFamily: string[]; fontWeight: 700 } = { fontFamily: ["Helvetica-Bold", "Ethiopic"], fontWeight: 700 };

const s = StyleSheet.create({
  page: { padding: 48, paddingTop: 34, paddingBottom: 0, fontFamily: REG, fontSize: 10.5, color: FOREST, backgroundColor: "#FFFFFF" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { width: 110 },
  ref: { fontSize: 8.5, color: SOFT, textAlign: "right", lineHeight: 1.5 },
  hello: { fontSize: 24, ...BOLD, marginTop: 16, lineHeight: 1.15 },
  helloSub: { fontSize: 11, color: SOFT, marginTop: 6 },
  card: { marginTop: 14, backgroundColor: FOREST, borderRadius: 14, paddingVertical: 18, paddingHorizontal: 26, overflow: "hidden", position: "relative" },
  ring: { position: "absolute", right: -60, top: -60 },
  priceLabel: { fontSize: 9, color: LIME, letterSpacing: 1.2, textTransform: "uppercase" },
  price: { fontSize: 38, ...BOLD, color: "#FFFFFF", marginTop: 8 },
  per: { fontSize: 16, fontFamily: REG, fontWeight: 400, color: "#C9D8C0" },
  priceSub: { fontSize: 11, color: "#C9D8C0", marginTop: 8 },
  facts: { flexDirection: "row", marginTop: 12, gap: 10 },
  fact: { flex: 1, backgroundColor: MIST, borderRadius: 10, padding: 12 },
  factK: { fontSize: 8.5, color: SOFT, letterSpacing: 0.8, textTransform: "uppercase" },
  factV: { fontSize: 13, ...BOLD, marginTop: 5 },
  factS: { fontSize: 9.5, color: SOFT, marginTop: 2 },
  incl: { marginTop: 14 },
  h: { fontSize: 11.5, ...BOLD, marginTop: 13, marginBottom: 6 },
  macro: { flex: 1, borderWidth: 1, borderColor: "#D5E3C6", borderRadius: 10, paddingVertical: 8, alignItems: "center" },
  macroV: { fontSize: 16, ...BOLD },
  macroK: { fontSize: 8.5, color: SOFT, marginTop: 2, letterSpacing: 0.6, textTransform: "uppercase" },
  line: { fontSize: 10, marginTop: 3 },
  choices: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 8 },
  choicesK: { fontSize: 9, color: SOFT, marginRight: 2 },
  choice: { fontSize: 9, borderWidth: 1, borderColor: "#D5E3C6", borderRadius: 10, paddingVertical: 3, paddingHorizontal: 8 },
  choiceOn: { fontSize: 9, ...BOLD, backgroundColor: "#E9F3DC", borderWidth: 1, borderColor: LIME, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 8 },
  cols: { flexDirection: "row", gap: 20 },
  col: { flex: 1 },
  meal: { flexDirection: "row", marginBottom: 5 },
  mealK: { width: 64, fontSize: 8.5, color: SOFT, textTransform: "uppercase", letterSpacing: 0.5, paddingTop: 1.5 },
  mealV: { flex: 1, fontSize: 10 },
  small: { fontSize: 8.5, color: SOFT, marginTop: 2 },
  inclH: { fontSize: 12, ...BOLD, marginBottom: 10 },
  item: { flexDirection: "row", alignItems: "flex-start", marginBottom: 5 },
  tick: { width: 13, height: 13, marginRight: 8 },
  cta: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: OAT, paddingVertical: 18, paddingHorizontal: 48, flexDirection: "row", alignItems: "center" },
  ctaBtn: { alignSelf: "flex-start", marginTop: 8, backgroundColor: FOREST, color: "#FFFFFF", fontSize: 11, ...BOLD, textDecoration: "none", paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16 },
  qrBox: { alignItems: "center", marginLeft: 16 },
  qrPad: { backgroundColor: "#FFFFFF", borderRadius: 8, padding: 6 },
  qr: { width: 62, height: 62 },
  qrCap: { fontSize: 8, color: SOFT, marginTop: 4 },
  ctaH: { fontSize: 15, ...BOLD },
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

/** [1..6] → "Mon–Sat"; a gap → "Mon, Wed, Fri". */
function dayRange(days: number[], names: readonly string[]): string {
  const d = [...days].sort((a, b) => a - b);
  const consecutive = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  return consecutive && d.length > 2 ? `${names[d[0]]}–${names[d[d.length - 1]]}` : d.map((x) => names[x]).join(", ");
}

// Everything the quote says, in English and Amharic. Package and meal names stay as they are in the app.
const T = {
  en: {
    ref: (ref: string, until: string) => `Quote ${ref}\nValid until ${until}`,
    hello: (name: string) => `Hi ${name},\nhere's your plan.`,
    tagline: "Fresh meals, weighed for you, delivered in Addis.",
    yourPrice: "Your price", perMonth: "/ month", birr: "birr",
    priceSub: (day: string, meal: string) => `${day} birr a day · about ${meal} birr a meal · VAT included`,
    pkg: "Package", size: (l: string) => `Meal size ${l}`, dates: "Dates",
    until: (end: string, m: number) => `to ${end} · ${m} month${m === 1 ? "" : "s"}`,
    meals: "Meals", days: ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    delivery: DELIVERY_LABEL as Record<string, string>,
    targets: "Your daily targets", macros: ["kcal", "protein", "carbs", "fat"],
    typical: "A typical day", slots: { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" } as Record<string, string>,
    menuChanges: "The menu changes every day.",
    included: "What's included",
    items: (swaps: number) => ["Meals weighed to your calories and protein", `Up to ${swaps} meal swaps a week`, "A weekly check-in with our nutritionist"],
    dropOff: "Drop-off", pickUp: "Pick-up", pickUpAt: "Adorsi Cafe kitchen, Addis Ababa", near: (l: string) => `Near ${l}`,
    noAddress: "Address to confirm with us on WhatsApp",
    choices: "Delivery choices, per month", choice: { pickup: "Pick-up", daily: "1 delivery a day", three_drops: "3 deliveries a day" } as Record<string, string>,
    pay: "How to pay", telebirr: "Telebirr", ready: "Ready to start?", tap: "Tap here to say yes on WhatsApp", scan: "or scan to start",
    startMsg: (pkg: string, ref: string) => `Hi Quest! I'd like to start my ${pkg} plan. Quote ${ref}`,
  },
  am: {
    ref: (ref: string, until: string) => `Quote ${ref}\nእስከ ${until} ይሠራል`,
    hello: (name: string) => `ሰላም ${name}፣\nእቅድዎ ይኸው።`,
    tagline: "ትኩስ ምግብ፣ ለእርስዎ ተመዝኖ፣ አዲስ አበባ ውስጥ ይደርስዎታል።",
    yourPrice: "ዋጋዎ", perMonth: "/ በወር", birr: "ብር",
    priceSub: (day: string, meal: string) => `በቀን ${day} ብር · በአንድ ምግብ ${meal} ብር ገደማ · ቫትን ጨምሮ`,
    pkg: "ፓኬጅ", size: (l: string) => `የምግብ መጠን ${l}`, dates: "ቀናት",
    until: (end: string, m: number) => `እስከ ${end} · ${m} ወር`,
    meals: "ምግቦች", days: ["", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ", "እሑድ"],
    delivery: { daily: "በየቀኑ ማድረስ", three_drops: "በቀን ሦስት ጊዜ ማድረስ", every_3_days: "በየ3 ቀኑ ማድረስ", weekly: "በየሳምንቱ ማድረስ", pickup: "ከካፌው መውሰድ" } as Record<string, string>,
    targets: "የቀን ግብዎ", macros: ["ካሎሪ", "ፕሮቲን", "ካርቦሃይድሬት", "ስብ"],
    typical: "የአንድ ቀን ምሳሌ", slots: { breakfast: "ቁርስ", lunch: "ምሳ", dinner: "እራት", snack: "መክሰስ" } as Record<string, string>,
    menuChanges: "ምግቡ በየቀኑ ይቀያየራል።",
    included: "የሚያካትተው",
    items: (swaps: number) => ["ለካሎሪና ለፕሮቲን ፍላጎትዎ የተመዘኑ ምግቦች", `በሳምንት እስከ ${swaps} የምግብ ለውጥ`, "ከስነ-ምግብ ባለሙያችን ጋር ሳምንታዊ ክትትል"],
    dropOff: "የማድረሻ ቦታ", pickUp: "የመውሰጃ ቦታ", pickUpAt: "Adorsi Cafe፣ አዲስ አበባ", near: (l: string) => `${l} አጠገብ`,
    noAddress: "አድራሻውን በWhatsApp እናረጋግጣለን",
    choices: "የማድረሻ አማራጮች፣ በወር", choice: { pickup: "ከካፌው መውሰድ", daily: "በቀን 1 ጊዜ ማድረስ", three_drops: "በቀን 3 ጊዜ ማድረስ" } as Record<string, string>,
    pay: "አከፋፈል", telebirr: "Telebirr", ready: "ለመጀመር ዝግጁ ነዎት?", tap: "በWhatsApp «እሺ» ለማለት እዚህ ይጫኑ", scan: "ወይም ስካን ያድርጉ",
    startMsg: (pkg: string, ref: string) => `ሰላም Quest! የ${pkg} እቅዴን መጀመር እፈልጋለሁ። Quote ${ref}`,
  },
} as const;

function QuotePdf({ q, qr, startUrl, lang }: { q: QuoteDoc; qr: string; startUrl: string; lang: QuoteLang }) {
  const t = T[lang];
  const included = [...t.items(q.pkg.swapLimit), ...(q.pkg.coaching ? [q.pkg.coaching] : [])];
  const pay = q.payment;
  const payLines = [
    pay.telebirrNumber ? `${t.telebirr}: ${pay.telebirrNumber}${pay.telebirrName ? ` (${pay.telebirrName})` : ""}` : "",
    pay.bankAccountNumber ? `${pay.bankName || "Bank"}: ${pay.bankAccountNumber}${pay.bankAccountName ? ` (${pay.bankAccountName})` : ""}` : "",
  ].filter(Boolean);
  const perMeal = Math.round(q.priceDayBirr / q.mealsPerDay);
  const macros = [n(q.targets.kcal), `${q.targets.proteinG} g`, `${q.targets.carbG} g`, `${q.targets.fatG} g`];
  return (
    <Document title={`Quest Meals quote ${q.ref}`} author="Quest Meals">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          {/* react-pdf images take no alt text */}
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image style={s.logo} src={path.join(process.cwd(), "public", "brand", "logo-horizontal.png")} />
          <Text style={s.ref}>{t.ref(q.ref, formatDate(q.validUntil, "long"))}</Text>
        </View>

        <Text style={s.hello}>{t.hello(q.client.firstName)}</Text>
        <Text style={s.helloSub}>{t.tagline}</Text>

        <View style={s.card}>
          <Svg style={s.ring} width={220} height={220} viewBox="0 0 220 220">
            <Circle cx={110} cy={110} r={90} stroke={LIME} strokeWidth={22} strokeOpacity={0.18} fill="none" />
          </Svg>
          <Text style={s.priceLabel}>{t.yourPrice}</Text>
          <Text style={s.price}>{n(q.planPrice)} {t.birr} <Text style={s.per}>{t.perMonth}</Text></Text>
          <Text style={s.priceSub}>{t.priceSub(n(q.priceDayBirr), n(perMeal))}</Text>
        </View>

        <View style={s.facts}>
          <View style={s.fact}><Text style={s.factK}>{t.pkg}</Text><Text style={s.factV}>{q.pkg.name}</Text>
            <Text style={s.factS}>{t.size(q.size.label ?? "")}</Text></View>
          <View style={s.fact}><Text style={s.factK}>{t.dates}</Text><Text style={s.factV}>{formatDate(q.dates.start)}</Text>
            <Text style={s.factS}>{t.until(formatDate(q.dates.end), q.dates.termMonths)}</Text></View>
          <View style={s.fact}><Text style={s.factK}>{t.meals}</Text><Text style={s.factV}>{dayRange(q.dates.serviceDays, t.days)}</Text>
            <Text style={s.factS}>{t.delivery[q.deliveryOption] ?? q.deliveryOption}</Text></View>
        </View>

        {q.compare.length > 1 ? (
          <View style={s.choices}>
            <Text style={s.choicesK}>{t.choices}</Text>
            {q.compare.map((c) => (
              <Text key={c.option} style={c.option === q.deliveryOption ? s.choiceOn : s.choice}>{t.choice[c.option] ?? c.option}: {n(c.planPrice)} {t.birr}</Text>
            ))}
          </View>
        ) : null}

        <Text style={s.h}>{t.targets}</Text>
        <View style={s.facts}>
          {macros.map((v, i) => <View key={t.macros[i]} style={s.macro}><Text style={s.macroV}>{v}</Text><Text style={s.macroK}>{t.macros[i]}</Text></View>)}
        </View>

        <View style={s.cols}>
          <View style={s.col}>
            <Text style={s.h}>{t.typical}</Text>
            {q.typicalDay.map((m) => <View key={m.slot} style={s.meal}><Text style={s.mealK}>{t.slots[m.slot]}</Text><Text style={s.mealV}>{m.name}</Text></View>)}
            <Text style={s.small}>{t.menuChanges}</Text>
          </View>
          <View style={s.col}>
            <Text style={s.h}>{t.included}</Text>
            {included.map((x) => (
              <View key={x} style={s.item}>
                <Svg style={s.tick} viewBox="0 0 16 16"><Circle cx={8} cy={8} r={8} fill={LIME} /><Path d="M4.5 8.3 L7 10.6 L11.5 5.6" stroke={FOREST} strokeWidth={1.8} fill="none" /></Svg>
                <Text style={{ flex: 1, fontSize: 10 }}>{x}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.cols}>
          <View style={s.col}>
            <Text style={s.h}>{q.deliveryOption === "pickup" ? t.pickUp : t.dropOff}</Text>
            {q.deliveryOption === "pickup" ? <Text style={s.line}>{t.pickUpAt}</Text> : (
              <>
                <Text style={s.line}>{dropOff(q.client.address, q.client.area) || t.noAddress}</Text>
                {q.client.landmark ? <Text style={[s.line, { color: SOFT }]}>{t.near(q.client.landmark)}</Text> : null}
              </>
            )}
          </View>
          {payLines.length ? (
            <View style={s.col}>
              <Text style={s.h}>{t.pay}</Text>
              {payLines.map((l) => <Text key={l} style={s.line}>{l}</Text>)}
              {pay.note ? <Text style={s.small}>{pay.note}</Text> : null}
            </View>
          ) : <View style={s.col} />}
        </View>

        <View style={s.cta}>
          <View style={{ flex: 1 }}>
            <Text style={s.ctaH}>{t.ready}</Text>
            <Link src={startUrl} style={s.ctaBtn}>{t.tap}</Link>
            <Text style={s.ctaContact}>{`WhatsApp ${CONTACT.whatsappLabel}  ·  ${CONTACT.email}  ·  Instagram @${CONTACT.instagram}`}</Text>
          </View>
          <View style={s.qrBox}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <View style={s.qrPad}><Image style={s.qr} src={qr} /></View>
            <Text style={s.qrCap}>{t.scan}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

/** The "yes" link: opens WhatsApp to us with the quote number already typed, so we know which quote they mean. */
export function quoteStartUrl(q: QuoteDoc, lang: QuoteLang = "en"): string {
  return whatsappUrl(T[lang].startMsg(q.pkg.name, q.ref));
}

export async function renderQuotePdf(q: QuoteDoc, lang: QuoteLang = "en"): Promise<Buffer> {
  const startUrl = quoteStartUrl(q, lang);
  const qr = await QRCode.toDataURL(startUrl, { margin: 0, width: 372, errorCorrectionLevel: "M", color: { dark: "#11301A", light: "#FFFFFF" } });
  return renderToBuffer(<QuotePdf q={q} qr={qr} startUrl={startUrl} lang={lang} />);
}
