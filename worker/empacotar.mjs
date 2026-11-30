// Empacota o site gerado (web/dist) num JSON que o Worker importa.
// Uso: npm run build:web && node worker/empacotar.mjs   (o npm run deploy faz os dois)
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const RAIZ = "web/dist";
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

function listar(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? listar(p) : [p];
  });
}

const site = {};
for (const arquivo of listar(RAIZ)) {
  const tipo = TIPOS[extname(arquivo)];
  if (!tipo) throw new Error(`Tipo de arquivo sem regra: ${arquivo}`);
  const binario = !tipo.includes("charset") && tipo !== "image/svg+xml";
  const conteudo = readFileSync(arquivo);
  site[`/${relative(RAIZ, arquivo)}`] = { tipo, base64: binario, corpo: binario ? conteudo.toString("base64") : conteudo.toString("utf8") };
}
writeFileSync("worker/site.json", JSON.stringify(site));
console.log(`worker/site.json: ${Object.keys(site).length} arquivos.`);
