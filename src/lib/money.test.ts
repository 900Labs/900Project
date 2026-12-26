import { describe, expect, it } from "vitest";
import { LOCALE_OPTIONS } from "./i18n/types";
import {
  currencyDigits,
  formatMoney,
  formatMoneyInput,
  moneyInputError,
  moneyInputHint,
  parseMoneyInput,
} from "./money";

describe("minor-unit money", () => {
  it("uses the currency's defined precision, including ISO and CLDR differences", () => {
    expect(currencyDigits(" jpy ")).toBe(0);
    expect(currencyDigits("USD")).toBe(2);
    expect(currencyDigits("KES")).toBe(2);
    expect(currencyDigits("HUF")).toBe(2);
    expect(currencyDigits("IQD")).toBe(3);
    expect(currencyDigits("KWD")).toBe(3);
    expect(currencyDigits("CLF")).toBe(4);
    expect(currencyDigits("UYW")).toBe(4);
    expect(currencyDigits("XXX")).toBeNull();
    expect(currencyDigits("XAU")).toBeNull();
    expect(currencyDigits("ZZZ")).toBeNull();
    expect(currencyDigits("UſD")).toBeNull();
    expect(currencyDigits(" ")).toBeNull();
  });

  it("shows major-unit amounts in regional notation with the currency code", () => {
    expect(formatMoney(12345, "usd", "en")).toBe("USD\u00a0123.45");
    expect(formatMoney(123456, "USD", "fr")).toMatch(/^1[\u00a0\u202f]234,56\u00a0USD$/);
    expect(formatMoney(123456, "USD", "ar")).toContain("١٬٢٣٤٫٥٦");
    expect(formatMoney(123456789, "INR", "hi")).toContain("12,34,567.89");
    expect(formatMoneyInput(12345, "JPY", "en")).toBe("12345");
    expect(formatMoneyInput(12345, "KWD", "en")).toBe("12.345");
    expect(formatMoneyInput(12345, "CLF", "es")).toBe("1,2345");
    expect(formatMoneyInput(-1, "USD", "en")).toBe("-0.01");
  });

  it("uses labeled minor units for absent, unknown and custom currency codes", () => {
    expect(formatMoney(12345, null, "en")).toBe("12,345 minor units");
    expect(formatMoney(12345, "ZZZ", "en")).toBe("12,345 minor units (ZZZ)");
    expect(formatMoney(12345, "grant-points", "es")).toBe("12.345 unidades menores (grant-points)");
    expect(formatMoney(12345, undefined, "ar")).toBe("١٢٬٣٤٥ وحدات نقدية صغرى");
    expect(parseMoneyInput("12.345 unidades menores (grant-points)", "grant-points", "es")).toBe(12345);
    expect(parseMoneyInput("12,345 minor units (ZZZ)", "XYZ", "en")).toBeNull();
    expect(parseMoneyInput("12.34", "ZZZ", "en")).toBeNull();
    expect(moneyInputHint("ZZZ", "en")).toContain("minor units (ZZZ)");
    expect(moneyInputHint("USD", "en")).toContain("123.45");
    expect(moneyInputHint("USD", "fr")).toContain("123,45");
    expect(moneyInputError("KWD", "ar")).toContain("١٢٣٫٤٥٦");
  });

  it("accepts unambiguous locale grouping, spacing, digits and signed input", () => {
    expect(parseMoneyInput("    +1,234.50   ", "USD", "en")).toBe(123450);
    expect(parseMoneyInput("1 234,5", "EUR", "fr")).toBe(123450);
    expect(parseMoneyInput("1\u202f234,5", "EUR", "fr")).toBe(123450);
    expect(parseMoneyInput("1\u00a0234,5", "EUR", "fr")).toBe(123450);
    expect(parseMoneyInput("1\u2009234,5", "EUR", "fr")).toBe(123450);
    expect(parseMoneyInput("1.234,56", "USD", "es")).toBe(123456);
    expect(parseMoneyInput("12.34", "USD", "es")).toBe(1234);
    expect(parseMoneyInput("1.234", "JPY", "es")).toBe(1234);
    expect(parseMoneyInput("؜−١٬٢٣٤٫٥٦", "USD", "ar")).toBe(-123456);
    expect(parseMoneyInput("۱٬۲۳۴٫۵۶", "USD", "ar")).toBe(123456);
    expect(parseMoneyInput("1,234.56", "USD", "ar")).toBe(123456);
    expect(parseMoneyInput("१२,३४,५६७.८९", "INR", "hi")).toBe(123456789);
    expect(parseMoneyInput(".5", "KES", "sw")).toBe(50);
  });

  it("rejects malformed, ambiguous or mismatched amounts", () => {
    for (const invalid of ["", "-", "1.", "1e3", "NaN", "1,2.50", "0,001", "12.345", "USD 1.99 EUR", "EUR 1.99", "$1.99", "1\u200e2.34"]) {
      expect(parseMoneyInput(invalid, "USD", "en"), invalid).toBeNull();
    }
    expect(parseMoneyInput("12.345", "KWD", "es")).toBeNull();
    expect(parseMoneyInput("12.345", "USD", "es")).toBeNull();
    expect(parseMoneyInput("12.345,000", "USD", "es")).toBeNull();
    expect(parseMoneyInput("1,234.56", "USD", "es")).toBeNull();
    expect(parseMoneyInput("1  234,5", "EUR", "fr")).toBeNull();
    expect(parseMoneyInput("1\t234,5", "EUR", "fr")).toBeNull();
    expect(parseMoneyInput("1,234,567.89", "INR", "hi")).toBeNull();
    expect(parseMoneyInput("123.0", "JPY", "en")).toBeNull();
    expect(parseMoneyInput("0.12345", "CLF", "en")).toBeNull();
  });

  it.each(LOCALE_OPTIONS)("round trips displayed and editable values in $value", ({ value: locale }) => {
    const amounts = [0, 1, -1, 12345, -123456789, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER];
    for (const currency of ["JPY", "USD", "KWD", "CLF", "ZZZ", null]) {
      for (const minor of amounts) {
        expect(parseMoneyInput(formatMoneyInput(minor, currency, locale), currency, locale)).toBe(minor);
        expect(parseMoneyInput(formatMoney(minor, currency, locale), currency, locale)).toBe(minor);
      }
    }
  });

  it("keeps exact fractional digits near the safe integer limit", () => {
    const max = Number.MAX_SAFE_INTEGER;
    expect(formatMoneyInput(max, "USD", "en")).toBe("90071992547409.91");
    expect(formatMoneyInput(max, "KWD", "en")).toBe("9007199254740.991");
    expect(formatMoneyInput(max, "CLF", "en")).toBe("900719925474.0991");
    expect(parseMoneyInput("90071992547409.90", "USD", "en")).toBe(max - 1);
    expect(parseMoneyInput("90071992547409.92", "USD", "en")).toBeNull();
    expect(parseMoneyInput("-9007199254740992", "JPY", "en")).toBeNull();
    expect(formatMoney(max + 1, "JPY", "en")).toBe("—");
    expect(formatMoneyInput(1.5, "USD", "en")).toBe("");
  });
});
