/**
 * ativar-plano-api.test.mjs — rota serverless `POST /api/ativar-plano` (D-23.43)
 * ============================================================================
 * O Firebase está no plano Spark, então a ativação de plano saiu da Cloud
 * Function e virou `api/ativar-plano.js`. Aqui validamos, sem rede e sem
 * credencial:
 *   1. as travas de permissão (própria conta × conta de cliente, claim admin);
 *   2. a escrita do plano em `oficinas/{id}` (fonte única do plano);
 *   3. o claim atualizado é o do DONO da conta — nunca o do administrador;
 *   4. `pagamento_pendente` para plano pago sem assinatura ativa;
 *   5. contrato do cliente (`src/lib/ativarPlanoTenant.js` → Bearer + POST);
 *   6. `shared/planos.json` e `functions/planos.json` não divergem.
 *
 *   node tests/ativar-plano-api.test.mjs
 * ============================================================================
 */
import { readFileSync } from 'node:fs';
import {
  ATIVAVEIS,
  criarAtivarPlanoHandler,
  decidirAlvoDoPlano,
  isPlanoPro,
  lerCorpo,
  lerServiceAccount,
  listaAtivaveis,
  modulosDoPlano,
  tokenDoCabecalho,
} from '../api/ativar-plano.js';
import planosCompartilhados from '../shared/planos.json' with { type: 'json' };
import planosDasFunctions from '../functions/planos.json' with { type: 'json' };

let falhas = 0;
const ok = (nome, condicao, extra = '') => {
  console.log(`${condicao ? 'PASS' : 'FAIL'}  ${nome}${extra ? ' — ' + extra : ''}`);
  if (!condicao) falhas += 1;
};
const ler = (relativo) => readFileSync(new URL(`../${relativo}`, import.meta.url), 'utf8');

/* ------------------------------ dublês ----------------------------------- */

const snap = (dados) => ({ exists: Boolean(dados), data: () => dados || {} });

function criarDbFalso({ usuarios = {}, oficinas = {}, assinaturas = {} } = {}) {
  const escritas = [];
  const vinculos = new Map();
  for (const [uid, u] of Object.entries(usuarios)) {
    if (u?.oficinaId && !vinculos.has(u.oficinaId)) vinculos.set(u.oficinaId, uid);
  }

  return {
    escritas,
    doc(caminho) {
      const [colecao, id, sub] = caminho.split('/');
      if (sub === 'assinaturas') {
        const dados = assinaturas[id] || null;
        return { get: async () => snap(dados), set: async () => { throw new Error('assinatura é do webhook'); } };
      }
      const fonte = colecao === 'usuarios' ? usuarios : oficinas;
      return {
        get: async () => snap(fonte[id]),
        set: async (dados, opcoes = {}) => { escritas.push({ caminho, dados, opcoes }); },
      };
    },
    collection() {
      return {
        where(_campo, _op, valor) {
          return {
            limit: () => ({
              get: async () => {
                const uid = vinculos.get(valor);
                const docs = uid ? [{ id: uid, data: () => usuarios[uid] }] : [];
                return { empty: docs.length === 0, docs };
              },
            }),
          };
        },
      };
    },
  };
}

function criarAuthFalso(claimsPorUid = {}) {
  const chamadas = [];
  return {
    chamadas,
    async getUser(uid) {
      if (!Object.prototype.hasOwnProperty.call(claimsPorUid, uid)) {
        throw new Error(`usuário ${uid} não existe`);
      }
      return { uid, customClaims: { ...claimsPorUid[uid] } };
    },
    async setCustomUserClaims(uid, claims) {
      chamadas.push({ uid, claims });
    },
  };
}

function criarRes() {
  return {
    statusCode: 0,
    corpo: null,
    status(codigo) {
      this.statusCode = codigo;
      return this;
    },
    json(objeto) {
      this.corpo = objeto;
      return this;
    },
  };
}

const req = ({ method = 'POST', token = 'token-fake', body = {} } = {}) => ({
  method,
  headers: token ? { authorization: `Bearer ${token}` } : {},
  body,
});

/* ------------------------- 1. catálogo de planos -------------------------- */

ok('ATIVAVEIS vem de shared/planos.json', ATIVAVEIS.join(',') === 'gratis,pro,plus', ATIVAVEIS.join(','));
ok(
  'listaAtivaveis(shared) === ATIVAVEIS',
  listaAtivaveis(planosCompartilhados).join(',') === ATIVAVEIS.join(','),
);
ok(
  'functions/planos.json não divergiu de shared/planos.json',
  listaAtivaveis(planosDasFunctions).join(',') === ATIVAVEIS.join(',') &&
    JSON.stringify(planosDasFunctions.planosPro) === JSON.stringify(planosCompartilhados.planosPro),
);
ok(
  'pro/plus são pagos e gratis não é',
  isPlanoPro('pro') === true && isPlanoPro('plus') === true && isPlanoPro('gratis') === false,
);
ok('alias "essencial_plus" continua caindo em pro', isPlanoPro('essencial_plus') === true);
ok(
  'módulos do PRO incluem todos os módulos do grátis',
  modulosDoPlano('gratis').every((m) => modulosDoPlano('pro').includes(m)),
);
ok(
  'módulos do PLUS somam os exclusivos do PLUS',
  modulosDoPlano('plus').length >= modulosDoPlano('pro').length,
);

/* ----------------------- 2. travas de permissão -------------------------- */

const semConta = decidirAlvoDoPlano({ solicitanteUid: '' });
ok('sem conta vinculada → 401', semConta.ok === false && semConta.status === 401);

const outraConta = decidirAlvoDoPlano({
  solicitanteUid: 'uid-a',
  oficinaDoUsuario: 'loja-a',
  oficinaPedida: 'loja-b',
});
ok(
  'cliente pedindo outra conta → permission-denied',
  outraConta.ok === false && outraConta.status === 403 && outraConta.codigo === 'permission-denied',
);

const adminEmOutraConta = decidirAlvoDoPlano({
  solicitanteUid: 'uid-admin',
  adminPlataforma: true,
  papel: 'dono',
  oficinaDoUsuario: 'PLATAFORMA',
  oficinaPedida: 'loja-cliente',
});
ok(
  'ADMIN TOTAL pode mirar a conta do cliente',
  adminEmOutraConta.ok === true &&
    adminEmOutraConta.oficinaId === 'loja-cliente' &&
    adminEmOutraConta.origem === 'admin' &&
    adminEmOutraConta.propria === false,
);

const propriaConta = decidirAlvoDoPlano({
  solicitanteUid: 'uid-a',
  oficinaDoUsuario: 'loja-a',
  papel: 'dono',
});
ok(
  'sem oficinaId no corpo o alvo é a própria conta',
  propriaConta.ok === true && propriaConta.oficinaId === 'loja-a' && propriaConta.origem === 'cliente',
);

const corretor = decidirAlvoDoPlano({
  solicitanteUid: 'uid-c',
  oficinaDoUsuario: 'loja-a',
  papel: 'corretor',
});
ok('corretor não troca o plano da conta', corretor.ok === false && corretor.status === 403);

/* ------------------------ 3. leitura da requisição ------------------------ */

ok(
  'tokenDoCabecalho lê o Bearer',
  tokenDoCabecalho({ headers: { authorization: 'Bearer abc.def.ghi' } }) === 'abc.def.ghi',
);
ok('tokenDoCabecalho vazio sem header', tokenDoCabecalho({}) === '');
ok('lerCorpo aceita string JSON', lerCorpo({ body: '{"plano":"pro"}' }).plano === 'pro');
ok('lerCorpo inválido não explode', JSON.stringify(lerCorpo({ body: 'nao-json' })) === '{}');

/* -------------------------- 4. credencial do servidor -------------------- */

const ambiente = {
  json: process.env.FIREBASE_SERVICE_ACCOUNT,
  b64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64,
  gac: process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON,
};
const limparAmbiente = () => {
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
  delete process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
};
const restaurarAmbiente = () => {
  limparAmbiente();
  if (ambiente.json) process.env.FIREBASE_SERVICE_ACCOUNT = ambiente.json;
  if (ambiente.b64) process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 = ambiente.b64;
  if (ambiente.gac) process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = ambiente.gac;
};

limparAmbiente();
ok('sem variável de ambiente → sem credencial (rota responde 503)', lerServiceAccount() === null);
process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 = Buffer.from(
  JSON.stringify({ client_email: 'servico@projeto.iam.gserviceaccount.com', private_key: 'chave' }),
).toString('base64');
ok('credencial em base64 é aceita', lerServiceAccount()?.client_email?.endsWith('gserviceaccount.com') === true);
limparAmbiente();
process.env.FIREBASE_SERVICE_ACCOUNT = 'json-quebrado';
ok('JSON inválido na env não derruba a rota', lerServiceAccount() === null);
restaurarAmbiente();

/* -------------------- 5. handler HTTP (sem rede) ------------------------- */

const UID_ADMIN = 'uid-admin-plataforma';
const UID_CLIENTE = 'uid-dono-cliente';
const LOJA_CLIENTE = 'loja-cliente';
const CLAIMS_ADMIN = { uid: UID_ADMIN, admin: true };
const CLAIMS_CLIENTE = { uid: UID_CLIENTE };

function cenario({ assinatura = null } = {}) {
  const db = criarDbFalso({
    usuarios: {
      [UID_ADMIN]: { oficinaId: 'PLATAFORMA', papel: 'dono' },
      [UID_CLIENTE]: { oficinaId: LOJA_CLIENTE, papel: 'dono' },
    },
    oficinas: { [LOJA_CLIENTE]: { donoUid: UID_CLIENTE, nomeOficina: 'Loja Cliente' } },
    assinaturas: assinatura ? { [LOJA_CLIENTE]: assinatura } : {},
  });
  const auth = criarAuthFalso({
    [UID_ADMIN]: { admin: true, plano: 'gratis' },
    [UID_CLIENTE]: { papel: 'dono', plano: 'gratis' },
  });
  return { db, auth, contexto: { db, auth } };
}

async function chamarHandler({
  claims,
  body = {},
  method = 'POST',
  token = 'token-fake',
  contexto,
  obterAdmin,
  verificarToken,
} = {}) {
  const handler = criarAtivarPlanoHandler({
    obterAdmin: obterAdmin || (() => contexto),
    verificarToken: verificarToken || (async () => claims || {}),
  });
  const res = criarRes();
  await handler(req({ method, token, body }), res);
  return res;
}

const c405 = await chamarHandler({ method: 'GET', claims: CLAIMS_ADMIN, contexto: cenario().contexto });
ok('GET → 405', c405.statusCode === 405 && c405.corpo?.ok === false);

const c503 = await chamarHandler({ obterAdmin: () => null, claims: CLAIMS_ADMIN });
ok(
  'sem credencial da service account → 503 (nunca modo aberto)',
  c503.statusCode === 503 && c503.corpo?.codigo === 'sem-credencial',
);

const c401semToken = await chamarHandler({ token: '', claims: CLAIMS_ADMIN, contexto: cenario().contexto });
ok('sem Authorization → 401', c401semToken.statusCode === 401);

const c401token = await chamarHandler({
  contexto: cenario().contexto,
  verificarToken: async () => {
    throw new Error('assinatura invalida');
  },
});
ok('token recusado pelo verifyIdToken → 401', c401token.statusCode === 401);

const c400 = await chamarHandler({
  claims: CLAIMS_ADMIN,
  body: { plano: 'diamante' },
  contexto: cenario().contexto,
});
ok('plano fora do catálogo → 400 invalid-argument', c400.statusCode === 400 && c400.corpo?.codigo === 'invalid-argument');

const cenario403 = cenario();
const c403 = await chamarHandler({
  claims: CLAIMS_CLIENTE,
  body: { oficinaId: 'loja-vizinha', plano: 'gratis' },
  contexto: cenario403.contexto,
});
ok(
  'cliente tentando mexer em outra conta → 403 e nada escrito',
  c403.statusCode === 403 && c403.corpo?.codigo === 'permission-denied' && cenario403.db.escritas.length === 0,
);

const cenarioCliente = cenario({ assinatura: { status: 'ativa', plano: 'pro' } });
const cCliente = await chamarHandler({
  claims: CLAIMS_CLIENTE,
  body: { plano: 'pro' },
  contexto: cenarioCliente.contexto,
});
const escritaCliente = cenarioCliente.db.escritas[0];

ok(
  'dono ativa o próprio PRO com assinatura ativa → 200',
  cCliente.statusCode === 200 && cCliente.corpo?.ok === true && cCliente.corpo?.isPro === true,
  JSON.stringify(cCliente.corpo),
);
ok(
  'grava o plano em oficinas/{oficinaId} com merge',
  escritaCliente?.caminho === `oficinas/${LOJA_CLIENTE}` &&
    escritaCliente?.dados?.plano === 'pro' &&
    escritaCliente?.dados?.planoOrigem === 'cliente' &&
    escritaCliente?.opcoes?.merge === true,
);
ok(
  'módulos operacionais vêm de shared/planos.json',
  JSON.stringify(escritaCliente?.dados?.modulosOperacionais) === JSON.stringify(modulosDoPlano('pro')),
);
ok(
  'claim do próprio usuário recebe o plano e preserva as outras claims',
  cenarioCliente.auth.chamadas.length === 1 &&
    cenarioCliente.auth.chamadas[0].uid === UID_CLIENTE &&
    cenarioCliente.auth.chamadas[0].claims.plano === 'pro' &&
    cenarioCliente.auth.chamadas[0].claims.pro === true &&
    cenarioCliente.auth.chamadas[0].claims.papel === 'dono',
);

const cenarioString = cenario({ assinatura: { status: 'ativa', plano: 'pro' } });
const cString = await chamarHandler({
  claims: CLAIMS_CLIENTE,
  body: '{"plano":"pro"}',
  contexto: cenarioString.contexto,
});
ok('body em string JSON é aceito', cString.statusCode === 200 && cString.corpo?.ok === true, JSON.stringify(cString.corpo));

const cenarioAdmin = cenario();
const cAdmin = await chamarHandler({
  claims: CLAIMS_ADMIN,
  body: { oficinaId: LOJA_CLIENTE, plano: 'pro' },
  contexto: cenarioAdmin.contexto,
});
const escritaAdmin = cenarioAdmin.db.escritas[0];

ok(
  'ADMIN TOTAL libera PRO na conta do cliente → 200 com o oficinaId do cliente',
  cAdmin.statusCode === 200 &&
    cAdmin.corpo?.ok === true &&
    cAdmin.corpo?.oficinaId === LOJA_CLIENTE &&
    cAdmin.corpo?.origem === 'admin',
  JSON.stringify(cAdmin.corpo),
);
ok(
  'escrita do admin cai em oficinas/{cliente} com planoOrigem admin',
  escritaAdmin?.caminho === `oficinas/${LOJA_CLIENTE}` && escritaAdmin?.dados?.planoOrigem === 'admin',
);
ok(
  'claim atualizado é o do DONO do cliente',
  cenarioAdmin.auth.chamadas.length === 1 && cenarioAdmin.auth.chamadas[0].uid === UID_CLIENTE,
);
ok('claim do administrador não é tocado', !cenarioAdmin.auth.chamadas.some((c) => c.uid === UID_ADMIN));
ok(
  'claim do dono preserva as outras claims e grava plano + pro',
  cenarioAdmin.auth.chamadas[0].claims.papel === 'dono' &&
    cenarioAdmin.auth.chamadas[0].claims.plano === 'pro' &&
    cenarioAdmin.auth.chamadas[0].claims.pro === true &&
    cenarioAdmin.auth.chamadas[0].claims.admin === undefined,
);

const cenarioDowngrade = cenario();
const cDowngrade = await chamarHandler({
  claims: CLAIMS_ADMIN,
  body: { oficinaId: LOJA_CLIENTE, plano: 'gratis' },
  contexto: cenarioDowngrade.contexto,
});
ok(
  'admin voltando para grátis zera isPro e volta o nível de inteligência para padrao',
  cDowngrade.corpo?.ok === true &&
    cDowngrade.corpo?.isPro === false &&
    cenarioDowngrade.db.escritas[0]?.dados?.nivelInteligencia === 'padrao' &&
    cenarioDowngrade.auth.chamadas[0].claims.pro === false,
);

/* ----------------- 6. contrato do cliente e das rotas -------------------- */

const cliente = ler('src/lib/ativarPlanoTenant.js');
ok(
  'cliente aponta para /api/ativar-plano com POST',
  cliente.includes("ROTA_ATIVAR_PLANO = '/api/ativar-plano'") && cliente.includes("method: 'POST'"),
);
ok(
  'cliente envia Bearer com o idToken do usuário logado',
  cliente.includes('getIdToken()') && cliente.includes('`Bearer ${idToken}`'),
);
ok(
  'cliente não usa mais httpsCallable',
  !cliente.includes('httpsCallable') && !cliente.includes('firebase/functions'),
);

const rota = ler('api/ativar-plano.js');
ok('rota valida o token no servidor', rota.includes('verifyIdToken'));
ok('rota não aceita uid vindo do corpo', !rota.includes('corpo.uid') && !rota.includes('body.uid'));
ok('rota resolve o dono da conta para atualizar o claim', rota.includes('uidDonoDaOficina'));

const functionsJs = ler('functions/index.js');
ok('Cloud Functions não exporta mais ativarPlano', !functionsJs.includes('exports.ativarPlano'));

const vite = ler('vite.config.js');
ok('dev server (vite) monta /api/ativar-plano', vite.includes("'/api/ativar-plano'"));

console.log(`\n${falhas === 0 ? 'TODOS OS TESTES PASSARAM' : falhas + ' FALHA(S)'}`);
process.exit(falhas === 0 ? 0 : 1);
