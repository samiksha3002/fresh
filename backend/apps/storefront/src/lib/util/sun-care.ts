// Product names that mean sunscreen. A lip balm or repair balm that merely has
// an SPF is left out.
export const sunscreenName =
  /\bsun\s*(?:screen|stick)s?\b|\bsunblock\b|\bsun (?:cream|gel|serum|milk|fluid|essence|lotion)\b|\bUV.*\bSPF/i

export const asksForSunscreen = (term: string) =>
  /\b(?:sun\s*(?:screen|block|cream)s?|spf)\b/i.test(term)
