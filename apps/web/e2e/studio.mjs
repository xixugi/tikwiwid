export default async (page) => {
  await page.goto("http://127.0.0.1:5191/")

  if (new URL(page.url()).port !== "5191") throw Error("QA server required")
  page.setDefaultTimeout(3500)
  const nav = (name) => page.locator('.nav-item[aria-label="' + name + '"]').click()
  const click = (name) => page.getByRole("button", { name, exact: true }).click()
  const saved = async () =>
    page.evaluate(async () =>
      JSON.parse((await (await fetch("/api/settings")).json()).settings.studio_local_state || "{}"),
    )
  await nav("Scenes")
  const name = "QA " + Date.now()
  await page.getByPlaceholder("Scene name").fill(name)
  await page.getByTitle("Add scene").click()
  await page.getByLabel("Name", { exact: true }).fill(name + " edited")
  await click("Duplicate scene")
  await click("Move up")
  await page.locator(".ops-list button").filter({ hasText: name }).last().click()
  await page.waitForTimeout(650)
  await page.reload()
  await page.locator(".ops-list button.active").waitFor()
  const state = await saved()
  if (
    state.scenes.find((s) => s.id === state.selectedScene)?.name !== name + " edited" ||
    !state.scenes.some((s) => s.name === name + " edited Copy")
  )
    throw Error("scene persistence")
  await nav("Widget Library")
  await click("Add to Studio")
  await page.waitForTimeout(850)

  if ((await page.locator(".source-row").count()) !== 1) throw Error("missing widget")
  const layer = page.locator(".local-source").first()
  const pos = () => layer.evaluate((n) => n.style.cssText)
  const move = async (selector) => {
    const rect = await page.locator(selector).first().boundingBox()
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 22, y + 10, { steps: 4 })
    await page.mouse.up()
  }
  await layer.click()
  for (const selector of [".local-source", ".handle-se", ".canvas-rotation-handle"]) {
    const before = await pos()
    await move(selector)
    const after = await pos()
    if (after === before) throw Error("no change " + selector)
    await page.getByTitle("Undo", { exact: true }).click()
    if ((await pos()) !== before) throw Error("undo " + selector)
    await page.getByTitle("Redo", { exact: true }).click()
    if ((await pos()) !== after) throw Error("redo " + selector)
  }
  const final = await pos()
  await page.waitForTimeout(400)
  await page.reload()
  await layer.waitFor()
  if ((await pos()) !== final) throw Error("persistence")
  await layer.click()
  await page.keyboard.press("Control+d")
  const rows = page.locator(".source-row")
  if ((await rows.count()) !== 2) throw Error("duplicate")
  await rows.last().getByTitle("Move up").click()
  await rows.first().getByTitle("Hide source").click()
  if ((await page.locator(".local-source").count()) !== 1) throw Error("visibility")
  await rows.first().getByTitle("Show source").click()
  await rows.first().getByTitle("Lock source", { exact: true }).click()
  if (await rows.first().getByTitle("Remove from scene").isEnabled()) throw Error("locked removal")
  await rows.first().getByTitle("Unlock source").click()
  await rows.first().getByTitle("Remove from scene").click()
  if ((await rows.count()) !== 1 || (await pos()) !== final) throw Error("original changed")
  await click("Studio Mode")
  await page
    .locator(".scene-row:not(.active)")
    .filter({ hasText: name + " edited Copy" })
    .first()
    .click()
  const counts = () =>
    page
      .locator(".studio-monitors section")
      .evaluateAll((ns) => ns.map((n) => n.querySelectorAll(".local-source").length))
  if (String(await counts()) !== "0,1") throw Error("isolation " + (await counts()))
  await click("Take")
  if (String(await counts()) !== "0,0") throw Error("transfer")
  await page.getByLabel("Resize scene dock").fill("262")
  await page.getByTitle("Swap docks").first().click()
  await page.reload()
  await page.locator(".scene-row.active").waitFor()

  const columns = await page.locator(".studio-panels").evaluate((n) => n.style.gridTemplateColumns)
  if (!columns.startsWith("min(280px") || !columns.includes("262px")) throw Error("layout")
  await page.getByLabel("Layout preset").selectOption("Default")

  await page.locator('.nav-item[aria-label="Audio Mixer"]').click()
  await page.getByLabel("Local audio file").waitFor({ state: "attached", timeout: 3000 })
  await page.evaluate(() => {
    const n = 48000,
      arr = new ArrayBuffer(44 + n),
      view = new DataView(arr)
    const text = (pos, str) => [...str].forEach((c, i) => view.setUint8(pos + i, c.charCodeAt(0)))
    const num = (pos, v) => view.setUint32(pos, v, true)
    text(0, "RIFF")
    num(4, n + 36)
    text(8, "WAVEfmt ")
    num(16, 16)
    num(20, 65537)
    num(24, 8000)
    num(28, 8000)
    num(32, 524289)
    text(36, "data")
    num(40, n)
    for (let i = 0; i < n; i++) view.setUint8(i + 44, 128 + (i % 19 === 0 ? 80 : 0))
    const dt = new DataTransfer()
    dt.items.add(new File([arr], "meter.wav", { type: "audio/wav" }))
    const el = document.querySelector("input[type=file]")
    el.files = dt.files
    el.dispatchEvent(new Event("change", { bubbles: true }))
  })
  async function peak() {
    await page.waitForTimeout(350)
    return page.locator("meter").evaluateAll((ns) => ns.map((n) => n.value))
  }
  await page.getByLabel("Local file gain").fill("70")
  const values = [await peak()]
  await page.getByLabel("Local file gain").fill("30", { timeout: 3000 })
  values.push(await peak())
  await page.getByLabel("Mute Local file", { exact: true }).click({ timeout: 3000 })
  values.push(await peak())
  await page.getByLabel("Unmute Local file").click({ timeout: 3000 })
  values.push(await peak())

  if (!values[0][0] || values[0][0] <= values[1][0] || values[2].some(Boolean) || !values[3][0])
    throw Error("audio")
  await nav("Studio")
  return { scenarios: "A B C D G I L", columns, values }
}
