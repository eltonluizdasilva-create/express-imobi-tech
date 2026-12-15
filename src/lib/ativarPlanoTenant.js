/**
 * Libera/troca o plano do tenant pelo endpoint autenticado da Vercel.
 * A escrita e a autorização permanecem exclusivas do backend.
 */
import { auth } from './firebase.js';

export const ROTA_ATIVAR_PLANO = '/api/ativar-plano';

export const MENSAGEM_FUNCAO_INDISPONIVEL =
  'Backend de planos indisponível. Confirme se a rota /api/ativar-plano está publicada e a credencial do servidor configurada.';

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

  const usuario = auth?.currentUser;
  if (!usuario) {
    return { ok: false, mensagem: 'Sessão expirada. Entre novamente para liberar o plano.' };
  }

  let idToken;
  try {
    idToken = await usuario.getIdToken();
  } catch (erro) {
    return { ok: false, mensagem: erro?.message || 'Não foi possível validar a sessão.' };
  }
  if (!idToken) {
    return { ok: false, mensagem: 'Sessão expirada. Entre novamente para liberar o plano.' };
  }

  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const resposta = await fetch(ROTA_ATIVAR_PLANO, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ oficinaId: id, plano: chave, ciclo }),
      signal: controlador.signal,
    });
    const dados = await resposta.json();
    if (!resposta.ok || dados?.ok !== true) {
      if (resposta.status === 401) {
        return { ok: false, mensagem: 'Sessão expirada. Entre novamente para liberar o plano.' };
      }
      if (resposta.status === 403) {
        return {
          ok: false,
          mensagem: 'Sua conta não tem permissão para liberar o plano desta imobiliária.',
        };
      }
      if (resposta.status === 503) {
        return { ok: false, mensagem: MENSAGEM_FUNCAO_INDISPONIVEL };
      }
      return {
        ok: false,
        mensagem: dados?.mensagem || dados?.error || 'O backend recusou a ativação do plano.',
      };
    }

    return {
      ok: true,
      plano: String(dados.plano ?? chave),
      dados,
      mensagem: dados.mensagem || `Plano ${String(dados.plano ?? chave).toUpperCase()} liberado para ${id}.`,
    };
  } catch (erro) {
    if (erro?.name === 'AbortError') {
      return { ok: false, mensagem: 'Tempo esgotado ao falar com o backend de planos.' };
    }
    return { ok: false, mensagem: erro?.message || MENSAGEM_FUNCAO_INDISPONIVEL };
  } finally {
    clearTimeout(timer);
  }
}
