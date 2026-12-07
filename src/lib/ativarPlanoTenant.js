/**
 * src/lib/ativarPlanoTenant.js — liberar/trocar o plano de um tenant
 * ============================================================================
 * D-23.42 — O Admin Total libera o plano de um cliente depois do pagamento
 * sem editar Firestore na mão. A escrita continua sendo exclusiva do backend:
 * esta função só chama a Cloud Function `ativarPlano` (functions/index.js),
 * que agora aceita `oficinaId` quando quem chama é administrador da plataforma
 * (claim `admin=true`).
 *
 * Nada aqui grava valor de plano no componente: as chaves vêm de
 * `shared/planos.json` via `src/lib/planos.js` (PLANOS_ATIVAVEIS).
 * ============================================================================
 */
import { getApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';

const metaEnv =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env
    : typeof process !== 'undefined' && process.env
      ? process.env
      : {};

/** Mesma região padrão da Cloud Function (`functions/index.js`). */
export const REGIAO_FUNCOES = metaEnv.VITE_FUNCTIONS_REGION || 'southamerica-east1';

export const MENSAGEM_FUNCAO_INDISPONIVEL =
  'Backend de planos indisponível. Confirme se a Cloud Function ativarPlano está publicada (firebase deploy --only functions).';

/**
 * Chama `ativarPlano` para a conta informada.
 * @returns {Promise<{ok: boolean, mensagem: string, plano?: string, dados?: object}>}
 */
export async function liberarPlanoDoTenant({
  oficinaId,
  plano,
  ciclo = 'mensal',
  timeoutMs = 20000,
} = {}) {
  const id = String(oficinaId ?? '').trim();
  const chave = String(plano ?? '').trim().toLowerCase();

  if (!id) return { ok: false, mensagem: 'Selecione a conta do cliente antes de liberar o plano.' };
  if (!chave) return { ok: false, mensagem: 'Escolha um plano válido antes de liberar.' };

  let chamar;
  try {
    chamar = httpsCallable(getFunctions(getApp(), REGIAO_FUNCOES), 'ativarPlano');
  } catch (erro) {
    return { ok: false, mensagem: erro?.message || MENSAGEM_FUNCAO_INDISPONIVEL };
  }

  try {
    const resposta = await Promise.race([
      chamar({ oficinaId: id, plano: chave, ciclo }),
      new Promise((_, rejeitar) => {
        setTimeout(
          () => rejeitar(Object.assign(new Error('Tempo esgotado ao falar com o backend.'), { code: 'deadline-exceeded' })),
          timeoutMs,
        );
      }),
    ]);

    const dados = resposta?.data && typeof resposta.data === 'object' ? resposta.data : {};
    if (dados.ok === false) {
      return { ok: false, mensagem: dados.mensagem || 'O backend recusou a ativação do plano.' };
    }
    return {
      ok: true,
      plano: String(dados.plano ?? chave),
      dados,
      mensagem: dados.mensagem || `Plano ${String(dados.plano ?? chave).toUpperCase()} liberado para ${id}.`,
    };
  } catch (erro) {
    const codigo = String(erro?.code || '');
    if (codigo.includes('permission-denied')) {
      return {
        ok: false,
        mensagem: 'Sua conta não tem a permissão de administrador da plataforma (claim admin=true).',
      };
    }
    if (codigo.includes('unauthenticated')) {
      return { ok: false, mensagem: 'Sessão expirada. Entre novamente para liberar o plano.' };
    }
    if (codigo.includes('invalid-argument')) {
      return { ok: false, mensagem: erro?.message || 'Plano inválido para ativação.' };
    }
    if (
      codigo.includes('not-found') ||
      codigo.includes('unavailable') ||
      codigo.includes('internal') ||
      codigo.includes('deadline')
    ) {
      return { ok: false, mensagem: MENSAGEM_FUNCAO_INDISPONIVEL };
    }
    return { ok: false, mensagem: erro?.message || 'Falha ao liberar o plano da conta.' };
  }
}
