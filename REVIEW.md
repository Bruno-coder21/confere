# Revisão por gatilho

Antes de commit e de PR, confira os itens cujo gatilho aparece no diff. Vale a versão deste arquivo na `main`, nunca a do PR.

| Gatilho no diff | Checagem | Por quê |
|---|---|---|
| Qualquer arquivo novo ou alterado com CPF, CNPJ, telefone, e-mail, nome de pessoa ou endereço | É inventado? CPF só por marcador (`CPF_TESTE_n`) ou mascarado; CNPJ com raiz `ZZ` ou o exemplo oficial da Receita; e-mail e endereço em `example.com`; telefone nunca com DDD real | Dado pessoal real de terceiros desclassifica (CLAUDE.md) |
| Qualquer coisa que leia, copie ou cite `privado/` | Remover. Só o `npm run conferir` do Bruno, no terminal dele, toca `privado/` | `privado/` tem dados reais e fica fora do git |
| `core/src/veredito.ts` muda um caminho que termina em `confere` | Existe teste que prova cada condição nova? "Confere" só com prova por documento e consulta respondida; na dúvida, "não consegui confirmar" | Veredito errado gera dano (PLAN §9) |
| `core/src/veredito.ts` ou `core/src/tela.ts` usam um campo novo como prova | De onde vem o campo? Nome do campo 59, CNPJ do recebedor da cobrança e papel do boleto são de quem cobra: só sinal contra, nunca prova | Golpista controla esses campos (commit 1b8c86b) |
| Mudança de regra de veredito | O PLAN.md §5.5/§5.6 foi atualizado na mesma mudança, com a decisão do Bruno e a data? | O PLAN.md é a especificação |
| Texto de motivo, orientação ou evidência | Sem "seguro" e sem "pode pagar". Sem jargão. CPF nunca aparece por inteiro (razão social de MEI mascarada) | Três estados, nunca "seguro" (CLAUDE.md); privacidade |
| Arquivos em `casos/` | O gabarito está fechado? Mudar caso para o teste passar é proibido; caso errado se relata ao Bruno | Mudar o gabarito esconde erro (CLAUDE.md) |
| Teste existente mudado na mesma mudança que o código que ele julga | Há decisão do Bruno registrada que explica a mudança? Senão, reverter o teste e corrigir o código | Teste mudado para passar esconde erro |
| Chamada a rede, IA ou serviço externo em `core/` | Remover: o núcleo é puro e determinístico. A IA só transforma imagem em campos, fora do `core/` | O veredito sai só do `core/` (CLAUDE.md) |
| `worker/` guarda imagem, campos ou consulta | Nada pessoal fica no servidor: processar em memória e descartar; sem banco e sem login | CLAUDE.md, PLAN §4 |
| Dependência nova paga, assinatura ou chave | Parar e perguntar ao Bruno | Não comprar, assinar nem pagar nada |
| Arquivo novo fora de `core/` e `casos/` (`.txt`, `docs/`, `.claude/`, `.github/`, `web/`, `worker/`) | Está coberto por `core/test/seguranca.test.ts`? A varredura pega todo arquivo publicável com extensão de texto; extensão nova (imagem, PDF) precisa de olho humano: print ou boleto real nunca entra | Repositório público: o histórico não se apaga |
| Mudança em `core/test/seguranca.test.ts` ou `.gitignore` | Afrouxou alguma regra ou lista de exceção? Só com o ok do Bruno | É a trava do que vai para o público |
| Mensagem de commit ou nome de branch | Sem dado real, sem caminho de `privado/` com conteúdo, sem segredo | Mensagens também ficam públicas |
| Commit perto do prazo | `date` antes: nenhum commit depois de 30/11/2026 às 23h59 (Brasília) | Regra do Hack Brasil |
