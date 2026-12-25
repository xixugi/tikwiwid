import { createServer } from "node:http"
import { once } from "node:events"
import { WebSocket } from "ws"
import { expect, it } from "vitest"
import { WsHub } from "./ws-hub"

it("counts only authorized open sockets and reports shutdown", async () => {
  const hub = new WsHub(() => "valid")
  expect(hub.getHealth()).toEqual({ healthy: true, connectedClients: 0 })
  const server = createServer()
  server.on("upgrade", (req, socket, head) =>
    hub.handleUpgrade(req, socket, head),
  )
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try {
    const address = server.address()
    if (!address || typeof address === "string")
      throw new Error("Missing address")
    const url = `ws://127.0.0.1:${address.port}/ws?channel=overlay&widget=alert&token=`
    const rejected = new WebSocket(url + "wrong")
    expect((await once(rejected, "close"))[0]).toBe(1008)
    expect(hub.getHealth().connectedClients).toBe(0)
    for (const kind of ["", "unknown"]) {
      const invalid = new WebSocket(
        url.replace("widget=alert", "widget=" + kind) + "valid",
      )
      expect((await once(invalid, "close"))[0]).toBe(1008)
    }
    const client = new WebSocket(url + "valid")
    await once(client, "open")
    expect(hub.getHealth().connectedClients).toBe(1)
    client.close()
    await once(client, "close")
    await expect.poll(() => hub.getHealth().connectedClients).toBe(0)
  } finally {
    hub.close()
    server.close()
  }
  expect(hub.getHealth().healthy).toBe(false)
})
