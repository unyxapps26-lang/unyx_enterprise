import { expect, test } from "@playwright/test"

test("sign-up asks to confirm the e-mail and can resend the link", async ({ page }) => {
  let signup: Record<string, unknown> | null = null
  let resend: Record<string, unknown> | null = null
  await page.route("https://test.supabase.co/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/auth/v1/signup")) {
      signup = { body: route.request().postDataJSON(), redirect: url.searchParams.get("redirect_to") }
      // Sem sessão: o Supabase exige a confirmação do e-mail.
      return route.fulfill({ json: { id: "u1", aud: "authenticated", role: "", email: "novo@example.test", user_metadata: {} } })
    }
    if (url.pathname.endsWith("/auth/v1/resend")) {
      resend = route.request().postDataJSON()
      return route.fulfill({ json: {} })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto("/login")
  await page.getByRole("tab", { name: "Criar conta" }).click()
  await page.getByLabel("Email").fill("novo@example.test")
  await page.getByLabel("Senha", { exact: true }).fill("12345678")
  await page.getByLabel("Confirmar senha", { exact: true }).fill("12345678")
  await page.getByRole("checkbox", { name: /Li e aceito os Termos de Uso/ }).check()
  await page.getByRole("button", { name: "Criar conta", exact: true }).last().click()

  await expect(page.getByText(/Enviamos um link de confirmação para novo@example.test/)).toBeVisible()
  expect(signup!.redirect).toMatch(/\/access$/)

  await page.getByRole("button", { name: "Reenviar e-mail de confirmação" }).click()
  await expect.poll(() => resend).toMatchObject({ type: "signup", email: "novo@example.test" })
  await expect(page.getByText(/Enviamos outro link para novo@example.test/)).toBeVisible()
})

test("signing in before confirming explains it in Portuguese and offers a new link", async ({ page }) => {
  let resend: Record<string, unknown> | null = null
  await page.route("https://test.supabase.co/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/auth/v1/token")) {
      return route.fulfill({ status: 400, json: { code: 400, error_code: "email_not_confirmed", msg: "Email not confirmed" } })
    }
    if (url.pathname.endsWith("/auth/v1/resend")) {
      resend = route.request().postDataJSON()
      return route.fulfill({ json: {} })
    }
    return route.fulfill({ json: [] })
  })

  await page.goto("/login")
  await page.getByLabel("Email").fill("dono@example.test")
  await page.getByLabel("Senha", { exact: true }).fill("12345678")
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click()
  await expect(page.getByText(/Seu e-mail ainda não foi confirmado/)).toBeVisible()
  await page.getByRole("button", { name: "Reenviar e-mail de confirmação" }).click()
  await expect.poll(() => resend).toMatchObject({ type: "signup", email: "dono@example.test" })
})

test("wrong password shows a Portuguese message", async ({ page }) => {
  await page.route("https://test.supabase.co/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/auth/v1/token")) {
      return route.fulfill({ status: 400, json: { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto("/login")
  await page.getByLabel("Email").fill("dono@example.test")
  await page.getByLabel("Senha", { exact: true }).fill("errada123")
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click()
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Reenviar e-mail de confirmação" })).toHaveCount(0)
})
