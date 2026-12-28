type HomeSeo = Readonly<{ title: string; description: string }>

const homeSeo: Readonly<Record<string, HomeSeo>> = {
  us: {
    title: "Shop Skincare & Hair Care Online in the US | Kovea Touch",
    description: "Shop skincare and hair care from CeraVe, COSRX, The Ordinary, Beauty of Joseon and more at Kovea Touch US, with prices in USD.",
  },
  gb: {
    title: "Shop Skincare & Hair Care Online in the UK | Kovea Touch",
    description: "Shop skincare and hair care from CeraVe, COSRX, The Ordinary, Beauty of Joseon and more at Kovea Touch UK, with prices in GBP.",
  },
  au: {
    title: "Shop Skincare & Hair Care Online in Australia | Kovea Touch",
    description: "Shop skincare and hair care from CeraVe, COSRX, The Ordinary, Beauty of Joseon and more at Kovea Touch Australia, with prices in AUD.",
  },
}

// Middleware only serves these three markets; US is its default as well.
export const getHomeSeo = (countryCode: string): HomeSeo =>
  Object.prototype.hasOwnProperty.call(homeSeo, countryCode) ? homeSeo[countryCode] : homeSeo.us
