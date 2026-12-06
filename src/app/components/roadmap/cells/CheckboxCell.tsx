import { Checkbox } from '../../ui/checkbox'

interface Props {
  label: string
  ticked: boolean
  disabled?: boolean
  onPick: (v: true | null) => void
}

/** A tick. Space toggles it (Radix); unticking clears the value, as every empty field is absent. */
export function CheckboxCell({ label, ticked, disabled, onPick }: Props) {
  return (
    <span className="flex h-7 items-center px-1.5">
      <Checkbox
        checked={ticked}
        disabled={disabled}
        aria-label={label}
        onCheckedChange={(c) => onPick(c === true ? true : null)}
        className="border-ink-3 disabled:cursor-default disabled:opacity-100"
      />
    </span>
  )
}
