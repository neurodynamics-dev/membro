/* ============================================================
   cartao.ts — o tracker: um cartão com dados, desenho e movimento.

   Os DADOS são os mesmos em qualquer assistente. O DESENHO sai de
   uma função só, desenharCartao(), usada em dois lugares:
     . dentro do Claude e do ChatGPT, como MCP App (a página de
       paginaDoCartao(), servida no recurso URI_CARTAO), com botões
       que chamam as ferramentas do SOMA;
     . como HTML pronto, para o assistente que monta a própria
       página no chat.
   Por isso as funções da parte "vai para a página" são JavaScript
   puro: elas entram na página por toString(). Não podem usar nada
   que não esteja na lista PARA_A_PAGINA.

   Visual: a marca de dezembro de 2026 (brand, _biblioteca/
   proposta-marca). Campo de cor com luz, sinal em pontos, cada
   informação na sua superfície, caixa de frase, Synapse uma vez.
   ============================================================ */

export const URI_CARTAO = "ui://soma/cartao-2.html"; // o assistente guarda a página pelo endereço: mudou o desenho, muda o número
export const MIME_CARTAO = "text/html;profile=mcp-app";

export const TIPOS_CARTAO = ["ticket", "prazo", "checklist", "agenda", "status"] as const;
export type TipoCartao = typeof TIPOS_CARTAO[number];
export type EstadoContagem = "futuro" | "em_andamento" | "vencido" | "sem_data";

export interface Campo { rotulo: string; valor: string; calculado?: boolean }
export interface Item { id: string; texto: string; feito: boolean; hora?: string; data?: string }
export interface Etapa { texto: string; estado: "feito" | "atual" | "pendente"; detalhe?: string }
export interface Contagem { estado: EstadoContagem; dias: number | null; horas: number | null; texto: string | null }
export interface Cartao {
  tracker_id?: string; tipo: TipoCartao; titulo: string; olho: string; descricao: string | null;
  data_inicio: string | null; data_fim: string | null; dia_inteiro?: boolean; local: string | null; participante: string | null;
  campos: Campo[]; itens: Item[]; etapas: Etapa[]; nota: string | null; cor: string; labbio: boolean;
  contagem: Contagem; link: string | null;
  /** O convite que se responde no próprio cartão. */
  convite?: { evento_id: string; resposta: string | null };
  criado_em?: string; atualizado_em?: string;
}

/** Os campos de cor de _biblioteca/proposta-marca (brand): a base, a luz no canto, a sombra e o tom claro. */
export const FAMILIAS: Record<string, { base: string; luz: string; sombra: string; claro: string; assunto: string }> = {
  cortex: { base: "#00594F", luz: "#2C9384", sombra: "#00352F", claro: "#E3EFEC", assunto: "a instituição" },
  void: { base: "#050807", luz: "#00594F", sombra: "#00352F", claro: "#E8EDEB", assunto: "a instituição, em fundo escuro" },
  ion: { base: "#0E5750", luz: "#2B9C90", sombra: "#073833", claro: "#D9F7F2", assunto: "agenda e projetos" },
  retina: { base: "#142A75", luz: "#3456E3", sombra: "#0D1C52", claro: "#E0E6FC", assunto: "pesquisa" },
  neuron: { base: "#1F4A22", luz: "#5AA65E", sombra: "#102E13", claro: "#E4F2E3", assunto: "pessoas e processo seletivo" },
  nexo: { base: "#251C66", luz: "#5A4ED4", sombra: "#17104A", claro: "#E7E5FA", assunto: "acessos" },
  dendrito: { base: "#3B2A7A", luz: "#7C67D9", sombra: "#21164D", claro: "#EEE8FE", assunto: "treinamentos" },
  ritmo: { base: "#6B2E08", luz: "#D9712F", sombra: "#451B02", claro: "#FFEDE0", assunto: "LABBIO e patrimônio" },
  lumen: { base: "#5C4300", luz: "#A8830A", sombra: "#3A2A00", claro: "#FFF9D6", assunto: "prazos" },
  glia: { base: "#38483F", luz: "#6E8577", sombra: "#222D27", claro: "#E9EFEA", assunto: "documentos" },
  plexo: { base: "#7A1C48", luz: "#CE4C86", sombra: "#4C0E2B", claro: "#FFE6F0", assunto: "publicações e marca" },
  iris: { base: "#5C2168", luz: "#A855B9", sombra: "#381041", claro: "#F8E7FC", assunto: "agentes de IA" },
  impulso: { base: "#7F1722", luz: "#D23F4C", sombra: "#520C14", claro: "#FFE4E6", assunto: "alerta" },
};

/* ---------------- datas ---------------- */

/** Uma data ISO em -03:00 (São Paulo não tem horário de verão desde 2019), ou null se não for data. */
export function isoSP(v: string, fimDoDia = false): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(v.trim());
  if (!m) return null;
  const hora = m[2] ? `${m[2]}:${m[3] ?? "00"}` : fimDoDia ? "23:59:59" : "00:00:00";
  const fuso = m[4] ? (m[4] === "Z" ? "Z" : m[4].includes(":") ? m[4] : `${m[4].slice(0, 3)}:${m[4].slice(3)}`) : "-03:00";
  const t = Date.parse(`${m[1]}T${hora}${fuso}`);
  // 2026-02-31 não vira 3 de março
  if (isNaN(t) || new Date(`${m[1]}T12:00:00Z`).toISOString().slice(0, 10) !== m[1]) return null;
  return new Date(t - 3 * 3600e3).toISOString().slice(0, 19) + "-03:00";
}

/* ============================================================
   VAI PARA A PÁGINA (JavaScript puro, só o que está em PARA_A_PAGINA)
   ============================================================ */

export function escHtml(s: unknown): string {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** O dia civil em São Paulo, AAAA-MM-DD. */
export function diaSP(ms: number): string {
  return new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);
}

/** A contagem até a data, durante e depois. Dias são dias do calendário, não blocos de 24 horas. */
export function contar(inicio: string | null, fim: string | null, agora: number): Contagem {
  if (!inicio) return { estado: "sem_data", dias: null, horas: null, texto: null };
  const i = Date.parse(inicio), f = fim ? Date.parse(fim) : i;
  const dias = (a: number, b: number) => Math.round((Date.parse(diaSP(b)) - Date.parse(diaSP(a))) / 864e5);
  if (agora < i) {
    const d = dias(agora, i);
    return { estado: "futuro", dias: d, horas: Math.floor((i - agora) / 3600e3), texto: d === 0 ? "é hoje" : d === 1 ? "é amanhã" : "faltam " + d + " dias" };
  }
  if (agora < f) {
    // o dia inteiro de hoje é "hoje", não "em andamento"
    const inteiro = diaSP(i) === diaSP(f) && f - i > 86e6;
    return { estado: "em_andamento", dias: dias(agora, f), horas: Math.floor((f - agora) / 3600e3), texto: inteiro ? "é hoje" : "em andamento" };
  }
  const d = dias(f, agora);
  return { estado: "vencido", dias: d, horas: Math.floor((agora - f) / 3600e3), texto: d === 0 ? "encerrou hoje" : d === 1 ? "encerrou ontem" : "encerrou há " + d + " dias" };
}

/** Quando, por extenso e sem repetir o que já se disse: "qua., 30 de dezembro, 9:00 a 12:00". */
export function quandoCartao(inicio: string | null, fim: string | null, agora: number): string | null {
  if (!inicio) return null;
  const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const SEM = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];
  const de = (iso: string) => {
    const s = new Date(Date.parse(iso) - 3 * 3600e3);
    return { dia: s.getUTCDate(), mes: s.getUTCMonth(), ano: s.getUTCFullYear(), sem: s.getUTCDay(), h: s.getUTCHours(), m: s.getUTCMinutes(), chave: s.toISOString().slice(0, 10) };
  };
  const a = de(inicio), b = fim ? de(fim) : null, anoHoje = Number(diaSP(agora).slice(0, 4));
  const ano = (x: { ano: number }) => x.ano !== anoHoje ? " de " + x.ano : "";
  const hora = (x: { h: number; m: number }) => x.h + ":" + String(x.m).padStart(2, "0");
  const beira = (x: { h: number; m: number }) => (x.h === 0 && x.m === 0) || (x.h === 23 && x.m === 59);
  if (b && b.chave !== a.chave) {
    const mesmoMes = a.mes === b.mes && a.ano === b.ano;
    return a.dia + (mesmoMes ? "" : " de " + MES[a.mes] + (a.ano !== b.ano ? ano(a) : "")) + " a " + b.dia + " de " + MES[b.mes] + ano(b);
  }
  const dia = SEM[a.sem] + ", " + a.dia + " de " + MES[a.mes] + ano(a);
  if (beira(a) && (!b || beira(b))) return dia;
  return dia + ", " + hora(a) + (b && b.chave === a.chave && !beira(b) && hora(b) !== hora(a) ? " a " + hora(b) : "");
}

/** O quanto a luz pode entrar sobre a base sem o branco cair de 4,5:1 (há texto em cima dela). */
export function forcaDaLuz(base: string, luz: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c: number[]) => {
    const v = c.map((x) => x / 255).map((x) => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4));
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2];
  };
  const b = rgb(base), l = rgb(luz);
  let f = 1;
  while (f > 0 && 1.05 / (lum(b.map((v, i) => v + (l[i] - v) * f)) + .05) < 4.5) f -= .05;
  return Math.max(0, +f.toFixed(2));
}

/** O sinal em pontos, em colunas: cada uma pulsa um pouco depois da anterior, e a onda anda. */
export function pontosDoCartao(semente: number): string {
  const w = 480, h = 150, passo = 12, s = semente * 7.3;
  let g = "";
  for (let x = passo / 2, n = 0; x < w; x += passo, n++) {
    let d = "";
    const u = x / w, c = .5 + .22 * Math.sin(u * 5.2 + s) + .1 * Math.sin(u * 11 + s * 2.1);
    for (let y = passo / 2; y < h; y += passo) {
      const k = Math.max(0, 1 - Math.abs(y / h - c) / (.3 + .12 * Math.sin(u * 3 + s)));
      const r = (Math.pow(k, 1.6) * .42 + .045) * passo;
      if (r > .7) d += "<circle cx='" + x + "' cy='" + y + "' r='" + r.toFixed(1) + "' opacity='" + (.14 + .6 * k * (.35 + .65 * u)).toFixed(2) + "'/>";
    }
    g += "<g style='animation-delay:" + (n * -.16).toFixed(2) + "s'>" + d + "</g>";
  }
  return "<svg class='pontos' viewBox='0 0 480 150' preserveAspectRatio='xMidYMid slice' fill='#fff' aria-hidden='true'>" + g + "</svg>";
}

/**
 * O miolo do cartão em HTML. op.vivo: há como chamar as ferramentas (o cartão está dentro do assistente).
 * op.logo e op.labbio: os endereços das marcas; op.familia: as cores.
 */
export function desenharCartao(d: any, op: any): string {
  const e = escHtml, agora = op.agora, cont = contar(d.data_inicio, d.data_fim, agora), f = op.familia;
  const itens = d.itens || [], etapas = d.etapas || [], tipo = d.tipo;
  const luz = "color-mix(in srgb," + f.luz + " " + Math.round(forcaDaLuz(f.base, f.luz) * 100) + "%," + f.base + ")";
  const semente = String(d.titulo || "").length % 9 + 1;
  const bloco = (cls: string, h: string) => "<section class='b " + cls + "'>" + h + "</section>";

  let alto = "<header class='campo' style='--base:" + f.base + ";--luz:" + luz + ";--sombra:" + f.sombra + "'>" + pontosDoCartao(semente) +
    "<div class='topo'><span class='marcas'><img src='" + e(op.logo) + "' alt='NeuroDynamics' height='15'>" +
    (d.labbio ? "<i></i><img src='" + e(op.labbio) + "' alt='lab·bio' height='20'>" : "") + "</span>" +
    (d.olho ? "<span class='olho'>" + e(d.olho) + "</span>" : "") + "</div><div class='tit'>" +
    (cont.texto && tipo !== "prazo" ? "<p class='conta'><b class='agora" + (cont.estado === "vencido" ? " foi" : "") + "'></b><span>" + (tipo === "status" || tipo === "checklist" ? "Prazo: " + e(cont.texto) : e(cont.texto[0].toUpperCase() + cont.texto.slice(1))) + "</span></p>" : "") +
    "<h1>" + e(d.titulo) + "</h1>" + (d.descricao ? "<p class='desc'>" + e(d.descricao) + "</p>" : "") + "</div></header>";

  // prazo: o número grande e a barra, cheia no que passou e hachurada no que falta
  if (tipo === "prazo" && cont.estado !== "sem_data") {
    const porHora = cont.estado === "futuro" && (cont.horas || 0) < 24;
    const n = cont.estado === "vencido" ? null : porHora ? cont.horas : cont.dias;
    const un = porHora ? (n === 1 ? "hora" : "horas") : (n === 1 ? "dia" : "dias");
    let barra = "";
    if (d.criado_em && cont.estado !== "vencido") {
      const a = Date.parse(d.criado_em), b = Date.parse(d.data_fim && cont.estado === "em_andamento" ? d.data_fim : d.data_inicio);
      const p = b > a ? Math.min(100, Math.max(3, Math.round((agora - a) / (b - a) * 100))) : 100;
      barra = "<div class='barra' role='img' aria-label='" + p + "% do tempo já passou'><i style='width:" + p + "%'></i></div>";
    }
    alto += bloco("num", (n == null ? "<p class='frase'>" + e(cont.texto![0].toUpperCase() + cont.texto!.slice(1)) + "</p>"
      : n === 0 ? "<p class='frase'>Menos de uma hora</p>" : "<p class='grande'>" + n + "<small>" + un + "</small></p>") + barra);
  }

  // "Faltam" já está no alto (ou no número); no cartão não se repete
  const campos = (d.campos || []).filter((c: any) => !(c.calculado && c.rotulo === "Faltam")).map((c: any) =>
    c.calculado && c.rotulo === "Quando" ? { rotulo: "Quando", valor: quandoCartao(d.data_inicio, d.data_fim, agora) } : c);
  if (campos.length) {
    alto += "<dl class='campos'>" + campos.map((c: any) => "<div class='b" + (String(c.valor).length > 22 ? " largo" : "") + "'><dt>" + e(c.rotulo) + "</dt><dd>" + e(c.valor) + "</dd></div>").join("") + "</dl>";
  }

  if (itens.length && tipo === "agenda") {
    let dia = "";
    alto += bloco("lista", itens.map((i: any) => {
      const muda = i.data && i.data !== dia;
      if (muda) dia = i.data;
      return (muda ? "<h2>" + e(quandoCartao(i.data + "T00:00:00-03:00", null, agora)) + "</h2>" : "") +
        "<div class='comp" + (i.feito ? " feito" : "") + "'><time>" + e(i.hora || "Dia todo") + "</time><span>" + e(i.texto) + "</span></div>";
    }).join(""));
  } else if (itens.length) {
    const feitos = itens.filter((i: any) => i.feito).length;
    alto += bloco("lista", itens.map((i: any) =>
      "<button type='button' class='item' role='checkbox' aria-checked='" + (i.feito ? "true" : "false") + "' data-item='" + e(i.id) + "'><b></b><span>" + e(i.texto) + "</span></button>").join("") +
      "<p class='pe'>" + feitos + " de " + itens.length + (itens.length === 1 ? " feito" : " feitos") + "</p>");
  }
  if (etapas.length) {
    const nome: any = { feito: "Feito", atual: "Agora", pendente: "Depois" };
    alto += bloco("etapas", "<ol>" + etapas.map((t: any) => "<li class='" + e(t.estado) + "'><b></b><div><span class='so-leitor'>" + nome[t.estado] + ": </span>" + e(t.texto) +
      (t.detalhe ? "<small>" + e(t.detalhe) + "</small>" : "") + "</div></li>").join("") + "</ol>");
  }
  if (d.nota) alto += "<section class='b nota' style='--claro:" + f.claro + ";--base:" + f.base + "'>" + e(d.nota) + "</section>";
  if (tipo === "ticket" && d.participante) alto += "<section class='b canhoto'><span>Participante</span><strong>" + e(d.participante) + "</strong></section>";

  if (d.convite && op.vivo) {
    alto += "<div class='resposta' role='group' aria-label='Sua resposta ao convite'>" + [["vou", "Vou"], ["talvez", "Talvez"], ["nao", "Não vou"]].map((r) =>
      "<button type='button' data-resposta='" + r[0] + "' aria-pressed='" + (d.convite.resposta === r[0]) + "'>" + r[1] + "</button>").join("") + "</div>";
  }
  if (d.link) alto += "<a class='abrir' href='" + e(d.link) + "' target='_blank' rel='noopener'>Abrir no SOMA</a>";
  return alto + "<p class='aviso' role='status' hidden></p>";
}

/** A conversa com o assistente (MCP Apps, JSON-RPC por postMessage) e os toques no cartão. */
export function ligarCartao(FAM: any, op: any, pronto: any): void {
  const raiz: any = document.getElementById("cartao"), pai = window.parent;
  let d = pronto, vivo = false, seq = 0;
  const espera: any = {};
  const enviar = (m: any) => pai.postMessage(Object.assign({ jsonrpc: "2.0" }, m), "*");
  const pedir = (method: string, params: any) => new Promise((ok, no) => {
    const id = ++seq;
    espera[id] = { ok, no };
    enviar({ id, method, params });
  });
  const familia = (x: any) => FAM[x.cor] || FAM.cortex;
  const desenhar = () => {
    const foco: any = document.activeElement, quem = foco && foco.dataset ? foco.dataset.item || foco.dataset.resposta : null;
    raiz.innerHTML = desenharCartao(d, { agora: Date.now(), vivo, logo: op.logo, labbio: op.labbio, familia: familia(d) });
    // no redesenho o cartão não entra de novo, e o foco fica onde estava
    setTimeout(() => raiz.classList.add("pronto"), 700);
    raiz.querySelectorAll("img").forEach((i: any) => { i.onerror = () => i.replaceWith(document.createTextNode(i.alt)); });
    if (quem) [...raiz.querySelectorAll("button")].find((b: any) => (b.dataset.item || b.dataset.resposta) === quem)?.focus();
  };
  const avisar = (t: string) => {
    const a = raiz.querySelector(".aviso");
    if (a) { a.textContent = t; a.hidden = !t; }
  };
  const receber = (r: any) => {
    const s = r && (r.structuredContent || {}), novo = s.cartao || (s.tipo && s.titulo && s.contagem ? s : null);
    if (novo && !r.isError) { d = novo; desenhar(); return true; }
    if (!d) {
      const t = ((r && r.content) || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
      raiz.innerHTML = "<section class='b frase-so'></section>";
      raiz.firstChild.textContent = r && r.isError ? t : "Pronto.";
    }
    return false;
  };
  const chamar = (name: string, args: any) => pedir("tools/call", { name, arguments: args }).then((r: any) => {
    if (r.isError) throw new Error((r.content && r.content[0] && r.content[0].text) || "O SOMA recusou.");
    return r;
  });
  const contarAoModelo = (texto: string) => { pedir("ui/update-model-context", { content: [{ type: "text", text: texto }] }).catch(() => {}); };
  const tema = (c: any) => { if (c && c.theme) document.documentElement.dataset.tema = c.theme === "dark" ? "escuro" : "claro"; };

  // o cartão não amplia: pinça e Ctrl com a roda ficam parados; rolar segue
  const parar = (ev: any) => ev.preventDefault(), firme = { passive: false };
  ["gesturestart", "gesturechange"].forEach((n) => document.addEventListener(n, parar, firme));
  document.addEventListener("touchmove", (ev: any) => { if (ev.touches.length > 1) ev.preventDefault(); }, firme);
  document.addEventListener("wheel", (ev: any) => { if (ev.ctrlKey || ev.metaKey) ev.preventDefault(); }, firme);

  raiz.addEventListener("click", (ev: any) => {
    const b = ev.target.closest("[data-item],[data-resposta],.abrir");
    if (!b) return;
    if (b.classList.contains("abrir")) {
      if (!vivo) return;
      ev.preventDefault();
      pedir("ui/open-link", { url: b.href }).catch(() => avisar("Não foi possível abrir. O endereço é " + b.href));
      return;
    }
    if (b.dataset.item != null) {
      const i = d.itens.find((x: any) => String(x.id) === b.dataset.item), era = i.feito;
      i.feito = !era;
      desenhar();
      if (!vivo || !d.tracker_id) return;
      chamar("atualizar_tracker", { tracker_id: d.tracker_id, marcar: [{ id: i.id, feito: i.feito }], imagem: false }).then((r: any) => {
        const n = r.structuredContent;
        if (n && n.atualizado_em) d.atualizado_em = n.atualizado_em;
        if (n && n.avisos && n.avisos.length) avisar(n.avisos[0]);
        contarAoModelo("No tracker " + d.titulo + ", a pessoa " + (i.feito ? "marcou" : "desmarcou") + ": " + i.texto);
      }).catch((x: any) => { i.feito = era; desenhar(); avisar("Não foi possível salvar: " + x.message); });
      return;
    }
    const r = b.dataset.resposta, era = d.convite.resposta;
    if (r === era) return;
    d.convite.resposta = r;
    desenhar();
    chamar("responder_convite", { evento_id: d.convite.evento_id, resposta: r }).then(() => {
      avisar("Resposta enviada.");
      contarAoModelo("A pessoa respondeu ao convite " + d.titulo + ": " + b.textContent);
    }).catch((x: any) => { d.convite.resposta = era; desenhar(); avisar("Não foi possível responder: " + x.message); });
  });

  // a contagem anda sozinha; a tela só é refeita quando o texto muda
  let texto = "";
  setInterval(() => {
    if (!d || !d.data_inicio) return;
    const c = contar(d.data_inicio, d.data_fim, Date.now()), t = String(c.texto) + (d.tipo === "prazo" ? c.horas : "");
    if (texto && t !== texto) desenhar();
    texto = t;
  }, 30000);

  if (d) desenhar();
  if (pai === window) return;
  window.addEventListener("message", (ev: any) => {
    const m = ev.data;
    if (ev.source !== pai || !m || m.jsonrpc !== "2.0") return;
    if (m.id != null && !m.method) {
      const p = espera[m.id];
      delete espera[m.id];
      if (p) m.error ? p.no(new Error(m.error.message || "sem resposta")) : p.ok(m.result);
      return;
    }
    if (m.method === "ui/notifications/tool-result") receber(m.params);
    else if (m.method === "ui/notifications/tool-cancelled") receber({ isError: true, content: [{ type: "text", text: "Cancelado." }] });
    else if (m.method === "ui/notifications/host-context-changed") tema(m.params);
    if (m.id != null) enviar({ id: m.id, result: {} }); // ping e ui/resource-teardown
  });
  pedir("ui/initialize", { appInfo: { name: "soma-cartao", version: "1" }, appCapabilities: { availableDisplayModes: ["inline"] }, protocolVersion: "2026-01-26" }).then((r: any) => {
    tema(r && r.hostContext);
    vivo = !(r && r.hostCapabilities) || !!r.hostCapabilities.serverTools;
    enviar({ method: "ui/notifications/initialized" });
    if (d) desenhar();
    const medir = () => enviar({ method: "ui/notifications/size-changed", params: { height: Math.ceil(raiz.getBoundingClientRect().height) } });
    new ResizeObserver(medir).observe(raiz);
    medir();
  }).catch(() => {});
}

const PARA_A_PAGINA = [escHtml, diaSP, contar, quandoCartao, forcaDaLuz, pontosDoCartao, desenharCartao, ligarCartao];

/* ============================================================
   A PÁGINA
   ============================================================ */

const ESTILO = `
:root{--mesa:#E8EDEB;--sup:#FCFDFC;--tinta:#0B1210;--tinta2:#35403C;--tinta3:#56615D;--linha:#D5DCD9;--acao:#00594F;--sobre:#fff;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-tema=claro]){--mesa:#0E1614;--sup:#18211E;--tinta:#EEF3F1;--tinta2:#C6D0CC;--tinta3:#9AA5A1;--linha:#2B3632;--acao:#93E8DB;--sobre:#0B1210;color-scheme:dark}}
:root[data-tema=escuro]{--mesa:#0E1614;--sup:#18211E;--tinta:#EEF3F1;--tinta2:#C6D0CC;--tinta3:#9AA5A1;--linha:#2B3632;--acao:#93E8DB;--sobre:#0B1210;color-scheme:dark}
*{box-sizing:border-box;margin:0}
/* sem zoom: o iOS ignora o viewport, então o toque também só rola, e ligarCartao segura a pinça */
html{touch-action:pan-x pan-y;overflow-x:hidden}
body{background:transparent;color:var(--tinta);font:400 14px/1.45 'Instrument Sans',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-text-size-adjust:100%}
#cartao{max-width:480px;background:var(--mesa);border-radius:14px;padding:6px;display:grid;gap:6px;overflow-wrap:anywhere}
#cartao:empty{min-height:120px}
.campo{position:relative;isolation:isolate;overflow:hidden;border-radius:10px;color:#fff;padding:16px;min-height:212px;display:flex;flex-direction:column;justify-content:space-between;gap:56px;background:radial-gradient(95% 80% at 92% 0%,var(--luz),transparent 70%),radial-gradient(90% 80% at 0% 100%,var(--sombra),transparent 72%),var(--base)}
.pontos{position:absolute;inset:34px 0 auto;width:100%;height:112px;z-index:-1;-webkit-mask:linear-gradient(transparent,#000 24%,#000 62%,transparent);mask:linear-gradient(transparent,#000 24%,#000 62%,transparent)}
.topo{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:12px;font-weight:500}
.marcas{display:flex;align-items:center;gap:10px;flex:none}.marcas img{display:block}.marcas i{width:1px;height:18px;background:rgba(255,255,255,.5)}
.olho{text-align:right;min-width:0}
.conta{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:500;margin-bottom:6px}
.agora{width:8px;height:8px;border-radius:50%;background:#CEDC00;flex:none}.agora.foi{background:rgba(255,255,255,.6)}
h1{font:450 26px/1.04 Archivo,'Helvetica Neue',Arial,sans-serif;letter-spacing:-.035em;text-wrap:balance}
.desc{margin-top:8px;opacity:.9}
.b{background:var(--sup);border-radius:10px;padding:12px 14px;min-width:0}
.campos{display:flex;flex-wrap:wrap;gap:6px}.campos>div{flex:1 1 118px}.campos .largo{flex-basis:100%}
dt,.canhoto span,.pe,small{font-size:12px;color:var(--tinta3)}dd{font-weight:500}
.num .grande{font:350 64px/1 Archivo,'Helvetica Neue',Arial,sans-serif;letter-spacing:-.05em;font-variant-numeric:tabular-nums}
.num .grande small{font:400 15px 'Instrument Sans',system-ui,sans-serif;letter-spacing:0;margin-left:8px}
.frase{font:450 22px/1.15 Archivo,'Helvetica Neue',Arial,sans-serif;letter-spacing:-.03em}
.barra{margin-top:12px;height:10px;border-radius:5px;overflow:hidden;background:repeating-linear-gradient(115deg,var(--tinta3) 0 1px,transparent 1px 5px)}
.barra i{display:block;height:100%;background:var(--acao);transform-origin:0 0}
.lista{padding:4px}
button,.abrir{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.item{display:flex;gap:11px;align-items:center;width:100%;min-height:44px;padding:9px 10px;text-align:left;border-radius:8px}
.item b{width:20px;height:20px;flex:none;border-radius:5px;box-shadow:inset 0 0 0 1.5px var(--tinta3);display:grid;place-items:center}
.item b::after{content:'';width:10px;height:5px;border:solid var(--sobre);border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg) scale(0);transition:transform .18s}
.item[aria-checked=true] b{background:var(--acao);box-shadow:none}.item[aria-checked=true] b::after{transform:translateY(-1px) rotate(-45deg)}
.item[aria-checked=true] span,.feito span{color:var(--tinta3);text-decoration:line-through}
.pe{padding:6px 10px 8px}
h2{font-size:12px;font-weight:500;color:var(--tinta3);padding:10px 10px 2px}
.comp{display:grid;grid-template-columns:64px 1fr;gap:10px;padding:9px 10px}.comp time{color:var(--tinta3);font-variant-numeric:tabular-nums}.comp+.comp{border-top:1px solid var(--linha)}
ol{list-style:none;padding:2px 0}
li{display:grid;grid-template-columns:14px 1fr;gap:12px;padding-bottom:14px;position:relative}li:last-child{padding-bottom:0}
li b{width:14px;height:14px;margin-top:3px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--tinta3)}
li:not(:last-child)::before{content:'';position:absolute;left:6px;top:20px;bottom:0;width:2px;background:repeating-linear-gradient(var(--tinta3) 0 2px,transparent 2px 5px)}
li.feito::before{background:var(--acao)!important}li.feito b{background:var(--acao);box-shadow:none}
li.atual b{box-shadow:inset 0 0 0 4px var(--acao)}li.atual div{font-weight:500}li.pendente div{color:var(--tinta2)}
li small{display:block;font-weight:400}
.nota{background:var(--claro);color:var(--base)}:root[data-tema=escuro] .nota{background:var(--base);color:#fff}@media (prefers-color-scheme:dark){:root:not([data-tema=claro]) .nota{background:var(--base);color:#fff}}
.canhoto{position:relative;display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-top:6px}
.canhoto::before{content:'';position:absolute;left:10px;right:10px;top:-6.5px;border-top:1.5px dashed var(--tinta3)}
.canhoto strong{font-weight:500;text-align:right}
.resposta{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.resposta button{min-height:44px;border-radius:8px;background:var(--sup);font-weight:500}
.resposta button[aria-pressed=true]{background:var(--acao);color:var(--sobre)}
.abrir{display:flex;align-items:center;justify-content:center;min-height:44px;border-radius:8px;background:var(--sup);font-weight:500;text-decoration:none}
.aviso{padding:4px 10px 6px;font-size:13px;color:var(--tinta2)}
:focus-visible{outline:2px solid var(--acao);outline-offset:2px}
@media (hover:hover){.item:hover,.resposta button:not([aria-pressed=true]):hover,.abrir:hover{background:var(--mesa)}.resposta button:not([aria-pressed=true]):hover,.abrir:hover{box-shadow:inset 0 0 0 1px var(--linha)}}
.so-leitor{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media (prefers-reduced-motion:no-preference){
.pontos g{animation:onda 4.8s ease-in-out infinite}
@keyframes onda{0%,100%{opacity:.55}50%{opacity:1}}
#cartao:not(.pronto)>*{animation:entra .45s cubic-bezier(.2,.7,.2,1) backwards}
#cartao:not(.pronto)>:nth-child(2){animation-delay:.06s}#cartao:not(.pronto)>:nth-child(n+3){animation-delay:.12s}
@keyframes entra{from{opacity:0;transform:translateY(8px)}}
#cartao:not(.pronto) .barra i{animation:enche .9s .2s cubic-bezier(.2,.7,.2,1) backwards}
@keyframes enche{from{transform:scaleX(0)}}
}`;

/** JSON que pode morar dentro de <script>. */
const paraScript = (v: unknown) => JSON.stringify(v ?? null).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** Sem cartão: o recurso do MCP App, que espera os dados. Com cartão: a página pronta, para o assistente que não tem MCP Apps. */
export function paginaDoCartao(portal: string, cartao: Cartao | null = null): string {
  const cores = Object.fromEntries(Object.entries(FAMILIAS).filter(([k]) => !cartao || k === cartao.cor || k === "cortex")
    .map(([k, { base, luz, sombra, claro }]) => [k, { base, luz, sombra, claro }]));
  const letras = cartao ? "" : ["archivo", "instrument-sans"].map((n) =>
    `@font-face{font-family:'${n === "archivo" ? "Archivo" : "Instrument Sans"}';src:url('${portal}/ui/fontes/${n}.woff2') format('woff2');font-weight:100 900;font-display:swap}`).join("");
  const op = { logo: `${portal}/studio/nro-imagotipo-branco.png`, labbio: `${portal}/studio/labbio-curto.png` };
  // esbuild e afins podem dar nome às funções com __name(); aqui ele não faz nada
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>${escHtml(cartao?.titulo ?? "Tracker")}</title><style>${letras}${ESTILO}</style></head>` +
    `<body><main id="cartao"></main><script>var __name=function(f){return f};\n${PARA_A_PAGINA.map(String).join("\n")}\nligarCartao(${paraScript(cores)},${paraScript(op)},${paraScript(cartao)});</script></body></html>`;
}

/** O que a página pode buscar fora: só as letras e as logos, no portal. */
export const metaDoCartao = (portal: string) => ({ ui: { csp: { resourceDomains: [portal], connectDomains: [] }, prefersBorder: false } });

/* ---------------- em texto ---------------- */

const curta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** O tracker em texto puro, para o WhatsApp e para quem não mostra cartão nem imagem. */
export function legendaDoCartao(c: Cartao): string {
  const dias = c.data_inicio ? (c.data_fim && c.data_fim.slice(0, 10) !== c.data_inicio.slice(0, 10)
    ? `${curta(c.data_inicio)} a ${curta(c.data_fim)}` : `${curta(c.data_inicio)}${/T(00:00:00|23:59:59)/.test(c.data_inicio) ? "" : `, ${c.data_inicio.slice(11, 16)}`}`) : null;
  const meus = c.campos.filter((x) => !x.calculado);
  return [
    [`*${c.titulo}*`, c.descricao, [dias, c.contagem.texto].filter(Boolean).join(", "), c.local].filter(Boolean).join("\n"),
    meus.map((x) => `${x.rotulo}: ${x.valor}`).join("\n"),
    c.itens.map((i) => c.tipo === "agenda" ? `${i.data ? `${curta(i.data)} ` : ""}${i.hora ?? "Dia todo"}: ${i.texto}` : `[${i.feito ? "x" : " "}] ${i.texto}`).join("\n"),
    c.etapas.map((t) => `${{ feito: "Feito", atual: "Agora", pendente: "Depois" }[t.estado]}: ${t.texto}`).join("\n"),
    c.nota ?? "", c.link ?? "",
  ].filter(Boolean).join("\n\n");
}
