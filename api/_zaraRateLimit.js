import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { Buffer } from 'node:buffer';
import process from 'node:process';

const APP_NAME = 'express-imobi-zara-rate-limit';
const MAX_REQUISICOES_POR_JANELA = 30;
const JANELA_LIMITE_MS = 60_000;

function credencialServidor() {
  const direta = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  const codificada = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  const texto = direta || (codificada ? Buffer.from(codificada, 'base64').toString('utf8') : '');
  if (!texto) throw new Error('Credencial Firebase Admin não configurada para o limite da Zara.');

  let conta;
  try {
    conta = JSON.parse(texto);
  } catch {
    throw new Error('Credencial Firebase Admin inválida para o limite da Zara.');
  }
  if (!conta?.client_email || !conta?.private_key) {
    throw new Error('Credencial Firebase Admin incompleta para o limite da Zara.');
  }
  return conta;
}

function obterFirestoreAdmin() {
  const appExistente = getApps().find((app) => app.name === APP_NAME);
  const app = appExistente || initializeApp({
    credential: cert(credencialServidor()),
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID,
  }, APP_NAME);
  return getFirestore(app);
}

function timestampEmMs(valor) {
  if (typeof valor?.toMillis === 'function') return valor.toMillis();
  if (valor instanceof Date) return valor.getTime();
  const ms = Date.parse(valor || '');
  return Number.isFinite(ms) ? ms : NaN;
}

export function criarZaraRateLimiter({
  firestore = obterFirestoreAdmin,
  agora = Date.now,
  maximo = MAX_REQUISICOES_POR_JANELA,
  janelaMs = JANELA_LIMITE_MS,
} = {}) {
  return async function excedeuLimiteZara(tenantId, uid) {
    if (!tenantId || String(tenantId).includes('/') || !uid || String(uid).includes('/')) {
      throw new Error('Tenant ou usuário inválido para o limite da Zara.');
    }

    const db = typeof firestore === 'function' ? firestore() : firestore;
    const ref = db.doc(`imobiliarias/${tenantId}/zara_usage/${uid}`);
    const agoraMs = agora();

    return db.runTransaction(async (transacao) => {
      const snap = await transacao.get(ref);
      const dados = snap.exists ? snap.data() || {} : {};
      const inicioMs = timestampEmMs(dados.inicioJanela);
      const total = Number(dados.total);
      const janelaExpirada = !Number.isFinite(inicioMs) || agoraMs - inicioMs >= janelaMs;

      if (janelaExpirada) {
        transacao.set(ref, {
          tenantId,
          uid,
          inicioJanela: new Date(agoraMs),
          total: 1,
          atualizadoEm: new Date(agoraMs),
        });
        return false;
      }

      if (Number.isFinite(total) && total >= maximo) return true;

      transacao.update(ref, {
        total: (Number.isFinite(total) && total >= 0 ? total : 0) + 1,
        atualizadoEm: new Date(agoraMs),
      });
      return false;
    });
  };
}

export const excedeuLimiteZara = criarZaraRateLimiter();
