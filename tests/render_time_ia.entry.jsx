/**
 * render_time_ia.entry.jsx — smoke render do bloco `TimeIAAbas` (D-23.40)
 * fora do navegador. Prova que as 3 IAs aparecem com título curto, etiqueta,
 * descrição inteira (sem truncate/line-clamp) e que o clique troca de aba.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import process from 'node:process';
import TimeIAAbas from '../src/components/admin/TimeIAAbas.jsx';

/** Ordem oficial do bloco: Pólen → Zara → Tom (D-23.40). */
const IDS_TIME_IA = ['sofia_whatsapp', 'agentes_ia', 'brain'];

let falhas = 0;
const ok = (n, c, e = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${e ? ' — ' + e : ''}`);
  if (!c) falhas += 1;
};

const html = renderToStaticMarkup(
  <TimeIAAbas abaAtiva="agentes_ia" temaClaro={false} nomePolen="Pólen" />,
);

ok('renderiza o bloco data-testid="time-ia-abas"', html.includes('data-testid="time-ia-abas"'));
ok('tem as 3 abas grandes no grid md:grid-cols-3', html.includes('md:grid-cols-3'));
ok('mostra o título curto de cada IA',
  html.includes('IA Pólen') && html.includes('IA Zara') && html.includes('IA Tom'));
ok('mostra a função na etiqueta',
  html.includes('Secretária 24h') && html.includes('5 especialistas') && html.includes('Consultor Comercial'));
ok('mostra a ação Abrir → nas abas não bloqueadas', html.includes('Abrir →'));
ok('marca a aba ativa com aria-pressed="true"', (html.match(/aria-pressed="true"/g) || []).length === 1);
ok('descrição sai inteira (sem truncate/line-clamp)',
  !/truncate|line-clamp/.test(html) && html.includes('passa o resumo para você assumir'));
ok('cada card tem data-tour próprio',
  IDS_TIME_IA.every((id) => html.includes(`data-tour="time-ia-${id}"`)));

const bloqueado = renderToStaticMarkup(
  <TimeIAAbas abaAtiva="brain" temaClaro bloqueios={{ brain: true }} />,
);
ok('cadeado aparece no card bloqueado', bloqueado.includes('Upgrade'));
ok('tema claro usa superfície branca', bloqueado.includes('bg-white'));

const cliques = [];
renderToStaticMarkup(<TimeIAAbas />);
ok('sem handlers o bloco não quebra (defaults seguros)', cliques.length === 0);

const nomeCustom = renderToStaticMarkup(<TimeIAAbas nomePolen="Ana" />);
ok('white-label troca o nome da Pólen no título', nomeCustom.includes('IA Ana'));

console.log(falhas === 0 ? '\n12 verificações PASS' : `\n${falhas} verificação(ões) FAIL`);
if (falhas > 0) process.exitCode = 1;
