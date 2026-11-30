// No navegador não há sistema de arquivos. casos/carregar.ts importa readFileSync
// só para lerCasosGuardados(), que o site não usa: os casos vêm do import do JSON.
export function readFileSync(): never {
  throw new Error("Sem sistema de arquivos no navegador.");
}
