import type { OverlayAlertCommand } from "@tikwiwid/shared"

interface AlertCopy {
  label: string
  title: string
  detail: string
}

function copyFor(command: OverlayAlertCommand): AlertCopy {
  const { event } = command
  const name = event.user?.nickname?.trim() || "Seseorang"

  switch (event.type) {
    case "chat":
      return { label: "Pesan baru", title: name, detail: event.message }
    case "gift":
      return {
        label: "Gift masuk",
        title: `${name} mengirim ${event.count}× ${event.gift.name}`,
        detail: `${event.gift.diamondValue * event.count} diamond`,
      }
    case "follow":
      return { label: "Pengikut baru", title: `${name} mulai mengikuti`, detail: "Terima kasih!" }
    case "share":
      return { label: "Siaran dibagikan", title: `${name} membagikan live`, detail: "Terima kasih!" }
    case "join":
      return { label: "Penonton bergabung", title: `${name} bergabung`, detail: "Selamat datang!" }
    case "donation":
      return {
        label: "Donasi masuk",
        title: `${event.donorName} memberi Rp${event.amount.toLocaleString("id-ID")}`,
        detail: event.message || "Terima kasih atas dukungannya!",
      }
    default:
      return { label: "Event baru", title: name, detail: "Terima kasih sudah hadir!" }
  }
}

export function AlertBox({
  command,
  leaving,
}: {
  command: OverlayAlertCommand
  leaving: boolean
}) {
  const copy = copyFor(command)

  return (
    <article
      className={`alert-box${leaving ? " alert-box-leaving" : ""}`}
      aria-live="polite"
      data-event-type={command.event.type}
    >
      <div className="alert-accent" aria-hidden="true" />
      <div className="alert-content">
        <span className="alert-label">{copy.label}</span>
        <strong>{copy.title}</strong>
        <p>{copy.detail}</p>
      </div>
      <span
        className="alert-duration"
        aria-hidden="true"
        style={{ animationDuration: `${command.durationMs}ms` }}
      />
    </article>
  )
}
