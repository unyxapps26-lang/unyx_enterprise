import { describe, expect, it } from "vitest"

import { isFractionalUnit, normalizeUnit, parseNfeXml } from "./nfeXml"

const NFE = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe35251112345678000199550010000012341000012345" versao="4.00">
      <ide><mod>55</mod><nNF>1234</nNF><dhEmi>2026-11-28T10:15:00-03:00</dhEmi></ide>
      <emit><CNPJ>12345678000199</CNPJ><xNome>DISTRIBUIDORA EXEMPLO LTDA</xNome><xFant>Exemplo Distribuidora</xFant></emit>
      <det nItem="1">
        <prod>
          <cProd>REF-01</cProd><cEAN>7894900011517</cEAN>
          <xProd>REFRIGERANTE COLA 600ML</xProd><NCM>22021000</NCM>
          <uCom>UN</uCom><qCom>24.0000</qCom><vUnCom>3.2000000000</vUnCom><vProd>76.80</vProd>
          <cEANTrib>7894900011517</cEANTrib>
        </prod>
      </det>
      <det nItem="2">
        <prod>
          <cProd>QJ-500</cProd><cEAN>SEM GTIN</cEAN>
          <xProd>QUEIJO MUSSARELA &amp; PRATO KG</xProd><NCM>04069090</NCM>
          <uCom>KG</uCom><qCom>2.350</qCom><vUnCom>38.90</vUnCom><vProd>91.42</vProd>
          <cEANTrib>SEM GTIN</cEANTrib>
        </prod>
      </det>
    </infNFe>
  </NFe>
</nfeProc>`

describe("parseNfeXml", () => {
  it("lê cabeçalho e itens da NF-e", () => {
    const doc = parseNfeXml(NFE)
    expect(doc.key).toBe("35251112345678000199550010000012341000012345")
    expect(doc.model).toBe("55")
    expect(doc.number).toBe("1234")
    expect(doc.issuerName).toBe("Exemplo Distribuidora")
    expect(doc.issuerDocument).toBe("12345678000199")
    expect(doc.items).toHaveLength(2)
    expect(doc.items[0]).toMatchObject({
      index: 1,
      supplierCode: "REF-01",
      barcode: "7894900011517",
      name: "REFRIGERANTE COLA 600ML",
      ncm: "22021000",
      unit: "UN",
      quantity: 24,
      unitPrice: 3.2,
      total: 76.8,
    })
  })

  it("trata SEM GTIN e entidades do XML", () => {
    const item = parseNfeXml(NFE).items[1]
    expect(item.barcode).toBeNull()
    expect(item.name).toBe("QUEIJO MUSSARELA & PRATO KG")
    expect(item.quantity).toBe(2.35)
  })

  it("lê NFC-e com prefixo de namespace", () => {
    const nfce = NFE.replace(/<(\/?)(\w)/g, "<$1ns:$2").replace("<ns:mod>55</ns:mod>", "<ns:mod>65</ns:mod>").replace("<?xml", "<?xml")
    const doc = parseNfeXml(nfce.replace("<ns:?xml", "<?xml"))
    expect(doc.model).toBe("65")
    expect(doc.items).toHaveLength(2)
  })

  it("recusa arquivo que não é nota", () => {
    expect(() => parseNfeXml("<root><a>1</a></root>")).toThrow(/NF-e ou NFC-e/)
  })
})

describe("unidades", () => {
  it("normaliza unidades da nota", () => {
    expect(normalizeUnit("UND")).toBe("un")
    expect(normalizeUnit("KG")).toBe("kg")
    expect(normalizeUnit("LT")).toBe("l")
    expect(normalizeUnit("CX")).toBe("cx")
    expect(isFractionalUnit("KG")).toBe(true)
    expect(isFractionalUnit("UN")).toBe(false)
  })
})
