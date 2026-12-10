// Testes do formatador comum (assets/formato.js) e da validação de campos do Sucessório.
// Regra do projeto: valor que não é número nunca aparece como "R$ 0,00" — aparece "—" e o resultado é bloqueado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../assets/formato.js');

test('moeda e porcentagem: NaN, Infinity e indefinido viram "—", nunca zero', () => {
  const avisos = console.warn; console.warn = () => {};
  try {
    for (const v of [NaN, Infinity, -Infinity, undefined, null, '12']) {
      assert.equal(F.brl(v), '—'); assert.equal(F.brl0(v), '—'); assert.equal(F.pct(v), '—'); assert.equal(F.curto(v), '—');
    }
  } finally { console.warn = avisos; }
  assert.equal(F.brl(1234.5).replace(/\s/g, ' '), 'R$ 1.234,50');
  assert.equal(F.brl(0).replace(/\s/g, ' '), 'R$ 0,00');
  assert.equal(F.pct(0.1234), '12,34%');
});

test('primeiroInvalido: acha NaN em qualquer profundidade e ignora Infinity (marcador legítimo dos motores)', () => {
  assert.equal(F.primeiroInvalido({ a: 1, b: [{ c: 2 }, { d: NaN }] }), 'b.1.d');
  assert.equal(F.primeiroInvalido({ cobertura: Infinity, x: [1, 2] }), null);
  const ciclo = { a: 1 }; ciclo.eu = ciclo;
  assert.equal(F.primeiroInvalido(ciclo), null);
});

test('Sucessão: todo percentual lido pela página é validado (campo vazio não chega ao motor como NaN)', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'paginas', 'sucessao.js'), 'utf8');
  const lidos = [...new Set([...js.matchAll(/pctCampo\('([a-zA-Z0-9]+)'\)/g)].map(m => m[1]))];
  const ini = js.indexOf('function errosDeCampo');
  const corpo = js.slice(ini, js.indexOf('\n}\n', ini));
  const validados = new Set([...corpo.matchAll(/'([a-zA-Z0-9]+)'/g)].map(m => m[1]));
  const faltam = lidos.filter(id => !validados.has(id));
  assert.deepEqual(faltam, [], 'campos lidos sem validação: ' + faltam.join(', '));
});
