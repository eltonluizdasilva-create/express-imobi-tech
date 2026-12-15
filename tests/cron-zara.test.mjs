import test from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import cronZara, { filtrarOficinasAtivas } from '../api/cron-zara.js';

function respostaFake() {
  return {
    statusCode: 0,
    headers: {},
    setHeader(nome, valor) { this.headers[nome] = valor; },
    status(codigo) { this.statusCode = codigo; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('cron Zara aceita somente GET', async () => {
  const anterior = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  const res = respostaFake();

  await cronZara({ method: 'POST', headers: {} }, res);

  if (anterior === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = anterior;
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('cron Zara falha fechado sem segredo e rejeita token inválido', async () => {
  const anterior = process.env.CRON_SECRET;
  const resSemSegredo = respostaFake();
  delete process.env.CRON_SECRET;
  await cronZara({ method: 'GET', headers: {} }, resSemSegredo);

  process.env.CRON_SECRET = 'segredo-de-teste';
  const resTokenInvalido = respostaFake();
  await cronZara({ method: 'GET', headers: { authorization: 'Bearer incorreto' } }, resTokenInvalido);

  if (anterior === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = anterior;
  assert.equal(resSemSegredo.statusCode, 503);
  assert.equal(resTokenInvalido.statusCode, 401);
});

test('cron Zara enumera somente oficinas ativas', () => {
  const resultado = filtrarOficinasAtivas([
    { id: 'ativa' },
    { id: 'desativada', ativo: false },
    { id: 'cancelada', status: 'cancelado' },
    { id: 'suspensa', status: 'suspenso' },
  ]);
  assert.deepEqual(resultado.map((oficina) => oficina.id), ['ativa']);
});
