import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';

const DEBOUNCE_MS = 5000;
const ENV_SERVER = globalThis.process?.env || {};

function lerCredencialAdmin(env = ENV_SERVER) {
  const json = env.FIREBASE_SERVICE_ACCOUNT || env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  const base64 = env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  const raw = json || (base64 ? globalThis.Buffer.from(base64, 'base64').toString('utf8') : '');
  if (!raw) return null;
  const credencial = JSON.parse(raw);
  if (!credencial.project_id || !credencial.client_email || !credencial.private_key) return null;
  return credencial;
}

export function obterFirestorePolenAdmin(env = ENV_SERVER) {
  const credencial = lerCredencialAdmin(env);
  if (!credencial) throw new Error('Credencial Firebase Admin ausente ou inválida para automações da Pólen.');

  const appExistente = getApps().find((app) => app.name === 'polen-webhook');
  const app = appExistente || initializeApp({
    credential: cert(credencial),
    projectId: credencial.project_id,
  }, 'polen-webhook');
  return getFirestore(app);
}

function obterRefBuffer(db, imobiliariaId, telefone) {
  return db.collection('oficinas')
    .doc(imobiliariaId)
    .collection('polen_mensagens_buffer')
    .doc(telefone);
}

export async function adicionarMensagemBufferPolen({ db, imobiliariaId, telefone, mensagem }) {
  const ref = obterRefBuffer(db, imobiliariaId, telefone);
  const version = randomUUID();
  const texto = String(mensagem || '').trim().slice(0, 2000);
  if (!texto) throw new Error('Mensagem vazia não pode entrar no buffer da Pólen.');

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const atual = snapshot.exists ? snapshot.data() || {} : {};
    const anteriores = Array.isArray(atual.mensagens) ? atual.mensagens : [];
    transaction.set(ref, {
      mensagens: [...anteriores, texto].slice(-20),
      version,
      claimVersion: null,
      atualizadoEmMs: Date.now(),
    });
  });

  return { version, debounceMs: DEBOUNCE_MS };
}

export async function reclamarBufferPolen({ db, imobiliariaId, telefone, version }) {
  const ref = obterRefBuffer(db, imobiliariaId, telefone);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return null;
    const atual = snapshot.data() || {};
    if (atual.version !== version || atual.claimVersion === version) return null;
    transaction.update(ref, { claimVersion: version });
    return Array.isArray(atual.mensagens) ? atual.mensagens : [];
  });
}

export async function concluirBufferPolen({ db, imobiliariaId, telefone, version }) {
  const ref = obterRefBuffer(db, imobiliariaId, telefone);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists || snapshot.data()?.version !== version) return false;
    transaction.delete(ref);
    return true;
  });
}

export async function marcarLeadComoAtendimentoPolen({ db, imobiliariaId, leadId }) {
  const ref = db.collection('oficinas')
    .doc(imobiliariaId)
    .collection('leads_imobi')
    .doc(leadId);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new Error(`Lead ${leadId} não encontrado para atualizar o status da Pólen.`);
    const lead = snapshot.data() || {};
    if (lead.statusAtendimento === 'atendimento_humano') return false;
    transaction.update(ref, {
      statusAtendimento: 'ia_polen',
      statusAtendimentoAlteradoEm: new Date(),
    });
    return true;
  });
}
