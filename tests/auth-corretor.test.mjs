/**
 * auth-corretor.test.mjs — Validação do acesso completo de corretores
 * (login e-mail/senha + Google, perfil Firestore dentro da whitelist,
 * roteamento ProtectedRoute por role e ausência de bloqueio indevido).
 */
import { readFileSync } from 'node:fs';
import {
  PAPEIS_OPERACIONAIS,
  ehEmailMaster,
  ehPapelAutorizado,
  extrairImobiliariaConvite,
  montarPayloadOficina,
  montarPayloadUsuario,
  rotaPadraoPorPapel,
  traduzirErroAuth,
} from '../src/lib/authCorretor.js';

let falhas = 0;
const ok = (nome, condicao, extra = '') => {
  console.log(`${condicao ? 'PASS' : 'FAIL'}  ${nome}${extra ? ' — ' + extra : ''}`);
  if (!condicao) falhas += 1;
};

const ler = (relativo) => readFileSync(new URL(`../${relativo}`, import.meta.url), 'utf8');

const WHITELIST_USUARIOS = new Set([
  'uid', 'oficinaId', 'nome', 'email', 'papel', 'permissoes', 'criadoEm', 'telefone', 'onboardingFeito',
]);
const WHITELIST_OFICINAS = new Set([
  'uid', 'nomeOficina', 'nome', 'cidade', 'telefone', 'email', 'plano', 'isPro',
  'nivelInteligencia', 'trialInicio', 'trialFim', 'ativo', 'criadoEm',
  'modulosAtivos', 'segmento',
]);

/* -------------------- 1. Payloads Firestore Rules ----------------------- */
const fakeUser = { uid: 'uid-corretor-1', email: 'Corretor@Imob.com ', displayName: 'Ana Corretora' };
const payloadUser = montarPayloadUsuario({ user: fakeUser, oficinaId: 'imob-99', papel: 'corretor' });
const chavesUser = Object.keys(payloadUser);

ok(
  'payload de usuarios/{uid} contém apenas chaves da whitelist das Firestore Rules',
  chavesUser.every((k) => WHITELIST_USUARIOS.has(k)),
  chavesUser.join(', '),
);
ok('payload de usuarios/{uid} inclui uid obrigatório', payloadUser.uid === 'uid-corretor-1');
ok('payload de usuarios/{uid} preserva oficinaId de convite', payloadUser.oficinaId === 'imob-99');
ok('payload de usuarios/{uid} normaliza e-mail', payloadUser.email === 'corretor@imob.com');
ok('payload de usuarios/{uid} não envia modulos nem dataCriacao', !('modulos' in payloadUser) && !('dataCriacao' in payloadUser));
ok('payload de usuarios/{uid} aceita papel corretor', payloadUser.papel === 'corretor');

const payloadOficina = montarPayloadOficina({ user: fakeUser });
const chavesOficina = Object.keys(payloadOficina);
ok(
  'payload de oficinas/{uid} contém apenas chaves da whitelist das Firestore Rules',
  chavesOficina.every((k) => WHITELIST_OFICINAS.has(k)),
  chavesOficina.join(', '),
);
ok(
  'payload de oficinas/{uid} nasce no plano gratuito e nivelInteligencia padrao',
  payloadOficina.plano === 'gratuito' && payloadOficina.isPro === false && payloadOficina.nivelInteligencia === 'padrao',
);

/* -------------------- 2. Papéis e roteamento ---------------------------- */
ok('corretor é papel operacional autorizado', ehPapelAutorizado('corretor', PAPEIS_OPERACIONAIS));
ok('gerente é papel operacional autorizado', ehPapelAutorizado('gerente', PAPEIS_OPERACIONAIS));
ok('dono, admin e master são autorizados', ['dono', 'admin', 'master'].every((r) => ehPapelAutorizado(r)));
ok('papel vazio não é autorizado', !ehPapelAutorizado('') && !ehPapelAutorizado(null));
ok('rota padrão do corretor é /admin', rotaPadraoPorPapel('corretor') === '/admin');
ok('extrai convite ?imob= da URL', extrairImobiliariaConvite('?imob=imob123') === 'imob123');
ok('extrai convite ?oficina= da URL', extrairImobiliariaConvite('?oficina=ofi456') === 'ofi456');
ok('e-mail master reconhecido', ehEmailMaster('elton.luizdasilva@hotmail.com') && !ehEmailMaster('corretor@imob.com'));
ok(
  'traduz erro de credencial e permission-denied',
  traduzirErroAuth({ code: 'auth/invalid-credential' }).includes('incorretos') &&
    traduzirErroAuth({ code: 'permission-denied' }, 'google').includes('Permissão negada'),
);

/* -------------------- 3. Fiação dos arquivos reais ---------------------- */
const loginCorretor = ler('src/Login.jsx');
const loginAdmin = ler('src/LoginAdmin.jsx');
const app = ler('src/App.jsx');
const authCtx = ler('src/contexts/AuthContext.jsx');
const adminNovo = ler('src/AdminNovo.jsx');
const telas = ler('src/components/admin/TelasDeAcesso.jsx');
const rules = ler('firestore.rules');

ok(
  'Login.jsx (corretor) usa autenticarComEmail e autenticarComGoogle (sem legado de placa)',
  loginCorretor.includes('autenticarComEmail') &&
    loginCorretor.includes('autenticarComGoogle') &&
    !loginCorretor.includes('PLACA DO VEÍCULO'),
);
ok(
  'LoginAdmin.jsx usa autenticarComEmail e autenticarComGoogle (sem campos proibidos)',
  loginAdmin.includes('autenticarComEmail') &&
    loginAdmin.includes('autenticarComGoogle') &&
    !loginAdmin.includes('administrador_ia') &&
    !loginAdmin.includes('dataCriacao'),
);
ok(
  'App.jsx define ProtectedRoute com suporte a allowedRoles e rotas /corretor e /painel',
  app.includes('function ProtectedRoute(') &&
    app.includes('allowedRoles = PAPEIS_OPERACIONAIS') &&
    app.includes('path="/corretor"') &&
    app.includes('path="/painel"'),
);
ok(
  'AuthContext.jsx serializa login e só cria oficinas/{id} quando targetOficinaId === user.uid',
  authCtx.includes('const autenticarComEmail') &&
    authCtx.includes('const autenticarComGoogle') &&
    authCtx.includes('podeCriar: targetOficinaId === user.uid'),
);
ok(
  'AdminNovo.jsx sincroniza localStorage com imobiliariaId (não sobrescreve com currentUserId)',
  adminNovo.includes("localStorage.setItem('imobiliariaId', imobiliariaId)") &&
    adminNovo.includes('fazerLoginGoogle={fazerLoginGoogle}'),
);
ok(
  'TelaLogin aceita fazerLogin e fazerLoginGoogle',
  telas.includes('fazerLogin') && telas.includes('fazerLoginGoogle'),
);
ok(
  'firestore.rules permite criação de usuarios/{uid} com papel corretor e vínculo por equipe/{uid}',
  rules.includes("in ['dono', 'corretor']") &&
    rules.includes('exists(/databases/$(database)/documents/oficinas/$(request.resource.data.oficinaId)/equipe/$(uid))'),
);

console.log(`\n${falhas === 0 ? 'TODOS OS TESTES PASSARAM' : falhas + ' FALHA(S)'}`);
process.exit(falhas === 0 ? 0 : 1);
