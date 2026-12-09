/**
 * tests/polen-acesso-imobiliaria.test.mjs
 * ============================================================================
 * Fecha o vazamento cruzado do webhook da Pólen: antes, qualquer ID token
 * Firebase válido abria qualquer `oficinaId` (leitura e escrita de leads de
 * outra imobiliária). Agora:
 *
 *   • dono da própria imobiliária   → acessa;
 *   • corretor/membro da equipe     → acessa a própria imobiliária;
 *   • master da plataforma          → acessa qualquer imobiliária;
 *   • conta de outra imobiliária    → 403 e ZERO escrita em leads;
 *   • sem credencial                → 401.
 *
 * Sem emulador e sem rede: as dependências do handler são injetadas.
 * ============================================================================
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarPolenWebhookHandler, decidirAcessoImobiliaria } from '../api/polen-webhook.js';

const IMOB_A = 'imob_a';
const IMOB_B = 'imob_b';

const respostaMock = () => ({
  statusCode: 0,
  body: null,
  headers: {},
  setHeader(chave, valor) {
    this.headers[chave] = valor;
  },
  status(codigo) {
    this.statusCode = codigo;
    return this;
  },
  json(corpo) {
    this.body = corpo;
    return this;
  },
  end() {
    return this;
  },
});

function montarCenario({ documentos = {}, uid = 'uid_qualquer', claims = {} } = {}) {
  const escritas = [];
  const lidos = [];

  const handler = criarPolenWebhookHandler({
    adminDisponivel: () => true,
    obterDocumento: async (caminho) => {
      lidos.push(caminho);
      return Object.prototype.hasOwnProperty.call(documentos, caminho) ? documentos[caminho] : null;
    },
    listarDocumentos: async () => [],
    criarDocumento: async (caminho, dados) => {
      escritas.push({ tipo: 'criar', caminho, dados });
      return { id: 'gerado', ...dados };
    },
    atualizarDocumento: async (caminho, dados) => {
      escritas.push({ tipo: 'atualizar', caminho, dados });
      return { id: 'existente', ...dados };
    },
    verificarToken: async () => ({ ok: true, uid, claims }),
    fetchImpl: async () => {
      throw new Error('rede bloqueada no teste');
    },
    chamarIA: async () => {
      throw new Error('IA bloqueada no teste');
    },
    env: {},
  });

  return { handler, escritas, lidos };
}

async function chamarWebhook(handler, { oficinaId = IMOB_B, authorization = 'Bearer token-de-teste' } = {}) {
  const res = respostaMock();
  await handler(
    {
      method: 'POST',
      query: { oficinaId },
      headers: authorization ? { authorization } : {},
      body: { telefone: '5534991234567', mensagem: 'Quero saber dos imóveis disponíveis.' },
    },
    res,
  );
  return res;
}

const imobiliaria = (nome, extra = {}) => ({
  nome,
  polenConfig: { ativa: false },
  ...extra,
});

/** Aprovado = passou da autorização (não 401 nem 403). */
function assertAprovado(res, contexto) {
  assert.notEqual(res.statusCode, 401, `${contexto}: não pode recusar credencial válida (401)`);
  assert.notEqual(res.statusCode, 403, `${contexto}: não pode recusar acesso legítimo (403)`);
  assert.ok(
    [200, 422].includes(res.statusCode),
    `${contexto}: esperava 200/422, veio ${res.statusCode} (${JSON.stringify(res.body)})`,
  );
}

/* ---------------------------- decisão pura ------------------------------- */

test('dono acessa a própria imobiliária (uid é o id da imobiliária)', () => {
  const decisao = decidirAcessoImobiliaria({ uid: IMOB_A, claims: {}, oficinaId: IMOB_A, vinculo: {} });
  assert.equal(decisao.ok, true);
  assert.equal(decisao.papel, 'dono');
});

test('dono acessa a própria imobiliária pelo donoUid do cadastro', () => {
  const decisao = decidirAcessoImobiliaria({
    uid: 'uid_dono_a',
    claims: {},
    oficinaId: IMOB_A,
    vinculo: { donoUid: 'uid_dono_a' },
  });
  assert.equal(decisao.ok, true);
  assert.equal(decisao.papel, 'dono');
});

test('corretor acessa a própria imobiliária pelo vínculo do usuário', () => {
  const decisao = decidirAcessoImobiliaria({
    uid: 'uid_corretor_a',
    claims: {},
    oficinaId: IMOB_A,
    vinculo: { oficinaDoUsuario: IMOB_A, papel: 'corretor' },
  });
  assert.equal(decisao.ok, true);
  assert.equal(decisao.papel, 'corretor');
});

test('corretor da equipe acessa a imobiliária mesmo sem oficinaId no usuário', () => {
  const decisao = decidirAcessoImobiliaria({
    uid: 'uid_equipe_a',
    claims: {},
    oficinaId: IMOB_A,
    vinculo: { membroEquipe: true, papel: 'corretor' },
  });
  assert.equal(decisao.ok, true);
  assert.equal(decisao.papel, 'corretor');
});

test('master da plataforma acessa qualquer imobiliária', () => {
  for (const alvo of [IMOB_A, IMOB_B, 'imob_de_outro_dono']) {
    const decisao = decidirAcessoImobiliaria({
      uid: 'uid_master',
      claims: { admin: true },
      oficinaId: alvo,
      vinculo: {},
    });
    assert.equal(decisao.ok, true, `master devia acessar ${alvo}`);
    assert.equal(decisao.papel, 'master');
  }
});

test('conta de outra imobiliária é recusada na decisão pura', () => {
  const decisao = decidirAcessoImobiliaria({
    uid: 'uid_dono_a',
    claims: {},
    oficinaId: IMOB_B,
    vinculo: { donoUid: 'uid_dono_b', oficinaDoUsuario: IMOB_A, papel: 'dono' },
  });
  assert.equal(decisao.ok, false);
  assert.equal(decisao.codigo, 'permission-denied');
});

test('sessão sem uid ou sem imobiliária é recusada', () => {
  assert.equal(decidirAcessoImobiliaria({ uid: '', oficinaId: IMOB_A }).ok, false);
  assert.equal(decidirAcessoImobiliaria({ uid: 'uid_x', oficinaId: '  ' }).codigo, 'unauthenticated');
});

/* ------------------------- webhook ponta a ponta -------------------------- */

test('dono da própria imobiliária passa pelo webhook', async () => {
  const { handler } = montarCenario({
    uid: 'uid_dono_a',
    documentos: {
      'usuarios/uid_dono_a': { oficinaId: IMOB_A, papel: 'dono' },
      [`oficinas/${IMOB_A}`]: imobiliaria('Imobiliária A', { donoUid: 'uid_dono_a' }),
    },
  });

  const res = await chamarWebhook(handler, { oficinaId: IMOB_A });
  assertAprovado(res, 'dono da própria imobiliária');
});

test('corretor da própria imobiliária passa pelo webhook', async () => {
  const { handler } = montarCenario({
    uid: 'uid_corretor_a',
    documentos: {
      'usuarios/uid_corretor_a': { oficinaId: IMOB_A, papel: 'corretor' },
      [`oficinas/${IMOB_A}`]: imobiliaria('Imobiliária A', { donoUid: 'uid_dono_a' }),
    },
  });

  const res = await chamarWebhook(handler, { oficinaId: IMOB_A });
  assertAprovado(res, 'corretor da própria imobiliária');
});

test('master da plataforma passa pelo webhook em imobiliária alheia', async () => {
  const { handler } = montarCenario({
    uid: 'uid_master',
    claims: { admin: true },
    documentos: {
      [`oficinas/${IMOB_B}`]: imobiliaria('Imobiliária B', { donoUid: 'uid_dono_b' }),
    },
  });

  const res = await chamarWebhook(handler, { oficinaId: IMOB_B });
  assertAprovado(res, 'master da plataforma');
});

test('conta de outra imobiliária recebe 403 e não escreve nada em leads', async () => {
  const { handler, escritas } = montarCenario({
    uid: 'uid_dono_a',
    documentos: {
      'usuarios/uid_dono_a': { oficinaId: IMOB_A, papel: 'dono' },
      [`oficinas/${IMOB_A}`]: imobiliaria('Imobiliária A', { donoUid: 'uid_dono_a' }),
      [`oficinas/${IMOB_B}`]: imobiliaria('Imobiliária B', { donoUid: 'uid_dono_b' }),
    },
  });

  const res = await chamarWebhook(handler, { oficinaId: IMOB_B });

  assert.equal(res.statusCode, 403, `esperava 403, veio ${res.statusCode}`);
  assert.match(String(res.body?.error || ''), /Acesso negado a esta imobiliária/);
  assert.equal(escritas.length, 0, 'cross-tenant não pode criar nem atualizar lead');
});

test('webhook sem credencial continua respondendo 401', async () => {
  const { handler, escritas } = montarCenario({
    uid: 'uid_dono_a',
    documentos: { [`oficinas/${IMOB_A}`]: imobiliaria('Imobiliária A') },
  });

  const res = await chamarWebhook(handler, { oficinaId: IMOB_A, authorization: '' });

  assert.equal(res.statusCode, 401);
  assert.equal(res.body?.error, 'Não autorizado');
  assert.equal(escritas.length, 0);
});

test('diagnóstico GET continua aberto e sem dado pessoal', async () => {
  const { handler } = montarCenario({ documentos: {} });
  const res = respostaMock();

  await handler({ method: 'GET', query: { oficinaId: IMOB_A }, headers: {} }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body?.servico, 'polen-webhook');
  const corpo = JSON.stringify(res.body);
  assert.doesNotMatch(corpo, /clienteNome|clienteWhatsApp|leads_imobi/);
});
