// Israeli phone numbers in any common spelling, normalized to +972 form so the
// visible text, tel: links and structured data can be compared.
const PHONE_RE = /(?<!\d)(?:(?:\+|00)?972[\s.\-–]*(?:\(0\)[\s.\-–]*)?|\(?0)(?:[23489]|5\d|7\d)\)?[\s.\-–]*\d{3}[\s.\-–]?\d{4}(?!\d)/g;
const DIRECTION_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\(0\)/g, "").replace(/\D/g, "").replace(/^00/, "");
  const local = digits.startsWith("972") ? digits.slice(3).replace(/^0/, "") : digits.startsWith("0") ? digits.slice(1) : null;
  return local && local.length >= 8 && local.length <= 9 ? `+972${local}` : null;
}

export function extractPhones(text: string): string[] {
  return [...text.replace(DIRECTION_MARKS, "").matchAll(PHONE_RE)]
    .map((m) => normalizePhone(m[0]))
    .filter((p): p is string => p !== null);
}

export function telLinkPhones(hrefs: string[]): string[] {
  return hrefs
    .filter((h) => h.toLowerCase().startsWith("tel:"))
    .map((h) => {
      let value = h.slice(4);
      try {
        value = decodeURIComponent(value);
      } catch {
        // keep the raw value
      }
      return normalizePhone(value);
    })
    .filter((p): p is string => p !== null);
}
