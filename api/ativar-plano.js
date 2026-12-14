/**
 * api/ativar-plano.js — ativa/troca o plano de um tenant (Serverless Vercel)
 * ============================================================================
 * POST /api/ativar-plano
 *   Authorization: Bearer <idToken do Firebase Auth>
 *   { "oficinaId": "id-do-cliente", "plano": "pro", "ciclo": "mensal" }
 *
 * D-23.43 — o projeto Firebase está no plano Spark (sem Cloud Functions em
 * produção), então esta rota substitui a callable `ativarPlano`. A lógica e as
 * travas são as mesmas que existiam em `functions/index.js`:
 *
 *   1. O token do usuário é verificado no servidor (`verifyIdToken`) — nunca se
 *      confia em `uid` vindo do corpo da requisição.
 *   2. Sem `oficinaId` no corpo, o alvo é a própria conta do solicitante.
 *   3. `oficinaId` de OUTRA conta exige claim `admin === true` na plataforma
 *      (ADMIN TOTAL do D-23.42); qualquer outro caso devolve `permission-denied`.
 *   4. Trocar o plano da própria conta exige papel `dono` ou `master`.
 *   5. Plano pago sem `assinaturas/atual` com status `ativa` devolve
 *      `pagamento_pendente` (o webhook de pagamento é quem grava a assinatura).
 *   6. A escrita do plano acontece SÓ aqui (`oficinas/{oficinaId}` com merge).
 *   7. O claim atualizado é o do DONO da conta alvo — quando quem executa é o
 *      administrador da plataforma, o claim dele não é tocado e o
 *      `setCustomUserClaims` preserva todas as claims existentes do dono.
 *
 * CREDENCIAL (Vercel → Settings → Environment Variables):
 *   FIREBASE_SERVICE_ACCOUNT          = JSON da service account
 *   FIREBASE_SERVICE_ACCOUNT_BASE64   = o mesmo JSON em base64 (alternativa)
 * Sem credencial a rota responde 503 — nunca cai em modo "aberto".
 *
 * Preço, plano e módulos vêm de `shared/planos.json` (fonte única). Nunca
 * duplicar valor de plano em componente ou nesta rota.
 * ============================================================================
 */

import { Buffer } from 'node:buffer';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import planosPadrao from '../shared/planos.json' with { type: 'json' };

const PAPEIS_ADMIN_TENANT = ['dono', 'master'];
const ALIAS_GRATIS = new Set(['', 'gratis', 'grátis', 'gratuito', 'free', 'trial']);

const MENSAGEM_SEM_CREDENCIAL =
  'Backend de planos sem credencial do Firebase. Cadastre FIREBASE_SERVICE_ACCOUNT na Vercel e faça redeploy.';

const norm = (v) => String(v ?? '').trim().toLowerCase();

/** Lê a service account do ambiente (JSON ou base64). `null` = sem credencial. */
export function lerServiceAccount() {
  const bruto =
    process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON || '';
  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || '';
  let texto = String(bruto || '').trim();
  if (!texto && base64) {
    try {
      texto = Buffer.from(base64, 'base64').toString('utf8');
    } catch {
      texto = '';
    }
  }
  if (!texto) return null;
  try {
    const sa = JSON.parse(texto);
    return sa?.client_email && sa?.private_key ? sa : null;
  } catch {
    return null;
  }
}

let contextoCache = null;

/**
 * Inicializa (uma vez) o Admin SDK e devolve `{ db, auth }`.
 * Mesmo padrão de `api/pagamento-webhook.js`, mas tolerante a ausência de
 * credencial: em vez de estourar no import, devolve `null` e a rota responde 503.
 */
export function criarAdmin() {
  if (contextoCache) return contextoCache;
  const serviceAccount = lerServiceAccount();
  if (!serviceAccount) return null;
  try {
    if (!getApps().length) initializeApp({ credential: cert(serviceAccount) });
    contextoCache = { db: getFirestore(), auth: getAuth() };
    return contextoCache;
  } catch (erro) {
    console.error('ativar-plano: falha ao inicializar o Admin SDK', erro?.message);
    return null;
  }
}

/* ------------------------------ regras de plano --------------------------- */

export function listaAtivaveis(dados = planosPadrao) {
  return (dados?.planos || []).filter((p) => p?.autoAtivavel).map((p) => p.key);
}

export function isPlanoPro(plano, dados = planosPadrao) {
  const chave = norm(plano);
  if (ALIAS_GRATIS.has(chave)) return false;
  let canonica = chave;
  if (['essencial_plus', 'essencialplus'].includes(chave)) canonica = 'pro';
  if (['profissional', 'plano_profissional'].includes(chave)) canonica = 'plus';
  const pro = dados?.planosPro || [];
  return pro.includes(chave) || pro.includes(canonica);
}

export function modulosDoPlano(planoKey, dados = planosPadrao) {
  const chave = norm(planoKey);
  const gratis = dados?.modulos?.gratis || [];
  const essencialPlus = dados?.modulos?.essencial_plus_extra || [];
  const profissional = dados?.modulos?.profissional_extra || [];
  const plus = dados?.modulos?.plus_extra || [];
  const esquadrao = dados?.modulos?.esquadrao_extra || [];

  const modulosPro = [...new Set([...gratis, ...essencialPlus, ...profissional])];

  if (['essencial_plus', 'pro'].includes(chave)) return modulosPro;
  if (['plus', 'profissional', 'plano_profissional'].includes(chave)) {
    return [...new Set([...modulosPro, ...plus])];
  }
  if (chave === 'esquadrao_ia' || chave === 'presenca_digital') {
    return [...new Set([...modulosPro, ...esquadrao])];
  }
  return [...gratis];
}

/**
 * Decisão de QUEM pode alterar QUAL conta — função pura (testável sem rede).
 * Espelha exatamente as travas da antiga callable `ativarPlano`.
 *
 * @returns {{ok: true, oficinaId: string, origem: 'admin'|'cliente', propria: boolean}
 *          | {ok: false, status: number, codigo: string, mensagem: string}}
 */
export function decidirAlvoDoPlano({
  solicitanteUid,
  adminPlataforma = false,
  papel = 'dono',
  oficinaDoUsuario,
  oficinaPedida,
} = {}) {
  const propria = String(oficinaDoUsuario ?? '').trim() || String(solicitanteUid ?? '').trim();
  const pedida = String(oficinaPedida ?? '').trim();
  const alvo = pedida || propria;

  if (!alvo) {
    return {
      ok: false,
      status: 401,
      codigo: 'unauthenticated',
      mensagem: 'Sessão sem conta vinculada. Entre novamente para alterar o plano.',
    };
  }

  if (alvo !== propria && !adminPlataforma) {
    return {
      ok: false,
      status: 403,
      codigo: 'permission-denied',
      mensagem: 'Apenas o administrador da plataforma pode alterar o plano de outra conta.',
    };
  }

  if (!adminPlataforma && !PAPEIS_ADMIN_TENANT.includes(String(papel || 'dono'))) {
    return {
      ok: false,
      status: 403,
      codigo: 'permission-denied',
      mensagem: 'Apenas o dono da conta pode alterar o plano.',
    };
  }

  return {
    ok: true,
    oficinaId: alvo,
    origem: adminPlataforma ? 'admin' : 'cliente',
    propria: alvo === propria,
  };
}

/* ------------------------------- Firestore -------------------------------- */

/** Conta do solicitante: `usuarios/{uid}` → `{ oficinaId, papel }`. */
export async function resolverOficinaPorUid(db, uid) {
  const snap = await db.doc(`usuarios/${uid}`).get();
  if (!snap.exists) return { oficinaId: uid, papel: 'dono' };
  const d = snap.data() || {};
  return { oficinaId: String(d.oficinaId || uid), papel: String(d.papel || 'dono') };
}

/**
 * UID do dono da conta alvo (recebe o claim do plano). Prefere
 * `oficinas/{id}.donoUid/.uid` e cai para o vínculo em `usuarios.oficinaId`.
 * Nunca devolve o administrador que executou a ação.
 */
export async function uidDonoDaOficina(db, oficinaId) {
  const id = String(oficinaId ?? '').trim();
  if (!id) return null;
  try {
    const snap = await db.doc(`oficinas/${id}`).get();
    const d = snap.exists ? snap.data() || {} : {};
    const candidato = String(d.donoUid || d.uid || '').trim();
    if (candidato) return candidato;
    const vinculo = await db.collection('usuarios').where('oficinaId', '==', id).limit(1).get();
    if (!vinculo.empty) return vinculo.docs[0].id;
    return null;
  } catch (erro) {
    console.warn('ativar-plano: falha ao resolver o dono da conta', erro?.message);
    return null;
  }
}

/** Grava o plano na organização — única escrita de plano no sistema. */
export async function aplicarPlano(db, { oficinaId, planoKey, ciclo, origem }) {
  const pro = isPlanoPro(planoKey);
  const modulos = modulosDoPlano(planoKey);
  const ofiRef = db.doc(`oficinas/${oficinaId}`);
  const snap = await ofiRef.get();

  const payload = {
    plano: planoKey,
    isPro: pro,
    tipoPlano: ciclo,
    modulosOperacionais: modulos,
    planoOrigem: origem,
    planoAtualizadoEm: FieldValue.serverTimestamp(),
  };
  if (!pro) payload.nivelInteligencia = 'padrao';

  if (!snap.exists) {
    await ofiRef.set(
      { uid: oficinaId, plano: planoKey, isPro: pro, criadoEm: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }
  await ofiRef.set(payload, { merge: true });

  return { oficinaId, plano: planoKey, isPro: pro, modulos };
}

/** Assinatura paga confirmada pelo webhook de pagamento. */
export async function assinaturaAtiva(db, oficinaId, planoKey) {
  const snap = await db.doc(`oficinas/${oficinaId}/assinaturas/atual`).get();
  if (!snap.exists) return false;
  const d = snap.data() || {};
  return d.status === 'ativa' && norm(d.plano) === norm(planoKey);
}

/**
 * Atualiza o claim de plano do DONO da conta, preservando todas as claims
 * existentes (inclusive `admin`). Falha aqui não desfaz a escrita do plano —
 * o Firestore é a fonte da verdade; o claim é só espelho para o frontend.
 */
export async function atualizarClaimDoPlano(authAdmin, uidAlvo, { planoKey, pro }) {
  const alvo = String(uidAlvo || '').trim();
  if (!alvo) return false;
  try {
    const userRecord = await authAdmin.getUser(alvo);
    await authAdmin.setCustomUserClaims(alvo, {
      ...(userRecord?.customClaims || {}),
      plano: planoKey,
      pro,
    });
    return true;
  } catch (erro) {
    console.warn('ativar-plano: falha ao atualizar claim', erro?.message);
    return false;
  }
}

/* --------------------------------- handler -------------------------------- */

/** Planos que o usuário pode ativar (vem de `shared/planos.json`). */
export const ATIVAVEIS = listaAtivaveis();

function enviar(res, status, corpo) {
  if (typeof res?.status === 'function') {
    res.status(status);
    if (typeof res.json === 'function') {
      res.json(corpo);
      return corpo;
    }
  }
  if (res) {
    res.statusCode = status;
    if (typeof res.setHeader === 'function') res.setHeader('Content-Type', 'application/json');
    if (typeof res.end === 'function') res.end(JSON.stringify(corpo));
  }
  return corpo;
}

/** `Authorization: Bearer <idToken>` — o uid nunca vem do corpo. */
export function tokenDoCabecalho(req) {
  const cabecalho = req?.headers?.authorization || req?.headers?.Authorization || '';
  const bruto = Array.isArray(cabecalho) ? cabecalho[0] : cabecalho;
  return String(bruto || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

/** Aceita o body já parseado (Vercel) ou uma string JSON. */
export function lerCorpo(req) {
  const bruto = req?.body;
  if (bruto && typeof bruto === 'object') return bruto;
  if (typeof bruto === 'string' && bruto.trim()) {
    try {
      return JSON.parse(bruto);
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Fábrica do handler — permite injetar `db`, `auth` e o verificador de token
 * nos testes, sem rede e sem credencial.
 */
export function criarAtivarPlanoHandler({
  obterAdmin = criarAdmin,
  verificarToken = null,
  dados = planosPadrao,
} = {}) {
  const ativaveis = listaAtivaveis(dados);

  return async function handler(req, res) {
    if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
      return enviar(res, 405, {
        ok: false,
        codigo: 'method-not-allowed',
        mensagem: 'Use POST para liberar o plano.',
      });
    }

    const contexto = obterAdmin();
    if (!contexto?.db || !contexto?.auth) {
      return enviar(res, 503, {
        ok: false,
        codigo: 'sem-credencial',
        mensagem: MENSAGEM_SEM_CREDENCIAL,
      });
    }

    const { db, auth: authAdmin } = contexto;
    const token = tokenDoCabecalho(req);
    if (!token) {
      return enviar(res, 401, {
        ok: false,
        codigo: 'unauthenticated',
        mensagem: 'Faça login para alterar o plano.',
      });
    }

    let claims;
    try {
      claims = verificarToken ? await verificarToken(token, contexto) : await authAdmin.verifyIdToken(token);
    } catch (erro) {
      console.warn('ativar-plano: token recusado', erro?.message);
      return enviar(res, 401, {
        ok: false,
        codigo: 'unauthenticated',
        mensagem: 'Sessão expirada. Entre novamente para liberar o plano.',
      });
    }

    const uid = String(claims?.uid || claims?.sub || '').trim();
    if (!uid) {
      return enviar(res, 401, {
        ok: false,
        codigo: 'unauthenticated',
        mensagem: 'Faça login para alterar o plano.',
      });
    }

    const corpo = lerCorpo(req);
    const planoKey = norm(corpo.plano);
    const ciclo = corpo.ciclo === 'anual' ? 'anual' : 'mensal';

    if (!ativaveis.includes(planoKey)) {
      return enviar(res, 400, {
        ok: false,
        codigo: 'invalid-argument',
        mensagem: `Plano inválido: "${planoKey}".`,
      });
    }

    try {
      const adminPlataforma = claims?.admin === true;
      const { oficinaId: oficinaDoUsuario, papel } = await resolverOficinaPorUid(db, uid);

      const decisao = decidirAlvoDoPlano({
        solicitanteUid: uid,
        adminPlataforma,
        papel,
        oficinaDoUsuario,
        oficinaPedida: corpo.oficinaId,
      });
      if (!decisao.ok) {
        return enviar(res, decisao.status, {
          ok: false,
          codigo: decisao.codigo,
          mensagem: decisao.mensagem,
        });
      }

      const { oficinaId, origem, propria } = decisao;
      const pro = isPlanoPro(planoKey, dados);

      if (pro && !adminPlataforma && !(await assinaturaAtiva(db, oficinaId, planoKey))) {
        return enviar(res, 200, {
          ok: false,
          codigo: 'pagamento_pendente',
          mensagem: 'Pagamento ainda não confirmado. Conclua a assinatura para liberar o plano Pro.',
        });
      }

      const resultado = await aplicarPlano(db, { oficinaId, planoKey, ciclo, origem });

      // O claim é sempre do DONO da conta alvo: na própria conta é o próprio
      // solicitante; na conta de um cliente é o dono dela (nunca o admin).
      const uidDoClaim = propria ? uid : await uidDonoDaOficina(db, oficinaId);
      const claimAtualizado = await atualizarClaimDoPlano(authAdmin, uidDoClaim, { planoKey, pro });

      console.info('ativar-plano: ok', {
        uid,
        admin: adminPlataforma,
        oficinaId,
        plano: planoKey,
        claimAtualizado,
      });

      return enviar(res, 200, { ok: true, ...resultado, origem, claimAtualizado });
    } catch (erro) {
      console.error('ativar-plano: falha ao gravar o plano', erro?.message);
      return enviar(res, 500, {
        ok: false,
        codigo: 'internal',
        mensagem: 'Falha ao liberar o plano. Tente novamente em instantes.',
      });
    }
  };
}

let handlerPadrao = null;

/** Entrypoint da Vercel: `POST /api/ativar-plano`. */
export default async function ativarPlano(req, res) {
  if (!handlerPadrao) handlerPadrao = criarAtivarPlanoHandler();
  return handlerPadrao(req, res);
}

