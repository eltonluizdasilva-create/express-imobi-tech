/**
 * perfilAtuacao.js
 *
 * Estado do "Você atua como?" (corretor autônomo x imobiliária) usado pela
 * navegação e pelo onboarding sequencial de 4 passos.
 *
 * Fonte de verdade: tenant `oficinas/{id}.perfilAtuacao` → usuário
 * `usuarios/{uid}.perfilAtuacao` → localStorage (fallback offline). Módulo puro
 * (sem React) para rodar em Node e ser importado por componente sem quebrar o
 * Fast Refresh.
 */

export const PERFIS_ATUACAO = ['autonomo', 'imobiliaria'];

export const CHAVE_PERFIL_ATUACAO = 'express_imobi_perfil_atuacao';
export const CHAVE_ONBOARDING_4P = 'express_imobi_onboarding_4p';

const perfilValido = (valor) => (PERFIS_ATUACAO.includes(valor) ? valor : null);

/** Lê o perfil salvo: banco (tenant/usuário) tem prioridade sobre o local. */
export function lerPerfilAtuacaoInicial(dadosImobiliaria = null, perfilUsuario = null) {
  const doBanco = perfilValido(
    dadosImobiliaria?.perfilAtuacao || perfilUsuario?.perfilAtuacao || null,
  );
  if (doBanco) return doBanco;
  try {
    if (typeof localStorage !== 'undefined') {
      const salvo = perfilValido(localStorage.getItem(CHAVE_PERFIL_ATUACAO));
      if (salvo) return salvo;
    }
  } catch {
    /* navegador sem storage (modo privado) — sem fallback local */
  }
  return null;
}

/** Progresso local dos 4 passos (dispensado, minimizado, passos concluídos). */
export function lerEstadoLocalOnboarding() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const bruto = localStorage.getItem(CHAVE_ONBOARDING_4P);
    return bruto ? JSON.parse(bruto) : {};
  } catch {
    return {};
  }
}

export function gravarEstadoLocalOnboarding(parcial = {}) {
  try {
    if (typeof localStorage === 'undefined') return;
    const atual = lerEstadoLocalOnboarding();
    localStorage.setItem(CHAVE_ONBOARDING_4P, JSON.stringify({ ...atual, ...parcial }));
  } catch {
    /* modo privado: o progresso simplesmente não persiste */
  }
}
