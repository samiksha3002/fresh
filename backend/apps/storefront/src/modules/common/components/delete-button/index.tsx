import { EcommerceData, trackEcommerce } from "@lib/util/ecommerce"
import { deleteLineItem } from "@lib/data/cart"
import { Spinner, Trash } from "@medusajs/icons"
import { clx } from "@medusajs/ui"
import { useRef, useState } from "react"

const DeleteButton = ({
  id,
  children,
  className,
  analyticsData,
}: {
  analyticsData?: EcommerceData | null
  id: string
  children?: React.ReactNode
  className?: string
}) => {
  const busy = useRef(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const handleDelete = async (id: string) => {
    if (busy.current) return
    busy.current = true
    setIsDeleting(true)
    await deleteLineItem(id).then(() => {
      if (analyticsData) trackEcommerce("remove_from_cart", analyticsData)
    }).catch((err) => {
      busy.current = false
      setIsDeleting(false)
    })
  }

  return (
    <div
      className={clx(
        "flex items-center justify-between text-small-regular",
        className
      )}
    >
      <button
        className="flex gap-x-1 text-ui-fg-subtle hover:text-ui-fg-base cursor-pointer"
        onClick={() => handleDelete(id)}
      >
        {isDeleting ? <Spinner className="animate-spin" /> : <Trash />}
        <span>{children}</span>
      </button>
    </div>
  )
}

export default DeleteButton
