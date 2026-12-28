// The three markets show near-identical English pages. Naming the market in the
// title tells search engines and visitors which version they are looking at.
const marketNames: Readonly<Record<string, string>> = {
  us: "Kovea Touch US",
  gb: "Kovea Touch UK",
  au: "Kovea Touch AU",
}

export const marketName = (countryCode: string) =>
  Object.prototype.hasOwnProperty.call(marketNames, countryCode) ? marketNames[countryCode] : "Kovea Touch"
