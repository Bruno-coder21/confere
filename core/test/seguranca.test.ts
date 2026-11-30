// Segurança do repositório público: nada pessoal, nada secreto, nada de privado/.
// Varre todo arquivo que o git publicaria (rastreado ou novo, fora do .gitignore).
// Complementa a guarda de casos/casos.test.ts, que cobre só core/, casos/, PLAN.md e CLAUDE.md.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validarCnpj } from "../src/cnpj";
import { validarCpf } from "../src/cpf";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const publicaveis = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: RAIZ, encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

// Dados públicos de terceiros que não são pessoais: lista de bancos do BC e lockfile.
const SEM_VARREDURA = new Set(["core/src/bancos.json", "package-lock.json"]);
// Texto: extensões conhecidas, arquivos sem extensão (LICENSE, .claude/verify-mode) e
// arquivos de ponto (.gitignore), em qualquer pasta.
const textos = publicaveis.filter(
  (f) => !SEM_VARREDURA.has(f) && /\.(ts|tsx|js|mjs|cjs|json|jsonc|md|txt|yml|yaml|sh|html|css|toml)$|(^|\/)[^./]+$|(^|\/)\.[a-z]+$/.test(f),
);

/** CNPJs reais permitidos: só os de órgão público tirados de manual oficial. */
const CNPJS_PERMITIDOS = new Set(["00038166000105"]); // Banco Central, exemplo do manual do Pix

const SEGREDOS: [string, RegExp][] = [
  ["chave da Anthropic", /sk-ant-[\w-]{10,}/],
  ["chave da OpenAI", /\bsk-[A-Za-z0-9]{32,}/],
  ["chave da AWS", /AKIA[0-9A-Z]{16}/],
  ["token do GitHub", /gh[pousr]_[A-Za-z0-9]{20,}/],
  ["token da Cloudflare", /(?:CLOUDFLARE|CF)_API_TOKEN\s*[:=]\s*["']?[\w-]{20,}/i],
  ["chave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["token do Slack", /xox[baprs]-[\w-]{10,}/],
  ["atribuição de segredo", /(?:api[_-]?key|secret|token|senha|password)\s*[:=]\s*["'][^"'\s]{12,}["']/i],
];

describe("o que nunca vai para o repositório", () => {
  it("nenhum arquivo de privado/, .env ou chave", () => {
    expect(publicaveis.filter((f) => /^privado\/|(^|\/)\.env|\.(pem|key|p12|pfx)$|(^|\/)\.dev\.vars$/.test(f))).toEqual([]);
  });

  it(".gitignore barra privado/ e .env", () => {
    const gitignore = readFileSync(join(RAIZ, ".gitignore"), "utf8").split("\n");
    expect(gitignore).toEqual(expect.arrayContaining(["privado/", ".env*"]));
  });
});

describe.each(textos)("%s", (arquivo) => {
  const texto = readFileSync(join(RAIZ, arquivo), "utf8");

  it("sem CPF válido", () => {
    const cpfs = [...texto.matchAll(/(?<!\d)(\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?!\d)/g)]
      .map((m) => (m[1] ?? "").replace(/\D/g, ""))
      .filter((d) => validarCpf(d).valido);
    expect(cpfs).toEqual([]);
  });

  it("sem CNPJ numérico real (use raiz ZZ ou o exemplo alfanumérico da Receita)", () => {
    const cnpjs = [...texto.matchAll(/(?<![0-9A-Z])(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})(?!\d)/g)]
      .map((m) => (m[1] ?? "").replace(/\D/g, ""))
      .filter((d) => validarCnpj(d).valido && !CNPJS_PERMITIDOS.has(d));
    expect(cnpjs).toEqual([]);
  });

  it("sem telefone com DDD real", () => {
    const telefones = [...texto.matchAll(/\+55\s?\(?([0-9]{2})\)?\s?9?\d{4}-?\d{4}/g)].filter((m) => m[1] !== "00");
    expect(telefones.map((m) => m[0])).toEqual([]);
  });

  it("e-mail só de exemplo (example.com) ou de atribuição", () => {
    const emails = [...texto.matchAll(/[\w.+-]+@((?:[a-z0-9-]+\.)+[a-z]{2,})/gi)]
      .filter((m) => !/^(?:[\w-]+\.)*example\.(?:com|org|net)$/i.test(m[1] ?? "") && (m[0] ?? "").toLowerCase() !== "noreply@anthropic.com")
      .map((m) => m[0]);
    expect(emails).toEqual([]);
  });

  it("sem segredo", () => {
    expect(SEGREDOS.filter(([, re]) => re.test(texto)).map(([nome]) => nome)).toEqual([]);
  });
});
