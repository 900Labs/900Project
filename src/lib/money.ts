import currencyDigitsData from "./currency-digits.json";
import { regionalLocale } from "./format";
import type { SupportedLocale } from "./i18n/types";

type Currency = string | null | undefined;

// ISO 4217 precisions from OpenJDK 25.0.2 java.util.Currency plus UYW (4, ICU).
// Sharing this table with the native formatter keeps stored amounts consistent across ICU versions.
const CURRENCY_DIGITS: Readonly<Record<string, number>> = currencyDigitsData;
const MAX_MINOR = BigInt(Number.MAX_SAFE_INTEGER);
const FORMATTERS = new Map<string, Intl.NumberFormat>();
const LOCAL_DIGITS = new Map<SupportedLocale, string[]>();
const LOCAL_DIGIT_GROUPS = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९";

const MONEY_TEXT = {
  en: {
    minorUnits: "minor units",
    hint: (unit: string, example: string) => `Enter an amount in ${unit}, for example ${example}.`,
    error: (unit: string, example: string) => `Enter a valid amount in ${unit}, such as ${example}.`,
  },
  fr: {
    minorUnits: "unités mineures",
    hint: (unit: string, example: string) => `Saisissez un montant en ${unit}, par exemple ${example}.`,
    error: (unit: string, example: string) => `Saisissez un montant valide en ${unit}, par exemple ${example}.`,
  },
  es: {
    minorUnits: "unidades menores",
    hint: (unit: string, example: string) => `Introduce un importe en ${unit}, por ejemplo ${example}.`,
    error: (unit: string, example: string) => `Introduce un importe válido en ${unit}, por ejemplo ${example}.`,
  },
  ar: {
    minorUnits: "وحدات نقدية صغرى",
    hint: (unit: string, example: string) => `أدخل مبلغًا باستخدام ${unit}، مثل ${example}.`,
    error: (unit: string, example: string) => `أدخل مبلغًا صالحًا باستخدام ${unit}، مثل ${example}.`,
  },
  sw: {
    minorUnits: "vitengo vidogo vya sarafu",
    hint: (unit: string, example: string) => `Weka kiasi katika ${unit}, kwa mfano ${example}.`,
    error: (unit: string, example: string) => `Weka kiasi halali katika ${unit}, kwa mfano ${example}.`,
  },
  hi: {
    minorUnits: "मुद्रा की छोटी इकाइयाँ",
    hint: (unit: string, example: string) => `${unit} में राशि दर्ज करें, जैसे ${example}।`,
    error: (unit: string, example: string) => `${unit} में मान्य राशि दर्ज करें, जैसे ${example}।`,
  },
} satisfies Record<SupportedLocale, {
  minorUnits: string;
  hint: (unit: string, example: string) => string;
  error: (unit: string, example: string) => string;
}>;

function currencyCode(currency: Currency): string | null {
  const code = currency?.trim() ?? "";
  if (!/^[a-z]{3}$/i.test(code)) return null;

  const uppercase = code.toUpperCase();
  return Object.hasOwn(CURRENCY_DIGITS, uppercase) ? uppercase : null;
}

export function currencyDigits(currency: Currency): number | null {
  const code = currencyCode(currency);
  return code ? CURRENCY_DIGITS[code] : null;
}

function minorUnits(currency: Currency, locale: SupportedLocale): string {
  const label = MONEY_TEXT[locale].minorUnits;
  const storedCode = currency?.trim();
  return storedCode ? `${label} (${storedCode})` : label;
}

function numberFormatter(locale: SupportedLocale, digits: number, grouped: boolean, code: string | null) {
  const key = `${locale}:${digits}:${grouped}:${code ?? ""}`;
  const cached = FORMATTERS.get(key);
  if (cached) return cached;

  const formatter = new Intl.NumberFormat(regionalLocale(locale), {
    ...code && { style: "currency", currency: code, currencyDisplay: "code" },
    useGrouping: grouped ? undefined : false,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  FORMATTERS.set(key, formatter);
  return formatter;
}

function localDigits(locale: SupportedLocale): string[] {
  const cached = LOCAL_DIGITS.get(locale);
  if (cached) return cached;

  const digits = [...numberFormatter(locale, 0, false, null).format(9876543210)].reverse();
  LOCAL_DIGITS.set(locale, digits);
  return digits;
}

function formatExact(
  minor: number,
  digits: number,
  locale: SupportedLocale,
  grouped: boolean,
  code: string | null,
): string {
  const scale = 10n ** BigInt(digits);
  const absolute = BigInt(Math.abs(minor));
  const whole = absolute / scale;
  const signedWhole = minor < 0 ? (whole === 0n ? -0 : -whole) : whole;
  const formatter = numberFormatter(locale, digits, grouped, code);
  if (digits === 0) return formatter.format(signedWhole);

  // Format the whole part with Intl and supply the exact fraction from the stored integer.
  const localeDigits = localDigits(locale);
  const fraction = (absolute % scale).toString().padStart(digits, "0")
    .replace(/\d/g, (digit) => localeDigits[Number(digit)]);
  return formatter.formatToParts(signedWhole)
    .map((part) => part.type === "fraction" ? fraction : part.value)
    .join("");
}

export function formatMoney(minor: number, currency: Currency, locale: SupportedLocale): string {
  if (!Number.isSafeInteger(minor)) return "—";

  const code = currencyCode(currency);
  const formatted = formatExact(minor, code ? CURRENCY_DIGITS[code] : 0, locale, true, code);
  return code ? formatted : `${formatted} ${minorUnits(currency, locale)}`;
}

export function formatMoneyInput(minor: number, currency: Currency, locale: SupportedLocale): string {
  if (!Number.isSafeInteger(minor)) return "";

  return formatExact(minor, currencyDigits(currency) ?? 0, locale, false, null);
}

interface NumberStyle {
  decimal: string;
  group: string | null;
  primaryWidth: number;
  secondaryWidth: number;
}

const NUMBER_STYLES = new Map<SupportedLocale, NumberStyle>();

function plainSpaces(value: string): string {
  return value.replace(/[\u00a0\u2009\u202f]/g, " ");
}

function numberStyle(locale: SupportedLocale): NumberStyle {
  const cached = NUMBER_STYLES.get(locale);
  if (cached) return cached;

  const parts = numberFormatter(locale, 1, true, null).formatToParts(1234567890123.4);
  const group = parts.find((part) => part.type === "group")?.value;
  const widths = parts.filter((part) => part.type === "integer").map(({ value }) => value.length);
  const style = {
    decimal: parts.find((part) => part.type === "decimal")?.value ?? ".",
    group: group ? plainSpaces(group) : null,
    primaryWidth: widths.at(-1) ?? 3,
    secondaryWidth: widths.at(-2) ?? 3,
  };
  NUMBER_STYLES.set(locale, style);
  return style;
}

function trimNumberEdges(value: string): string {
  return value.replace(/^[\s\u061c\u200e\u200f]+|[\s\u061c\u200e\u200f]+$/g, "");
}

function trimMoneyUnit(value: string, currency: Currency, locale: SupportedLocale): string {
  const code = currencyCode(currency);
  if (code) {
    if (value.slice(0, 4).toUpperCase() === `${code} `) return trimNumberEdges(value.slice(4));
    if (value.slice(-4).toUpperCase() === ` ${code}`) return trimNumberEdges(value.slice(0, -4));
    return value;
  }

  const suffix = ` ${plainSpaces(minorUnits(currency, locale))}`;
  return value.endsWith(suffix) ? trimNumberEdges(value.slice(0, -suffix.length)) : value;
}

function parseWhole(value: string, style: NumberStyle): string | null {
  if (/^\d+$/.test(value)) return value;
  if (!style.group) return null;

  const groups = value.split(style.group);
  const first = groups[0];
  const last = groups.at(-1);
  if (groups.length < 2 || first.startsWith("0") || first.length > style.secondaryWidth ||
    last?.length !== style.primaryWidth || !groups.every((group) => /^\d+$/.test(group)) ||
    groups.slice(1, -1).some((group) => group.length !== style.secondaryWidth)) {
    return null;
  }
  return groups.join("");
}

function splitMoneyNumber(value: string, style: NumberStyle): [string, string] | null {
  const [whole, fraction, extra] = value.split(style.decimal);
  if (extra !== undefined || (fraction !== undefined && !/^\d+$/.test(fraction))) return null;

  const parsedWhole = whole === "" && fraction ? "0" : parseWhole(whole, style);
  return parsedWhole === null ? null : [parsedWhole, fraction ?? ""];
}

export function parseMoneyInput(text: string, currency: Currency, locale: SupportedLocale): number | null {
  const precision = currencyDigits(currency) ?? 0;
  const value = trimNumberEdges(plainSpaces(text));
  const sign = /^[+\-−]/.test(value) ? value[0] : "";
  const unsigned = trimMoneyUnit(trimNumberEdges(value.slice(sign.length)), currency, locale)
    .replace(/[٠-٩۰-۹०-९]/g, (digit) => String(LOCAL_DIGIT_GROUPS.indexOf(digit) % 10));

  const style = numberStyle(locale);
  const local = splitMoneyNumber(unsigned, style);
  // Arabic users may also type the Latin grouping and decimal characters. A dot
  // works as a decimal shortcut when it cannot also be a local grouping separator.
  const alternate = locale === "ar"
    ? splitMoneyNumber(unsigned, numberStyle("en"))
    : precision > 0 && style.decimal !== "." && unsigned.includes(".")
      ? splitMoneyNumber(unsigned, { ...style, decimal: ".", group: null })
      : null;
  if (local && alternate && (local[0] !== alternate[0] || local[1] !== alternate[1])) return null;

  const parsed = local ?? alternate;
  if (!parsed || parsed[1].length > precision) return null;

  const [whole, fraction] = parsed;
  const minorDigits = `${whole}${fraction.padEnd(precision, "0")}`.replace(/^0+(?=\d)/, "");
  if (minorDigits.length > 16) return null;

  const minor = BigInt(minorDigits);
  if (minor > MAX_MINOR) return null;

  return Number(sign === "-" || sign === "−" ? -minor : minor);
}

function moneyInputMessage(currency: Currency, locale: SupportedLocale, kind: "hint" | "error"): string {
  const digits = currencyDigits(currency) ?? 0;
  const exampleMinor = Number(`123${"4567".slice(0, digits)}`);
  const example = formatMoneyInput(exampleMinor, currency, locale);
  return MONEY_TEXT[locale][kind](currencyCode(currency) ?? minorUnits(currency, locale), example);
}

export function moneyInputHint(currency: Currency, locale: SupportedLocale): string {
  return moneyInputMessage(currency, locale, "hint");
}

export function moneyInputError(currency: Currency, locale: SupportedLocale): string {
  return moneyInputMessage(currency, locale, "error");
}

export const CURRENCY_CONFIRMATION: Record<SupportedLocale, string> = {
  en: "Apply this currency without using an exchange rate. The stored number of minor units stays the same. Displayed amounts may change if the number of decimal places changes.",
  fr: "Appliquer cette devise sans conversion de change. Le nombre d’unités mineures enregistré reste le même. Les montants affichés peuvent changer si le nombre de décimales change.",
  es: "Aplicar esta moneda sin conversión de divisas. Se conserva el número de unidades menores. Si cambia el número de decimales, pueden cambiar los importes mostrados.",
  ar: "طبّق هذه العملة دون تحويل بسعر الصرف. يبقى عدد الوحدات الصغرى المحفوظ كما هو. قد تتغيّر المبالغ المعروضة إذا اختلف عدد المنازل العشرية.",
  sw: "Tumia sarafu hii bila kutumia kiwango cha ubadilishaji. Idadi ya vitengo vidogo vya sarafu vilivyohifadhiwa itabaki ileile. Kiasi kinachoonyeshwa kinaweza kubadilika ikiwa idadi ya nafasi za desimali itabadilika.",
  hi: "विनिमय दर का इस्तेमाल किए बिना यह मुद्रा लागू करें। सहेजी गई छोटी मुद्रा इकाइयों की संख्या वही रहेगी। दशमलव स्थानों की संख्या बदलने पर दिखाई गई राशियाँ बदल सकती हैं।",
};

// Retain the entry locale until the next keystroke. Invalid text must never
// become valid merely because the user switched decimal conventions.
// Only new projects and first-time budget setup can pick units after entry.
// Project-scoped drafts keep their source currency, even across a saved change.
export type MoneyDraft = { text: string; locale: SupportedLocale; currency?: string | null } | null;

export function parseMoneyDraft(draft: NonNullable<MoneyDraft>, currency: Currency): number | null {
  const original = draft.currency === undefined ? currency : draft.currency;
  return parseMoneyInput(draft.text, original, draft.locale);
}

export function moneyFieldValue(
  draft: MoneyDraft,
  currency: Currency,
  locale: SupportedLocale,
  stored: number | null = null,
): string {
  if (!draft) return stored === null ? "" : formatMoneyInput(stored, currency, locale);
  if (draft.locale === locale && (draft.currency === undefined || draft.currency === currency)) {
    return draft.text;
  }
  const amount = parseMoneyDraft(draft, currency);
  return amount === null ? draft.text : formatMoneyInput(amount, currency, locale);
}
