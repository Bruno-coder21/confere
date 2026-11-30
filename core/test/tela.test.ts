// Tela de confirmação do banco (PLAN.md §5.6) e furos da cadeia de CNPJ.
// Só dados inventados: CNPJs com raiz ZZ, nomes fictícios, CPF mascarado.
import { describe, expect, it } from "vitest";
import { montarLinha } from "../src/boleto";
import { calcularDvCnpj, formatarCnpj } from "../src/cnpj";
import { montarPix } from "../src/montar";
import { lerDocumentoTela, mascararRazaoSocial, razaoSocialDePessoa } from "../src/tela";
import { decidir, type ConsultaCnpj, type EntradaVeredito, type Resultado } from "../src/veredito";

const HOJE = "2026-11-25";
const cnpj = (base12: string): string => base12 + calcularDvCnpj(base12);

const CNPJ_COND = cnpj("ZZCOND010001");
const COND: ConsultaCnpj = { razaoSocial: "CONDOMINIO EDIFICIO SOL NASCENTE", situacao: "ATIVA", dataInicio: "2015-06-01" };
const CNPJ_GOLPE = cnpj("ZZGOLP990001");
const GOLPE: ConsultaCnpj = { razaoSocial: "XPTO SOLUCOES DIGITAIS LTDA", situacao: "ATIVA", dataInicio: "2026-11-02" };
const CNPJ_INTERMEDIADOR = cnpj("ZZPAGA770001");
const CNPJ_LOJA = cnpj("ZZLOJA550001");
const LOJA: ConsultaCnpj = { razaoSocial: "LOJA CASA AZUL LTDA", situacao: "ATIVA", dataInicio: "2018-01-10" };
// MEI fictício: razão social de pessoa com CPF inventado no fim.
const CNPJ_MEI = cnpj("ZZMEIX330001");
const MEI_GOLPE: ConsultaCnpj = { razaoSocial: "JOAO FICTICIO DA SILVA 00011122233", nomeFantasia: "CONDOMINIO EDIFICIO SOL NASCENTE", situacao: "ATIVA", dataInicio: "2020-01-01" };

// Vencimento 04/12/2026, R$ 585,00.
const linha = montarLinha({ banco: "341", fator: 1650, valorCentavos: 58500, campoLivre: "1090000012345678901234567" });
const COND_QUEM = { nome: "Condomínio Edifício Sol Nascente", tipo: "empresa" as const };

function rodar(e: Partial<EntradaVeredito>): Resultado {
  return decidir({ quem: COND_QUEM, hoje: HOJE, ...e });
}

describe("lerDocumentoTela", () => {
  it("CNPJ completo, com ou sem rótulo", () => {
    expect(lerDocumentoTela(`CNPJ: ${formatarCnpj(CNPJ_COND)}`)).toEqual({ tipo: "cnpj", normalizado: CNPJ_COND, valido: true });
    expect(lerDocumentoTela("12.ABC.345/01DE-35")).toEqual({ tipo: "cnpj", normalizado: "12ABC34501DE35", valido: true });
  });
  it("CNPJ com dígito errado (erro de leitura) continua CNPJ, mas inválido", () => {
    const errado = CNPJ_COND.slice(0, 13) + ((Number(CNPJ_COND[13]) + 1) % 10);
    expect(lerDocumentoTela(errado)).toMatchObject({ tipo: "cnpj", valido: false });
  });
  it("CPF mascarado, CNPJ mascarado e vazio", () => {
    expect(lerDocumentoTela("***.456.789-**")).toEqual({ tipo: "cpf" });
    expect(lerDocumentoTela("CPF ***.***.789-**")).toEqual({ tipo: "cpf" });
    expect(lerDocumentoTela("**.345.678/0001-**")).toEqual({ tipo: "cnpj_mascarado" });
    expect(lerDocumentoTela("  ")).toEqual({ tipo: "nenhum" });
  });
  it("MEI: reconhece e mascara o CPF do fim da razão social", () => {
    expect(razaoSocialDePessoa(MEI_GOLPE.razaoSocial)).toBe(true);
    expect(razaoSocialDePessoa(COND.razaoSocial)).toBe(false);
    expect(mascararRazaoSocial(MEI_GOLPE.razaoSocial)).toBe("JOAO FICTICIO DA SILVA ***.***.***-**");
  });
});

describe("Boleto com a tela do banco", () => {
  const telaCond = { nome: "CONDOMINIO EDIFICIO SOL NASCENTE", documento: formatarCnpj(CNPJ_COND), valorCentavos: 58500 };

  it("primeira passada: pede a consulta do CNPJ da tela", () => {
    const r = rodar({ boleto: linha, tela: telaCond });
    expect(r.veredito).toBe("nao_consegui_confirmar");
    expect(r.cnpjsParaConsultar).toEqual([CNPJ_COND]);
  });

  it("CNPJ da tela ativo, nome igual, empresa antiga → confere", () => {
    const r = rodar({ boleto: linha, tela: telaCond, consultas: { [CNPJ_COND]: COND } });
    expect(r.veredito).toBe("confere");
    expect(r.evidencias.map((e) => e.rotulo)).toContain("Tela do seu banco: quem recebe");
  });

  it("tela mostra CPF quando se paga empresa → não confere", () => {
    const r = rodar({ boleto: linha, tela: { nome: "JOAO FICTICIO", documento: "***.456.789-**" } });
    expect(r.veredito).toBe("nao_confere");
  });

  it("tela mostra outra empresa → não confere", () => {
    const r = rodar({ boleto: linha, tela: { nome: "XPTO SOLUCOES DIGITAIS", documento: CNPJ_GOLPE }, consultas: { [CNPJ_GOLPE]: GOLPE } });
    expect(r.veredito).toBe("nao_confere");
    expect(r.motivos.join(" ")).toContain("XPTO SOLUCOES DIGITAIS LTDA");
  });

  it("tela sem CNPJ completo, com nome claramente diferente → não confere", () => {
    const r = rodar({ boleto: linha, tela: { nome: "XPTO SOLUCOES DIGITAIS", documento: "**.345.678/0001-**" } });
    expect(r.veredito).toBe("nao_confere");
  });

  it("valor da tela diferente da linha → não confere; depois do vencimento, não compara", () => {
    expect(rodar({ boleto: linha, tela: { ...telaCond, valorCentavos: 68500 }, consultas: { [CNPJ_COND]: COND } }).veredito).toBe("nao_confere");
    const depois = rodar({ hoje: "2026-12-10", boleto: linha, tela: { ...telaCond, valorCentavos: 59670 }, consultas: { [CNPJ_COND]: COND } });
    expect(depois.veredito).toBe("confere");
  });

  it("CNPJ da tela com dígito errado → não consegui confirmar, pede para corrigir", () => {
    const errado = CNPJ_COND.slice(0, 13) + ((Number(CNPJ_COND[13]) + 1) % 10);
    const r = rodar({ boleto: linha, tela: { ...telaCond, documento: errado } });
    expect(r.veredito).toBe("nao_consegui_confirmar");
    expect(r.motivos.join(" ")).toContain("dígitos que não conferem");
  });

  it("tela só com nome igual, sem CNPJ completo → não consegui confirmar", () => {
    const r = rodar({ boleto: linha, tela: { nome: "CONDOMINIO EDIFICIO SOL NASCENTE", documento: "**.345.678/0001-**" } });
    expect(r.veredito).toBe("nao_consegui_confirmar");
  });

  it("intermediador: segue o beneficiário final", () => {
    const tela = { nome: "PAGAFACIL INSTITUICAO DE PAGAMENTO", documento: CNPJ_INTERMEDIADOR, nomeFinal: "LOJA CASA AZUL", documentoFinal: CNPJ_LOJA };
    const r = decidir({ quem: { nome: "Loja Casa Azul", tipo: "empresa" }, hoje: HOJE, boleto: linha, tela, consultas: { [CNPJ_LOJA]: LOJA } });
    expect(r.veredito).toBe("confere");
  });

  it("CNPJ da tela diferente do CNPJ informado → não confere", () => {
    const r = decidir({ quem: { ...COND_QUEM, cnpj: CNPJ_COND }, hoje: HOJE, boleto: linha, tela: { nome: "XPTO", documento: CNPJ_GOLPE } });
    expect(r.veredito).toBe("nao_confere");
  });

  it("sem tela, continua não consegui confirmar", () => {
    expect(rodar({ boleto: linha, tela: { nome: "  " } }).veredito).toBe("nao_consegui_confirmar");
  });
});

describe("Pix com a tela do banco", () => {
  const aleatoria = montarPix({ chave: "4b7b4eb3-d426-48f1-8ecf-998bda62c0a1", nome: "COND SOL NASCENTE", cidade: "SAO PAULO" });

  it("chave aleatória + tela com CNPJ do condomínio → confere", () => {
    const r = rodar({ pix: aleatoria, tela: { nome: "CONDOMINIO EDIFICIO SOL NASCENTE", documento: CNPJ_COND }, consultas: { [CNPJ_COND]: COND } });
    expect(r.veredito).toBe("confere");
  });

  it("chave e-mail, pessoa física com CPF na tela, nome igual na tela → confere (D1)", () => {
    const pix = montarPix({ chave: "renata@example.com", nome: "RENATA FICTICIA", cidade: "SAO PAULO" });
    const quem = { nome: "Renata Fictícia Lima", tipo: "pessoa" as const };
    expect(decidir({ quem, hoje: HOJE, pix, tela: { nome: "RENATA FICTICIA LIMA", documento: "***.456.789-**" } }).veredito).toBe("confere");
    expect(decidir({ quem, hoje: HOJE, pix, tela: { nome: "RENATA FICTICIA", documento: "***.456.789-**" } }).veredito).toBe("nao_consegui_confirmar");
    expect(decidir({ quem, hoje: HOJE, pix, tela: { nome: "MARCOS INVENTADO", documento: "***.456.789-**" } }).veredito).toBe("nao_confere");
  });

  it("Pix dinâmico sem conteúdo + tela com CNPJ → decide pela tela", () => {
    const dinamico = montarPix({ url: "pix.example.com/qr/v2/cobv/9d36b84fc70b478fb95c12729b90ca25", nome: "LOJA CASA AZUL", cidade: "SAO PAULO" });
    const r = decidir({
      quem: { nome: "Loja Casa Azul", tipo: "empresa" },
      hoje: HOJE,
      pix: dinamico,
      cobranca: "indisponivel",
      tela: { nome: "LOJA CASA AZUL LTDA", documento: CNPJ_LOJA },
      consultas: { [CNPJ_LOJA]: LOJA },
    });
    expect(r.veredito).toBe("confere");
  });

  it("chave CNPJ e tela com outro CNPJ → não confere", () => {
    const pix = montarPix({ chave: CNPJ_COND, nome: "COND SOL NASCENTE", cidade: "SAO PAULO" });
    const r = rodar({ pix, tela: { nome: "XPTO", documento: CNPJ_GOLPE }, consultas: { [CNPJ_COND]: COND, [CNPJ_GOLPE]: GOLPE } });
    expect(r.veredito).toBe("nao_confere");
  });

  it("Pix Automático com tela continua não consegui confirmar", () => {
    const composto = montarPix({ chave: CNPJ_COND, nome: "COND SOL NASCENTE", cidade: "SAO PAULO", urlRecorrencia: "pix.example.com/rec/abc" });
    const r = rodar({ pix: composto, tela: { nome: "CONDOMINIO EDIFICIO SOL NASCENTE", documento: CNPJ_COND }, consultas: { [CNPJ_COND]: COND } });
    expect(r.veredito).toBe("nao_consegui_confirmar");
  });
});

describe("furos fechados", () => {
  const pixCond = (chave: string): string => montarPix({ chave, nome: "COND SOL NASCENTE", cidade: "SAO PAULO" });

  it("F1: CNPJ copiado da cobrança falsa, empresa nova com o mesmo nome → não consegui confirmar", () => {
    const CNPJ_NOVO = cnpj("ZZNOVA440001");
    const nova: ConsultaCnpj = { razaoSocial: "CONDOMINIO EDIFICIO SOL NASCENTE", situacao: "ATIVA", dataInicio: "2026-11-01" };
    const r = decidir({ quem: { ...COND_QUEM, cnpj: CNPJ_NOVO }, hoje: HOJE, pix: pixCond(CNPJ_NOVO), consultas: { [CNPJ_NOVO]: nova } });
    expect(r.veredito).toBe("nao_consegui_confirmar");
  });

  it("F2: CNPJ copiado, nome só parecido → não consegui confirmar", () => {
    const CNPJ_PARECIDO = cnpj("ZZPARE660001");
    const parecida: ConsultaCnpj = { razaoSocial: "SOL NASCENTE ADMINISTRADORA LTDA", situacao: "ATIVA", dataInicio: "2015-01-01" };
    const r = decidir({ quem: { ...COND_QUEM, cnpj: CNPJ_PARECIDO }, hoje: HOJE, pix: pixCond(CNPJ_PARECIDO), consultas: { [CNPJ_PARECIDO]: parecida } });
    expect(r.veredito).toBe("nao_consegui_confirmar");
  });

  it("F3/F4: MEI com o nome fantasia da loja → não consegui confirmar, CPF mascarado na evidência", () => {
    const r = rodar({ pix: pixCond(CNPJ_MEI), consultas: { [CNPJ_MEI]: MEI_GOLPE } });
    expect(r.veredito).toBe("nao_consegui_confirmar");
    expect(r.motivos.join(" ")).toContain("nome de uma pessoa");
    expect(JSON.stringify(r.evidencias)).not.toContain("00011122233");
    expect(JSON.stringify(r.motivos)).not.toContain("00011122233");
  });

  it("MEI pago pela própria pessoa, nome igual → confere", () => {
    const meiRenata: ConsultaCnpj = { razaoSocial: "RENATA FICTICIA LIMA 00011122233", situacao: "ATIVA", dataInicio: "2020-01-01" };
    const r = decidir({ quem: { nome: "Renata Fictícia Lima", tipo: "pessoa" }, hoje: HOJE, pix: montarPix({ chave: CNPJ_MEI, nome: "RENATA FICTICIA LIMA", cidade: "SAO PAULO" }), consultas: { [CNPJ_MEI]: meiRenata } });
    expect(r.veredito).toBe("confere");
  });

  it("CNPJ informado igual, empresa antiga, nome igual → continua confere", () => {
    const r = decidir({ quem: { ...COND_QUEM, cnpj: CNPJ_COND }, hoje: HOJE, pix: pixCond(CNPJ_COND), consultas: { [CNPJ_COND]: COND } });
    expect(r.veredito).toBe("confere");
  });
});

describe("linguagem com a tela", () => {
  it("nunca usa 'seguro' nem 'pode pagar'", () => {
    const rs = [
      rodar({ boleto: linha, tela: { nome: "CONDOMINIO EDIFICIO SOL NASCENTE", documento: CNPJ_COND }, consultas: { [CNPJ_COND]: COND } }),
      rodar({ boleto: linha, tela: { nome: "JOAO", documento: "***.456.789-**" } }),
      rodar({ boleto: linha, tela: { nome: "CONDOMINIO", documento: "**.345.678/0001-**" } }),
    ];
    const texto = JSON.stringify(rs.map(({ leituraPix, leituraBoleto, ...r }) => r)).toLowerCase();
    expect(texto).not.toMatch(/seguro|pode pagar/);
  });
});
