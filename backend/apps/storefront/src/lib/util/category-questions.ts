export type CategoryQuestion = Readonly<{ question: string; answer: string; source: keyof typeof sources }>

export const sources = {
  acne: { name: "American Academy of Dermatology", url: "https://www.aad.org/public/diseases/acne/skin-care/tips" },
  oily: { name: "American Academy of Dermatology", url: "https://www.aad.org/skin-care-basics/oily-skin" },
  aging: { name: "American Academy of Dermatology", url: "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/selecting-anti-aging-products" },
  exfoliate: { name: "American Academy of Dermatology", url: "https://www.aad.org/skin-care-secrets/safely-exfoliate-at-home" },
  moisturizer: { name: "American Academy of Dermatology", url: "https://www.aad.org/public/everyday-care/skin-care-basics/dry/pick-moisturizer" },
  darkSpots: { name: "American Academy of Dermatology", url: "https://www.aad.org/skin-care-secrets/fade-dark-spots" },
  pores: { name: "American Academy of Dermatology", url: "https://www.aad.org/skin-care-secrets/treat-large-pores" },
  hair: { name: "American Academy of Dermatology", url: "https://www.aad.org/healthy-hair-tips" },
  order: { name: "Cleveland Clinic", url: "https://health.clevelandclinic.org/proper-skin-care-product-order" },
} as const

const darkSpotQuestions: readonly CategoryQuestion[] = [
  { question: "How long do dark spots take to fade?", source: "darkSpots",
    answer: "A spot a few shades darker than your skin usually fades in 6 to 12 months. Deeper discoloration can take years. Protect the area with a tinted, broad-spectrum sunscreen with SPF 30 or higher." },
  { question: "Which ingredients should I look for?", source: "darkSpots",
    answer: "Dermatologists point to azelaic acid, glycolic acid, kojic acid, retinoids and vitamin C. Stop using any product that burns or stings." },
]

// General guidance, each answer checked against the page it links to. Answers
// never say what a product sold here will do.
const questions: Readonly<Record<string, readonly CategoryQuestion[]>> = {
  "acne": [
    { question: "How often should I wash acne-prone skin?", source: "acne",
      answer: "Wash up to twice a day, and after sweating. Use a gentle, non-abrasive cleanser and your fingertips, not a washcloth or sponge." },
    { question: "How long does an acne product take to work?", source: "acne",
      answer: "It can take several weeks to a few months to see a difference, so avoid switching products too often." },
    { question: "Which sunscreen suits acne-prone skin?", source: "acne",
      answer: "Look for a broad-spectrum, water-resistant sunscreen with SPF 30 or higher that says “non-comedogenic” on the label, which means it is made not to clog pores." },
  ],
  "oily-skin": [
    { question: "Should I moisturize oily skin?", source: "oily",
      answer: "Yes. Moisturize after cleansing, and choose products labeled oil-free and non-comedogenic." },
    { question: "Which cleanser is best for oily skin?", source: "oily",
      answer: "Choose a mild, gentle foaming face wash and use it up to twice a day and after sweating. Harsh washes can irritate skin and increase oil production." },
  ],
  "aging": [
    { question: "Which anti-aging products should I start with?", source: "aging",
      answer: "Start with sunscreen and moisturizer, which dermatologists call the two most effective anti-aging products. Choose a broad-spectrum, water-resistant sunscreen with SPF 30 or higher." },
    { question: "Can I use several anti-aging products at once?", source: "aging",
      answer: "It is better not to, because using several at once can irritate skin. Use sunscreen and moisturizer for a few weeks, then add one product for the concern that matters most to you." },
  ],
  "sensitive-skin/barrier-repair/dry-skin": [
    { question: "Is a cream or a lotion better for dry skin?", source: "moisturizer",
      answer: "Choose a cream or an ointment. Creams hold in more water than lotions, and ointments hold in even more." },
    { question: "Which ingredients help dry skin?", source: "moisturizer",
      answer: "Look for ceramides and hyaluronic acid. Avoid fragrance, alcohol and alpha hydroxy acids (AHAs), which can irritate dry skin." },
  ],
  "large-pores/texture": [
    { question: "What makes large pores look smaller?", source: "pores",
      answer: "Non-comedogenic products, gentle cleansing twice a day and daily sunscreen can make pores less noticeable. Products with retinol may also help, but avoid retinol if you are pregnant or breastfeeding." },
    { question: "Should I scrub my face to clear my pores?", source: "pores",
      answer: "No. Don’t scrub, rub, pick or squeeze your skin. Wash gently with warm water and a non-comedogenic cleanser." },
  ],
  "body-pigmentation": darkSpotQuestions,
  "brightening-uneven-tone": darkSpotQuestions,
  "hair-loss/care": [
    { question: "How often should I wash my hair?", source: "hair",
      answer: "It depends on your hair. Straight hair with an oily scalp may need shampoo every day. Dry, textured, curly or thick hair needs it only when necessary, but at least every 2 to 3 weeks." },
    { question: "Where should I apply shampoo and conditioner?", source: "hair",
      answer: "Put shampoo on your scalp rather than the full length of your hair. Use conditioner on the ends if your hair is fine or straight, and on the whole length if it is dry or curly." },
  ],
  "moisturizers-general": [
    { question: "Which type of moisturizer suits my skin?", source: "moisturizer",
      answer: "A lotion is often enough for normal skin. Dry skin does better with a cream or an ointment. For oily skin, try a gel, which is lighter." },
    { question: "How do I moisturize combination skin?", source: "moisturizer",
      answer: "Moisturize the dry areas and skip the oily ones, usually the forehead, nose and chin." },
  ],
  "serums-retinoids": [
    { question: "When do I apply serum in my routine?", source: "order",
      answer: "In the morning, apply it after cleansing and before moisturizer, then finish with sunscreen. Use one serum at a time." },
    { question: "Should I use retinol in the morning or at night?", source: "order",
      answer: "Use it at night, in place of a serum. Sunlight can make retinoids less effective and cause irritation. A pea-sized amount is enough." },
  ],
  "exfoliants": [
    { question: "How often should I exfoliate?", source: "exfoliate",
      answer: "It depends on your skin type and the method. The stronger the method, the less often you should use it. Redness and irritation can mean you are exfoliating too much." },
    { question: "Can I exfoliate if I use retinol or benzoyl peroxide?", source: "exfoliate",
      answer: "Take care. Retinol, prescription retinoids and benzoyl peroxide can already make skin sensitive or cause peeling, and exfoliating as well may make dryness worse. Never exfoliate over open cuts or sunburn." },
  ],
  "toners-essences-pads": [
    { question: "When do I use toner?", source: "order",
      answer: "Toner is optional. If you use one, apply it right after cleansing and before serum." },
  ],
}

export const categoryQuestions = (handle: string): readonly CategoryQuestion[] =>
  Object.prototype.hasOwnProperty.call(questions, handle) ? questions[handle] : []
