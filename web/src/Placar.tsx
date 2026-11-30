// Placar: roda os 40 casos sintéticos no núcleo, aqui no navegador, e mostra o
// acerto por categoria. É o mesmo cálculo do `npm run placar`.

import { useState } from "react";
import { prepararCaso, sortearCpfsDeTeste } from "../../casos/carregar";
import casosJson from "../../casos/casos.json";
import type { Caso } from "../../casos/definicoes";
import { placar, rodarCasos, type LinhaPlacar, type ResultadoCaso } from "../../casos/rodar";

function rodar(): { linhas: LinhaPlacar[]; resultados: ResultadoCaso[] } {
  const cpfs = sortearCpfsDeTeste();
  const casos = (casosJson as unknown as Caso[]).map((c) => prepararCaso(c, cpfs));
  const resultados = rodarCasos(casos);
  return { linhas: placar(resultados), resultados };
}

export function Placar() {
  const [dados, setDados] = useState<ReturnType<typeof rodar> | undefined>();
  const acertos = dados?.resultados.filter((r) => r.acertou).length ?? 0;
  const erros = dados?.resultados.filter((r) => !r.acertou) ?? [];

  return (
    <section id="placar" className="cartao" aria-labelledby="t-placar">
      <h2 id="t-placar">Placar</h2>
      <p className="dica">
        <b>Conjunto sintético, criado pelo time do Confere.</b> São 40 casos inventados, cada um com a resposta certa definida antes. Nenhum dado real. Os casos com CPF recebem CPFs sorteados na hora e não aparecem nos exemplos.
      </p>
      {!dados ? (
        <button type="button" className="principal" onClick={() => setDados(rodar())}>
          Rodar os 40 casos agora
        </button>
      ) : (
        <>
          <table className="tabela-placar">
            <tbody>
              {dados.linhas.map((l) => (
                <tr key={l.categoria}>
                  <td>{l.nome}</td>
                  <td className="numero">
                    {l.acertos}/{l.total}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="numero" data-placar-total>
                  {acertos}/{dados.resultados.length}
                </td>
              </tr>
            </tfoot>
          </table>
          {erros.length > 0 && (
            <ul className="avisos">
              {erros.map((r) => (
                <li key={r.caso.id}>
                  {r.caso.id}: esperado {r.caso.esperado.veredito}, obtido {r.obtido}.
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
