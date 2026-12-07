/**
 * src/lib/tenantGestao.js — "Gerenciar Conta de Cliente" (ADMIN TOTAL)
 * ============================================================================
 * D-23.42 — O administrador da plataforma (claim `admin=true` ou VITE_SU) pode
 * abrir o painel DENTRO da conta de um cliente para configurar a Pólen, os
 * imóveis, as configurações e liberar o plano depois do pagamento, sem editar
 * código.
 *
 * REGRAS (não flexibilizar)
 *   1. A conta escolhida vive só na SESSÃO (`sessionStorage`): fechar o
 *      navegador volta para a conta do próprio administrador.
 *   2. NUNCA sobrescreve `localStorage.imobiliariaId` do administrador: o
 *      tenant do cliente é um contexto temporário de leitura/escrita.
 *   3. Quem chama precisa passar por `ehMasterPlataforma` antes de usar o id
 *      (guarda dupla no `AdminNovo.jsx`).
 *   4. A identidade base da plataforma continua sendo Express Imobi Tech; a
 *      conta de um cliente nunca vira padrão global.
 * ============================================================================
 */
import { NOME_IMOBILIARIA_PENDENTE, NOME_PLATAFORMA } from '../data/polenPresets.js';

export const CHAVE_CONTA_GERENCIADA = 'expressimobi:contaGerenciada';

/** Ids que nunca aparecem no seletor (dono da plataforma / legado). */
export const TENANTS_RESERVADOS = Object.freeze(['MASTER']);

/** Identidade base da plataforma, usada em textos do seletor. */
export const CONTA_BASE_PLATAFORMA = NOME_PLATAFORMA;

function lerSessao() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

/** Nome humano do tenant: nome → nomeImobiliaria → nomeOficina → e-mail → id. */
export function nomeExibicaoTenant(dados = {}, id = '') {
  const d = dados && typeof dados === 'object' ? dados : {};
  const candidatos = [
    d.nome,
    d.nomeImobiliaria,
    d.nomeOficina,
    d.nomeFantasia,
    d.razaoSocial,
    d.email,
  ];
  for (const bruto of candidatos) {
    const texto = String(bruto ?? '').trim();
    if (texto) return texto;
  }
  const ident = String(id ?? '').trim();
  return ident || NOME_IMOBILIARIA_PENDENTE;
}

const ALIAS_GRATIS = new Set(['', 'gratis', 'grátis', 'gratuito', 'free', 'trial']);

/** Rótulo do plano do tenant para o seletor ("Grátis", "PRO", "PLUS", ...). */
export function planoExibicaoTenant(dados = {}) {
  const chave = String(dados?.plano ?? '').trim().toLowerCase();
  if (ALIAS_GRATIS.has(chave)) return 'Grátis';
  if (chave === 'plus' || chave === 'profissional' || chave === 'plano_profissional') return 'PLUS';
  if (chave === 'pro' || chave === 'essencial_plus' || chave === 'essencialplus') return 'PRO';
  return chave.toUpperCase();
}

export function tenantReservado(id) {
  return TENANTS_RESERVADOS.includes(String(id ?? '').trim());
}

/** Normaliza `{ id, nome }` vindo do seletor, da sessão ou de teste. */
export function normalizarContaGerenciada(bruto) {
  if (!bruto || typeof bruto !== 'object') return null;
  const id = String(bruto.id ?? '').trim();
  if (!id || tenantReservado(id)) return null;
  return { id, nome: nomeExibicaoTenant(bruto, id) };
}

export function lerContaGerenciada() {
  const sessao = lerSessao();
  if (!sessao) return null;
  try {
    return normalizarContaGerenciada(JSON.parse(sessao.getItem(CHAVE_CONTA_GERENCIADA) || 'null'));
  } catch {
    return null;
  }
}

export function gravarContaGerenciada(conta) {
  const sessao = lerSessao();
  const normalizada = normalizarContaGerenciada(conta);
  if (!sessao) return normalizada;
  try {
    if (!normalizada) sessao.removeItem(CHAVE_CONTA_GERENCIADA);
    else sessao.setItem(CHAVE_CONTA_GERENCIADA, JSON.stringify(normalizada));
  } catch {
    /* modo privado / storage bloqueado: vale só em memória */
  }
  return normalizada;
}

export function limparContaGerenciada() {
  return gravarContaGerenciada(null);
}

/**
 * Converte os documentos de `oficinas` (listados pelo master) no formato do
 * seletor, em ordem alfabética e sem a conta reservada da plataforma.
 * Aceita `{ id, dados }` ou o próprio documento.
 */
export function listaTenantsParaSelecao(docs = []) {
  const lista = Array.isArray(docs) ? docs : [];
  return lista
    .map((doc) => {
      const id = String(doc?.id ?? '').trim();
      if (!id || tenantReservado(id)) return null;
      const dados = doc?.dados && typeof doc.dados === 'object' ? doc.dados : doc || {};
      return {
        id,
        nome: nomeExibicaoTenant(dados, id),
        plano: planoExibicaoTenant(dados),
        email: String(dados?.email ?? '').trim(),
        cidade: String(dados?.cidade ?? '').trim(),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Filtro de busca do seletor (nome, e-mail, cidade ou id). */
export function filtrarTenants(lista = [], termo = '') {
  const arr = Array.isArray(lista) ? lista : [];
  const alvo = String(termo ?? '').trim().toLowerCase();
  if (!alvo) return arr;
  return arr.filter((t) =>
    `${t?.nome ?? ''} ${t?.email ?? ''} ${t?.cidade ?? ''} ${t?.id ?? ''}`
      .toLowerCase()
      .includes(alvo),
  );
}
