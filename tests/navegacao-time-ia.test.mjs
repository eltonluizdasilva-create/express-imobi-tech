/**
 * navegacao-time-ia.test.mjs — regras de navegação do bloco Time IA (D-23.41).
 *
 * O que este teste protege:
 *   1. Pólen · Zara · Tom abrem `sofia_whatsapp`, `agentes_ia` e `brain`;
 *   2. nenhuma das três rotas é expulsa para `meuplano` (nem com SIMULAR PRO);
 *   3. o bloco de 3 abas fica fixo no topo e a abertura volta ao topo do conteúdo;
 *   4. o destaque verde da sidebar não fica preso no Time IA;
 *   5. abrir o Time IA cai na Pólen (sidebar desktop e rodapé do celular);
 *   6. a tela da Pólen não mostra jargão técnico (DeepSeek, polenConfig…);
 *   7. D-23.44 — o simulador da Pólen não arrasta a página para baixo;
 *   8. D-23.44 — o seletor do Time IA continua à vista no Modo Lite.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

const admin = ler('src/AdminNovo.jsx');
const sidebar = ler('src/components/admin/SidebarAdmin.jsx');
const polen = ler('src/components/admin/SofiaWhatsAppTab.jsx');
const simulador = ler('src/components/imobi/SimuladorPolen.jsx');
const timeIA = ler('src/components/admin/TimeIAAbas.jsx');

test('1. rotas do Time IA ficam blindadas contra redirecionamento passivo', () => {
  assert.match(
    admin,
    /const ROTAS_TIME_IA = \['sofia_whatsapp', 'whatsapp_hub', 'secretaria', 'agentes_ia', 'brain'\]/,
    'as três IAs e os links antigos da Pólen continuam na mesma lista',
  );
  assert.match(admin, /const ROTAS_TIME_IA_ABERTAS = new Set\(ROTAS_TIME_IA\)/);

  const guardas = admin.match(/if \(ROTAS_TIME_IA_ABERTAS\.has\(abaAtiva\)\) return;/g) || [];
  assert.equal(
    guardas.length,
    3,
    'guarda de plano, Modo Lite e aba de gestão precisam ignorar as três IAs',
  );
  assert.ok(!admin.includes('ABAS_IA_POLEN'), 'a lista que blindava só a Pólen saiu');
});

test('2. clique em card bloqueado abre o módulo (nunca desvia para Meu Plano)', () => {
  assert.ok(
    !admin.includes("onBloqueado={() => setAbaAtiva('meuplano')}"),
    'o clique em Zara/Tom não pode sequestrar para meuplano',
  );
  assert.match(admin, /onBloqueado=\{\(aba\) => setAbaAtiva\(aba\?\.id \|\| 'sofia_whatsapp'\)\}/);
  assert.match(admin, /onSelecionar=\{setAbaAtiva\}/, 'IA Pólen → sofia_whatsapp');
  assert.match(admin, /ROTA_TIME_IA_ATIVA = \{ whatsapp_hub: 'sofia_whatsapp', secretaria: 'sofia_whatsapp' \}/);
});

test('3. bloco de 3 abas no topo das três rotas + abertura no topo do conteúdo', () => {
  assert.match(admin, /\{ROTAS_TIME_IA\.includes\(abaAtiva\) && \(/);
  assert.match(admin, /abaAtiva=\{ROTA_TIME_IA_ATIVA\[abaAtiva\] \|\| abaAtiva\}/);

  // D-23.44 — o reset de rolagem cobre o container de conteúdo (`<main>`) e a
  // janela, e é IMEDIATO: o `smooth` anterior perdia a corrida para o
  // auto-scroll do simulador da Pólen e a tela parava lá embaixo.
  assert.match(admin, /const conteudoPrincipalRef = useRef\(null\)/, 'o <main> tem ref própria');
  assert.match(
    admin,
    /<main\s*\r?\n\s*ref=\{conteudoPrincipalRef\}/,
    'o container principal de scroll é o <main>',
  );
  assert.match(
    admin,
    /alvo\.scrollTo\(\{ top: 0, left: 0, behavior: 'auto' \}\)/,
    'container de conteúdo volta ao topo sem animação',
  );
  assert.match(
    admin,
    /window\.scrollTo\(\{ top: 0, left: 0, behavior: 'auto' \}\)/,
    'a janela também volta ao topo',
  );
  assert.match(
    admin,
    /useEffect\(\(\) => \{\s*rolarConteudoParaTopo\(\);\s*\}, \[abaAtiva, rolarConteudoParaTopo\]\)/,
    'toda troca de aba rola para o topo',
  );
  assert.ok(
    !/window\.scrollTo\(\{ top: 0, behavior: 'smooth' \}\)/.test(admin),
    'o reset de aba não usa mais rolagem animada',
  );
});

test('4. sidebar: Time IA só fica verde quando uma das três IAs está aberta', () => {
  assert.match(
    sidebar,
    /rotasEquivalentes: \['time_ia', 'sofia_whatsapp', 'whatsapp_hub', 'secretaria', 'agentes_ia', 'brain'\]/,
  );
  assert.match(sidebar, /aba\.destaque[\s\S]*?bg-emerald-100/, 'ativo continua verde (bg-emerald-100)');
  assert.ok(
    !sidebar.includes('border-emerald-500 bg-emerald-50 text-emerald-900 shadow-xs ring-1 ring-emerald-400/40'),
    'o antigo fundo verde permanente saiu do tema claro',
  );
  assert.ok(
    !sidebar.includes('border-emerald-500/60 bg-emerald-900 text-white shadow-[0_0_18px'),
    'o antigo fundo esmeralda permanente saiu do tema escuro',
  );
  assert.match(
    sidebar,
    /'border-emerald-300\/80 bg-white text-slate-800 shadow-xs hover:border-emerald-500\/70 hover:bg-emerald-50\/40'/,
    'inativo fica só com borda subtil (tema claro)',
  );
  assert.match(
    sidebar,
    /'border-emerald-500\/30 bg-\[#060a10\] text-slate-200 hover:border-emerald-500\/60 hover:bg-\[#0b121b\]'/,
    'inativo fica só com borda subtil (tema escuro)',
  );
  assert.match(
    sidebar,
    /\{sidebarRecuada && \(ativo \|\| \(aba\.badge && !aba\.destaque\)\) && \(/,
    'o ponto verde não marca o bloco Time IA como aba selecionada',
  );
});

test('5. sidebar: abrir Time IA cai na Pólen e rola para o topo', () => {
  assert.match(
    sidebar,
    /const abrirAbaRotina = \(aba\) => \{[\s\S]*?setAbaAtiva\(destinoAba\(aba\)\);[\s\S]*?if \(aba\.destaque\) rolarParaTopo\(\);/,
  );
  assert.match(sidebar, /window\.scrollTo\(\{ top: 0, behavior: 'smooth' \}\)/);

  const usos = sidebar.match(/onClick=\{\(\) => abrirAbaRotina\(aba\)\}/g) || [];
  assert.equal(usos.length, 2, 'sidebar desktop e rodapé do celular usam o mesmo atalho');
  assert.match(
    sidebar,
    /abrirAbaRotina\(aba\);\s*\r?\n\s*fecharSidebarMobile\(\);/,
    'o drawer mobile fecha depois de abrir a aba',
  );
});

test('6. tela da Pólen sem jargão técnico', () => {
  assert.ok(polen.includes('Atendimento Inteligente'), 'selo novo do banner');
  assert.ok(!polen.includes('Arquitetura Híbrida ·'), 'selo técnico antigo saiu');
  assert.ok(!polen.includes('Core Geral anti-alucinação'), 'parágrafo técnico antigo saiu');
  assert.ok(
    polen.includes(
      'Atende interessados no WhatsApp a qualquer hora, apresenta os imóveis da sua carteira, identifica o perfil e o momento de compra e passa o resumo pronto para você assumir a conversa.',
    ),
    'parágrafo comercial novo do banner',
  );
  assert.ok(!polen.includes('com base no catálogo e no <code'), 'subtítulo técnico do simulador saiu');
  assert.ok(
    polen.includes('com base nos imóveis cadastrados e nas configurações da sua imobiliária.'),
    'subtítulo do simulador em português claro',
  );
});

test('7. simulador da Pólen rola só a caixa de conversa (não arrasta a página)', () => {
  // Comentários podem citar o bug antigo; o CÓDIGO não pode usá-lo.
  const codigo = simulador
    .split(/\r?\n/)
    .filter((linha) => !/^\s*(\*|\/\*|\/\/)/.test(linha))
    .join('\n');
  assert.ok(
    !codigo.includes('scrollIntoView'),
    'scrollIntoView rola todos os ancestrais e escondia os cards do Time IA',
  );
  assert.match(simulador, /const conversaRef = useRef\(null\)/, 'a conversa tem ref própria');
  assert.match(
    simulador,
    /caixa\.scrollTo\(\{ top: caixa\.scrollHeight, behavior: 'smooth' \}\)/,
    'rolagem acontece dentro da caixa de conversa',
  );
  assert.match(
    simulador,
    /<div ref=\{conversaRef\} className="flex-1[^"]*overflow-y-auto/,
    'a ref fica no container rolável da conversa',
  );
  assert.ok(
    !codigo.includes('fimRef'),
    'o sentinela no fim da conversa (que puxava a página) foi removido',
  );
  assert.ok(
    !/\bfocus\(\)/.test(codigo),
    'nenhum autoFocus empurra o cursor para o simulador ao abrir a aba',
  );
});

test('8. seletor do Time IA continua à vista no Modo Lite', () => {
  assert.ok(timeIA.includes('modoLite = false'), 'o bloco conhece o Modo Lite');
  assert.ok(
    timeIA.includes('data-testid="time-ia-modo-lite"'),
    'no Modo Lite o bloco avisa que as IAs continuam à vista',
  );
  assert.match(
    timeIA,
    /data-testid=\{`time-ia-plano-\$\{aba\.id\}`\}/,
    'cada IA mostra a etiqueta do plano em vez de desaparecer',
  );
  assert.ok(
    !/modoLite\s*\?\s*null/.test(timeIA) && !timeIA.includes('moduloOcultoNoModoLite'),
    'o seletor não é filtrado pelo Modo Lite',
  );
  assert.equal(
    (timeIA.match(/id: '(sofia_whatsapp|agentes_ia|brain)'/g) || []).length,
    3,
    'as três IAs continuam declaradas no seletor',
  );
  assert.match(
    admin,
    /<TimeIAAbas[\s\S]{0,400}?modoLite=\{modoLite\}/,
    'AdminNovo passa o Modo Lite ao seletor',
  );
  assert.match(
    admin,
    /<TimeIAAbas[\s\S]{0,400}?agentes=\{agentesIA\}/,
    'os demais agentes do time entram no seletor',
  );
  assert.match(
    admin,
    /<TimeIAAbas[\s\S]{0,500}?onSelecionarAgente=\{\(\) => setAbaAtiva\('agentes_ia'\)\}/,
    'clicar num agente abre a tela da Zara',
  );
});
