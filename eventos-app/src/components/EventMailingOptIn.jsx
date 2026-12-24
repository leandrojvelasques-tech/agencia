export default function EventMailingOptIn({ checked, onChange, disabled, className = '' }) {
  return (
    <label className={`flex items-start gap-3 text-sm leading-relaxed cursor-pointer ${className}`}>
      <input
        type="checkbox"
        name="mailing_opt_in"
        autoComplete="off"
        checked={checked}
        onChange={event => onChange(event.target.checked)}
        disabled={disabled}
        className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-deep-green)]"
      />
      <span>
        Quiero recibir por email invitaciones a próximos eventos del Lic. Leandro Velasques.
        <span className="mt-1 block text-xs leading-relaxed text-[var(--color-dark-gray)]">
          Es opcional. Podés darte de baja desde cualquier invitación.
        </span>
      </span>
    </label>
  )
}
