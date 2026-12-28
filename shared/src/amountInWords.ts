// Hindi has its own word for every number up to 99.
const WORDS = `
शून्य एक दो तीन चार पाँच छह सात आठ नौ
दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस
बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस
तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस
चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास
पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ
साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर
सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी
अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी
नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे
`
  .trim()
  .split(/\s+/);

const SCALES = [
  [1_00_00_000, "करोड़"],
  [1_00_000, "लाख"],
  [1_000, "हजार"],
  [100, "सौ"],
] as const;

export function numberInHindi(value: number): string {
  if (value < 100) return WORDS[value]!;
  const parts: string[] = [];
  let rest = value;
  for (const [size, name] of SCALES) {
    const count = Math.floor(rest / size);
    if (count) parts.push(numberInHindi(count), name);
    rest %= size;
  }
  if (rest) parts.push(WORDS[rest]!);
  return parts.join(" ");
}

/** Integer paise to words, for example 17100000 to "एक लाख इकहत्तर हजार रुपये मात्र". */
export function amountInWords(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) throw new RangeError("Amount must be a whole number of paise");
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  const parts: string[] = [];
  if (rupees || !rest) parts.push(numberInHindi(rupees), rupees === 1 ? "रुपया" : "रुपये");
  if (rest) parts.push(numberInHindi(rest), rest === 1 ? "पैसा" : "पैसे");
  return `${parts.join(" ")} मात्र`;
}
