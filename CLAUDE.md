# Confere

## O que é
Site público que responde "para quem vai este dinheiro, e é quem deveria ser?" antes de a pessoa pagar um Pix ou um boleto. Devolve um de três vereditos com a evidência: confere, não confere ou não consegui confirmar.
Projeto solo do Bruno para o Hack Brasil 2026, trilha Cibersegurança. "Pronto" é: demo no ar, vídeo de 3 minutos e submissão enviada até 30/11/2026 às 18h (limite oficial: 23h59).

## De quem é o código
This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it.

## Comandos
Node 22. Testados na etapa 2 (26/11/2026).
- Instalar: `npm install`
- Testes: `npm test` (Vitest; rodar antes de dizer que terminou)
- Tipos: `npm run build` (`tsc` sem emitir)
- Placar dos 40 casos: `npm run placar`
- Regerar os casos: `npm run gerar-casos` (só antes de o gabarito fechar)
- Atualizar a lista de bancos do BC: `npm run atualizar-bancos`
- Ler Pix e boletos reais, sem rede: `npm run conferir -- privado/reais.txt` (o Bruno roda no terminal dele). Responde a toda linha; sai com código 1 se nada foi lido ou se alguma linha não foi reconhecida.
- Rodar local: `npm run dev` (site em http://localhost:5173). Tipos do site: `npm run build` já inclui `web/`.
- Site: `npm run build:web` (gera `web/dist`); teste no navegador: `npm run e2e` (local) ou `URL=https://confere.bruno-85a.workers.dev/ npm run e2e` (publicado).
- Publicar: `npm run deploy` (gera o site, empacota em `worker/site.json` e roda `wrangler deploy`). Precisa de `CLOUDFLARE_API_TOKEN`; na nuvem, o token é segredo de rede do ambiente "confere" (use um valor falso na variável). Só com o ok do Bruno. Publicado em 30/11/2026: https://confere.bruno-85a.workers.dev
- O Worker serve os arquivos embutidos no código (não usa o upload de assets da Cloudflare, que falha atrás do proxy da nuvem).
- Depois de 30/11/2026 23h59 e até a final (12/12): código congelado, nenhum commit e nenhuma publicação nova (regulamento 8.4).

## Stack e decisões
- TypeScript em tudo: `core/` (núcleo puro), `casos/` (conjunto sintético), `web/` (React + Vite), `worker/` (Cloudflare Worker que só serve o site, com cabeçalhos de segurança).
- Na demo, a consulta de CNPJ real está desligada (decisão do Bruno, 30/11/2026): CNPJ fora dos exemplos vira "indisponivel" e dá "não consegui confirmar".
- O veredito é determinístico e sai só do `core/`. A IA nunca decide; ela só transforma imagem em campos.
- Nada pessoal fica no servidor. Sem banco de dados e sem login; o registro fica no aparelho.
- Três estados, nunca a palavra "seguro". "Confere" só quando tudo bate; na dúvida, "não consegui confirmar".
- Toda resposta mostra a evidência do que foi lido e comparado.

## Regras que não podem ser quebradas
- Só dados sintéticos no repositório, na demo e no vídeo. Dado pessoal real de terceiros desclassifica.
- Repositório público e novo. Sem fork e sem histórico importado.
- Nenhum commit depois de 30/11/2026 às 23h59.
- Não fazer push, publicar nem enviar nada a terceiros sem o ok do Bruno.
- Não comprar, assinar nem pagar nada.

## Não mexer
- `casos/` depois que o gabarito estiver fechado — mudar o gabarito para o teste passar esconde erro. Caso errado: relatar e corrigir com o Bruno.

## Fontes
- Regras e prazo: https://hackbrasil.com/regulamento
- Plano atual: PLAN.md

## Verificação
- Antes de cada commit, rode a skill verify (`.claude/skills/verify/SKILL.md`): tipos, testes, placar e os exemplos sintéticos; quando houver `web/`, suba o app e percorra os fluxos de docs/FEATURES.md.
- Antes de abrir PR, rode testes, build e lint.
- Checagem falhou: corrija e rode de novo. Após 3 rodadas sem passar, pare e me chame dizendo o motivo.
- Teste instável: não pule, não adicione espera, não repita até passar. Sem causa achada, apague e documente por quê.
- Nunca altere testes, REVIEW.md, .claude/hooks ou .claude/settings.json na mesma mudança que eles julgam.
- Erro que se repete: proponha uma linha para este arquivo ou um hook.
- Bugs que já existiam antes da mudança são marcados como pré-existentes, não como culpa da mudança.
- Todo commit termina com a linha `Verificado: <o que rodou>` ou `Verificado: nenhum, porque <motivo>`.
- Antes de commit e de PR, confira os itens do REVIEW.md cujo gatilho aparece no diff.
- Erro achado na revisão do Bruno vira teste ou regra, registrado em docs/licoes.md com data e o nome da checagem. Poda uma vez por mês.

## Repositório público: o que entra e o que não entra
O repositório é público para o Hack Brasil. Tudo que vai para o GitHub (arquivos, mensagens de commit, nomes de branch) fica no histórico para sempre.
- **Entra:** código, testes, casos sintéticos, documentação, configuração sem segredo (`.claude/`, `.github/`).
- **Nunca entra:** `privado/` e qualquer dado real (CPF válido, CNPJ numérico de empresa real, telefone com DDD real, e-mail fora de `example.com`, nome ou endereço de pessoa real); `.env*`, `.dev.vars`, chaves, tokens e senhas; prints de banco ou de boleto reais; saída do `npm run conferir` com dados reais.
- **Dado de exemplo:** CNPJ com raiz `ZZ` ou o exemplo alfanumérico da Receita; CPF só por marcador (`CPF_TESTE_n`) ou mascarado; e-mail e URL em `example.com`; IP em `203.0.113.0/24`.
- **Trava automática:** `core/test/seguranca.test.ts` varre todo arquivo publicável e roda no `npm test`, no hook e no check do GitHub. Exceção nova (ex.: outro CNPJ de órgão público) só com o ok do Bruno.
- **Antes de todo push:** `npm test` verde; `git log origin/<branch>..HEAD` sem dado real nas mensagens; nada de `privado/` em `git status`. Vazou algo e ainda não subiu: corrigir no próprio commit. Já subiu: parar e chamar o Bruno (trocar a chave e decidir sobre o histórico).
