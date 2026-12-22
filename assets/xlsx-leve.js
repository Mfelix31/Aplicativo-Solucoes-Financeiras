/*
 * Leitor mínimo de planilhas .xlsx, sem biblioteca externa (window.XlsxLeve no navegador; require no Node 18+).
 * Um .xlsx é um zip de arquivos XML: aqui se lê o índice do zip, descompacta só o necessário com o
 * DecompressionStream('deflate-raw') do próprio navegador e devolve as células cruas de cada aba.
 * Lê valores (números, textos e textos compartilhados), não fórmulas nem formatos; datas vêm como número serial do Excel.
 * Limites de segurança: arquivo de até 20 MB, até 60 MB descompactados, até 200 abas e 200 mil linhas por aba.
 * Uso: XlsxLeve.ler(arrayBuffer) → Promise<{ abas: { nome: linhas[][] }, nomes: [...] }>
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.XlsxLeve = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_ARQUIVO = 20e6, MAX_DESCOMPACTADO = 60e6, MAX_ABAS = 200, MAX_LINHAS = 200000;

  /** índice do zip: nome → { metodo, tamanho, tamanhoReal, inicioLocal } */
  function indiceZip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let fim = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    if (fim < 0) throw new Error('o arquivo não é um .xlsx (zip) válido');
    const total = dv.getUint16(fim + 10, true);
    let p = dv.getUint32(fim + 16, true);
    const dec = new TextDecoder('utf-8'), arqs = {};
    for (let k = 0; k < total; k++) {
      if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('índice do zip corrompido');
      const metodo = dv.getUint16(p + 10, true), tamanho = dv.getUint32(p + 20, true), tamanhoReal = dv.getUint32(p + 24, true);
      const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
      arqs[dec.decode(u8.subarray(p + 46, p + 46 + ln))] = { metodo, tamanho, tamanhoReal, local };
      p += 46 + ln + le + lc;
    }
    return arqs;
  }

  async function descompactar(dados) {
    const ds = new DecompressionStream('deflate-raw');
    const leitor = new Blob([dados]).stream().pipeThrough(ds).getReader();
    const partes = []; let n = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      n += value.length;
      if (n > MAX_DESCOMPACTADO) { leitor.cancel(); throw new Error('planilha grande demais'); }
      partes.push(value);
    }
    const out = new Uint8Array(n); let o = 0;
    for (const x of partes) { out.set(x, o); o += x.length; }
    return out;
  }

  /** conteúdo de um arquivo de dentro do zip, como texto (ou null se não existir) */
  async function arquivo(u8, arqs, nome) {
    const a = arqs[nome];
    if (!a) return null;
    if (a.tamanhoReal > MAX_DESCOMPACTADO) throw new Error('planilha grande demais');
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(a.local, true) !== 0x04034b50) throw new Error('zip corrompido');
    const ini = a.local + 30 + dv.getUint16(a.local + 26, true) + dv.getUint16(a.local + 28, true);
    const dados = u8.subarray(ini, ini + a.tamanho);
    const bytes = a.metodo === 0 ? dados : a.metodo === 8 ? await descompactar(dados) : null;
    if (!bytes) throw new Error('compressão não suportada no zip');
    return new TextDecoder('utf-8').decode(bytes);
  }

  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const texto = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] != null ? ENT[e] : m));
  const attr = (tag, nome) => { const m = new RegExp('\\s' + nome + '="([^"]*)"').exec(tag); return m ? texto(m[1]) : null; };
  /** junta o texto de todos os <t> de um trecho (texto rico vem dividido em pedaços) */
  const textos = xml => { let s = ''; xml.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (m, t) => { s += texto(t); return m; }); return s; };
  /** "AB12" → índice da coluna (0 = A) */
  const coluna = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1; let n = 0; for (const c of m[1]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };

  function lerAba(xml, compartilhados) {
    const linhas = [];
    const reLinha = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
    let ml, proxima = 0;
    while ((ml = reLinha.exec(xml))) {
      const rAttr = attr(ml[1], 'r'), ri = rAttr ? parseInt(rAttr, 10) - 1 : proxima;
      proxima = ri + 1;
      if (ri >= MAX_LINHAS) break;
      const linha = [];
      const reCel = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let mc, col = 0;
      while ((mc = reCel.exec(ml[2] || ''))) {
        const ref = attr(mc[1], 'r'), t = attr(mc[1], 't'), corpo = mc[2] || '';
        const ci = ref ? coluna(ref) : col;
        col = ci + 1;
        const mv = /<v>([\s\S]*?)<\/v>/.exec(corpo);
        let v = null;
        if (t === 's') v = mv ? compartilhados[parseInt(mv[1], 10)] : null;
        else if (t === 'inlineStr') v = textos(corpo);
        else if (t === 'str' || t === 'e') v = mv ? texto(mv[1]) : null;
        else if (t === 'b') v = mv ? mv[1] === '1' : null;
        else if (mv) { const n = Number(mv[1]); v = Number.isFinite(n) ? n : texto(mv[1]); }
        if (v != null && ci >= 0 && ci < 16384) linha[ci] = v;
      }
      for (let i = 0; i < linha.length; i++) if (linha[i] === undefined) linha[i] = null;
      linhas[ri] = linha;
    }
    for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = [];
    return linhas;
  }

  /** lê um .xlsx (ArrayBuffer ou Uint8Array) → { abas: { nome: linhas[][] }, nomes } */
  async function ler(buffer) {
    const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (u8.length > MAX_ARQUIVO) throw new Error('arquivo grande demais (mais de 20 MB)');
    const arqs = indiceZip(u8);
    const wb = await arquivo(u8, arqs, 'xl/workbook.xml');
    if (!wb) throw new Error('o arquivo não é uma planilha do Excel (.xlsx)');
    const rels = (await arquivo(u8, arqs, 'xl/_rels/workbook.xml.rels')) || '';
    const alvo = {};
    rels.replace(/<Relationship\b[^>]*>/g, tag => { alvo[attr(tag, 'Id')] = attr(tag, 'Target'); return tag; });
    const ss = (await arquivo(u8, arqs, 'xl/sharedStrings.xml')) || '';
    const compartilhados = [];
    ss.replace(/<si>([\s\S]*?)<\/si>/g, (m, si) => { compartilhados.push(textos(si)); return m; });
    const abas = {}, nomes = [];
    const tags = wb.match(/<sheet\b[^>]*>/g) || [];
    for (const tag of tags.slice(0, MAX_ABAS)) {
      const nome = attr(tag, 'name'), id = attr(tag, 'r:id');
      let alvoAba = alvo[id];
      if (!nome || !alvoAba) continue;
      alvoAba = alvoAba.replace(/^\/?xl\//, '').replace(/^\//, '');
      const xml = await arquivo(u8, arqs, 'xl/' + alvoAba);
      if (xml == null) continue;
      abas[nome] = lerAba(xml, compartilhados);
      nomes.push(nome);
    }
    return { abas, nomes };
  }

  return { ler, coluna };
});
