// Regras de veredito do Confere. Determinísticas: a mesma entrada dá sempre o
// mesmo resultado. Aprovadas pelo Bruno em 25/11/2026 (PLAN.md §5.5):
// - o nome escrito no código do Pix (campo 59) nunca basta para "confere";
// - "confere" exige prova por documento e consulta pública respondida;
// - boleto só com a linha nunca dá "confere".

import { formatarLinha, lerBoleto, type LeituraBoleto } from "./boleto";
import { NOME_TIPO_CHAVE, type TipoChave } from "./chave";
import { formatarCnpj, normalizarCnpj, validarCnpj, type ResultadoCnpj } from "./cnpj";
import { lerCobranca, validarLocation, type Cobranca } from "./cobranca";
import { mascararCpf } from "./cpf";
import { classificarEntrada } from "./entrada";
import { formatarData, formatarReais, mascararTelefone } from "./formato";
import { compararNomes, type ComparacaoNome } from "./nome";
import { lerPix, type LeituraPix } from "./pix";
import { lerDocumentoTela, mascararRazaoSocial, razaoSocialDePessoa, razaoSocialSemCpf, type TelaBanco } from "./tela";
import { lerData } from "./vencimento";

/** Sem CNPJ informado, "confere" pelo nome exige empresa aberta há pelo menos estes dias. */
export const DIAS_MINIMOS_EMPRESA = 90;

export type Veredito = "confere" | "nao_confere" | "nao_consegui_confirmar";

export const TITULO_VEREDITO: Record<Veredito, string> = {
  confere: "Confere",
  nao_confere: "Não confere",
  nao_consegui_confirmar: "Não consegui confirmar",
};

export interface QuemPagar {
  /** Nome da empresa ou da pessoa, como a pessoa escreveu. */
  nome: string;
  tipo: "empresa" | "pessoa";
  /** CNPJ, se a pessoa souber. */
  cnpj?: string;
}

export interface Informado {
  valorCentavos?: number;
  /** AAAA-MM-DD */
  vencimento?: string;
  /** Código de 3 dígitos do banco que aparece impresso no boleto. */
  bancoCodigo?: string;
}

/** Resultado da consulta pública de CNPJ, já cortado aos campos que o Confere usa. */
export interface ConsultaCnpj {
  razaoSocial: string;
  nomeFantasia?: string;
  /** Ex.: "ATIVA", "BAIXADA", "INAPTA", "SUSPENSA", "NULA". */
  situacao: string;
  /** AAAA-MM-DD */
  dataInicio?: string;
}

export interface EntradaVeredito {
  quem: QuemPagar;
  informado?: Informado;
  /** AAAA-MM-DD. Usado para ler o vencimento do boleto. */
  hoje: string;
  /** Texto do Pix copia e cola. */
  pix?: string;
  /** Linha digitável do boleto. */
  boleto?: string;
  /**
   * Consultas de CNPJ já feitas, indexadas pelo CNPJ normalizado (14 caracteres).
   * CNPJ ausente aqui = consulta não feita.
   */
  consultas?: Record<string, ConsultaCnpj | "indisponivel">;
  /** JSON do Pix dinâmico, já buscado e com assinatura verificada; ou "indisponivel". */
  cobranca?: unknown;
  /**
   * O que a tela de confirmação do banco mostra, lido do print e conferido pela
   * pessoa (PLAN.md §5.6). É o banco que diz para quem vai o dinheiro.
   */
  tela?: TelaBanco;
}

export interface Evidencia {
  rotulo: string;
  valor: string;
}

export interface Resultado {
  veredito: Veredito;
  titulo: string;
  /** Por que deu este veredito. */
  motivos: string[];
  /** O que foi lido e comparado. */
  evidencias: Evidencia[];
  /** O que a pessoa deve fazer agora. */
  orientacao?: string;
  /** CNPJs que precisam de consulta pública para decidir. */
  cnpjsParaConsultar: string[];
  leituraPix?: LeituraPix;
  leituraBoleto?: LeituraBoleto;
}

function orientacaoPrint(nome: string): string {
  return `Na tela do seu banco, antes de confirmar, o nome tem de ser ${nome}. Envie o print dessa tela para eu conferir.`;
}

function mostrarChave(chave: string, tipo: TipoChave): string {
  if (tipo === "cpf") return `CPF ${mascararCpf(chave)}`;
  if (tipo === "cnpj") return `CNPJ ${formatarCnpj(chave)}`;
  if (tipo === "telefone") return `telefone ${mascararTelefone(chave)}`;
  return `${NOME_TIPO_CHAVE[tipo]} ${chave}`;
}

function descreverConsulta(c: ConsultaCnpj): string {
  const partes = [mascararRazaoSocial(c.razaoSocial)];
  if (c.nomeFantasia) partes.push(`nome fantasia ${c.nomeFantasia}`);
  partes.push(`situação ${c.situacao}`);
  if (c.dataInicio) partes.push(`aberta em ${formatarData(c.dataInicio)}`);
  return partes.join(", ");
}

/** Nomes do titular na consulta pública. Na empresa individual, a razão social sem o CPF do fim. */
function nomesDaConsulta(c: ConsultaCnpj): (string | undefined)[] {
  return [razaoSocialSemCpf(c.razaoSocial), c.nomeFantasia];
}

const ORIENTACAO_NAO_CONFERE = "Não pague. Confirme os dados com quem está cobrando, por um canal que você já conhece.";

function orientacaoTela(v: Veredito): string | undefined {
  if (v === "nao_confere") return ORIENTACAO_NAO_CONFERE;
  if (v === "nao_consegui_confirmar") return "Antes de pagar, confirme com quem está cobrando, por um canal que você já conhece.";
  return undefined;
}

function melhorComparacao(informado: string, nomes: (string | undefined)[]): ComparacaoNome {
  const ordem: ComparacaoNome[] = ["igual", "contem", "parcial", "diferente"];
  let melhor: ComparacaoNome = "diferente";
  for (const n of nomes) {
    if (!n) continue;
    const c = compararNomes(informado, n);
    if (ordem.indexOf(c) < ordem.indexOf(melhor)) melhor = c;
  }
  return melhor;
}

/** Nunca lança erro nem fica em silêncio: entrada vazia ou estranha vira resultado com motivo. */
export function decidir(entrada: EntradaVeredito): Resultado {
  if (entrada.pix !== undefined && classificarEntrada(entrada.pix).tipo !== "vazio") return decidirPix(entrada, entrada.pix);
  if (entrada.boleto !== undefined && classificarEntrada(entrada.boleto).tipo !== "vazio") return decidirBoleto(entrada, entrada.boleto);
  return resultado(
    "nao_consegui_confirmar",
    ["Nada para conferir: cole um Pix copia e cola ou digite a linha de um boleto."],
    [{ rotulo: "Quem você pretende pagar", valor: `${entrada.quem.nome} (${entrada.quem.tipo})` }],
  );
}

function resultado(
  veredito: Veredito,
  motivos: string[],
  evidencias: Evidencia[],
  extra: Partial<Resultado> = {},
): Resultado {
  return { veredito, titulo: TITULO_VEREDITO[veredito], motivos, evidencias, cnpjsParaConsultar: [], ...extra };
}

function decidirPix(entrada: EntradaVeredito, texto: string): Resultado {
  const { quem } = entrada;
  const leitura = lerPix(texto);
  const ev: Evidencia[] = [{ rotulo: "Quem você pretende pagar", valor: `${quem.nome} (${quem.tipo})` }];
  const cnpjInformado = quem.cnpj ? validarCnpj(quem.cnpj) : undefined;
  if (cnpjInformado) {
    ev.push({ rotulo: "CNPJ informado", valor: cnpjInformado.valido ? formatarCnpj(cnpjInformado.normalizado) : `${quem.cnpj} (inválido)` });
  }

  if (leitura.crcLido) {
    ev.push({
      rotulo: "Verificação do código",
      valor: leitura.integro ? `confere (${leitura.crcLido})` : `não confere (lido ${leitura.crcLido}, calculado ${leitura.crcCalculado})`,
    });
  }

  const graves = leitura.problemas.filter((p) => p.grave);
  if (!leitura.reconhecido || graves.length > 0) {
    return resultado(
      "nao_confere",
      graves.length > 0 ? graves.map((p) => p.texto) : ["Isto não é um Pix copia e cola válido."],
      ev,
      { orientacao: "Não pague com este código. Peça um novo a quem está cobrando, por um canal que você já conhece.", leituraPix: leitura },
    );
  }

  if (leitura.nome) ev.push({ rotulo: "Nome escrito no código", valor: leitura.nome });
  if (leitura.cidade) ev.push({ rotulo: "Cidade escrita no código", valor: leitura.cidade });

  // Motivos para "não consegui confirmar" que não impedem de procurar sinais de "não confere".
  const pendencias: string[] = [];
  if (cnpjInformado && !cnpjInformado.valido) {
    pendencias.push("O CNPJ que você informou tem dígitos errados. Confira a digitação.");
  }

  // Chave, valor e recebedor efetivos.
  let chave = leitura.chave;
  let tipoChave = leitura.tipoChave;
  let valor = leitura.valorCentavos;
  let cobranca: Cobranca | undefined;

  if (leitura.modelo === "composto") {
    if (leitura.urlRecorrencia) ev.push({ rotulo: "Endereço da recorrência", valor: leitura.urlRecorrencia });
    pendencias.push("Este código pede autorização de Pix Automático (débitos recorrentes). O Confere ainda não confere esse tipo.");
    if (leitura.url) valor = undefined; // parte dinâmica: o valor do código não vale
  } else if (leitura.modelo === "dinamico") {
    const url = leitura.url ?? "";
    ev.push({ rotulo: "Tipo de Pix", valor: "dinâmico (os dados ficam no endereço do recebedor)" });
    ev.push({ rotulo: "Endereço do conteúdo", valor: url });
    const loc = validarLocation(url);
    if (!loc.valida || loc.tipo === "rec") {
      return resultado(
        "nao_confere",
        [`O endereço do Pix dinâmico está fora do padrão do Banco Central: ${loc.motivo ?? "aponta para uma recorrência, não para uma cobrança."}`],
        ev,
        { orientacao: "Não pague com este código. Peça um novo a quem está cobrando.", leituraPix: leitura },
      );
    }
    const json = entrada.cobranca;
    cobranca = json !== undefined && json !== "indisponivel" ? lerCobranca(json, loc.tipo === "cobv" ? "cobv" : "cob") : undefined;
    // No dinâmico, chave e valor só valem quando vêm do conteúdo buscado.
    chave = cobranca?.chave;
    tipoChave = cobranca?.tipoChave;
    valor = cobranca?.valorCentavos;
    if (!cobranca) {
      pendencias.push(PENDENCIA_SEM_CONTEUDO);
    } else {
      if (cobranca.valorCentavos === undefined) pendencias.push("A cobrança não trouxe o valor.");
      if (cobranca.status && cobranca.status.toUpperCase() !== "ATIVA") {
        pendencias.push(`Esta cobrança está com situação ${cobranca.status}; o pagamento pode não ser aceito.`);
      }
      if (cobranca.status) ev.push({ rotulo: "Situação da cobrança", valor: cobranca.status });
      if (cobranca.recebedor?.nome) ev.push({ rotulo: "Recebedor na cobrança (assinado)", valor: cobranca.recebedor.nome });
      if (cobranca.recebedor?.cnpj) ev.push({ rotulo: "CNPJ do recebedor na cobrança", valor: formatarCnpj(cobranca.recebedor.cnpj) });
      if (cobranca.vencimento) ev.push({ rotulo: "Vencimento da cobrança", valor: formatarData(cobranca.vencimento) });
    }
  } else {
    ev.push({ rotulo: "Tipo de Pix", valor: "estático (os dados estão todos no código)" });
  }

  if (chave && tipoChave) ev.push({ rotulo: "Chave Pix", valor: mostrarChave(chave, tipoChave) });
  if (valor !== undefined) ev.push({ rotulo: "Valor", valor: formatarReais(valor) });
  else if (leitura.modelo === "estatico") ev.push({ rotulo: "Valor", valor: "não vem no código; você digita no banco" });

  // CNPJ que identifica o recebedor por documento: só a chave. É a chave que
  // decide para onde vai o dinheiro; o CNPJ do recebedor na cobrança é
  // informado pelo servidor da cobrança e não pode servir de prova. Ele só
  // entra como sinal contra (nome diferente, CPF quando se paga empresa).
  const cnpjRecebedor = tipoChave === "cnpj" && chave ? chave.toUpperCase() : undefined;
  const consultaBruta = cnpjRecebedor ? entrada.consultas?.[cnpjRecebedor] : undefined;
  const consulta = consultaBruta !== undefined && consultaBruta !== "indisponivel" ? consultaBruta : undefined;
  const cnpjsParaConsultar = cnpjRecebedor && consultaBruta === undefined ? [cnpjRecebedor] : [];
  if (consulta) ev.push({ rotulo: "Consulta pública do CNPJ", valor: descreverConsulta(consulta) });
  else if (consultaBruta === "indisponivel") ev.push({ rotulo: "Consulta pública do CNPJ", valor: "indisponível agora" });

  // Sinais de "não confere". Valem para todo Pix lido, inclusive dinâmico sem conteúdo e Pix Automático.
  const contra: string[] = [];
  const informadoValor = entrada.informado?.valorCentavos;
  if (informadoValor !== undefined && valor !== undefined && informadoValor !== valor) {
    contra.push(`O valor do código é ${formatarReais(valor)}, mas você informou ${formatarReais(informadoValor)}.`);
  }
  if (tipoChave === "cpf" && quem.tipo === "empresa") {
    contra.push("A chave Pix é um CPF (de uma pessoa), mas você disse que vai pagar uma empresa.");
  }
  if (cnpjInformado?.valido && cnpjRecebedor && cnpjRecebedor !== cnpjInformado.normalizado) {
    contra.push(`O dinheiro vai para o CNPJ ${formatarCnpj(cnpjRecebedor)}, e não para o CNPJ que você informou.`);
  }
  if (cobranca?.recebedor?.cpf && quem.tipo === "empresa") {
    contra.push("A cobrança é de uma pessoa (CPF), mas você disse que vai pagar uma empresa.");
  }
  // O nome do código só é sinal quando também não bate com o titular do CNPJ
  // (ex.: o código traz a razão social e a pessoa conhece o nome fantasia).
  const nomesDoTitular = [consulta ? razaoSocialSemCpf(consulta.razaoSocial) : undefined, consulta?.nomeFantasia, cobranca?.recebedor?.nome, cobranca?.recebedor?.nomeFantasia].filter(
    (n): n is string => Boolean(n),
  );
  const nomeDoCodigoBateComTitular = leitura.nome !== undefined && nomesDoTitular.some((n) => compararNomes(n, leitura.nome ?? "") !== "diferente");
  if (leitura.nome && !nomeDoCodigoBateComTitular && compararNomes(quem.nome, leitura.nome) === "diferente") {
    contra.push(`O nome escrito no código é ${leitura.nome}, diferente de ${quem.nome}.`);
  }
  const cobrancaDeOutro =
    cobranca?.recebedor?.nome !== undefined &&
    melhorComparacao(quem.nome, [cobranca.recebedor.nome, cobranca.recebedor.nomeFantasia]) === "diferente";
  if (cobrancaDeOutro) {
    contra.push(`A cobrança é de ${cobranca?.recebedor?.nome}, diferente de ${quem.nome}.`);
  }
  const cnpjBateComInformado = Boolean(cnpjInformado?.valido && cnpjRecebedor === cnpjInformado.normalizado);
  // Vale mesmo com o CNPJ igual ao informado: a pessoa pode ter copiado o CNPJ da própria cobrança falsa.
  if (consulta && !cobrancaDeOutro && melhorComparacao(quem.nome, nomesDaConsulta(consulta)) === "diferente") {
    contra.push(`O CNPJ que recebe pertence a ${mascararRazaoSocial(consulta.razaoSocial)}, diferente de ${quem.nome}.`);
  }
  if (contra.length > 0) {
    return resultado("nao_confere", contra, ev, {
      orientacao: ORIENTACAO_NAO_CONFERE,
      leituraPix: leitura,
      cnpjsParaConsultar,
    });
  }

  // Tela do banco: decide quando a chave não é CNPJ ou o conteúdo dinâmico não veio.
  // Com chave CNPJ, quem decide continua sendo a chave; a tela só pode trazer sinal contra.
  const tela = telaPreenchida(entrada.tela) ? entrada.tela : undefined;
  if (tela && leitura.modelo !== "composto") {
    const d = decidirTela({
      quem,
      hoje: entrada.hoje,
      tela,
      ev,
      consultas: entrada.consultas,
      cnpjInformado: cnpjInformado?.valido ? cnpjInformado : undefined,
      valorLido: valor,
      cnpjDoCodigo: cnpjRecebedor,
      valorInformado: entrada.informado?.valorCentavos,
      tipoChave,
      cnpjCobranca: cobranca?.recebedor?.cnpj,
      nomesDoTitular: consulta ? [razaoSocialSemCpf(consulta.razaoSocial), consulta.nomeFantasia].filter((n): n is string => Boolean(n)) : undefined,
    });
    const paraConsultar = [...new Set([...cnpjsParaConsultar, ...d.cnpjsParaConsultar])];
    if (d.veredito === "nao_confere") {
      return resultado("nao_confere", d.motivos, ev, { orientacao: ORIENTACAO_NAO_CONFERE, leituraPix: leitura, cnpjsParaConsultar: paraConsultar });
    }
    if (!cnpjRecebedor) {
      const outras = pendencias.filter((p) => p !== PENDENCIA_SEM_CONTEUDO);
      const [veredito, motivos] = outras.length > 0 ? (["nao_consegui_confirmar", outras] as const) : ([d.veredito, d.motivos] as const);
      return resultado(veredito, [...motivos], ev, { orientacao: orientacaoTela(veredito), leituraPix: leitura, cnpjsParaConsultar: paraConsultar });
    }
  }

  // Caminhos para "confere": só por documento, com consulta respondida.
  const naoConfirmado = (motivos: string[]): Resultado =>
    resultado("nao_consegui_confirmar", motivos, ev, { orientacao: orientacaoPrint(quem.nome), leituraPix: leitura, cnpjsParaConsultar });

  if (pendencias.length > 0) return naoConfirmado(pendencias);

  if (cnpjRecebedor) {
    const prova = provarPorCnpj(quem, entrada.hoje, consulta, cnpjBateComInformado);
    if (prova.veredito === "confere") return resultado("confere", [prova.motivo], ev, { leituraPix: leitura });
    return naoConfirmado([prova.motivo]);
  }

  const artigo: Record<TipoChave, string> = {
    cpf: "um CPF",
    cnpj: "um CNPJ",
    telefone: "um telefone",
    email: "um e-mail",
    aleatoria: "uma chave aleatória",
    desconhecida: "de tipo desconhecido",
  };
  const motivo =
    tipoChave === "cpf"
      ? "A chave é um CPF. Não há consulta pública que diga de quem é."
      : `A chave é ${artigo[tipoChave ?? "desconhecida"]}. Só o seu banco mostra de quem ela é.`;
  return naoConfirmado([motivo, "O nome escrito dentro do código pode ser qualquer um; o que vale é o nome que o banco mostra."]);
}

const PENDENCIA_SEM_CONTEUDO = "Não consegui buscar o conteúdo deste Pix dinâmico. Sem ele não sei para quem vai o dinheiro.";

function telaPreenchida(t: TelaBanco | undefined): t is TelaBanco {
  return Boolean(t && (t.nome?.trim() || t.documento?.trim() || t.nomeFinal?.trim() || t.documentoFinal?.trim()));
}

interface Prova {
  veredito: "confere" | "nao_consegui_confirmar";
  motivo: string;
}

/**
 * "Confere" por documento: CNPJ com consulta pública respondida, empresa ATIVA,
 * nome que bate e empresa aberta há pelo menos 90 dias. Vale para a chave CNPJ
 * do Pix e para o CNPJ que a tela do banco mostra. Os sinais de "não confere"
 * já foram vistos por quem chama.
 */
function provarPorCnpj(quem: QuemPagar, hoje: string, consulta: ConsultaCnpj | undefined, cnpjInformadoBate: boolean): Prova {
  const nao = (motivo: string): Prova => ({ veredito: "nao_consegui_confirmar", motivo });
  if (consulta === undefined) return nao("Não consegui consultar o CNPJ de quem recebe.");
  if (consulta.situacao.toUpperCase() !== "ATIVA") {
    return nao(`O CNPJ de quem recebe está com situação ${consulta.situacao} na Receita Federal.`);
  }
  const razao = mascararRazaoSocial(consulta.razaoSocial);
  // Decisão do Bruno (30/11/2026).
  // Empresa individual (MEI): o dono é a pessoa da razão social. Nome fantasia é
  // texto livre; golpista pode abrir um MEI com o nome fantasia da loja.
  if (razaoSocialDePessoa(consulta.razaoSocial) && compararNomes(quem.nome, razaoSocialSemCpf(consulta.razaoSocial)) !== "igual") {
    return nao(`O CNPJ de quem recebe está no nome de uma pessoa: ${razao}. O nome fantasia não prova quem é o dono. Confira se é mesmo quem você vai pagar.`);
  }
  // Nome do cadastro público não vem cortado: sem CNPJ informado, só nome igual prova.
  // Com o CNPJ informado igual, aceita também nome que começa igual.
  const comp = melhorComparacao(quem.nome, nomesDaConsulta(consulta));
  const nomeBasta = comp === "igual" || (cnpjInformadoBate && comp === "contem");
  if (!nomeBasta) {
    return nao(`O CNPJ de quem recebe é de ${razao}. O nome parece com o que você informou, mas não é igual. Confira se é a empresa certa.`);
  }
  // Decisão do Bruno (26/11/2026): nome igual só prova se a empresa existe há 90 dias.
  // Decisão do Bruno (30/11/2026): vale também com o CNPJ informado,
  // porque a pessoa pode ter copiado o CNPJ da própria cobrança falsa.
  if (!consulta.dataInicio) {
    return nao(`O nome bate com ${razao}, mas a consulta não trouxe a data de abertura da empresa.`);
  }
  const dias = Math.floor((lerData(hoje) - lerData(consulta.dataInicio)) / 86_400_000);
  if (dias < DIAS_MINIMOS_EMPRESA) {
    const copiado = cnpjInformadoBate ? " Se você copiou o CNPJ da própria cobrança, ele não prova nada." : "";
    return nao(
      `O nome bate, mas a empresa foi aberta em ${formatarData(consulta.dataInicio)}, há ${dias} dias. Empresa nova com o nome de uma loja conhecida pode ser golpe.${copiado}`,
    );
  }
  return {
    veredito: "confere",
    motivo: cnpjInformadoBate
      ? "O dinheiro vai para o CNPJ que você informou, e a consulta pública mostra a empresa ativa, aberta há mais de 90 dias."
      : `O dinheiro vai para o CNPJ de ${razao}, que bate com o nome que você informou.`,
  };
}

function mostrarDocumentoTela(texto: string | undefined): string | undefined {
  const d = lerDocumentoTela(texto);
  if (d.tipo === "cnpj") return d.valido ? `CNPJ ${formatarCnpj(d.normalizado)}` : `CNPJ ${texto?.trim()} (dígitos não conferem)`;
  if (d.tipo === "cpf") return "CPF (o Confere não mostra o número)";
  if (d.tipo === "cnpj_mascarado") return "CNPJ mascarado";
  return undefined;
}

interface DecisaoTela {
  veredito: Veredito;
  motivos: string[];
  cnpjsParaConsultar: string[];
}

/**
 * Decide pelo que a tela do banco mostra. O banco consulta o registro do boleto
 * ou o dono da chave Pix; o papel do boleto e o nome escrito no código, não.
 */
function decidirTela(o: {
  quem: QuemPagar;
  hoje: string;
  tela: TelaBanco;
  ev: Evidencia[];
  consultas?: EntradaVeredito["consultas"];
  /** Só se válido. */
  cnpjInformado?: ResultadoCnpj;
  /** Valor do código ou da linha, quando comparável com a tela. */
  valorLido?: number;
  /** Chave CNPJ do Pix, se houver. */
  cnpjDoCodigo?: string;
  /** Valor que a pessoa informou, quando comparável com a tela. */
  valorInformado?: number;
  /** Nomes do titular já conhecidos por documento (consulta da chave CNPJ do Pix). */
  nomesDoTitular?: string[];
  /** Tipo da chave Pix, se houver. */
  tipoChave?: TipoChave;
  /** CNPJ do recebedor informado pelo servidor da cobrança (só sinal contra). */
  cnpjCobranca?: string;
}): DecisaoTela {
  const { quem, tela, ev } = o;
  const descrever = (nome?: string, doc?: string): string => [nome?.trim(), mostrarDocumentoTela(doc)].filter(Boolean).join(", ");
  if (tela.nome || tela.documento) ev.push({ rotulo: "Tela do seu banco: quem recebe", valor: descrever(tela.nome, tela.documento) });
  const temFinal = Boolean(tela.nomeFinal?.trim() || tela.documentoFinal?.trim());
  if (temFinal) ev.push({ rotulo: "Tela do seu banco: beneficiário final", valor: descrever(tela.nomeFinal, tela.documentoFinal) });
  if (tela.instituicao) ev.push({ rotulo: "Tela do seu banco: instituição", valor: tela.instituicao });
  if (tela.valorCentavos !== undefined) ev.push({ rotulo: "Tela do seu banco: valor", valor: formatarReais(tela.valorCentavos) });
  if (tela.corrigidoPelaPessoa) ev.push({ rotulo: "Campos da tela", valor: "corrigidos por você depois da leitura automática" });

  // Boleto de intermediador: quem fica com o dinheiro é o beneficiário final.
  const nomeEfetivo = (temFinal ? tela.nomeFinal : tela.nome)?.trim() ?? "";
  const doc = lerDocumentoTela(temFinal ? tela.documentoFinal : tela.documento);
  const nomesTela = [tela.nome, tela.nomeFinal].map((n) => n?.trim()).filter((n): n is string => Boolean(n));
  const cnpjTela = doc.tipo === "cnpj" && doc.valido ? doc.normalizado : undefined;
  const consultaBruta = cnpjTela ? o.consultas?.[cnpjTela] : undefined;
  const consulta = consultaBruta !== undefined && consultaBruta !== "indisponivel" ? consultaBruta : undefined;
  const cnpjsParaConsultar = cnpjTela && consultaBruta === undefined ? [cnpjTela] : [];
  if (cnpjTela && cnpjTela !== o.cnpjDoCodigo) {
    if (consulta) ev.push({ rotulo: "Consulta pública do CNPJ da tela", valor: descreverConsulta(consulta) });
    else if (consultaBruta === "indisponivel") ev.push({ rotulo: "Consulta pública do CNPJ da tela", valor: "indisponível agora" });
  }

  const contra: string[] = [];
  if (tela.valorCentavos !== undefined && o.valorLido !== undefined && tela.valorCentavos !== o.valorLido) {
    contra.push(`O valor na tela do banco é ${formatarReais(tela.valorCentavos)}, mas o código traz ${formatarReais(o.valorLido)}.`);
  }
  if (tela.valorCentavos !== undefined && o.valorInformado !== undefined && tela.valorCentavos !== o.valorInformado) {
    contra.push(`O valor na tela do banco é ${formatarReais(tela.valorCentavos)}, mas você informou ${formatarReais(o.valorInformado)}.`);
  }
  if (doc.tipo === "cpf" && o.cnpjDoCodigo) {
    contra.push("A chave Pix do código é um CNPJ, mas o seu banco mostra que quem recebe é uma pessoa (CPF).");
  } else if (doc.tipo === "cpf" && quem.tipo === "empresa") {
    contra.push("O seu banco mostra que quem recebe é uma pessoa (CPF), mas você disse que vai pagar uma empresa.");
  }
  if (cnpjTela && o.cnpjDoCodigo && cnpjTela !== o.cnpjDoCodigo) {
    contra.push(`O CNPJ na tela do banco (${formatarCnpj(cnpjTela)}) é diferente do CNPJ da chave do código (${formatarCnpj(o.cnpjDoCodigo)}).`);
  }
  if (cnpjTela && o.tipoChave === "cpf") {
    contra.push("A chave Pix do código é um CPF, mas o seu banco mostra que quem recebe é uma empresa (CNPJ).");
  }
  if (cnpjTela && o.cnpjCobranca && cnpjTela !== normalizarCnpj(o.cnpjCobranca)) {
    contra.push(`O CNPJ na tela do banco (${formatarCnpj(cnpjTela)}) é diferente do CNPJ que a cobrança informa.`);
  }
  if (cnpjTela && o.cnpjInformado && cnpjTela !== o.cnpjInformado.normalizado) {
    contra.push(`O seu banco mostra o CNPJ ${formatarCnpj(cnpjTela)}, e não o CNPJ que você informou.`);
  }
  if (consulta && melhorComparacao(quem.nome, nomesDaConsulta(consulta)) === "diferente") {
    contra.push(`O CNPJ que recebe pertence a ${mascararRazaoSocial(consulta.razaoSocial)}, diferente de ${quem.nome}.`);
  }
  // Sem CNPJ completo e válido, sobra o nome: claramente diferente é sinal contra.
  // Com CNPJ, quem decide o nome é a consulta (o banco pode mostrar a razão social
  // enquanto a pessoa conhece o nome fantasia).
  // Nome da tela igual a um nome do titular já provado por documento (ex.: a razão
  // social, quando a pessoa conhece o nome fantasia) não é sinal contra.
  const nomeEhDoTitular = (n: string): boolean => (o.nomesDoTitular ?? []).some((t) => compararNomes(t, n) !== "diferente");
  if (!cnpjTela && nomesTela.length > 0 && nomesTela.every((n) => compararNomes(quem.nome, n) === "diferente" && !nomeEhDoTitular(n))) {
    contra.push(`O seu banco mostra que quem recebe é ${nomesTela.join(" / ")}, diferente de ${quem.nome}.`);
  }
  if (contra.length > 0) return { veredito: "nao_confere", motivos: contra, cnpjsParaConsultar };

  const nao = (motivo: string): DecisaoTela => ({ veredito: "nao_consegui_confirmar", motivos: [motivo], cnpjsParaConsultar });
  if (doc.tipo === "cnpj" && !doc.valido) {
    return nao("O CNPJ lido na tela tem dígitos que não conferem. Compare cada número com a tela do banco e corrija.");
  }
  if (cnpjTela) {
    if (consultaBruta === undefined) return nao("Falta consultar o CNPJ que a tela do banco mostra.");
    const bate = o.cnpjInformado?.normalizado === cnpjTela;
    const prova = provarPorCnpj(quem, o.hoje, consulta, bate);
    return { veredito: prova.veredito, motivos: [prova.motivo], cnpjsParaConsultar };
  }
  if (doc.tipo === "cpf") {
    // Pessoa física (empresa com CPF já deu "não confere"). Decisão do Bruno
    // (30/11/2026): o nome que o banco mostra vem do cadastro da conta;
    // nome igual ao informado, com CPF, confere. Não há consulta pública de CPF.
    if (nomeEfetivo && compararNomes(quem.nome, nomeEfetivo) === "igual") {
      return {
        veredito: "confere",
        motivos: [`O seu banco mostra que a conta é de ${nomeEfetivo}, com CPF, o mesmo nome que você informou.`],
        cnpjsParaConsultar,
      };
    }
    return nao(
      nomeEfetivo
        ? `O seu banco mostra ${nomeEfetivo}. O nome parece com o que você informou, mas não é igual. Confira se é a pessoa certa.`
        : "A tela não mostra o nome de quem recebe.",
    );
  }
  return nao("A tela do banco não mostra o CNPJ completo de quem recebe. Sem ele não dá para consultar a empresa na Receita Federal.");
}

function decidirBoleto(entrada: EntradaVeredito, linha: string): Resultado {
  const { quem } = entrada;
  const leitura = lerBoleto(linha, entrada.hoje);
  const ev: Evidencia[] = [{ rotulo: "Quem você pretende pagar", valor: `${quem.nome} (${quem.tipo})` }];
  if (leitura.linha.length === 47) ev.push({ rotulo: "Linha digitada", valor: formatarLinha(leitura.linha) });

  if (leitura.tipo !== "cobranca") {
    return resultado("nao_consegui_confirmar", leitura.problemas.map((p) => p.texto), ev, {
      orientacao: leitura.tipo === "arrecadacao" ? orientacaoPrint(quem.nome) : "Confira se digitou todos os números da linha do boleto.",
      leituraBoleto: leitura,
    });
  }

  ev.push({
    rotulo: "Dígitos verificadores",
    valor: leitura.integro ? "conferem" : "não conferem",
  });
  if (leitura.bancoCodigo) {
    ev.push({ rotulo: "Banco", valor: leitura.bancoNome ? `${leitura.bancoCodigo} — ${leitura.bancoNome}` : `${leitura.bancoCodigo} (fora da lista do Banco Central)` });
  }
  ev.push({ rotulo: "Vencimento", valor: leitura.vencimento ? formatarData(leitura.vencimento) : "não vem no código" });
  ev.push({ rotulo: "Valor", valor: leitura.valorCentavos !== undefined ? formatarReais(leitura.valorCentavos) : "não vem no código" });
  ev.push({ rotulo: "Nome de quem recebe", valor: "a linha do boleto não traz" });

  const graves = leitura.problemas.filter((p) => p.grave);
  if (graves.length > 0) {
    return resultado("nao_confere", [...graves.map((p) => p.texto), "A linha foi alterada ou digitada com erro."], ev, {
      orientacao: "Confira a digitação. Se os números estão certos, não pague: o boleto pode ter sido adulterado.",
      leituraBoleto: leitura,
    });
  }

  const inf = entrada.informado ?? {};
  const contra: string[] = [];
  if (inf.valorCentavos !== undefined && leitura.valorCentavos !== undefined && inf.valorCentavos !== leitura.valorCentavos) {
    contra.push(`O valor na linha é ${formatarReais(leitura.valorCentavos)}, mas você informou ${formatarReais(inf.valorCentavos)}.`);
  }
  if (inf.vencimento && leitura.vencimento && inf.vencimento !== leitura.vencimento) {
    contra.push(`O vencimento na linha é ${formatarData(leitura.vencimento)}, mas você informou ${formatarData(inf.vencimento)}.`);
  }
  if (inf.bancoCodigo && leitura.bancoCodigo && inf.bancoCodigo !== leitura.bancoCodigo) {
    contra.push(`A linha é do banco ${leitura.bancoCodigo}${leitura.bancoNome ? ` (${leitura.bancoNome})` : ""}, mas o boleto mostra o banco ${inf.bancoCodigo}.`);
  }
  if (contra.length > 0) {
    return resultado("nao_confere", contra, ev, {
      orientacao: "Não pague. Peça a segunda via direto no site ou no app de quem cobra.",
      leituraBoleto: leitura,
    });
  }

  const alertaBanco = leitura.problemas.some((p) => p.codigo === "banco-desconhecido")
    ? [`Atenção: o código de banco ${leitura.bancoCodigo} não está na lista do Banco Central.`]
    : [];

  if (telaPreenchida(entrada.tela)) {
    const cnpjInformado = quem.cnpj ? validarCnpj(quem.cnpj) : undefined;
    // Depois do vencimento o banco soma multa e juros: o valor da tela deixa de ser comparável.
    const vencido = leitura.vencimento !== undefined && leitura.vencimento < entrada.hoje;
    const d = decidirTela({
      quem,
      hoje: entrada.hoje,
      tela: entrada.tela,
      ev,
      consultas: entrada.consultas,
      cnpjInformado: cnpjInformado?.valido ? cnpjInformado : undefined,
      valorLido: vencido ? undefined : leitura.valorCentavos,
      valorInformado: vencido ? undefined : entrada.informado?.valorCentavos,
    });
    let { veredito, motivos } = d;
    if (veredito === "confere" && cnpjInformado && !cnpjInformado.valido) {
      veredito = "nao_consegui_confirmar";
      motivos = ["O CNPJ que você informou tem dígitos errados. Confira a digitação."];
    }
    // "Confere" só quando tudo bate: qualquer problema na leitura da linha rebaixa.
    if (veredito === "confere" && leitura.problemas.length > 0) {
      veredito = "nao_consegui_confirmar";
      motivos = [...motivos, "Mas a linha do boleto tem um ponto que não consegui verificar; por isso não dá para dizer que confere."];
    }
    return resultado(veredito, [...motivos, ...alertaBanco], ev, {
      orientacao: orientacaoTela(veredito),
      leituraBoleto: leitura,
      cnpjsParaConsultar: d.cnpjsParaConsultar,
    });
  }

  const motivos = ["A linha do boleto não traz o nome de quem recebe. Sem o nome, não dá para confirmar.", ...alertaBanco];
  return resultado("nao_consegui_confirmar", motivos, ev, { orientacao: orientacaoPrint(quem.nome), leituraBoleto: leitura });
}
