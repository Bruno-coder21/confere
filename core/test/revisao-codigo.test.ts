// Achados do code review de 30/11/2026 (sessão de revisão independente).
// Cada teste reproduz um cenário que dava resultado errado antes da correção.
import { describe, expect, it } from "vitest";
import { montarLinha } from "../src/boleto";
import { calcularDvCnpj, formatarCnpj } from "../src/cnpj";
import { montarPix } from "../src/montar";
import { sortearCpf } from "../src/cpf";
import { lerDocumentoTela } from "../src/tela";
import { decidir, type ConsultaCnpj } from "../src/veredito";

const HOJE = "2026-11-25";
const cnpj = (base12: string): string => base12 + calcularDvCnpj(base12);
const CNPJ_COND = cnpj("ZZCOND010001");
const COND: ConsultaCnpj = { razaoSocial: "CONDOMINIO EDIFICIO SOL NASCENTE", situacao: "ATIVA", dataInicio: "2015-06-01" };
const quemCond = { nome: "Condomínio Edifício Sol Nascente", tipo: "empresa" as const };

describe("achado 2: rótulo CPF/CNPJ na tela", () => {
  it("'CPF/CNPJ: <CNPJ>' é lido como CNPJ", () => {
    expect(lerDocumentoTela(`CPF/CNPJ: ${formatarCnpj(CNPJ_COND)}`)).toEqual({ tipo: "cnpj", normalizado: CNPJ_COND, valido: true });
    expect(lerDocumentoTela("CNPJ/CPF: 12.ABC.345/01DE-35")).toMatchObject({ tipo: "cnpj", valido: true });
  });
  it("'CPF/CNPJ: ***.456.789-**' é lido como CPF", () => {
    expect(lerDocumentoTela("CPF/CNPJ: ***.456.789-**")).toEqual({ tipo: "cpf" });
  });
});

describe("achado 3: boleto com problema na linha nunca confere", () => {
  it("banco fora da lista do BC + tela que bate → não consegui confirmar", () => {
    const linha = montarLinha({ banco: "999", fator: 1650, valorCentavos: 58500, campoLivre: "1090000012345678901234567" });
    const r = decidir({ quem: quemCond, hoje: HOJE, boleto: linha, tela: { nome: COND.razaoSocial, documento: CNPJ_COND }, consultas: { [CNPJ_COND]: COND } });
    expect(r.veredito).toBe("nao_consegui_confirmar");
  });
});

describe("achado 4: valor da tela contra o valor que a pessoa informou", () => {
  it("Pix sem valor no código, pessoa espera R$ 50, tela mostra R$ 5.000 → não confere", () => {
    const pix = montarPix({ chave: "4b7b4eb3-d426-48f1-8ecf-998bda62c0a1", nome: "COND SOL NASCENTE", cidade: "SAO PAULO" });
    const r = decidir({
      quem: quemCond,
      hoje: HOJE,
      pix,
      informado: { valorCentavos: 5000 },
      tela: { nome: COND.razaoSocial, documento: CNPJ_COND, valorCentavos: 500000 },
      consultas: { [CNPJ_COND]: COND },
    });
    expect(r.veredito).toBe("nao_confere");
  });
});

describe("achado 5: chave CNPJ e tela com CPF", () => {
  it("Pix com chave CNPJ e banco mostrando CPF → não confere, mesmo pagando pessoa", () => {
    const pix = montarPix({ chave: CNPJ_COND, nome: "RENATA FICTICIA", cidade: "SAO PAULO" });
    const r = decidir({
      quem: { nome: "Renata Fictícia", tipo: "pessoa" },
      hoje: HOJE,
      pix,
      tela: { nome: "RENATA FICTICIA", documento: "***.456.789-**" },
      consultas: { [CNPJ_COND]: "indisponivel" },
    });
    expect(r.veredito).toBe("nao_confere");
  });
});

describe("achado 6: tela com razão social e pessoa conhece o nome fantasia", () => {
  it("chave CNPJ, tela sem CNPJ completo mostrando a razão social → não dá 'não confere'", () => {
    const CNPJ_FARM = cnpj("ZZFARM090001");
    const farm: ConsultaCnpj = { razaoSocial: "FV DROGARIA E PERFUMARIA LTDA", nomeFantasia: "FARMACIA VIDA BOA", situacao: "ATIVA", dataInicio: "2019-03-12" };
    const pix = montarPix({ chave: CNPJ_FARM, nome: "FV DROGARIA E PERFUMARIA", cidade: "SAO PAULO" });
    const r = decidir({
      quem: { nome: "Farmácia Vida Boa", tipo: "empresa" },
      hoje: HOJE,
      pix,
      tela: { nome: "FV DROGARIA E PERFUMARIA LTDA", documento: "**.345.678/0001-**" },
      consultas: { [CNPJ_FARM]: farm },
    });
    expect(r.veredito).not.toBe("nao_confere");
  });
});

describe("achado 5, casos extras", () => {
  it("chave Pix CPF com CNPJ na tela → não confere", () => {
    const pix = montarPix({ chave: sortearCpf(), nome: "RENATA FICTICIA", cidade: "SAO PAULO" });
    const r = decidir({
      quem: { nome: "Renata Fictícia", tipo: "pessoa" },
      hoje: HOJE,
      pix,
      tela: { nome: "RENATA FICTICIA", documento: CNPJ_COND },
      consultas: { [CNPJ_COND]: { razaoSocial: "RENATA FICTICIA 00011122233", situacao: "ATIVA", dataInicio: "2015-01-01" } },
    });
    expect(r.veredito).toBe("nao_confere");
  });

  it("Pix dinâmico: CNPJ da tela diferente do CNPJ da cobrança → não confere", () => {
    const CNPJ_OUTRO = cnpj("ZZOUTR040001");
    const url = "pix.example.com/qr/v2/cobv/9d36b84fc70b478fb95c12729b90ca25";
    const pix = montarPix({ url, nome: "CONDOMINIO SOL NASCENTE", cidade: "SAO PAULO" });
    const cobranca = {
      calendario: { criacao: "2026-11-20T10:00:00Z", dataDeVencimento: "2026-12-10" },
      txid: "9d36b84fc70b478fb95c12729b90ca25",
      status: "ATIVA",
      valor: { original: "685.00" },
      chave: "4b7b4eb3-d426-48f1-8ecf-998bda62c0a1",
      recebedor: { cnpj: CNPJ_OUTRO, nome: "CONDOMINIO EDIFICIO SOL NASCENTE" },
    };
    const r = decidir({ quem: quemCond, hoje: HOJE, pix, cobranca, tela: { nome: COND.razaoSocial, documento: CNPJ_COND }, consultas: { [CNPJ_COND]: COND } });
    expect(r.veredito).toBe("nao_confere");
  });
});
