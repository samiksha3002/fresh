
"use client"

import BusinessContact from "@modules/support/components/business-contact"

import { useEffect, useRef } from "react"
import { optimizedImage } from "@lib/util/image-loader"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

export default function AboutPage() {
  const imageSectionRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    let frame = 0
    // Paint directly, once per frame: re-rendering the page on scroll is slow.
    const updateImageColor = () => {
      frame = 0
      const section = imageSectionRef.current
      if (!section) return

      const rect = section.getBoundingClientRect()
      const viewportHeight = window.innerHeight

      // Image starts grayscale and becomes colorful as this section scrolls into view.
      const start = viewportHeight * 0.8
      const end = viewportHeight * 0.2
      const progress = Math.min(
        1,
        Math.max(0, (start - rect.top) / (start - end))
      )

      if (imageRef.current)
        imageRef.current.style.filter = `grayscale(${1 - progress})`
    }

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(updateImageColor)
    }

    updateImageColor()
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)

    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
    }
  }, [])

  return (
    <main className="bg-[#f8f6f1] text-[#25231f]">
      {/* HERO */}
      <section className="border-b border-[#25231f]/10">
        <div className="mx-auto max-w-[1440px] px-6 py-20 sm:px-10 md:py-28 lg:px-16 lg:py-36">
          <div className="grid items-end gap-12 lg:grid-cols-[1.25fr_0.75fr]">
            <div>
              <h1 className="mb-7 text-[10px] font-medium uppercase tracking-[0.28em] text-[#77736b]">
                About Kovea Touch
              </h1>

             
            </div>

            <div className="max-w-md lg:pb-2">
              <div className="mb-8 h-px w-16 bg-[#25231f]" />

              <p className="text-[15px] leading-7 text-[#5f5b54]">
                At Kovea Touch, we believe that taking care of your skin
                shouldn&apos;t be limited by borders.
              </p>

              <p className="mt-5 text-[15px] leading-7 text-[#5f5b54]">
                Kovea Touch is an online skincare and hair care store based
                in Nagpur, India. We deliver products from many skincare and
                hair care brands to the United States, the United Kingdom
                and Australia.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* BRAND INTRO */}
      <section className="bg-[#eeece6]">
        <div className="mx-auto max-w-[1440px] px-6 py-20 sm:px-10 md:py-28 lg:px-16">
          <div className="grid gap-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-24">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#77736b]">
                Our Story
              </p>

              <div className="mt-10 flex items-end gap-5">
                <span className="font-serif text-[100px] leading-none tracking-[-0.08em] text-[#302e29] md:text-[130px]">
                  5
                </span>

                <div className="pb-3">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-[#77736b]">
                    Years
                  </p>
                  <p className="mt-1 text-sm text-[#5f5b54]">
                    of bringing trusted care closer to you.
                  </p>
                </div>
              </div>
            </div>

            <div className="max-w-3xl">
              <h2 className="font-serif text-[38px] font-normal leading-tight tracking-[-0.025em] sm:text-[48px] md:text-[56px]">
                Care that travels with you.
              </h2>

              <div className="mt-8 space-y-6 text-[15px] leading-8 text-[#5f5b54]">
                <p>
                  For the past five years, our goal has been simple: bring
                  trusted skincare and wellness essentials
                  directly to your daily routine — whether you live in the
                  US, UK, or Australia.
                </p>

                <p>
                  We understand that finding authentic products 
                  can sometimes feel complicated when you live thousands of
                  miles away. Kovea Touch was created to make that experience
                  easier, more reliable, and more personal.
                </p>

                <p>
                  From the products we source to the way we pack every order,
                  we believe the little details matter. Your routine deserves
                  products you can trust and an experience you can feel good
                  about.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TRUST SECTION */}
      <section className="bg-[#f8f6f1]">
        <div className="mx-auto max-w-[1440px] px-6 py-20 sm:px-10 md:py-28 lg:px-16">
          <div className="mb-14 max-w-2xl md:mb-20">
            <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#77736b]">
              What We Stand For
            </p>

            <h2 className="mt-6 font-serif text-[40px] font-normal leading-tight tracking-[-0.025em] sm:text-[50px] md:text-[58px]">
              Simple promises.
              <br />
              <span className="italic text-[#77736b]">
                Meaningful care.
              </span>
            </h2>
          </div>

          <div className="grid border-t border-[#25231f]/10 md:grid-cols-3">
            <div className="border-b border-[#25231f]/10 py-10 md:border-b-0 md:border-r md:pr-10 md:py-12 lg:pr-14">
              <p className="text-[11px] tracking-[0.2em] text-[#918c83]">
                01
              </p>
              <h3 className="mt-8 font-serif text-[28px] font-normal">
                100% Genuine Care
              </h3>
              <p className="mt-5 text-[14px] leading-7 text-[#68645d]">
                Every product is carefully sourced, authentic, and vetted
                for quality. If we wouldn&apos;t use it in our own homes,
                we don&apos;t stock it.
              </p>
            </div>

            <div className="border-b border-[#25231f]/10 py-10 md:border-b-0 md:border-r md:px-10 md:py-12 lg:px-14">
              <p className="text-[11px] tracking-[0.2em] text-[#918c83]">
                02
              </p>
              <h3 className="mt-8 font-serif text-[28px] font-normal">
                Worry-Free Delivery
              </h3>
              <p className="mt-5 text-[14px] leading-7 text-[#68645d]">
                We pack every order with care so your routine arrives safe,
                fresh, and ready to use — from our hands to your doorstep.
              </p>
            </div>

            <div className="py-10 md:py-12 md:pl-10 lg:pl-14">
              <p className="text-[11px] tracking-[0.2em] text-[#918c83]">
                03
              </p>
              <h3 className="mt-8 font-serif text-[28px] font-normal">
                Real People. Fast Answers.
              </h3>
              <p className="mt-5 text-[14px] leading-7 text-[#68645d]">
                Have a question about a product or tracking an order?
                You&apos;ll always have a real person ready to help.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* AUTHENTIC CARE — SCROLL COLOR TRANSITION */}
      <section className="bg-[#26241f] text-[#f8f6f1]">
        <div className="mx-auto max-w-[1440px] px-6 py-16 sm:px-10 md:py-20 lg:px-16 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
            {/* Image: grayscale to full colour */}
            <div
              ref={imageSectionRef}
              className="relative mx-auto w-full max-w-[460px] overflow-hidden rounded-sm border border-white/10 bg-[#26241f] shadow-[0_12px_35px_rgba(0,0,0,0.18)]"
            >
              <img
                ref={imageRef}
                src={optimizedImage("/about main.jpeg", 736)}
                alt="Kovea Touch beauty and skincare"
                width={736}
                height={1050}
                loading="lazy"
                className="block h-auto w-full object-contain"
                style={{
                  filter: "grayscale(1)",
                }}
              />

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />

              <div className="pointer-events-none absolute left-6 top-6 z-10 text-[10px] uppercase tracking-[0.3em] text-white/90 sm:left-8 sm:top-8">
                Kovea Touch
              </div>

              <div className="pointer-events-none absolute bottom-6 right-6 z-10 text-[10px] uppercase tracking-[0.2em] text-white/90 sm:bottom-8 sm:right-8">
                Est. 2021
              </div>
            </div>

            {/* Text */}
            <div className="max-w-2xl">
              <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-white/50">
                Authentic Personal Care
              </p>

              <h2 className="mt-7 font-serif text-[42px] font-normal leading-[1.05] tracking-[-0.025em] sm:text-[54px] md:text-[64px]">
                The care you know.
                <br />
                <span className="italic text-white/55">
                  Wherever you are.
                </span>
              </h2>

              <div className="mt-9 space-y-6 text-[15px] leading-8 text-white/65">
                <p>
                  Kovea Touch has always had a deep connection with personal care,
                  beauty, wellness, and everyday rituals. We want to make
                  those familiar products easier to access, no matter where
                  life takes you.
                </p>

                <p>
                  Kovea Touch connects you with  personal
                  care products while keeping the experience simple,
                  thoughtful, and dependable.
                </p>

                <p>
                  Because your everyday ritual shouldn&apos;t have to feel
                  far away.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DESTINATIONS */}
      <section className="border-b border-[#25231f]/10 bg-[#f8f6f1]">
        <div className="mx-auto max-w-[1440px] px-6 py-20 sm:px-10 md:py-24 lg:px-16">
          <div className="grid items-center gap-10 md:grid-cols-[1fr_auto]">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#77736b]">
                Wherever You Call Home
              </p>

             
            </div>

            <div className="flex flex-wrap gap-3 md:justify-end">
              {["United States", "United Kingdom", "Australia"].map(
                (country) => (
                  <span
                    key={country}
                    className="border border-[#25231f]/15 px-5 py-3 text-[10px] uppercase tracking-[0.18em] text-[#656159]"
                  >
                    {country}
                  </span>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="bg-[#eeece6]">
        <div className="mx-auto max-w-[1440px] px-6 py-24 text-center sm:px-10 md:py-32 lg:px-16">
          <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#77736b]">
            Your Daily Ritual
          </p>

          <h2 className="mx-auto mt-7 max-w-4xl font-serif text-[44px] font-normal leading-[1.05] tracking-[-0.03em] sm:text-[58px] md:text-[72px]">
            Your daily self-care ritual,
            <br />
            <span className="italic text-[#77736b]">
              made effortless.
            </span>
          </h2>

          <p className="mx-auto mt-7 max-w-xl text-[14px] leading-7 text-[#68645d]">
            Discover authentic  skincare and personal care essentials,
            thoughtfully brought closer to you.
          </p>

          <div className="mt-10">
            <LocalizedClientLink
              href="/store"
              className="inline-flex items-center border border-[#25231f] bg-[#25231f] px-8 py-4 text-[10px] font-medium uppercase tracking-[0.22em] text-white transition-all duration-300 hover:bg-transparent hover:text-[#25231f]"
            >
              Explore the Collection
            </LocalizedClientLink>
          </div>
        </div>
      </section>
      <section aria-label="Business contact" className="content-container py-10">
        <h2 className="mb-4 text-xl font-medium">Contact Kovea Touch</h2>
        <BusinessContact />
      </section>
    </main>
  )
}
