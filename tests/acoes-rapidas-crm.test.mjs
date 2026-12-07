/**
 * Rotina de 4 abas, ação rápida "+", onboarding sequencial e ponte
 * Avaliação → CRM (card na etapa "Avaliação / Captação").
 */
import { readFileSync } from 'node:fs';
import {
  ESTAGIO_AVALIACAO_CRM,
  ORIGEM_AVALIACAO_CRM,
  atualizacaoCardAvaliacao,
  montarCardAvaliacaoCrm,
} from '../src/lib/avaliacaoCrm.js';
import {
  CHAVE_PERFIL_ATUACAO,
  gravarEstadoLocalOnboarding,
  lerEstadoLocalOnboarding,
  lerPerfilAtuacaoInicial,
} from '../src/lib/perfilAtuacao.js';

let falhas = 0;
const ok = (n, c, e = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${e ? ' — ' + e : ''}`); if (!c) falhas += 1; };

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');
const sidebar = ler('src/components/admin/SidebarAdmin.jsx');
const admin = ler('src/AdminNovo.jsx');
const fab = ler('src/components/admin/AcaoRapidaFab.jsx');
const funil = ler('src/components/imobi/AbaFunilLeads.jsx');
const avaliacao = ler('src/components/imobi/AvaliacaoImovel.jsx');
const trilho = ler('src/components/onboarding/TrilhoSequencialOnboarding.jsx');
const onboarding = ler('src/components/onboarding/OnboardingPrimeiroUso.jsx');

/* ───────────── 1. Card do CRM gerado pela avaliação ───────────── */
const cheio = montarCardAvaliacaoCrm({
  solicitante: 'Maria Oliveira',
  telefone: '(34) 99999-8888',
  cidade: 'Uberlândia',
  bairro: 'Tibery',
  valor: '450.000,00',
  areaTotal: '360',
  areaConstruida: '240',
  corretor: 'João Correia',
  creci: 'MG-12345',
  referencia: 'RESIDENCIAL-TIBERY',
  observacoes: 'x'.repeat(900),
});

ok('etapa do funil é "Avaliação / Captação"', cheio.estagio === ESTAGIO_AVALIACAO_CRM && ESTAGIO_AVALIACAO_CRM === 'Avaliação / Captação');
ok('origem identifica a avaliação', cheio.origem === ORIGEM_AVALIACAO_CRM);
ok('nome vem do solicitante', cheio.nome === 'Maria Oliveira');
ok('telefone só com dígitos', cheio.telefone === '34999998888');
ok('valor mascarado vira número', cheio.orcamento === 450000, String(cheio.orcamento));
ok('endereço junta bairro e cidade', cheio.bairro === 'Tibery - Uberlândia');
ok('áreas viram número', cheio.areaTotal === 360 && cheio.areaConstruida === 240);
ok('responsável e CRECI preservados', cheio.corretorResponsavel === 'João Correia' && cheio.creci === 'MG-12345');
ok('observações cortadas em 600', cheio.observacoes.length === 600);
ok('não entra na roleta automaticamente', cheio.distribuidoPorRoleta === false);
ok('card é do proprietário pedindo avaliação', cheio.tipoContato === 'Proprietário' && cheio.interesse === 'Avaliação');

const vazio = montarCardAvaliacaoCrm();
ok('sem dados não quebra', vazio.nome === 'Avaliação de Imóvel' && vazio.telefone === '' && vazio.orcamento === 0);
ok('sem nome mas com bairro usa o endereço',
  montarCardAvaliacaoCrm({ bairro: 'Santa Mônica', cidade: 'Uberlândia' }).nome === 'Avaliação · Santa Mônica - Uberlândia');
ok('sem corretor cai em Atendimento Direto', vazio.corretorResponsavel === 'Atendimento Direto');

const atualizacao = atualizacaoCardAvaliacao(cheio);
ok('atualização mantém a etapa e o valor', atualizacao.estagio === ESTAGIO_AVALIACAO_CRM && atualizacao.orcamento === 450000);
ok('atualização não devolve campo indefinido', Object.keys(atualizacao).every((k) => atualizacao[k] !== undefined));

/* ───────────── 2. Avaliação grava o card no CRM ───────────── */
ok('AvaliacaoImovel importa a ponte do CRM', avaliacao.includes("from '../../lib/avaliacaoCrm.js'"));
ok('AvaliacaoImovel recebe o id da imobiliária', avaliacao.includes('imobiliariaId = '));
ok('exportar cria o card em leads_imobi', avaliacao.includes("collection(db, 'oficinas', imobiliariaId, 'leads_imobi')"));
ok('exportar avisa a etapa criada', avaliacao.includes('Card criado no CRM'));
ok('exportar oferece atalho "Ver no CRM" sem redirecionar sozinho',
  avaliacao.includes('Ver no CRM') && avaliacao.includes("setAbaAtiva('funil_leads')")
  && avaliacao.includes('if (comCrm) return;'));
ok('funil tem a coluna de avaliação/captação', funil.includes("{ titulo: 'Avaliação / Captação'"));
ok('select do card permite mover para a etapa', funil.includes('<option value="Avaliação / Captação">'));


/* ───────────── 3. Sidebar: 4 abas + engrenagem ───────────── */
const abas = sidebar.slice(sidebar.indexOf('const ABAS_ROTINA ='), sidebar.indexOf('// Itens do Rodapé'));
const idsAbas = [...abas.matchAll(/\n\s{6}id: '([a-z_]+)'/g)].map((m) => m[1]);
ok('quatro abas de rotina', idsAbas.length === 4, idsAbas.join(', '));
ok('ordem: início, imóveis, clientes e Time IA',
  idsAbas.join(',') === 'dashboard_imobi,captacao_imobi,funil_leads,time_ia', idsAbas.join(','));
ok('Time IA é bloco destacado (Pólen · Zara · Tom)',
  abas.includes("id: 'time_ia'") && abas.includes('destaque: true') && abas.includes('Sparkles'));
ok('Avaliação de Imóvel é atalho visível dentro de Imóveis',
  abas.includes("atalhos: [") && abas.includes("id: 'avaliacao_imovel'"));
ok('engrenagem no rodapé guarda config, equipe e plano',
  sidebar.includes('ITENS_ENGRENAGEM') && sidebar.includes("id: 'config'") && sidebar.includes("id: 'meuplano'"));
ok('config/equipe/plano vivem no menu da engrenagem',
  sidebar.includes('menuEngrenagemAberto') && sidebar.includes('abaEngrenagemAtiva'));
ok('Modo Completo tem um único grupo de gestão',
  sidebar.includes("key: 'gestao'") && sidebar.includes("titulo: 'Gestão do Negócio'")
  && !sidebar.includes("key: 'fechamento'") && !sidebar.includes("key: 'avancado'")
  && !sidebar.includes("titulo: 'Ferramentas de Fechamento'"));
ok('autônomo não vê área de equipe',
  sidebar.includes("const ehAutonomo = perfilAtuacao === 'autonomo'") && sidebar.includes('const mostrarEquipe = !ehAutonomo'));

/* ───────────── 4. AdminNovo liga perfil, secretária e handoffs ───────────── */
ok('AdminNovo lê o perfil de atuação do tenant', admin.includes('lerPerfilAtuacaoInicial(dadosImobiliaria, perfilUsuario)'));
ok('AdminNovo guarda o perfil em estado', admin.includes('const [perfilAtuacao, setPerfilAtuacao]'));
ok('AdminNovo passa perfil para a Sidebar', admin.includes('perfilAtuacao={perfilAtuacao}'));
ok('AdminNovo passa o nome white-label da secretária', admin.includes('nomeAssistente={nomeSecretaria}'));
ok('AdminNovo passa os handoffs pendentes', admin.includes('alertasHandoffCount={alertasHandoffPendentes}'));
ok('AdminNovo liga o onboarding de 4 passos', admin.includes('modoSequencial4Passos'));
ok('onboarding recebe imóvel recém-salvo',
  admin.includes('imovelRecemSalvo={Boolean(sucessoImovel)}') && admin.includes('onConsumirImovelRecemSalvo={() => setSucessoImovel('));
ok('onboarding recebe a oficina e o uid',
  admin.includes('oficinaId={imobiliariaId}') && admin.includes('uid={currentUserId}'));
ok('OnboardingPrimeiroUso delega para o trilho', onboarding.includes('<TrilhoSequencialOnboarding {...props} />'));
ok('trilho grava o perfil no tenant', trilho.includes("doc(db, 'oficinas', oficinaId)") && trilho.includes('perfilAtuacao: novoPerfil'));
ok('trilho tem os quatro passos em sequência',
  trilho.includes('Sua Marca') && trilho.includes('passoSugerido') && trilho.includes('passo4Ok'));

/* ───────────── 5. Ação rápida "+" ───────────── */
ok('AdminNovo renderiza o botão de ação rápida', admin.includes('<AcaoRapidaFab'));
ok('ação rápida abre novo imóvel, novo lead e nova avaliação',
  admin.includes('onNovoImovel={() => setModalNovoImovel(true)}') &&
  admin.includes('onNovoLead={() => quickActions.setModalClienteAberto?.(true)}') &&
  admin.includes("onNovaAvaliacao={() => setAbaAtiva('avaliacao_imovel')}"));
ok('três ações declaradas uma única vez',
  fab.includes("id: 'imovel'") && fab.includes("id: 'lead'") && fab.includes("id: 'avaliacao'"));
ok('botão some da aba da secretária', admin.includes("oculto={abaAtiva === 'sofia_whatsapp'}"));
ok('chat da Sofia escondido no simulador da Pólen', admin.includes("{abaAtiva !== 'sofia_whatsapp' && ("));
ok('o "+" é o único botão flutuante e ocupa o canto inferior direito',
  fab.includes('bottom-20 right-4') && fab.includes('md:bottom-6 md:right-6')
  && !ler('src/components/FloatingButtons.jsx').includes('fixed bottom-20'));
ok('Sofia (suporte) é acessível pelo "?" da topbar',
  admin.includes('onAbrirSuporte={() => setHubAssistentesAberto(true)}')
  && admin.includes('aberto={hubAssistentesAberto}')
  && ler('src/components/admin/TopbarAdmin.jsx').includes('Suporte com a Sofia'));
ok('fecha com ESC e clique fora', fab.includes("e.key === 'Escape'") && fab.includes('fecharFora'));

/* ───────────── 6. Perfil de atuação (lib pura) ───────────── */
const memoria = new Map();
globalThis.localStorage = {
  getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
  setItem: (k, v) => memoria.set(k, String(v)),
  removeItem: (k) => memoria.delete(k),
};

ok('trilho importa os helpers do lib', trilho.includes("from '../../lib/perfilAtuacao'"));
ok('tenant vence o usuário', lerPerfilAtuacaoInicial({ perfilAtuacao: 'imobiliaria' }, { perfilAtuacao: 'autonomo' }) === 'imobiliaria');
ok('usuário vale quando o tenant não tem', lerPerfilAtuacaoInicial({}, { perfilAtuacao: 'autonomo' }) === 'autonomo');
ok('valor inválido cai no localStorage', (() => {
  localStorage.setItem(CHAVE_PERFIL_ATUACAO, 'autonomo');
  return lerPerfilAtuacaoInicial({ perfilAtuacao: 'sei_la' }) === 'autonomo';
})());
localStorage.removeItem(CHAVE_PERFIL_ATUACAO);
ok('sem nada salvo devolve null', lerPerfilAtuacaoInicial() === null);
ok('progresso do onboarding grava e mescla', (() => {
  gravarEstadoLocalOnboarding({ passo2Confirmado: true });
  gravarEstadoLocalOnboarding({ passo4Concluido: true });
  const lido = lerEstadoLocalOnboarding();
  return lido.passo2Confirmado === true && lido.passo4Concluido === true;
})());

console.log(`\n${falhas === 0 ? 'TODOS OS TESTES PASSARAM' : falhas + ' FALHA(S)'}`);
process.exit(falhas === 0 ? 0 : 1);
