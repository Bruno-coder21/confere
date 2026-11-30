# Design do Confere — direção "Extrato"

Escolhida pelo Bruno em 30/11/2026, entre três propostas. Tokens em [`src/tokens.css`](src/tokens.css). Componentes usam só esses tokens: nenhum valor solto de cor, tamanho, espaço ou canto no CSS dos componentes.

## Ideia
O resultado parece um documento de conferência, não um anúncio. Precisão, confiança, só o essencial.
- **Referências:** Stripe (fundo claro, bordas finas de 1px, cantos de 4–6px, nenhuma sombra, números em fonte de máquina) e Linear (hierarquia de texto exata, uma cor de ação só).
- **Não parecer:** site de governo (cinza, tabelas pesadas, brasões) nem fintech chamativa (gradientes, brilho, sombras, ilustrações). Nada de marca de banco ou do gov.br.

## Regras
1. **Três vereditos, sempre com cor + ícone + palavra.** Nunca só cor.
   - ✓ **Confere**: verde (`--cor-confere`).
   - ? **Não consegui confirmar**: âmbar (`--cor-duvida`).
   - ✕ **Não confere**: vermelho (`--cor-nao-confere`).
   
   As cores de estado só aparecem para veredito: nunca em botão, link ou enfeite. A palavra "seguro" nunca aparece.
2. **Uma cor de ação:** tinta escura (`--cor-acao`). O botão principal é cheio; o secundário tem só a borda.
3. **Superfícies planas:** fundo `--cor-fundo`, cartões `--cor-superficie` com borda de 1px `--cor-linha`, canto de 6px (`--canto`), nenhuma sombra. O cartão do resultado ganha uma faixa de 6px (`--espessura-estado`) à esquerda na cor do veredito.
4. **Dois tipos de letra, cada um com uma função:**
   - Inter para tudo o que a pessoa lê;
   - IBM Plex Mono só para os dados lidos do código (linha do boleto, valores, datas, chaves, CNPJ). Nunca em título ou botão.
5. **Letra grande:**
   - o texto corrido tem no mínimo 17px (`--texto-md`);
   - rótulos ficam em 15px (`--texto-sm`);
   - 13px (`--texto-xs`) só nos selos dos exemplos e em notas curtas.
6. **Toque:** todo botão e campo tem no mínimo 48px de altura (`--alvo-min`). O foco é sempre visível (`--foco-largura`, `--cor-foco`).
7. **Contraste:** todo par de texto e fundo passa em WCAG AA (mínimo 4,5:1), nos modos claro e escuro.
8. **Linguagem simples:** frases curtas, sem jargão. O veredito em uma palavra no topo, a evidência abaixo.

## Escala
| Token | Valor | Uso |
|---|---|---|
| `--texto-2xl` | 34px | nome do produto |
| `--texto-xl` | 28px | veredito |
| `--texto-lg` | 20px | títulos de seção |
| `--texto-md` | 17px | texto corrido, campos, botões |
| `--texto-sm` | 15px | rótulos, evidência, notas |
| `--texto-xs` | 13px | selos dos exemplos e notas curtas |
| `--esp-1` a `--esp-12` | 4 a 48px | espaçamento em passos de 4px |
| `--canto-sm` / `--canto` | 4 / 6px | selos / cartões, campos e botões |
