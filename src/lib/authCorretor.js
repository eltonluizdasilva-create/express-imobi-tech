import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

/**
 * authCorretor.js — Regras unificadas de acesso, perfil e roteamento
 * ============================================================================
 * Fonte única usada por Login.jsx (corretor), LoginAdmin.jsx (imobiliária/admin),
 * AuthContext.jsx e App.jsx para garantir:
 *   1. Leitura direta por UID (`usuarios/{uid}` e `oficinas/{uid}`), compatível
 *      com as Firestore Rules (sem queries amplas que geram permission-denied).
 *   2. Criação/reparo de perfil estritamente dentro da whitelist das Firestore Rules
 *      (sempre enviando `uid`, `oficinaId`, `email`, `papel`, `criadoEm`; nunca
 *      campos proibidos como `modulos` ou `dataCriacao`).
 *   3. Vínculo automático de corretor convidado quando `?imob=`/`?oficina=` está
 *      presente na URL e existe `oficinas/{oid}/equipe/{uid}`.
 *   4. Suporte completo para e-mail/senha e Google sem bloqueio indevido.
 * ============================================================================
 */

export const EMAILS_ADMIN_MASTER = Object.freeze([
  'elton.luizdasilva@hotmail.com',
  'elton.luizdasilva@gmail.com',
]);

export const PAPEIS_OPERACIONAIS = Object.freeze([
  'corretor',
  'gerente',
  'admin',
  'dono',
  'master',
]);

export const PAPEIS_GESTAO_ACESSO = Object.freeze([
  'dono',
  'admin',
  'gerente',
  'master',
]);

export function normalizarEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function normalizarPapel(papel) {
  return String(papel || '').trim().toLowerCase();
}

export function ehEmailMaster(email) {
  const alvo = normalizarEmail(email);
  if (!alvo) return false;
  if (EMAILS_ADMIN_MASTER.includes(alvo)) return true;
  try {
    const su = normalizarEmail(import.meta.env?.VITE_SU);
    if (su && alvo === su) return true;
  } catch {
    // runtime Node / testes sem import.meta.env
  }
  return false;
}

export function ehPapelAutorizado(papel, allowedRoles = PAPEIS_OPERACIONAIS) {
  const norm = normalizarPapel(papel);
  if (!norm) return false;
  return allowedRoles.map(normalizarPapel).includes(norm);
}

/**
 * Rota operacional padrão após o login conforme o papel do usuário.
 * Tanto corretores quanto gestores operam no painel principal `/admin`
 * (onde `permissoes-menu.js` e as Firestore Rules regulam cada aba).
 */
export function rotaPadraoPorPapel(papel) {
  const norm = normalizarPapel(papel);
  if (norm === 'master') return '/admin';
  if (PAPEIS_OPERACIONAIS.includes(norm)) return '/admin';
  return '/admin';
}

export function extrairImobiliariaConvite(search = '') {
  try {
    const params = new URLSearchParams(search || '');
    const id = (params.get('imob') || params.get('oficina') || params.get('oficinaId') || '').trim();
    return id || null;
  } catch {
    return null;
  }
}

/**
 * Payload de `usuarios/{uid}` estritamente compatível com a whitelist de
 * `firestore.rules` (allow create):
 *   ['uid', 'oficinaId', 'nome', 'email', 'papel', 'permissoes', 'criadoEm', 'telefone', 'onboardingFeito']
 */
export function montarPayloadUsuario({ user, oficinaId, papel = 'dono', nome }) {
  const email = normalizarEmail(user?.email);
  const nomeFallback = email ? email.split('@')[0] : 'Corretor';
  const nomeFinal = String(nome || user?.displayName || nomeFallback || 'Corretor')
    .trim()
    .slice(0, 120);

  return {
    uid: user.uid,
    oficinaId: oficinaId || user.uid,
    nome: nomeFinal,
    email: email.slice(0, 120),
    papel: normalizarPapel(papel) || 'dono',
    criadoEm: serverTimestamp(),
    onboardingFeito: false,
  };
}

/**
 * Payload de `oficinas/{uid}` estritamente compatível com a whitelist de
 * `firestore.rules` (allow create): plano sempre gratuito e nivelInteligencia 'padrao'.
 */
export function montarPayloadOficina({ user, nome }) {
  const email = normalizarEmail(user?.email);
  const nomeFinal = String(nome || user?.displayName || 'Minha Imobiliária')
    .trim()
    .slice(0, 120);

  return {
    uid: user.uid,
    nome: nomeFinal,
    nomeOficina: nomeFinal,
    email: email.slice(0, 160),
    plano: 'gratuito',
    isPro: false,
    nivelInteligencia: 'padrao',
    ativo: true,
    criadoEm: serverTimestamp(),
  };
}

/**
 * Traduz códigos de erro do Firebase Auth / Firestore para mensagens claras.
 */
export function traduzirErroAuth(error, contexto = 'email') {
  const code = error?.code || '';

  if (
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.';
  }
  if (code === 'auth/invalid-email') {
    return 'Formato de e-mail inválido.';
  }
  if (code === 'auth/user-disabled') {
    return 'Esta conta foi desativada. Fale com o gestor da imobiliária.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas sem sucesso. Aguarde alguns instantes e tente novamente.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Falha de conexão com a rede. Verifique sua internet.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Acesso com Google cancelado.';
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela do Google. Permita pop-ups para continuar.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Este e-mail já está vinculado a outro método de login.';
  }
  if (code === 'permission-denied') {
    return contexto === 'google'
      ? 'Permissão negada ao registrar ou consultar os dados da conta.'
      : 'Permissão negada ao acessar os dados da conta.';
  }

  return error?.message || (contexto === 'google'
    ? 'Acesso com Google cancelado ou falhou.'
    : 'Erro ao realizar login. Tente novamente.');
}

/**
 * Garante que o usuário autenticado (corretor autônomo, corretor de equipe ou
 * gestor/dono) possua perfil válido em `usuarios/{uid}` e vínculo com uma
 * organização válida em `oficinas/{oficinaId}`.
 *
 * - Nunca faz queries globais (`collectionGroup` / `where` em `oficinas`) que
 *   esbarram em `permission-denied`.
 * - Se `usuarios/{uid}` já existe: respeita `oficinaId` e `papel` existentes,
 *   reparando apenas `oficinaId` ausente.
 * - Se `usuarios/{uid}` ainda não existe:
 *     1) Se houver `imobiliariaConviteId` e registro em `oficinas/{oid}/equipe/{uid}`,
 *        vincula o corretor àquela imobiliária com `papel: 'corretor'`.
 *     2) Caso contrário, provisiona o perfil pessoal e a organização gratuita do
 *        próprio usuário (`oficinas/{uid}`), com fallback seguro caso as regras
 *        em produção ainda restrinjam auto-criação ao papel `'dono'`.
 */
export async function garantirPerfilAcesso(
  db,
  user,
  { papelPreferido = 'dono', imobiliariaConviteId = null } = {}
) {
  if (!user?.uid) {
    return { autorizado: false, motivo: 'Usuário inválido.' };
  }

  const uid = user.uid;
  const master = ehEmailMaster(user.email);
  const userRef = doc(db, 'usuarios', uid);
  const userSnap = await getDoc(userRef);

  // 1. Perfil já existente em usuarios/{uid}
  if (userSnap.exists()) {
    const dados = userSnap.data() || {};
    let oficinaId = dados.oficinaId || '';
    let papel = master ? 'master' : normalizarPapel(dados.papel) || 'dono';

    // Se o usuário já tinha perfil sem oficinaId, tenta vincular ao convite ou ao próprio uid
    if (!oficinaId) {
      oficinaId = uid;
      try {
        await setDoc(userRef, { oficinaId: uid }, { merge: true });
      } catch (e) {
        console.warn('Aviso ao reparar usuarios/{uid}.oficinaId:', e?.message);
      }
    }

    // Se pertence a uma imobiliária de terceiros, confere eventual promoção/papel na subcoleção equipe
    if (!master && oficinaId && oficinaId !== uid) {
      try {
        const eqSnap = await getDoc(doc(db, 'oficinas', oficinaId, 'equipe', uid));
        if (eqSnap.exists()) {
          const eqData = eqSnap.data() || {};
          if (eqData.ativo === false) {
            return { autorizado: false, motivo: 'Seu acesso nesta imobiliária foi desativado pelo gestor.' };
          }
          const nivelEq = normalizarPapel(eqData.nivelAcesso);
          if (nivelEq === 'gerente' || nivelEq === 'admin') {
            papel = 'admin';
          }
        }
      } catch (e) {
        console.warn('Aviso ao consultar equipe/{uid}:', e?.message);
      }
    }

    // Garante documento da organização própria quando o tenant é o próprio uid
    if (oficinaId === uid) {
      await garantirOrganizacaoPropria(db, user, dados.nome);
    }

    return {
      autorizado: true,
      oficinaId,
      papel,
      perfil: {
        uid,
        ...dados,
        oficinaId,
        papel,
      },
    };
  }

  // 2. Primeiro acesso sem documento usuarios/{uid}: checa vínculo por convite de equipe
  if (imobiliariaConviteId && imobiliariaConviteId !== uid) {
    try {
      const equipeRef = doc(db, 'oficinas', imobiliariaConviteId, 'equipe', uid);
      const equipeSnap = await getDoc(equipeRef);
      if (equipeSnap.exists()) {
        const eqData = equipeSnap.data() || {};
        if (eqData.ativo === false) {
          return { autorizado: false, motivo: 'Seu acesso nesta imobiliária está inativo.' };
        }
        const payloadCorretorEquipe = montarPayloadUsuario({
          user,
          oficinaId: imobiliariaConviteId,
          papel: 'corretor',
          nome: eqData.nome || user.displayName,
        });
        try {
          await setDoc(userRef, payloadCorretorEquipe);
        } catch (errCreate) {
          console.warn('Aviso ao gravar usuarios/{uid} vinculado à equipe:', errCreate?.message);
        }
        const nivelEq = normalizarPapel(eqData.nivelAcesso);
        const papelEfetivo = master
          ? 'master'
          : (nivelEq === 'gerente' || nivelEq === 'admin' ? 'admin' : 'corretor');

        return {
          autorizado: true,
          oficinaId: imobiliariaConviteId,
          papel: papelEfetivo,
          perfil: {
            ...payloadCorretorEquipe,
            papel: papelEfetivo,
          },
        };
      }
    } catch (e) {
      console.warn('Aviso ao verificar convite de equipe:', e?.message);
    }
  }

  // 3. Auto-cadastro / primeiro acesso autônomo (e-mail/senha ou Google)
  const papelInicial = master
    ? 'dono'
    : (normalizarPapel(papelPreferido) === 'corretor' ? 'corretor' : 'dono');

  let papelGravado = papelInicial;
  const payloadUsuario = montarPayloadUsuario({
    user,
    oficinaId: uid,
    papel: papelInicial,
  });

  try {
    await setDoc(userRef, payloadUsuario);
  } catch (err) {
    // Fallback de compatibilidade: caso firestore.rules em produção ainda aceite apenas papel 'dono' na criação
    if (err?.code === 'permission-denied' && papelInicial !== 'dono') {
      papelGravado = 'dono';
      await setDoc(
        userRef,
        montarPayloadUsuario({ user, oficinaId: uid, papel: 'dono' })
      );
    } else {
      throw err;
    }
  }

  await garantirOrganizacaoPropria(db, user, payloadUsuario.nome);

  return {
    autorizado: true,
    oficinaId: uid,
    papel: master ? 'master' : papelGravado,
    perfil: {
      ...payloadUsuario,
      papel: master ? 'master' : papelGravado,
    },
  };
}

async function garantirOrganizacaoPropria(db, user, nomePreferido) {
  const oficinaRef = doc(db, 'oficinas', user.uid);
  const oficinaSnap = await getDoc(oficinaRef);
  if (!oficinaSnap.exists()) {
    await setDoc(
      oficinaRef,
      montarPayloadOficina({ user, nome: nomePreferido }),
      { merge: true }
    );
  }
}
