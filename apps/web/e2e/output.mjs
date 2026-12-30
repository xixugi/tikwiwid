export default async (page) => {
  if (new URL(page.url()).origin !== "http://127.0.0.1:5191") throw Error("QA only")
  const data = await page.evaluate(async () => {
    const layer = { x: 0, y: 0, width: 100, height: 50, visible: true }
    const scene = {
      id: "qa",
      name: "Quality",
      sources: [
        { ...layer, id: "label", name: "Label", text: "QA composition", type: "text" },
        { ...layer, y: 50, id: "alerts", name: "Alerts", type: "widget", widgetKind: "alert" },
      ],
    }
    const response = await fetch("/api/signal/publish", {
      method: "POST",
      headers: { "X-Tikwiwid": "dashboard", "Content-Type": "application/json" },
      body: JSON.stringify(scene),
    })
    if (!response.ok) throw Error("Publish " + response.status)
    return response.json()
  })
  const p = await page.context().newPage()
  try {
    await p.addInitScript(() => {
      const Native = window.WebSocket
      window.WebSocket = class extends Native {
        constructor(...args) {
          super(...args)
          window.testSocket = this
        }
      }
    })
    await p.goto(
      "http://127.0.0.1:5192/overlay/?composition=" + data.id + "#token=" + encodeURIComponent(data.token),
    )
    await p.getByText("QA composition").waitFor({ timeout: 4500 })
    const color = await p.evaluate(() => {
      const send = (source, donorName) =>
        window.testSocket.dispatchEvent(
          new MessageEvent("message", {
            data: JSON.stringify({
              type: "event",
              event: {
                id: crypto.randomUUID(),
                timestamp: Date.now(),
                source,
                donorName,
                type: "donation",
                amount: 2000,
                currency: "IDR",
              },
            }),
          }),
        )
      send("simulator", "Ignored")
      send("saweria", "QA sender")
      return [document.body, document.documentElement].map((n) => getComputedStyle(n).backgroundColor)
    })
    await p.getByText("QA sender", { exact: false }).first().waitFor({ timeout: 3000 })
    if (color.some((c) => c !== "rgba(0, 0, 0, 0)") || (await p.getByText("Ignored").count()))
      throw Error("output isolation " + color)
    await p.waitForTimeout(5300)
    if (await p.getByText("QA sender").count()) throw Error("alert did not finish")
    return color
  } finally {
    await p.close()
  }
}
