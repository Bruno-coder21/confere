// Exemplos para o botão "Testar com um exemplo". Todos inventados pelo time.
// Os casos vêm do conjunto sintético (casos/casos.json, só os marcados demo: true).
// Os exemplos com a tela do banco continuam alguns desses casos, como se a pessoa
// tivesse enviado o print; a consulta de CNPJ é simulada dentro do exemplo.

import { calcularDvCnpj, formatarCnpj, type EntradaVeredito, type Veredito } from "@confere/core";
import casosJson from "../../casos/casos.json";
import type { Caso } from "../../casos/definicoes";

export interface Exemplo {
  id: string;
  grupo: "Pix" | "Boleto" | "Com a tela do banco";
  titulo: string;
  esperado: Veredito;
  entrada: EntradaVeredito;
}

const casos = casosJson as unknown as Caso[];
const porId = new Map(casos.map((c) => [c.id, c]));

function doCaso(id: string): EntradaVeredito {
  const c = porId.get(id);
  if (!c) throw new Error(`Caso ${id} não existe`);
  return structuredClone(c.entrada) as EntradaVeredito;
}

const DESTAQUES = [
  "pix_legitimo-01",
  "pix_recebedor_trocado-04",
  "pix_recebedor_trocado-03",
  "pix_adulterado-01",
  "nao_consegui_confirmar-01",
  "boleto_legitimo-01",
  "boleto_divergente-01",
  "boleto_divergente-03",
];

/** Casos do conjunto sintético que podem aparecer na demo, com os destaques primeiro. */
export const EXEMPLOS_CASOS: Exemplo[] = casos
  .filter((c) => c.demo)
  .sort((a, b) => {
    const ia = DESTAQUES.indexOf(a.id);
    const ib = DESTAQUES.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  })
  .map((c) => ({
    id: c.id,
    grupo: c.entrada.boleto ? "Boleto" : "Pix",
    titulo: c.descricao,
    esperado: c.esperado.veredito,
    entrada: structuredClone(c.entrada) as EntradaVeredito,
  }));

export const QUANTIDADE_DESTAQUES = DESTAQUES.length;

// CNPJs inventados (raiz ZZ), os mesmos do conjunto sintético.
const CNPJ_CONDOMINIO = "ZZJDFL11000122";
const CNPJ_PADARIA = "ZZPAOQ01000188";
const CNPJ_ACME = "12ABC34501DE35"; // exemplo oficial da Receita Federal
const BASE_INTERMEDIADOR = "ZZPAGA770001";
const CNPJ_INTERMEDIADOR = BASE_INTERMEDIADOR + calcularDvCnpj(BASE_INTERMEDIADOR);

export const EXEMPLOS_TELA: Exemplo[] = [
  {
    id: "tela-boleto-confere",
    grupo: "Com a tela do banco",
    titulo: "O boleto do condomínio, agora com o print: o banco mostra o CNPJ do condomínio.",
    esperado: "confere",
    entrada: {
      ...doCaso("boleto_legitimo-01"),
      tela: { nome: "CONDOMINIO RESIDENCIAL JARDIM DAS FLORES", documento: formatarCnpj(CNPJ_CONDOMINIO), valorCentavos: 68500 },
      consultas: {
        [CNPJ_CONDOMINIO]: { razaoSocial: "CONDOMINIO RESIDENCIAL JARDIM DAS FLORES", situacao: "ATIVA", dataInicio: "2019-03-12" },
      },
    },
  },
  {
    id: "tela-boleto-cpf",
    grupo: "Com a tela do banco",
    titulo: "Boleto falso do condomínio: a linha parece normal, mas o banco mostra que quem recebe é uma pessoa.",
    esperado: "nao_confere",
    entrada: {
      ...doCaso("boleto_legitimo-01"),
      tela: { nome: "JOAO FICTICIO DA SILVA", documento: "***.456.789-**", valorCentavos: 68500 },
    },
  },
  {
    id: "tela-pix-aleatoria",
    grupo: "Com a tela do banco",
    titulo: "Pix com chave aleatória da padaria, agora com o print: o banco mostra o CNPJ da padaria.",
    esperado: "confere",
    entrada: {
      ...doCaso("nao_consegui_confirmar-01"),
      tela: { nome: "PADARIA PAO QUENTE LTDA", documento: formatarCnpj(CNPJ_PADARIA), instituicao: "BANCO FICTICIO S.A." },
      consultas: {
        [CNPJ_PADARIA]: { razaoSocial: "PADARIA PAO QUENTE LTDA", nomeFantasia: "PAO QUENTE", situacao: "ATIVA", dataInicio: "2019-03-12" },
      },
    },
  },
  {
    id: "tela-boleto-intermediador",
    grupo: "Com a tela do banco",
    titulo: "Compra on-line com boleto de intermediador: vale o beneficiário final que o banco mostra.",
    esperado: "confere",
    entrada: {
      ...doCaso("boleto_legitimo-04"),
      tela: {
        nome: "PAGAFACIL INSTITUICAO DE PAGAMENTO",
        documento: formatarCnpj(CNPJ_INTERMEDIADOR),
        nomeFinal: "ACME COMERCIO LTDA",
        documentoFinal: formatarCnpj(CNPJ_ACME),
        valorCentavos: 34990,
      },
      consultas: {
        [CNPJ_ACME]: { razaoSocial: "ACME COMERCIO LTDA", nomeFantasia: "ACME", situacao: "ATIVA", dataInicio: "2026-08-03" },
      },
    },
  },
];
