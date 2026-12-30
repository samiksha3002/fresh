// Desktop and mobile menus both use these lists.
export const productTypeLinks = [
  ["All Skincare", "/store"],
  ["Hair Care", "/categories/hair-loss/care"],
  ["Sunscreens", "/store?category=sunscreens"],
] as const

export const skinConcernLinks = [
  ["Acne/Texture", "acne"],
  ["Aging", "aging"],
  ["Body Pigmentation", "body-pigmentation"],
  ["Dark Knees & Elbows", "dark-knees-%26-elbows"],
  ["Dark Underarms & Dark Neck", "dark-underarms-%26-dark-neck"],
  ["KP & Strawberry Legs", "kp-%26-strawberry-legs"],
  ["Large Pores/Texture", "large-pores/texture"],
  ["Lip & Eye Care", "lip-%26-eye-care"],
  ["Mild - Moderate Pigmentation", "mild---moderate-pigmentation"],
  ["Oily Skin", "oily-skin"],
  ["Pregnancy Safe", "pregnancy-safe"],
  ["Scar Treatment", "scar-treatment"],
  ["Sensitive Skin/Barrier Repair/Dry Skin", "sensitive-skin/barrier-repair/dry-skin"],
  ["Skintags/Razor Bumps", "skintags/razor-bumps"],
  ["Stubborn Pigmentation", "stubborn-pigmentation"],
  ["Tinea Versicolor/Dandruff/Hibiclens", "tinea-versicolor/dandruff/hibiclens"],
] as const

/** Leaves out categories without products here. Shows all when that is unknown. */
export function populatedConcernLinks(populated: string[] | null) {
  return skinConcernLinks.filter(
    ([, handle]) => !populated || populated.includes(decodeURIComponent(handle))
  )
}
