# Funcionalidades do Confere

> **Rascunho para o Bruno revisar** (30/11/2026). Os fluxos rodam por `decidir()` em `core/src/veredito.ts`, no navegador. Site: https://confere.bruno-85a.workers.dev (uma página só).

**Caminho na tela:** "1. Quem você pretende pagar?" (nome, empresa ou pessoa) → "2. O que você recebeu para pagar?" (aba "Pix copia e cola" ou "Linha do boleto"; "Sabe mais alguma coisa?" abre CNPJ, valor, vencimento e banco) → "3. O que a tela do seu banco mostra?" (opcional) → botão **Conferir** → cartão do resultado (veredito, motivos, orientação, "O que foi lido e comparado"). Abaixo: "Testar com um exemplo" (4 com a tela do banco, 8 em destaque, "Ver todos os 36 exemplos") e "Placar" (botão "Rodar os 40 casos agora"). Na demo, CNPJ fora dos exemplos e conteúdo de Pix dinâmico ficam "indisponíveis", com aviso no cartão.

Todo resultado traz: veredito (confere, não confere ou não consegui confirmar), motivos, evidência do que foi lido e comparado, e orientação. Nunca usa "seguro" nem "pode pagar".

## 1. Conferir um Pix copia e cola
- **Entrada:** quem a pessoa pretende pagar (nome, empresa ou pessoa, CNPJ se souber) e o texto do Pix. Valor, se a pessoa souber.
- **Ações:** ler o código, verificar o CRC, achar a chave; se for dinâmico, usar o conteúdo buscado; se a chave for CNPJ, pedir a consulta pública (`cnpjsParaConsultar`) e decidir com ela.
- **Esperado:**
  - não confere: CRC errado, chave CPF quando se paga empresa, CNPJ diferente do informado, consulta de outra empresa, nome claramente diferente, valor diferente;
  - confere: chave CNPJ, consulta ATIVA, nome igual (ou começando igual, com CNPJ informado), empresa com 90 dias ou mais; MEI só pelo nome da pessoa;
  - não consegui confirmar: o resto, com a orientação de enviar o print da tela do banco.
- **Exemplos sintéticos:** categorias `pix_*` e `nao_consegui_confirmar` em `casos/casos.json`.

## 2. Conferir um boleto pela linha digitável
- **Entrada:** quem a pessoa pretende pagar e a linha de 47 números. Valor, vencimento e banco impressos, se a pessoa informar.
- **Ações:** conferir os dígitos dos blocos e o geral; ler banco, vencimento e valor; comparar com o que a pessoa informou.
- **Esperado:** dígito errado ou divergência → não confere. Tudo certo → não consegui confirmar (a linha não traz quem recebe), com a orientação de enviar o print. Nunca confere só com a linha.
- **Exemplos sintéticos:** categorias `boleto_*`.

## 3. Conferir com a tela do banco (print)
- **Entrada:** além do Pix ou do boleto, os campos da tela de confirmação do banco: nome de quem recebe, CPF ou CNPJ, valor e, no boleto de intermediador, o beneficiário final. O modelo de visão preenche; a pessoa corrige.
- **Ações:** ler o documento da tela; se for CNPJ completo e válido, pedir a consulta e aplicar a mesma regra do Pix; se for CPF, comparar o nome.
- **Esperado:**
  - não confere: CPF na tela quando se paga empresa; CNPJ da tela diferente do informado ou da chave; consulta de outra empresa; nome claramente diferente sem CNPJ completo; valor diferente (boleto só até o vencimento);
  - confere: CNPJ com a regra do Pix; pessoa física com CPF e nome igual;
  - não consegui confirmar: CNPJ com dígito errado (pede para corrigir), tela sem CNPJ completo, nome só parecido.
- **Exemplos sintéticos:** `core/test/tela.test.ts`. Ainda não há casos com tela em `casos/`.

## 4. Placar do conjunto sintético
- **Caminho:** seção "Placar" do site, ou `npm run placar`.
- **Esperado:** acerto por categoria e `Total: 40/40`, com o aviso de que o conjunto é sintético e foi criado pelo time.

## 5. Conferir dados reais localmente (só o Bruno)
- **Caminho:** `npm run conferir -- privado/reais.txt`, no terminal do Bruno, fora do Claude Code.
- **Esperado:** cada linha recebe resposta; sai com código 1 se nada foi lido ou se alguma linha não foi reconhecida. Para testar sem dado real: `npm run conferir -- core/scripts/exemplos-sinteticos.txt`.
