# Confere

**Para quem vai este dinheiro, e é quem deveria ser?**

Antes de pagar um Pix ou um boleto, o Confere compara quem você pretende pagar com o que o código diz e com o que a tela do seu banco mostra. A resposta é sempre uma de três, com a evidência:

| Veredito | Quer dizer |
|---|---|
| **Confere** | Bate com o que você informou: o dinheiro vai para quem você disse, comprovado por documento. Não é garantia. |
| **Não confere** | Algo diverge: o código foi adulterado, quem recebe é outra pessoa ou empresa, o valor ou o banco mudou. |
| **Não consegui confirmar** | Falta prova. Na dúvida, o Confere nunca diz "confere" e explica o que fazer. |

**Demo:** https://confere.bruno-85a.workers.dev (com exemplos para testar e o placar dos 40 casos)

Projeto do Hack Brasil 2026, trilha **Cibersegurança** (detecção de fraude).

## O problema
No golpe do boleto falso, o papel parece certo: logo do banco, nome do condomínio, valor de sempre. Só a linha digitável muda, e ela não traz o nome de quem recebe. No Pix, o nome escrito dentro do código pode ser qualquer um. A pessoa só descobre para quem foi o dinheiro depois de pagar.

## Como o Confere decide
- **Lê o que é verificável:** a verificação do Pix (CRC16), os dígitos do boleto (módulo 10 e 11), o banco pela lista do Banco Central, o vencimento, o valor, a chave e o tipo da chave.
- **Separa o que o golpista controla do que ele não controla:** o nome no código do Pix, o papel do boleto e o recebedor informado pelo servidor da cobrança servem só como sinal contra, nunca como prova.
- **Usa a tela do banco como fonte:** antes de confirmar, o app do banco consulta o registro do boleto ou o dono da chave Pix e mostra o beneficiário. A pessoa informa o que a tela mostra (nome, CPF ou CNPJ, valor, beneficiário final). Isso decide casos que só com a linha ficariam em "não consegui confirmar".
- **"Confere" só por documento:** CNPJ com consulta pública respondida, empresa ativa, nome igual e empresa aberta há pelo menos 90 dias (golpista abre empresa nova com o nome da loja). MEI só confere pelo nome da pessoa dona, nunca pelo nome fantasia.
- **Regras fixas e iguais para todos:** a mesma entrada dá sempre o mesmo resultado. Nenhuma IA decide o veredito. No futuro, a IA só vai transformar o print da tela em campos, que a pessoa confere antes.

As regras completas estão em [PLAN.md](PLAN.md) §5.

## Privacidade
- Tudo roda no navegador de quem usa. O servidor só entrega os arquivos do site: não recebe, não guarda e não registra o que a pessoa digita (sem banco de dados, sem login, sem formulário enviado).
- O site é servido com política de segurança de conteúdo restrita (só scripts do próprio site, sem iframes, sem envio de formulários).
- O CPF nunca aparece por inteiro; a razão social de MEI tem o CPF mascarado.
- **Nesta demonstração, a consulta pública de CNPJ está desligada.** Os exemplos usam consulta simulada. CNPJ digitado à mão dá "não consegui confirmar", para não exibir dados de terceiros reais.

## Dados: só sintéticos
Os 40 casos de teste e todos os exemplos foram inventados pelo time ([casos/README.md](casos/README.md)). CNPJs com raiz `ZZ` ou o exemplo oficial da Receita; CPFs sorteados na hora e nunca gravados; e-mails em `example.com`. Um teste automático ([core/test/seguranca.test.ts](core/test/seguranca.test.ts)) varre todo arquivo do repositório e barra CPF válido, CNPJ real, telefone, e-mail, chaves e a pasta `privado/`.

## Como rodar
Node 22.

```bash
npm install
npm test            # todos os testes, incluindo testes de propriedade e a trava de segurança
npm run placar      # os 40 casos sintéticos: 40/40
npm run dev         # o site em http://localhost:5173
```

Outros comandos: `npm run build` (tipos), `npm run build:web` (site), `npm run e2e` (teste no navegador com Playwright), `npm run deploy` (publica na Cloudflare; precisa de `CLOUDFLARE_API_TOKEN`).

## Arquitetura
```
core/     núcleo puro em TypeScript, sem rede e sem IA: Pix, boleto, CNPJ, CPF, tela do banco e regras de veredito
casos/    40 casos sintéticos com gabarito; os mesmos alimentam os testes e o placar
web/      tela única (React + Vite), celular primeiro; roda o núcleo no navegador
worker/   Cloudflare Worker que só serve o site, com cabeçalhos de segurança
```

## Verificação
- Antes de cada commit: tipos, testes, placar e exemplos ([.claude/skills/verify/SKILL.md](.claude/skills/verify/SKILL.md)).
- No GitHub, o check `verificacao` roda tudo isso em cada push.
- Revisão por gatilho em [REVIEW.md](REVIEW.md); mapa das funcionalidades em [docs/FEATURES.md](docs/FEATURES.md).

## Limites conhecidos (próximos passos)
- Leitura automática do print da tela do banco (hoje os campos são digitados).
- Consulta pública de CNPJ e busca do conteúdo de Pix dinâmico pelo servidor.
- Boletos de consumo e tributos (linha de 48 dígitos) e Pix Automático ficam em "não consegui confirmar".
- Golpe por ligação sob pressão (falsa central) está fora do escopo.

## Licença
[MIT](LICENSE).
