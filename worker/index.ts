// Worker do Confere: serve o site estático, nada mais. Não tem banco, não grava
// nada e não recebe dados: o veredito roda no navegador de quem usa.
// Os arquivos vêm de web/dist, empacotados por worker/empacotar.mjs.
import site from "./site.json";

interface Arquivo {
  tipo: string;
  base64: boolean;
  corpo: string;
}

const ARQUIVOS = site as Record<string, Arquivo>;

const SEGURANCA: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000",
};

function decodificar(a: Arquivo): BodyInit {
  if (!a.base64) return a.corpo;
  const bin = atob(a.corpo);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export default {
  async fetch(req: Request): Promise<Response> {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return new Response("Método não permitido", { status: 405, headers: { Allow: "GET, HEAD", ...SEGURANCA } });
    }
    const caminho = new URL(req.url).pathname;
    // A página só responde em caminhos sem extensão; /favicon.ico ou /robots.txt
    // inexistentes dão 404, não a página.
    const pareceArquivo = /\.[a-z0-9]+$/i.test(caminho);
    const arquivo = ARQUIVOS[caminho] ?? (caminho.startsWith("/assets/") || pareceArquivo ? undefined : ARQUIVOS["/index.html"]);
    if (!arquivo) return new Response("Não encontrado", { status: 404, headers: SEGURANCA });
    const cache = caminho.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache";
    return new Response(req.method === "HEAD" ? null : decodificar(arquivo), {
      headers: { "Content-Type": arquivo.tipo, "Cache-Control": cache, ...SEGURANCA },
    });
  },
};
