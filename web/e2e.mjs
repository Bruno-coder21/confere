// Teste ponta a ponta do site, no navegador (Playwright). Fora do CI.
// Uso: npm run build:web && npm run e2e            (testa o site gerado em web/dist)
//      URL=https://... npm run e2e                  (testa o site publicado)
// Clica em cada exemplo e confere que o veredito na tela é o do gabarito; roda o
// placar; testa uma entrada digitada sem consulta de CNPJ; tira capturas de tela.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const ROTULO = { "Confere": "confere", "Não confere": "nao_confere", "Não consegui confirmar": "nao_consegui_confirmar" };
const PASTA = process.env.CAPTURAS ?? "web/capturas";
let servidor;
let url = process.env.URL;

if (!url) {
  servidor = spawn("node_modules/.bin/vite", ["preview", "--port", "4173", "--strictPort"], { cwd: "web", stdio: "pipe", detached: true });
  url = "http://localhost:4173/";
  await new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error("vite preview não subiu")), 20000);
    servidor.stdout.on("data", (d) => String(d).includes("4173") && (clearTimeout(t), ok()));
  });
}

const falhas = [];
const browser = await chromium.launch();
try {
  const pagina = await browser.newPage({ ...devices["iPhone 13"] });
  const errosConsole = [];
  pagina.on("pageerror", (e) => errosConsole.push(String(e)));
  await pagina.goto(url);
  await pagina.getByRole("heading", { name: "Confere" }).waitFor();

  await pagina.getByRole("button", { name: /Ver todos os \d+ exemplos/ }).click();
  const ids = await pagina.$$eval("button.exemplo", (bs) => bs.map((b) => b.dataset.exemplo));
  mkdirSync(PASTA, { recursive: true });
  for (const id of ids) {
    const botao = pagina.locator(`button.exemplo[data-exemplo="${id}"]`);
    const esperado = ROTULO[(await botao.locator(".selo").innerText()).trim()];
    await botao.click();
    const obtido = await pagina.locator("#resultado").getAttribute("data-veredito");
    if (obtido !== esperado) falhas.push(`${id}: esperado ${esperado}, obtido ${obtido}`);
    if (["tela-boleto-confere", "tela-boleto-cpf", "boleto_legitimo-01", "pix_recebedor_trocado-04"].includes(id)) {
      await pagina.locator("#resultado").screenshot({ path: `${PASTA}/${id}.png` });
    }
  }
  console.log(`${ids.length} exemplos clicados.`);

  // Mexer no formulário depois de abrir um exemplo: a consulta simulada do exemplo
  // deixa de valer (achado 1 do code review de 30/11/2026).
  await pagina.locator('button.exemplo[data-exemplo="tela-pix-aleatoria"]').click();
  if ((await pagina.locator("#resultado").getAttribute("data-veredito")) !== "confere") falhas.push("exemplo tela-pix-aleatoria não deu confere");
  await pagina.getByLabel("Nome da empresa ou da pessoa").fill("Padaria Pão Quente ");
  await pagina.getByRole("button", { name: "Conferir" }).click();
  const depois = await pagina.locator("#resultado").getAttribute("data-veredito");
  if (depois === "confere") falhas.push("depois de mexer no formulário, a consulta simulada do exemplo continuou valendo");

  // Entrada digitada: chave CNPJ sem consulta → "não consegui confirmar" com o aviso.
  await pagina.getByRole("button", { name: "Limpar" }).click();
  await pagina.getByLabel("Nome da empresa ou da pessoa").fill("Acme Comércio");
  const pix = "00020126360014br.gov.bcb.pix0114ZZPAOQ01000188520400005303986540523.505802BR5918PADARIA PAO QUENTE6009SAO PAULO62070503***63048996";
  await pagina.getByLabel("Cole o Pix copia e cola").fill(pix);
  await pagina.getByRole("button", { name: "Conferir" }).click();
  const textoResultado = await pagina.locator("#resultado").innerText();
  if (!/consulta pública de CNPJ não está ligada/.test(textoResultado)) falhas.push("entrada digitada: faltou o aviso da consulta de CNPJ");
  if (/seguro|pode pagar/i.test(await pagina.locator("body").innerText())) falhas.push("a página usa 'seguro' ou 'pode pagar'");

  // Placar.
  await pagina.getByRole("button", { name: "Rodar os 40 casos agora" }).click();
  const total = await pagina.locator("[data-placar-total]").innerText();
  console.log(`Placar na tela: ${total}`);
  if (total.trim() !== "40/40") falhas.push(`placar ${total}`);
  await pagina.locator("#placar").screenshot({ path: `${PASTA}/placar.png` });

  // Página inteira no celular, a partir do exemplo principal.
  await pagina.goto(url);
  await pagina.locator('button.exemplo[data-exemplo="tela-boleto-confere"]').click();
  await pagina.screenshot({ path: `${PASTA}/pagina-celular.png`, fullPage: true });

  if (errosConsole.length) falhas.push(...errosConsole.map((e) => `erro no navegador: ${e}`));
} finally {
  await browser.close();
  if (servidor) process.kill(-servidor.pid, "SIGTERM");
}

if (falhas.length) {
  console.error(`FALHOU:\n- ${falhas.join("\n- ")}`);
  process.exit(1);
}
console.log("OK: todos os exemplos com o veredito do gabarito, aviso de CNPJ presente, placar 40/40.");
process.exit(0);
