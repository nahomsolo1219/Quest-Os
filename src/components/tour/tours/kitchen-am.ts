import type { TourDef } from "../types";
import { kitchenTour } from "./kitchen";

// The kitchen tour in simple Amharic (D703): the same steps, pages and targets as the English one, so saved
// progress (a step number) means the same step in both languages.
const AM: Record<string, { title: string; body: string; list?: { when: string; what: string; strong?: boolean }[]; links?: string[] }> = {
  welcome: {
    title: "እንኳን ወደ Quest Meals በደህና መጡ",
    body: "ይህ አጭር ጉብኝት በመተግበሪያው እንዴት እንደሚያበስሉ፣ እንደሚያሽጉ፣ መለያ እንደሚለጥፉና ክምችት እንደሚቆጥሩ ያሳያል። ለመቀጠል “ቀጣይ”፣ ለማቆም “ጉብኝቱን ዝለል” ይንኩ።",
  },
  "how-a-week-works": {
    title: "የQuest ሳምንት",
    body: "ሥራው በየሳምንቱ በተመሳሳይ ሰዓት ይደገማል (የአዲስ አበባ ሰዓት)።",
    list: [
      { when: "ሐሙስ 18:00", what: "የሚቀጥለው ሳምንት ትዕዛዝ ይዘጋል", strong: true },
      { when: "ዓርብ 08:00", what: "የሚቀጥለው ሳምንት የግዢ ዝርዝር" },
      { when: "እሁድ 17:00", what: "የክምችት ቆጠራ ማስታወሻ" },
      { when: "በየቀኑ 06:00", what: "የዛሬው የምርት ዝርዝር ይዘጋጃል" },
    ],
  },
  "cook-days": {
    title: "የማብሰያ ቀናት",
    body: "እያንዳንዱ ካርድ አንድ የማብሰያ ቀን ነው፦ ስንት ምግብ ለስንት ደንበኞች። “ዛሬ” የሚለውን ካርድ ይክፈቱ።",
  },
  production: {
    title: "የምርት ዝርዝር፦ ምን እንደሚበስል",
    body: "የእያንዳንዱ ምግብ ክፍሎች፣ ጠቅላላ መጠኑና ለእያንዳንዱ መጠን ስንት ግራም። አንዱ ክፍል ሲደርስ ሳጥኑን ምልክት ያድርጉ።",
  },
  ingredients: {
    title: "የግብዓቶች ድምር",
    body: "ዛሬ የሚያስፈልገው ሁሉ። ማብሰል ከመጀመርዎ በፊት ከመጋዘን ያውጡ።",
  },
  recipes: {
    title: "የአሰራር ካርዶች",
    body: "ለእያንዳንዱ ምግብ አንድ ካርድ፦ ግብዓቶቹና ለእያንዳንዱ መጠን ስንት ግራም። አሰራሩ ካልገባዎት እዚህ ይመልከቱ።",
  },
  packing: {
    title: "የማሸጊያ ዝርዝር",
    body: "ለእያንዳንዱ ደንበኛ አንድ ካርድ። ቀይ ማለት አለርጂ ነው፦ ከማሸግዎ በፊት ቆም ብለው ያረጋግጡ። ሳጥኑን በሚዛን ላይ ያድርጉ፣ TARE ይጫኑ፣ ከዚያ ይመዝኑ።",
  },
  labels: {
    title: "መለያዎች",
    body: "ለእያንዳንዱ ሳጥን አንድ መለያ። “መለያዎችን አትም” ይንኩ፣ በA4 በ100% ያትሙ፣ በእያንዳንዱ ሳጥን ላይ ይለጥፉ።",
  },
  stock: {
    title: "የክምችት ቆጠራ",
    body: "በመደርደሪያው ያለውን ይቁጠሩ። መጠኑን ያስገቡና “አስቀምጥ” ይንኩ፣ ወይም ከሚጠበቀው ጋር እኩል ከሆነ “ልክ ነው” ይንኩ።",
  },
  waste: {
    title: "የብክነት መዝገብ",
    body: "ምግብ ሲጣል (ሲበላሽ፣ ሲያር፣ ሲወድቅ) ግብዓቱን፣ መጠኑንና ምክንያቱን በዚያው ቀን ይመዝግቡ።",
  },
  "your-week": {
    title: "የእርስዎ ቀን",
    body: "ዋና ዋና ሥራዎችዎ እነዚህ ናቸው። ጉብኝቱን በማንኛውም ጊዜ ከምናሌው ይድገሙ።",
    links: [
      "በየጠዋቱ፦ የዛሬውን የምርት ዝርዝር ይክፈቱ",
      "ከዚያ በማሸጊያ ዝርዝሩ ያሽጉ",
      "መለያዎችን አትመው በእያንዳንዱ ሳጥን ይለጥፉ",
      "ምግብ ሲጣል፦ የብክነት መዝገብ",
      "እሁድ ማታ፦ የክምችት ቆጠራ",
    ],
  },
};

export const kitchenTourAm: TourDef = {
  id: "kitchen",
  steps: kitchenTour.steps.map((s) => {
    const a = AM[s.id];
    if (!a) return s;
    return {
      ...s,
      title: a.title,
      body: a.body,
      ...(a.list ? { list: a.list } : {}),
      ...(a.links && s.links ? { links: s.links.map((l, i) => ({ ...l, label: a.links![i] ?? l.label })) } : {}),
    };
  }),
};
