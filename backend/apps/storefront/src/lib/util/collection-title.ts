// The store saves this collection's name as "skin-care".
export const collectionTitle = (title: string) =>
  /^skin[\s-]?care$/i.test(title.trim()) ? "Skincare" : title
