import type { SupportedLocale } from "./types";

// Keep each complete message together in the same order as LOCALE_OPTIONS.
export type Translations = readonly [
  en: string,
  fr: string,
  es: string,
  ar: string,
  sw: string,
  hi: string,
];
export type Catalog = Readonly<Record<string, Translations>>;
const LANGUAGE_INDEX = { en: 0, fr: 1, es: 2, ar: 3, sw: 4, hi: 5 } as const;

export function bindCatalog<C extends Catalog>(
  catalog: C,
  locale: SupportedLocale,
) {
  const index = LANGUAGE_INDEX[locale];
  return (
    key: keyof C & string,
    values: Readonly<Record<string, string | number>> = {},
  ): string => {
    const message = catalog[key][index];
    // Single-pass substitution leaves user text (including braces and $ signs)
    // untouched. Svelte escapes the resulting string at the display boundary.
    return message.replace(/\{([a-zA-Z]\w*)\}/g, (token, name: string) =>
      Object.hasOwn(values, name) ? String(values[name]) : token,
    );
  };
}
