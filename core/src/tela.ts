// Campos da tela de confirmação do banco (PLAN.md §5.6).
// Quem preenche é a pessoa, digitando ou corrigindo o que o modelo de visão leu
// no print. Aqui só se lê o formato do documento; quem decide é veredito.ts.

import { validarCnpj } from "./cnpj";

/** O que a tela do banco mostra antes de confirmar o pagamento. */
export interface TelaBanco {
  /** Recebedor (Pix) ou beneficiário (boleto), como o banco mostra. */
  nome?: string;
  /** CPF ou CNPJ como aparece na tela, completo ou mascarado. */
  documento?: string;
  /** Beneficiário final, quando o boleto é emitido por um intermediador. */
  nomeFinal?: string;
  documentoFinal?: string;
  /** Banco ou instituição de quem recebe. */
  instituicao?: string;
  valorCentavos?: number;
  /** A pessoa mudou algum campo que o modelo de visão leu. */
  corrigidoPelaPessoa?: boolean;
}

export type DocumentoTela =
  | { tipo: "cnpj"; normalizado: string; valido: boolean }
  /** CPF completo ou mascarado: o Confere nunca guarda nem mostra o número. */
  | { tipo: "cpf" }
  | { tipo: "cnpj_mascarado" }
  | { tipo: "nenhum" };

// Só símbolos: a letra X pode fazer parte de um CNPJ alfanumérico.
const MASCARA = /[*•●]/;

/** Lê o documento da tela: "CNPJ 12.ABC.345/01DE-35", "***.456.789-**", "CPF: ...". */
export function lerDocumentoTela(texto: string | undefined): DocumentoTela {
  const bruto = (texto ?? "").trim();
  if (bruto === "") return { tipo: "nenhum" };
  // Rótulo: "CPF", "CNPJ" ou o duplo "CPF/CNPJ" (muitos bancos usam). Com o
  // duplo, quem decide é a forma do número, não o rótulo.
  const comRotulo = /^(CNPJ|CPF)(\s*\/\s*(?:CNPJ|CPF))?\s*:?\s*/i.exec(bruto);
  const rotulo = comRotulo && !comRotulo[2] ? comRotulo[1]?.toUpperCase() : undefined;
  const resto = comRotulo ? bruto.slice(comRotulo[0].length) : bruto;
  const compacto = resto.replace(/[\s./-]/g, "");

  if (MASCARA.test(compacto) && /^[0-9A-Z*•●]+$/i.test(compacto)) {
    if (rotulo === "CPF" || compacto.length === 11) return { tipo: "cpf" };
    if (rotulo === "CNPJ" || compacto.length === 14 || resto.includes("/")) return { tipo: "cnpj_mascarado" };
    return { tipo: "nenhum" };
  }
  if (rotulo === "CPF" || /^[0-9]{11}$/.test(compacto)) return { tipo: "cpf" };
  const cnpj = validarCnpj(resto);
  if (cnpj.normalizado !== "") return { tipo: "cnpj", normalizado: cnpj.normalizado, valido: cnpj.valido };
  return { tipo: "nenhum" };
}

/** CPF no fim da razão social: padrão da empresa individual (MEI), "FULANO DE TAL 12345678900". */
const CPF_NO_FIM = /\s*\d{3}\.?\d{3}\.?\d{3}-?\d{2}\s*$/;

/** A razão social é o nome de uma pessoa (empresa individual, como o MEI). */
export function razaoSocialDePessoa(razaoSocial: string): boolean {
  return CPF_NO_FIM.test(razaoSocial);
}

/** Razão social sem o CPF do fim, para comparar nomes. */
export function razaoSocialSemCpf(razaoSocial: string): string {
  return razaoSocial.replace(CPF_NO_FIM, "").trim();
}

/** Razão social para mostrar: o CPF do fim vira ***.***.***-** (é de um terceiro). */
export function mascararRazaoSocial(razaoSocial: string): string {
  return razaoSocialDePessoa(razaoSocial) ? `${razaoSocialSemCpf(razaoSocial)} ***.***.***-**` : razaoSocial;
}
