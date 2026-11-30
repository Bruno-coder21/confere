// Testes de propriedade: regras do Confere que nunca podem quebrar, testadas com
// entradas sorteadas (fast-check). Só dados inventados: CNPJs com raiz ZZ.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { lerBoleto, montarLinha } from "../src/boleto";
import { calcularDvCnpj } from "../src/cnpj";
import { montarPix } from "../src/montar";
import { lerPix } from "../src/pix";
import { decidir, type ConsultaCnpj, type EntradaVeredito, type Resultado } from "../src/veredito";

const HOJE = "2026-11-25";
const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** CNPJ sintético válido: raiz ZZ + 10 caracteres sorteados + dígitos calculados. */
const cnpjSintetico = fc
  .array(fc.constantFrom(...ALFA.split("")), { minLength: 10, maxLength: 10 })
  .map((cs) => {
    const base = `ZZ${cs.join("")}`;
    return base + calcularDvCnpj(base);
  });

const nome = fc.constantFrom("Padaria Pão Quente", "Condomínio Sol Nascente", "Renata Fictícia Lima", "Loja Casa Azul", "XPTO Soluções");
const quem = fc.record({ nome, tipo: fc.constantFrom("empresa" as const, "pessoa" as const) });
const consulta: fc.Arbitrary<ConsultaCnpj> = fc.record({
  razaoSocial: fc.constantFrom("PADARIA PAO QUENTE LTDA", "CONDOMINIO SOL NASCENTE", "JOAO FICTICIO 00011122233", "XPTO SOLUCOES LTDA"),
  nomeFantasia: fc.option(fc.constantFrom("PAO QUENTE", "LOJA CASA AZUL"), { nil: undefined }),
  situacao: fc.constantFrom("ATIVA", "BAIXADA", "INAPTA"),
  dataInicio: fc.option(fc.constantFrom("2015-01-01", "2026-11-01"), { nil: undefined }),
});
const tela = fc.record(
  {
    nome: fc.option(fc.string({ maxLength: 40 }), { nil: undefined }),
    documento: fc.option(fc.oneof(fc.string({ maxLength: 20 }), cnpjSintetico, fc.constant("***.456.789-**")), { nil: undefined }),
    nomeFinal: fc.option(fc.string({ maxLength: 40 }), { nil: undefined }),
    documentoFinal: fc.option(fc.oneof(fc.string({ maxLength: 20 }), cnpjSintetico), { nil: undefined }),
    valorCentavos: fc.option(fc.integer({ min: 0, max: 10_000_000 }), { nil: undefined }),
  },
  { requiredKeys: [] },
);
const linhaValida = fc
  .record({
    banco: fc.constantFrom("001", "033", "104", "237", "341"),
    fator: fc.integer({ min: 1000, max: 9999 }),
    valorCentavos: fc.integer({ min: 1, max: 9_999_999_999 }),
    campoLivre: fc.stringMatching(/^\d{25}$/),
  })
  .map((p) => ({ ...p, linha: montarLinha(p) }));

function semLeituras(r: Resultado): string {
  const { leituraPix: _p, leituraBoleto: _b, ...resto } = r;
  return JSON.stringify(resto);
}

function rodar(e: Partial<EntradaVeredito> & Pick<EntradaVeredito, "quem">): Resultado {
  return decidir({ hoje: HOJE, ...e });
}

describe("propriedades do veredito", () => {
  it("invariante: decidir nunca lança erro, com qualquer texto em pix ou boleto", () => {
    fc.assert(
      fc.property(quem, fc.string(), fc.string(), fc.option(tela, { nil: undefined }), (q, pix, boleto, t) => {
        expect(() => rodar({ quem: q, pix, tela: t })).not.toThrow();
        expect(() => rodar({ quem: q, boleto, tela: t })).not.toThrow();
      }),
    );
  });

  it("invariante: nenhuma resposta diz 'seguro' nem 'pode pagar'", () => {
    fc.assert(
      fc.property(quem, linhaValida, fc.option(tela, { nil: undefined }), cnpjSintetico, consulta, (q, l, t, cnpj, c) => {
        const rs = [
          rodar({ quem: q, boleto: l.linha, tela: t, consultas: t?.documento ? { [t.documento]: c } : undefined }),
          rodar({ quem: q, pix: montarPix({ chave: cnpj, nome: "PADARIA PAO QUENTE", cidade: "SAO PAULO" }), consultas: { [cnpj]: c } }),
        ];
        for (const r of rs) expect(semLeituras(r).toLowerCase()).not.toMatch(/seguro|pode pagar/);
      }),
    );
  });

  it("invariante: sem consulta respondida, nunca sai 'confere'", () => {
    fc.assert(
      fc.property(quem, cnpjSintetico, linhaValida, fc.constantFrom(undefined, "indisponivel" as const), (q, cnpj, l, consultaRuim) => {
        const consultas = consultaRuim ? { [cnpj]: consultaRuim } : undefined;
        const pix = rodar({ quem: q, pix: montarPix({ chave: cnpj, nome: "PADARIA PAO QUENTE", cidade: "SAO PAULO" }), consultas });
        const boleto = rodar({ quem: q, boleto: l.linha, tela: { nome: q.nome, documento: cnpj }, consultas });
        expect(pix.veredito).not.toBe("confere");
        expect(boleto.veredito).not.toBe("confere");
      }),
    );
  });

  it("invariante: boleto sem tela nunca sai 'confere'", () => {
    fc.assert(
      fc.property(quem, linhaValida, cnpjSintetico, consulta, (q, l, cnpj, c) => {
        expect(rodar({ quem: { ...q, cnpj }, boleto: l.linha, consultas: { [cnpj]: c } }).veredito).not.toBe("confere");
      }),
    );
  });

  it("invariante: o CPF da razão social de um MEI nunca aparece na resposta", () => {
    const mei: ConsultaCnpj = { razaoSocial: "JOAO FICTICIO 00011122233", nomeFantasia: "PAO QUENTE", situacao: "ATIVA", dataInicio: "2015-01-01" };
    fc.assert(
      fc.property(quem, cnpjSintetico, linhaValida, (q, cnpj, l) => {
        const rs = [
          rodar({ quem: q, pix: montarPix({ chave: cnpj, nome: "PAO QUENTE", cidade: "SAO PAULO" }), consultas: { [cnpj]: mei } }),
          rodar({ quem: q, boleto: l.linha, tela: { nome: "JOAO FICTICIO", documento: cnpj }, consultas: { [cnpj]: mei } }),
        ];
        for (const r of rs) expect(semLeituras(r)).not.toContain("00011122233");
      }),
    );
  });

  it("idempotência: a mesma entrada dá sempre o mesmo resultado", () => {
    fc.assert(
      fc.property(quem, linhaValida, fc.option(tela, { nil: undefined }), (q, l, t) => {
        const e = { quem: q, boleto: l.linha, tela: t };
        expect(rodar(e)).toEqual(rodar(e));
      }),
    );
  });
});

describe("propriedades de ida e volta", () => {
  it("montarLinha → lerBoleto devolve banco e valor, com dígitos íntegros", () => {
    fc.assert(
      fc.property(linhaValida, (l) => {
        const r = lerBoleto(l.linha, HOJE);
        expect(r.integro).toBe(true);
        expect(r.bancoCodigo).toBe(l.banco);
        expect(r.valorCentavos).toBe(l.valorCentavos);
      }),
    );
  });

  it("montarPix → lerPix devolve chave e valor, com verificação íntegra", () => {
    fc.assert(
      fc.property(cnpjSintetico, fc.option(fc.integer({ min: 1, max: 99_999_999 }), { nil: undefined }), (cnpj, valor) => {
        const r = lerPix(montarPix({ chave: cnpj, nome: "PADARIA PAO QUENTE", cidade: "SAO PAULO", valorCentavos: valor }));
        expect(r.integro).toBe(true);
        expect(r.chave).toBe(cnpj);
        expect(r.valorCentavos).toBe(valor);
      }),
    );
  });
});
