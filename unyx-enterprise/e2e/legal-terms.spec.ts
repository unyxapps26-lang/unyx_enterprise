import { expect, test } from "@playwright/test"

import { LEGAL_VERSION } from "../src/features/legal/legalVersion"

const userId = "11111111-1111-4111-8111-111111111111"

test("terms and privacy pages are public", async ({ page }) => {
  await page.goto("/termos")
  await expect(page.getByRole("heading", { name: "Termos de Uso", level: 1 })).toBeVisible()
  await page.goto("/privacidade")
  await expect(page.getByRole("heading", { name: "Política de Privacidade", level: 1 })).toBeVisible()
})

test("sign-up only goes through with the terms accepted, and records the version", async ({ page }) => {
  let signupBody: Record<string, unknown> | null = null
  await page.route("https://test.supabase.co/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/auth/v1/signup")) {
      signupBody = route.request().postDataJSON()
      // Sem sessão: o Supabase pede confirmação de e-mail.
      return route.fulfill({ json: { id: userId, aud: "authenticated", role: "", email: "novo@example.test", user_metadata: {} } })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto("/login")
  await page.getByRole("tab", { name: "Criar conta" }).click()
  await page.getByLabel("Email").fill("novo@example.test")
  await page.getByLabel("Senha", { exact: true }).fill("12345678")
  await page.getByLabel("Confirmar senha", { exact: true }).fill("12345678")

  const submit = page.getByRole("button", { name: "Criar conta", exact: true }).last()
  await submit.click()
  // A caixa de aceite é obrigatória: nada é enviado sem ela.
  await page.waitForTimeout(300)
  expect(signupBody).toBeNull()

  await page.getByRole("checkbox", { name: /Li e aceito os Termos de Uso/ }).check()
  await submit.click()
  await expect.poll(() => signupBody).not.toBeNull()
  expect(signupBody).toMatchObject({ data: { terms_version: LEGAL_VERSION, privacy_version: LEGAL_VERSION } })
  await expect(page.getByText(/Enviamos um link de confirmação para novo@example.test/)).toBeVisible()
})

test("an existing account without the current acceptance sees the acceptance screen", async ({ page }) => {
  let updateBody: Record<string, unknown> | null = null
  const authUser = (metadata: Record<string, unknown>) => ({
    id: userId,
    aud: "authenticated",
    role: "authenticated",
    email: "antigo@example.test",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: metadata,
  })

  await page.addInitScript(({ userId }) => {
    const now = Math.floor(Date.now() / 1000)
    const token = `${btoa("{\"alg\":\"HS256\",\"typ\":\"JWT\"}")}.${btoa(JSON.stringify({ sub: userId, aud: "authenticated", role: "authenticated", exp: now + 3600, iat: now, email: "antigo@example.test", session_id: "test-session" }))}.signature`
    localStorage.setItem("sb-test-auth-token", JSON.stringify({ access_token: token, refresh_token: "test-refresh", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: userId, aud: "authenticated", role: "authenticated", email: "antigo@example.test", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {} } }))
    sessionStorage.setItem("unyx-access-mode", "system")
  }, { userId })

  await page.route("https://test.supabase.co/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/auth/v1/user")) {
      if (route.request().method() === "PUT") {
        updateBody = route.request().postDataJSON()
        return route.fulfill({ json: authUser((updateBody as { data: Record<string, unknown> }).data) })
      }
      return route.fulfill({ json: authUser({}) })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto("/app")
  const gateTitle = page.getByRole("heading", { name: "Termos de Uso e Política de Privacidade" })
  await expect(gateTitle).toBeVisible()

  const accept = page.getByRole("button", { name: "Aceitar e continuar" })
  await expect(accept).toBeDisabled()
  await page.getByRole("checkbox", { name: /Li e aceito/ }).check()
  await accept.click()

  await expect.poll(() => updateBody).not.toBeNull()
  expect(updateBody).toMatchObject({ data: { terms_version: LEGAL_VERSION, privacy_version: LEGAL_VERSION } })
  await expect(gateTitle).toBeHidden()
})
