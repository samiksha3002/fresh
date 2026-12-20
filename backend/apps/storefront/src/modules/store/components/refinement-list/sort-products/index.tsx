"use client"

export type SortOptions = "price_asc" | "price_desc" | "created_at"

type SortProductsProps = {
  sortBy: SortOptions
  setQueryParams: (name: string, value: SortOptions) => void
  "data-testid"?: string
}

const sortOptions = [
  {
    value: "created_at",
    label: "Latest Arrivals",
  },
  {
    value: "price_asc",
    label: "Price: Low -> High",
  },
  {
    value: "price_desc",
    label: "Price: High -> Low",
  },
]

const SortProducts = ({
  "data-testid": dataTestId,
  sortBy,
  setQueryParams,
}: SortProductsProps) => {
  const handleChange = (value: SortOptions) => {
    setQueryParams("sortBy", value)
  }

  return (
    <label className="flex items-center gap-3 text-sm text-[#50473e]">
      Sort by
      <select
        aria-label="Sort products"
        value={sortBy}
        onChange={(event) => handleChange(event.target.value as SortOptions)}
        data-testid={dataTestId}
        className="max-w-[220px] border border-[#d8cec3] bg-white py-2 pl-3 pr-8 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#967354]"
      >
        {sortOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export default SortProducts
