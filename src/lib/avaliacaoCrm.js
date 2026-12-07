/**
 * avaliacaoCrm.js
 *
 * Ponte entre a Avaliação de Imóvel (PTAM / captação) e o CRM de clientes:
 * transforma o rascunho gerado na avaliação em um card que nasce já na etapa
 * "Avaliação / Captação" do funil, com valor estimado, área e endereço.
 *
 * Módulo puro (sem React, sem Firebase) para poder ser exercitado em Node puro
 * pelos testes e reutilizado por qualquer tela que precise abrir o card.
 */
import { parseMoedaBR } from './moedaBR.js';

/** Etapa do funil onde o card da avaliação é criado (ver AbaFunilLeads). */
export const ESTAGIO_AVALIACAO_CRM = 'Avaliação / Captação';

/** Origem gravada no lead — permite ao painel separar handoffs de avaliação. */
export const ORIGEM_AVALIACAO_CRM = 'Avaliação de Imóvel';

const limpar = (valor) => String(valor ?? '').trim();

/**
 * Monta o documento do card de CRM a partir dos dados da avaliação.
 * Nunca lança: campo faltando vira string vazia / zero.
 */
export function montarCardAvaliacaoCrm({
  solicitante = '',
  telefone = '',
  cidade = '',
  bairro = '',
  valor = '',
  areaTotal = '',
  areaConstruida = '',
  corretor = '',
  creci = '',
  referencia = '',
  observacoes = '',
  origem = ORIGEM_AVALIACAO_CRM,
} = {}) {
  const local = [limpar(bairro), limpar(cidade)].filter(Boolean).join(' - ');
  const nome = limpar(solicitante) || (local ? `Avaliação · ${local}` : 'Avaliação de Imóvel');

  return {
    nome,
    telefone: limpar(telefone).replace(/\D/g, ''),
    interesse: 'Avaliação',
    tipoContato: 'Proprietário',
    bairro: local,
    orcamento: parseMoedaBR(valor),
    estagio: ESTAGIO_AVALIACAO_CRM,
    corretorResponsavel: limpar(corretor) || 'Atendimento Direto',
    corretorWhatsapp: '',
    distribuidoPorRoleta: false,
    prazoAceiteMin: 0,
    origem,
    referencia: limpar(referencia),
    areaTotal: Number(areaTotal) || 0,
    areaConstruida: Number(areaConstruida) || 0,
    creci: limpar(creci),
    observacoes: limpar(observacoes).slice(0, 600),
  };
}

/**
 * Ao gravar a avaliação sobre um card que já existe (mesmo cliente/endereço),
 * devolve apenas os campos que devem ser atualizados.
 */
export function atualizacaoCardAvaliacao(card = {}) {
  return {
    estagio: ESTAGIO_AVALIACAO_CRM,
    orcamento: Number(card?.orcamento) || 0,
    observacoes: limpar(card?.observacoes).slice(0, 600),
    referencia: limpar(card?.referencia),
    atualizadoEm: new Date().toISOString(),
  };
}
