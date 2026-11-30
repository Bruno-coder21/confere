---
name: verify
description: Verifica o Confere antes de cada commit — tipos, testes (inclusive de propriedade), placar dos 40 casos sintéticos e leitura dos exemplos sintéticos pelo núcleo. Use antes de todo commit e antes de dizer que terminou.
---

# Verificar o Confere

Rode antes de cada commit. Hoje só existe o núcleo (`core/`) e o conjunto sintético (`casos/`); ainda não há `web/` nem `worker/`.

## Regras
- **Só dados sintéticos.** Nunca leia, rode nem cite `privado/`. Os dados reais ficam no terminal do Bruno.
- Nada de rede: o núcleo é puro e a consulta de CNPJ é simulada nos casos.

## Passos
1. `npm install` (só se `node_modules/` não existir). Node 22.
2. `npm run build` — tipos (`tsc` sem emitir). Esperado: sem saída de erro.
3. `npm test` — Vitest, inclusive `core/test/propriedades.test.ts`. Esperado: todos passam.
4. `npm run placar` — esperado: `Total: 40/40`. Se cair, **não mude `casos/`**: relate ao Bruno qual caso caiu e por quê.
5. `npm run conferir -- core/scripts/exemplos-sinteticos.txt` — esperado: 2 entradas lidas, 0 não reconhecidas, Pix com verificação "confere" e boleto com dígitos "ok".
6. `git diff --stat -- casos/` — esperado: vazio, a menos que o Bruno tenha pedido mudança no gabarito.
7. Repositório público: `git status --short` sem nada de `privado/`, `.env` ou imagem real; `git log origin/<branch>..HEAD --format=%B` sem dado real nem segredo. A varredura automática (`core/test/seguranca.test.ts`) roda no passo 3.
8. Confira os itens do `REVIEW.md` cujo gatilho aparece no diff.
9. Rode `date`. Nenhum commit depois de 30/11/2026 às 23h59 (Brasília).

## Quando houver `web/`
Suba com `npm run dev` (a confirmar) e percorra cada fluxo de `docs/FEATURES.md` no navegador, com os botões de exemplo sintéticos. Capture a tela do resultado de cada fluxo.

## Evidência a entregar
- Os comandos rodados e o resultado de cada um (contagem de testes, linha do placar, resumo do `conferir`).
- O que falhou, com a saída, e o que foi feito.
- Na mensagem do commit: `Verificado: <o que rodou>`.
