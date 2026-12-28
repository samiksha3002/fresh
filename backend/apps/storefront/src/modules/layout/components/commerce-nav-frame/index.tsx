"use client"

import { createContext, ReactNode, useContext } from "react"
import { usePathname } from "next/navigation"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import styles from "./styles.module.css"

const ContactStripContext = createContext(false)

export function ContactStrip({ backToCart = false }: { backToCart?: boolean; global?: boolean }) {
  const alreadyShown = useContext(ContactStripContext)
  if (alreadyShown) return null
  return <div className={styles.contactBar} data-testid="contact-strip"><div className={styles.topStrip}>
    <div className={styles.contacts}>
      <a href="mailto:koveatouchofficial@gmail.com"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></svg>koveatouchofficial@gmail.com</a>
      <a href="tel:+919307468847"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H4c-2 9 7 18 16 16v-4l-5-2-2 2-4-4 2-2-3-6Z" /></svg>+91 93074 68847</a>
      <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></svg>Nagpur, India</span>
    </div>
    <nav className={styles.utilityLinks} aria-label="Quick links">
      <LocalizedClientLink href="/how-to-order">How to order</LocalizedClientLink>
      <LocalizedClientLink href="/faq">FAQ</LocalizedClientLink>
      <LocalizedClientLink href="/contact">Contact</LocalizedClientLink>
      {backToCart && <LocalizedClientLink href="/cart" data-testid="back-to-cart-link"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg><span className="hidden small:inline">Back to shopping cart</span><span className="small:hidden">Back</span></LocalizedClientLink>}
    </nav>
    </div></div>
}

export default function CommerceNavFrame({ children, force = false, checkoutOnly = false, fallback }: { children: ReactNode; force?: boolean; checkoutOnly?: boolean; fallback?: ReactNode }) {
  const pathname = usePathname()
  if (checkoutOnly && !/\/checkout\/?$/.test(pathname)) return <><ContactStrip global />{fallback}</>
  if (!force && !/^\/(us|gb|au)\/cart\/?$/.test(pathname)) return <>{children}</>
  return <div className={styles.shell}>
    <ContactStrip backToCart={force} />
    <ContactStripContext.Provider value={true}><div className={styles.navigation}>{children}</div></ContactStripContext.Provider>
  </div>
}
