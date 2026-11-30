import { describe, expect, it } from "vitest"

import { parseQuestion } from "./formQuestions"
import { categoryGroup, detectFieldKind, fieldKind, formPermissions, isValidAnswer } from "./formUtils"

describe("detectFieldKind", () => {
  it("casa pelo começo da palavra, não pelo meio", () => {
    expect(detectFieldKind("O que pode melhorar?")).toBe("text")
    expect(detectFieldKind("Horário de chegada")).toBe("time")
    expect(detectFieldKind("Data da ocorrência")).toBe("date")
    expect(detectFieldKind("E-mail do cliente")).toBe("email")
    expect(detectFieldKind("Telefone do cliente")).toBe("phone")
    expect(detectFieldKind("Descreva o problema")).toBe("long_text")
  })
})

describe("isValidAnswer", () => {
  it("só exige formato de telefone quando o campo tem a máscara (tipo automático)", () => {
    const textQuestion = parseQuestion("Telefone do cliente ::text")
    expect(fieldKind(textQuestion)).toBe("text")
    expect(isValidAnswer(textQuestion, "41 99999 0000")).toBe(true)

    const autoQuestion = parseQuestion("Telefone do cliente")
    expect(isValidAnswer(autoQuestion, "41 99999 0000")).toBe(false)
    expect(isValidAnswer(autoQuestion, "(41) 99999-0000")).toBe(true)
  })

  it("aceita vazio só em pergunta opcional", () => {
    expect(isValidAnswer(parseQuestion("Observação ::long_text?"), "")).toBe(true)
    expect(isValidAnswer(parseQuestion("Observação ::long_text"), "")).toBe(false)
  })
})

describe("categoryGroup", () => {
  it("usa a mesma cor no ícone e na etiqueta", () => {
    const group = categoryGroup({ category: "Atendimento", title: "Pesquisa" })
    expect(group.iconTone).toContain("sky")
    expect(group.badgeClass).toContain("sky")
  })
})

describe("formPermissions", () => {
  it("admin gerencia tudo; gerente só a própria filial; operador só responde", () => {
    const admin = formPermissions({ role: "admin", branch_id: null })
    expect(admin.canCreate).toBe(true)
    expect(admin.canManage({ branch_id: null })).toBe(true)

    const manager = formPermissions({ role: "branch_manager", branch_id: "b1" })
    expect(manager.canCreate).toBe(true)
    expect(manager.canManage({ branch_id: "b1" })).toBe(true)
    expect(manager.canManage({ branch_id: null })).toBe(false)
    expect(manager.canManage({ branch_id: "b2" })).toBe(false)

    const operator = formPermissions({ role: "operator", branch_id: "b1" })
    expect(operator.canCreate).toBe(false)
    expect(operator.canManage({ branch_id: "b1" })).toBe(false)
  })
})
