"use client"

import { Popover, PopoverPanel, Portal, Transition } from "@headlessui/react"
import { ArrowRightMini, XMark } from "@medusajs/icons"
import { Text, clx, useToggleState } from "@medusajs/ui"
import { Fragment, useEffect, useRef } from "react"

import LocalizedClientLink from "@modules/common/components/localized-client-link"
import CountrySelect from "../country-select"
import LanguageSelect from "../language-select"
import { HttpTypes } from "@medusajs/types"
import { Locale } from "@lib/data/locales"
import { productTypeLinks } from "@lib/util/storefront-navigation"

const SideMenuItems = {
  Home: "/",
  Store: "/store",
  "Hair Care": "/categories/hair-loss/care",
  Search: "/search",
  Blog: "/blog",
  Account: "/account",
  Cart: "/cart",
}

type SideMenuProps = {
  regions: HttpTypes.StoreRegion[] | null
  concernLinks: (readonly [string, string])[]
  locales?: Locale[] | null
  currentLocale?: string | null
  openOnLoad?: boolean
}

const SideMenu = ({ regions, concernLinks, locales, currentLocale = null, openOnLoad = false }: SideMenuProps) => {
  const menuButton = useRef<HTMLButtonElement>(null)

  // The visitor tapped "Menu" before this code had arrived.
  useEffect(() => {
    if (openOnLoad) menuButton.current?.click()
  }, [openOnLoad])

  const countryToggleState = useToggleState()
  const languageToggleState = useToggleState()

  return (
    <div className="h-full">
      <div className="flex items-center h-full">
        <Popover className="h-full flex">
          {({ open, close }) => (
            <>
              <div className="relative flex h-full">
                <Popover.Button
                  ref={menuButton}
                  data-testid="nav-menu-button"
                  className="relative h-full flex items-center transition-all ease-out duration-200 focus:outline-none hover:text-ui-fg-base"
                >
                  Menu
                </Popover.Button>
              </div>

              {open && (
                <Portal>
                  <div
                    className="fixed inset-0 z-[130] bg-black/0 pointer-events-auto"
                    onClick={close}
                    data-testid="side-menu-backdrop"
                  />
                </Portal>
              )}

              <Transition
                show={open}
                as={Fragment}
                enter="transition ease-out duration-150"
                enterFrom="opacity-0"
                enterTo="opacity-100 backdrop-blur-2xl"
                leave="transition ease-in duration-150"
                leaveFrom="opacity-100 backdrop-blur-2xl"
                leaveTo="opacity-0"
              >
                <PopoverPanel portal className="flex flex-col fixed top-0 w-full pr-4 sm:pr-0 sm:w-1/3 2xl:w-1/4 sm:min-w-min h-[calc(100dvh-1rem)] z-[131] inset-x-0 text-sm text-ui-fg-on-color m-2 backdrop-blur-2xl">
                  <div
                    data-testid="nav-menu-popup"
                    className="flex flex-col h-full bg-[rgba(3,7,18,0.5)] rounded-rounded justify-between p-6"
                  >
                    <div className="flex justify-end shrink-0" id="xmark">
                      <button aria-label="Close menu" data-testid="close-menu-button" onClick={close}>
                        <XMark />
                      </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto py-4 my-2">
                      <ul className="flex flex-col gap-6 items-start justify-start">
                        {Object.entries(SideMenuItems).map(([name, href]) => {
                          return (
                            <li key={name}>
                              <LocalizedClientLink
                                href={href}
                                className="text-3xl leading-10 hover:text-ui-fg-disabled"
                                onClick={close}
                                data-testid={`${name.toLowerCase().replace(" ", "-")}-link`}
                              >
                                {name}
                              </LocalizedClientLink>
                            </li>
                          )
                        })}
                      </ul>
                      <details className="mt-6" data-testid="mobile-product-types">
                        <summary className="cursor-pointer text-xl py-2">Product Type</summary>
                        <ul className="flex flex-col gap-1 mt-2">
                          {productTypeLinks.map(([name, href]) => (
                            <li key={href}>
                              <LocalizedClientLink href={href} onClick={close}
                                className="block py-3 text-base hover:underline">{name}</LocalizedClientLink>
                            </li>
                          ))}
                        </ul>
                      </details>
                      <details className="mt-2" data-testid="mobile-categories">
                        <summary className="cursor-pointer text-xl py-2">Skin Concerns</summary>
                        <ul className="flex flex-col gap-1 mt-2">
                          {concernLinks.map(([name, handle]) => (
                            <li key={handle}>
                              <LocalizedClientLink href={`/categories/${handle}`} onClick={close}
                                className="block py-3 text-base hover:underline">{name}</LocalizedClientLink>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </div>
                    <div className="flex flex-col gap-y-6 shrink-0">
                      {!!locales?.length && (
                        <div
                          className="flex justify-between"
                          onMouseEnter={languageToggleState.open}
                          onMouseLeave={languageToggleState.close}
                        >
                          <LanguageSelect
                            toggleState={languageToggleState}
                            locales={locales}
                            currentLocale={currentLocale}
                          />
                          <ArrowRightMini
                            className={clx(
                              "transition-transform duration-150",
                              languageToggleState.state ? "-rotate-90" : ""
                            )}
                          />
                        </div>
                      )}
                      <div
                        className="flex justify-between"
                        onMouseEnter={countryToggleState.open}
                        onMouseLeave={countryToggleState.close}
                      >
                        {regions && (
                          <CountrySelect
                            toggleState={countryToggleState}
                            regions={regions}
                          />
                        )}
                        <ArrowRightMini
                          className={clx(
                            "transition-transform duration-150",
                            countryToggleState.state ? "-rotate-90" : ""
                          )}
                        />
                      </div>
                      <Text className="flex justify-between txt-compact-small">
                        © {new Date().getFullYear()} Kovea Touch. All rights
                        reserved.
                      </Text>
                    </div>
                  </div>
                </PopoverPanel>
              </Transition>
            </>
          )}
        </Popover>
      </div>
    </div>
  )
}

export default SideMenu
