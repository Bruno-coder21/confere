import {
  decidir,
  lerPix,
  type EntradaVeredito,
  type Resultado,
  type TelaBanco,
  type Veredito,
} from "@confere/core";
import { useMemo, useState } from "react";
import { EXEMPLOS_CASOS, EXEMPLOS_TELA, QUANTIDADE_DESTAQUES, type Exemplo } from "./exemplos";
import { Placar } from "./Placar";

const REPOSITORIO = "https://github.com/Bruno-coder21/confere";
const AVISO_CNPJ = "A consulta pública de CNPJ não está ligada nesta demonstração. Nos exemplos, ela é simulada.";
const AVISO_DINAMICO = "Nesta demonstração o conteúdo de Pix dinâmico não é buscado.";

type Aba = "pix" | "boleto";

interface Formulario {
  nome: string;
  tipo: "empresa" | "pessoa";
  cnpj: string;
  aba: Aba;
  pix: string;
  boleto: string;
  valor: string;
  vencimento: string;
  banco: string;
  telaNome: string;
  telaDocumento: string;
  telaNomeFinal: string;
  telaDocumentoFinal: string;
  telaValor: string;
}

const VAZIO: Formulario = {
  nome: "",
  tipo: "empresa",
  cnpj: "",
  aba: "pix",
  pix: "",
  boleto: "",
  valor: "",
  vencimento: "",
  banco: "",
  telaNome: "",
  telaDocumento: "",
  telaNomeFinal: "",
  telaDocumentoFinal: "",
  telaValor: "",
};

/** Dados que vêm só do exemplo sintético: consulta simulada, conteúdo dinâmico e data de referência. */
interface Simulado {
  exemplo: Exemplo;
  consultas: EntradaVeredito["consultas"];
  cobranca: unknown;
  hoje: string;
}

function hojeEmSaoPaulo(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

function centavosParaTexto(c: number | undefined): string {
  return c === undefined ? "" : (c / 100).toFixed(2).replace(".", ",");
}

/** "1.234,56", "1234,56" ou "1234.56" → centavos. Vazio ou inválido → undefined. */
function textoParaCentavos(t: string): number | undefined {
  const limpo = t.replace(/[R$\s]/g, "");
  if (limpo === "") return undefined;
  // "1.500" (sem vírgula) é mil e quinhentos, não um e cinquenta.
  const soMilhar = /^\d{1,3}(\.\d{3})+$/.test(limpo);
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : soMilhar ? limpo.replace(/\./g, "") : limpo;
  const n = Number(normal);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
}

function formularioDoExemplo(e: Exemplo): Formulario {
  const { entrada } = e;
  const t = entrada.tela;
  return {
    nome: entrada.quem.nome,
    tipo: entrada.quem.tipo,
    cnpj: entrada.quem.cnpj ?? "",
    aba: entrada.boleto ? "boleto" : "pix",
    pix: entrada.pix ?? "",
    boleto: entrada.boleto ?? "",
    valor: centavosParaTexto(entrada.informado?.valorCentavos),
    vencimento: entrada.informado?.vencimento ?? "",
    banco: entrada.informado?.bancoCodigo ?? "",
    telaNome: t?.nome ?? "",
    telaDocumento: t?.documento ?? "",
    telaNomeFinal: t?.nomeFinal ?? "",
    telaDocumentoFinal: t?.documentoFinal ?? "",
    telaValor: centavosParaTexto(t?.valorCentavos),
  };
}

function montarEntrada(f: Formulario, simulado: Simulado | undefined): EntradaVeredito {
  const tela: TelaBanco = {
    nome: f.telaNome.trim() || undefined,
    documento: f.telaDocumento.trim() || undefined,
    nomeFinal: f.telaNomeFinal.trim() || undefined,
    documentoFinal: f.telaDocumentoFinal.trim() || undefined,
    valorCentavos: textoParaCentavos(f.telaValor),
    instituicao: simulado?.exemplo.entrada.tela?.instituicao,
  };
  return {
    quem: { nome: f.nome.trim(), tipo: f.tipo, cnpj: f.cnpj.trim() || undefined },
    informado: {
      valorCentavos: textoParaCentavos(f.valor),
      vencimento: f.vencimento || undefined,
      bancoCodigo: f.banco.trim() || undefined,
    },
    hoje: simulado?.hoje ?? hojeEmSaoPaulo(),
    pix: f.aba === "pix" ? f.pix : undefined,
    boleto: f.aba === "boleto" ? f.boleto : undefined,
    tela,
    consultas: simulado?.consultas,
    cobranca: simulado?.cobranca,
  };
}

/**
 * Roda o núcleo. Sem servidor, o que precisaria de rede vira "indisponível":
 * CNPJ fora dos exemplos e conteúdo de Pix dinâmico. O veredito sai só do núcleo.
 */
function conferir(entrada: EntradaVeredito): { resultado: Resultado; avisos: string[] } {
  const avisos: string[] = [];
  let e: EntradaVeredito = { ...entrada, consultas: { ...(entrada.consultas ?? {}) } };
  if (e.cobranca === undefined && e.pix && lerPix(e.pix).url) {
    e = { ...e, cobranca: "indisponivel" };
    avisos.push(AVISO_DINAMICO);
  }
  let resultado = decidir(e);
  for (let i = 0; i < 3 && resultado.cnpjsParaConsultar.length > 0; i++) {
    const consultas = { ...(e.consultas ?? {}) };
    for (const c of resultado.cnpjsParaConsultar) if (consultas[c] === undefined) consultas[c] = "indisponivel";
    e = { ...e, consultas };
    if (!avisos.includes(AVISO_CNPJ)) avisos.push(AVISO_CNPJ);
    resultado = decidir(e);
  }
  return { resultado, avisos };
}

const CLASSE: Record<Veredito, string> = {
  confere: "v-confere",
  nao_confere: "v-nao-confere",
  nao_consegui_confirmar: "v-nao-consegui",
};

const ROTULO: Record<Veredito, string> = {
  confere: "Confere",
  nao_confere: "Não confere",
  nao_consegui_confirmar: "Não consegui confirmar",
};

export function App() {
  const [f, setF] = useState<Formulario>(VAZIO);
  const [simulado, setSimulado] = useState<Simulado | undefined>();
  const [saida, setSaida] = useState<{ resultado: Resultado; avisos: string[] } | undefined>();
  const [todos, setTodos] = useState(false);
  const [telaAberta, setTelaAberta] = useState(false);
  const [extrasAbertos, setExtrasAbertos] = useState(false);

  const mudar = (campo: keyof Formulario) => (ev: { target: { value: string } }) => {
    setF((atual) => ({ ...atual, [campo]: ev.target.value }));
    setSaida(undefined);
    // Mexeu no formulário: deixa de ser o exemplo. A consulta simulada, o conteúdo
    // de cobrança e a data do exemplo não podem valer para outro código.
    setSimulado(undefined);
  };

  function carregar(e: Exemplo) {
    const novo = formularioDoExemplo(e);
    const sim: Simulado = { exemplo: e, consultas: e.entrada.consultas, cobranca: e.entrada.cobranca, hoje: e.entrada.hoje };
    setF(novo);
    setSimulado(sim);
    setTelaAberta(Boolean(e.entrada.tela));
    setExtrasAbertos(Boolean(e.entrada.informado || e.entrada.quem.cnpj));
    setSaida(conferir(montarEntrada(novo, sim)));
    requestAnimationFrame(() => document.getElementById("resultado")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function limpar() {
    setF(VAZIO);
    setSimulado(undefined);
    setSaida(undefined);
    setTelaAberta(false);
    setExtrasAbertos(false);
  }

  const podeConferir = f.nome.trim() !== "" && (f.aba === "pix" ? f.pix.trim() !== "" : f.boleto.trim() !== "");
  const exemplosVisiveis = useMemo(() => (todos ? EXEMPLOS_CASOS : EXEMPLOS_CASOS.slice(0, QUANTIDADE_DESTAQUES)), [todos]);

  return (
    <div className="pagina">
      <header className="topo">
        <h1>Confere</h1>
        <p className="lema">Para quem vai este dinheiro, e é quem deveria ser?</p>
        <p className="sub">Antes de pagar um Pix ou um boleto, confira. A resposta é uma de três: <b>confere</b>, <b>não confere</b> ou <b>não consegui confirmar</b>, sempre com a evidência.</p>
      </header>

      <main>
        <section className="cartao" aria-labelledby="t-form">
          <h2 id="t-form">1. Quem você pretende pagar?</h2>
          <label>
            Nome da empresa ou da pessoa
            <input value={f.nome} onChange={mudar("nome")} placeholder="Ex.: Condomínio Jardim das Flores" autoComplete="off" />
          </label>
          <div className="linha-escolha" role="radiogroup" aria-label="É uma empresa ou uma pessoa?">
            {(["empresa", "pessoa"] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={f.tipo === t} className={f.tipo === t ? "escolha ativa" : "escolha"} onClick={() => mudar("tipo")({ target: { value: t } })}>
                {t === "empresa" ? "Empresa" : "Pessoa"}
              </button>
            ))}
          </div>

          <h2>2. O que você recebeu para pagar?</h2>
          <div className="abas" role="tablist">
            {(["pix", "boleto"] as const).map((a) => (
              <button key={a} type="button" role="tab" aria-selected={f.aba === a} className={f.aba === a ? "aba ativa" : "aba"} onClick={() => mudar("aba")({ target: { value: a } })}>
                {a === "pix" ? "Pix copia e cola" : "Linha do boleto"}
              </button>
            ))}
          </div>
          {f.aba === "pix" ? (
            <label>
              Cole o Pix copia e cola
              <textarea value={f.pix} onChange={mudar("pix")} rows={4} placeholder="00020126..." spellCheck={false} />
            </label>
          ) : (
            <label>
              Digite a linha do boleto (47 números)
              <textarea value={f.boleto} onChange={mudar("boleto")} rows={3} placeholder="34191.09008 00123.456782 ..." spellCheck={false} inputMode="numeric" />
            </label>
          )}

          <details open={extrasAbertos} onToggle={(e) => setExtrasAbertos((e.target as HTMLDetailsElement).open)}>
            <summary>Sabe mais alguma coisa? (opcional)</summary>
            <label>
              CNPJ de quem você vai pagar
              <input value={f.cnpj} onChange={mudar("cnpj")} placeholder="Só se você souber de uma fonte sua" autoComplete="off" />
            </label>
            <label>
              Valor que você espera pagar (R$)
              <input value={f.valor} onChange={mudar("valor")} inputMode="decimal" placeholder="Ex.: 685,00" />
            </label>
            {f.aba === "boleto" && (
              <>
                <label>
                  Vencimento impresso no boleto
                  <input type="date" value={f.vencimento} onChange={mudar("vencimento")} />
                </label>
                <label>
                  Código do banco impresso no boleto (3 números)
                  <input value={f.banco} onChange={mudar("banco")} inputMode="numeric" maxLength={3} placeholder="Ex.: 341" />
                </label>
              </>
            )}
          </details>

          <details open={telaAberta} onToggle={(e) => setTelaAberta((e.target as HTMLDetailsElement).open)} className="tela-banco">
            <summary>3. O que a tela do seu banco mostra? (antes de confirmar)</summary>
            <p className="dica">
              No app do seu banco, comece o pagamento e pare na tela de confirmação. Copie aqui o que ela mostra. É o banco que diz para quem vai o dinheiro; o papel do boleto e o nome dentro do código, não.
            </p>
            <label>
              Nome de quem recebe (beneficiário)
              <input value={f.telaNome} onChange={mudar("telaNome")} autoComplete="off" />
            </label>
            <label>
              CPF ou CNPJ que aparece
              <input value={f.telaDocumento} onChange={mudar("telaDocumento")} autoComplete="off" placeholder="Ex.: 12.ABC.345/01DE-35 ou ***.456.789-**" />
            </label>
            <label>
              Valor na tela (R$)
              <input value={f.telaValor} onChange={mudar("telaValor")} inputMode="decimal" />
            </label>
            <label>
              Beneficiário final (se aparecer)
              <input value={f.telaNomeFinal} onChange={mudar("telaNomeFinal")} autoComplete="off" />
            </label>
            <label>
              CNPJ do beneficiário final (se aparecer)
              <input value={f.telaDocumentoFinal} onChange={mudar("telaDocumentoFinal")} autoComplete="off" />
            </label>
          </details>

          <div className="acoes">
            <button type="button" className="principal" disabled={!podeConferir} onClick={() => setSaida(conferir(montarEntrada(f, simulado)))}>
              Conferir
            </button>
            <button type="button" className="secundario" onClick={limpar}>
              Limpar
            </button>
          </div>
          <p className="privacidade">Tudo roda no seu aparelho. Nada do que você digita é enviado nem guardado.</p>
        </section>

        {saida && <CartaoResultado saida={saida} simulado={simulado} />}

        <section className="cartao" aria-labelledby="t-exemplos">
          <h2 id="t-exemplos">Testar com um exemplo</h2>
          <p className="dica">Exemplos inventados pelo time, sem nenhum dado real.</p>
          <h3>Com a tela do banco</h3>
          <ul className="exemplos">
            {EXEMPLOS_TELA.map((e) => (
              <ItemExemplo key={e.id} e={e} onClick={() => carregar(e)} />
            ))}
          </ul>
          <h3>Só com o Pix ou a linha do boleto</h3>
          <ul className="exemplos">
            {exemplosVisiveis.map((e) => (
              <ItemExemplo key={e.id} e={e} onClick={() => carregar(e)} />
            ))}
          </ul>
          <button type="button" className="secundario" onClick={() => setTodos((t) => !t)}>
            {todos ? "Mostrar menos" : `Ver todos os ${EXEMPLOS_CASOS.length} exemplos`}
          </button>
        </section>

        <Placar />
      </main>

      <footer className="rodape">
        <p><b>Confere</b> não é garantia. Quer dizer só: bate com o que você informou e com o que o banco mostra. Na dúvida, a resposta é "não consegui confirmar".</p>
        <p>O veredito sai de regras fixas, sempre as mesmas. Nenhuma IA decide.</p>
        <p>
          Hack Brasil 2026 · trilha Cibersegurança · <a href={REPOSITORIO}>código aberto no GitHub</a>
        </p>
      </footer>
    </div>
  );
}

function ItemExemplo({ e, onClick }: { e: Exemplo; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="exemplo" onClick={onClick} data-exemplo={e.id}>
        <span className={`selo ${CLASSE[e.esperado]}`}>{ROTULO[e.esperado]}</span>
        <span>{e.titulo}</span>
      </button>
    </li>
  );
}

function CartaoResultado({ saida, simulado }: { saida: { resultado: Resultado; avisos: string[] }; simulado: Simulado | undefined }) {
  const { resultado, avisos } = saida;
  return (
    <section id="resultado" className={`cartao resultado ${CLASSE[resultado.veredito]}`} aria-live="polite" data-veredito={resultado.veredito}>
      <p className="veredito">{resultado.titulo}</p>
      <ul className="motivos">
        {resultado.motivos.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      {resultado.orientacao && <p className="orientacao">{resultado.orientacao}</p>}
      <h3>O que foi lido e comparado</h3>
      <dl className="evidencias">
        {resultado.evidencias.map((ev, i) => (
          <div key={`${ev.rotulo}-${i}`} data-rotulo={ev.rotulo}>
            <dt>{ev.rotulo}</dt>
            <dd>{ev.valor}</dd>
          </div>
        ))}
      </dl>
      {(avisos.length > 0 || simulado) && (
        <ul className="avisos">
          {simulado && (
            <li>
              Exemplo sintético: data de referência {simulado.hoje.split("-").reverse().join("/")}
              {simulado.consultas ? "; consulta de CNPJ simulada" : ""}.
            </li>
          )}
          {avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
