/* Webhook assinado (Standard Webhooks), como o MCP Events pede. Cópia igual em
   ../notificar-email/gancho.ts: cada função publica só a sua pasta, e o
   mcp.test.ts confere que as duas não se separam. */

const utf8 = new TextEncoder();
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const paraB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

/** O segredo é whsec_ e uma chave de 24 a 64 bytes em base64. */
export function segredoValido(s: unknown): s is string {
  if (typeof s !== "string" || !s.startsWith("whsec_")) return false;
  try { const n = deB64(s.slice(6)).length; return n >= 24 && n <= 64; } catch { return false; }
}

async function assinar(segredo: string, id: string, quando: string, corpo: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", deB64(segredo.replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return "v1," + paraB64(new Uint8Array(await crypto.subtle.sign("HMAC", k, utf8.encode(`${id}.${quando}.${corpo}`))));
}

/** O endereço de IP é da internet pública? */
export function ipPublico(ip: string): boolean {
  const v4 = /^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i.exec(ip);
  if (v4) {
    const [a, b, c] = v4.slice(1).map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
  }
  // IPv6: só o unicast global (2000::/3), menos documentação e os túneis que embutem um IPv4
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^2001:0?db8:/i.test(ip) && !/^2002:/i.test(ip) && !/^2001:0{0,4}:/i.test(ip);
}

type Dns = (host: string, tipo: "A" | "AAAA") => Promise<string[]>;
/** O DNS do Deno; onde ele não existe, o mesmo por HTTPS. */
const resolver: Dns = async (h, tipo) => {
  const d = (globalThis as { Deno?: { resolveDns?: Dns } }).Deno?.resolveDns;
  if (d) try { return await d(h, tipo); } catch { /* sem registro, ou sem permissão: pergunta fora */ }
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(h)}&type=${tipo}`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(5000) });
  const j = await r.json() as { Answer?: { type: number; data: string }[] };
  return (j.Answer ?? []).filter((a) => a.type === (tipo === "A" ? 1 : 28)).map((a) => a.data);
};

/** Só https, porta padrão, nome (nunca IP) e destino público. Devolve o motivo da recusa, ou null. */
export async function recusaEndereco(v: unknown, dns: Dns = resolver): Promise<string | null> {
  let u: URL;
  try { u = new URL(String(v)); } catch { return "invalid_url"; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || u.port || u.username || u.password || u.hash) return "invalid_url";
  if (h.startsWith("[") || /^[\d.]+$/.test(h) || !h.includes(".") || /\.(local|localhost|internal|lan|home|arpa)\.?$/.test(h)) return "address_not_allowed";
  const ips = (await Promise.all((["A", "AAAA"] as const).map((t) => dns(h, t).catch(() => [] as string[])))).flat();
  if (!ips.length) return "dns_failed";
  return ips.every(ipPublico) ? null : "address_not_allowed";
}

export interface Destino { id: string; url: string; segredo: string; segredo_antigo?: string | null }

/** Manda um corpo assinado. Não segue redirecionamento e desiste em 10 segundos. */
export async function mandar(d: Destino, msgId: string, corpo: unknown, dns?: Dns): Promise<{ status: number; texto: string; motivo?: string }> {
  const nao = await recusaEndereco(d.url, dns);
  if (nao) return { status: 0, texto: "", motivo: nao };
  const s = JSON.stringify(corpo), quando = String(Math.floor(Date.now() / 1000));
  if (utf8.encode(s).length > 256 * 1024) return { status: 413, texto: "" };
  const ass = await Promise.all([d.segredo, d.segredo_antigo].filter((x): x is string => !!x).map((x) => assinar(x, msgId, quando, s)));
  try {
    const r = await fetch(d.url, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), body: s,
      headers: { "Content-Type": "application/json", "webhook-id": msgId, "webhook-timestamp": quando, "webhook-signature": ass.join(" "), "X-MCP-Subscription-Id": d.id },
    });
    return { status: r.status, texto: (await r.text()).slice(0, 4000) };
  } catch (e) {
    return { status: 0, texto: "", motivo: (e as Error)?.name === "TimeoutError" ? "timeout" : "connection_failed" };
  }
}

/** Antes de mandar qualquer dado, o endereço devolve um desafio. null: é dele. */
export async function verificar(d: Destino, dns?: Dns): Promise<string | null> {
  const desafio = paraB64(crypto.getRandomValues(new Uint8Array(32)));
  const r = await mandar(d, `msg_verification_${crypto.randomUUID()}`, { type: "verification", challenge: desafio }, dns);
  if (r.motivo) return r.motivo;
  if (r.status < 200 || r.status > 299) return "http_error";
  let v = "";
  try { v = String((JSON.parse(r.texto) as { challenge?: unknown }).challenge ?? ""); } catch { return "challenge_failed"; }
  let dif = v.length ^ desafio.length;
  for (let i = 0; i < desafio.length; i++) dif |= desafio.charCodeAt(i) ^ (v.charCodeAt(i) || 0);
  return dif === 0 ? null : "challenge_failed";
}
