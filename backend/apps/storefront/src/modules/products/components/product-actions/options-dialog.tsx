"use client"

import { Dialog, Transition } from "@headlessui/react"
import { Fragment } from "react"
import { HttpTypes } from "@medusajs/types"
import X from "@modules/common/icons/x"
import OptionSelect from "./option-select"

type OptionsDialogProps = {
  product: HttpTypes.StoreProduct
  options: Record<string, string | undefined>
  updateOptions: (title: string, value: string) => void
  optionsDisabled: boolean
  open: boolean
  close: () => void
}

export default function OptionsDialog({
  product,
  options,
  updateOptions,
  optionsDisabled,
  open,
  close,
}: OptionsDialogProps) {
  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog as="div" className="relative z-[75]" onClose={close}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-gray-700 bg-opacity-75 backdrop-blur-sm" />
        </Transition.Child>

        <div className="fixed bottom-0 inset-x-0">
          <div className="flex min-h-full h-full items-center justify-center text-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0"
              enterTo="opacity-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100"
              leaveTo="opacity-0"
            >
              <Dialog.Panel
                className="w-full h-full transform overflow-hidden text-left flex flex-col gap-y-3"
                data-testid="mobile-actions-modal"
              >
                <div className="w-full flex justify-end pr-6">
                  <button
                    onClick={close}
                    className="bg-white w-12 h-12 rounded-full text-ui-fg-base flex justify-center items-center"
                    data-testid="close-modal-button"
                  >
                    <X />
                  </button>
                </div>
                <div className="bg-white px-6 py-12">
                  {(product.variants?.length ?? 0) > 1 && (
                    <div className="flex flex-col gap-y-6">
                      {(product.options || []).map((option) => {
                        return (
                          <div key={option.id}>
                            <OptionSelect
                              option={option}
                              current={options[option.id]}
                              updateOption={updateOptions}
                              title={option.title ?? ""}
                              disabled={optionsDisabled}
                            />
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  )
}
