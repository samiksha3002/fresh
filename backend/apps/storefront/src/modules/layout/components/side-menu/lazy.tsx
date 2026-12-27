"use client"

import { ComponentProps, ComponentType, useState } from "react"
import { useFirstInteraction } from "@lib/hooks/use-first-interaction"
import type SideMenu from "./index"

type Props = ComponentProps<typeof SideMenu>

const load = () => import("./index")

// The menu's code is heavy and hidden until opened. Show the same button and
// fetch the rest at the visitor's first interaction.
export default function LazySideMenu(props: Props) {
  const [Menu, setMenu] = useState<ComponentType<Props> | null>(null)

  // Only download here. Replacing the button now could swallow a tap that is
  // already under way.
  useFirstInteraction(() => {
    load().catch(() => {})
  })

  if (Menu) return <Menu {...props} openOnLoad />

  return (
    <div className="h-full">
      <div className="flex items-center h-full">
        <div className="h-full flex">
          <div className="relative flex h-full">
            <button
              type="button"
              aria-expanded={false}
              data-testid="nav-menu-button"
              className="relative h-full flex items-center transition-all ease-out duration-200 focus:outline-none hover:text-ui-fg-base"
              onClick={() => {
                // A failed download is retried on the next tap.
                load()
                  .then((module) => setMenu(() => module.default))
                  .catch(() => {})
              }}
            >
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
