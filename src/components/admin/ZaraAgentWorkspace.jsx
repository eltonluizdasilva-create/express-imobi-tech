import React, { useState } from 'react';
import { AlertTriangle, Bot, LoaderCircle, Send, Sparkles } from 'lucide-react';
import { LISTA_ZARA_AGENTES, ZARA_AGENTES, ZARA_ATALHOS_1_CLIQUE } from '../../config/zaraAgentsConfig.js';
import { cabecalhosIA } from '../../lib/aiAuth.js';

const formatarValor = (valor) => {
  if (typeof valor === 'number') return valor.toLocaleString('pt-BR');
  return String(valor ?? '—');
};

export default function ZaraAgentWorkspace({ imobiliariaId = '' }) {
  const [agenteId, setAgenteId] = useState(LISTA_ZARA_AGENTES[0].id);
  const [comando, setComando] = useState(ZARA_AGENTES[LISTA_ZARA_AGENTES[0].id].comando);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [resultado, setResultado] = useState(null);
  const agente = ZARA_AGENTES[agenteId];

  const escolherAgente = (id) => {
    setAgenteId(id);
    setComando(ZARA_AGENTES[id]?.comando || '');
    setErro('');
  };

  const executar = async (event) => {
    event.preventDefault();
    if (!imobiliariaId) {
      setErro('Não foi possível identificar a imobiliária desta sessão.');
      return;
    }
    if (!comando.trim() || carregando) return;

    setCarregando(true);
    setErro('');
    try {
      const resposta = await fetch('/api/zara-orchestrate', {
        method: 'POST',
        headers: await cabecalhosIA(),
        body: JSON.stringify({ imobiliariaId, comando: comando.trim(), agenteForcado: agenteId }),
      });
      const dados = await resposta.json();
      if (!resposta.ok || dados?.ok !== true) {
        throw new Error(dados?.error || `Falha ao executar a Zara (HTTP ${resposta.status}).`);
      }
      setResultado(dados);
    } catch (falha) {
      setErro(falha?.message || 'Não foi possível executar a Zara.');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-500/30 bg-[#080C10] p-4 text-slate-100 shadow-xl shadow-black/30 md:p-5" aria-label="Agentes setoriais da Zara">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2 text-[#10b981]">
            <Bot size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-black text-white">Zara · Agentes setoriais</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
              Selecione uma especialidade para analisar dados da sua imobiliária. As respostas e campanhas são rascunhos para conferência da equipe.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-300">
          5 especialistas
        </span>
      </header>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {LISTA_ZARA_AGENTES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={agenteId === item.id}
            onClick={() => escolherAgente(item.id)}
            className={`rounded-xl border p-3 text-left transition ${
              agenteId === item.id
                ? 'border-emerald-400 bg-emerald-500/10 shadow-[0_0_16px_rgba(16,185,129,0.12)]'
                : 'border-slate-800 bg-[#020408] hover:border-emerald-500/40'
            }`}
          >
            <span className="block text-xs font-black text-white">{item.nome}</span>
            <span className="mt-1 block text-[10px] leading-relaxed text-slate-400">{item.descricao}</span>
            <span className="mt-2 inline-flex rounded-full border border-slate-700 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
              {item.plano.toUpperCase()}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {ZARA_ATALHOS_1_CLIQUE.map((atalho) => (
          <button
            key={atalho.id}
            type="button"
            onClick={() => {
              escolherAgente(atalho.agenteId);
              setComando(atalho.comando);
            }}
            className="rounded-full border border-slate-700 bg-[#020408] px-3 py-1.5 text-[10px] font-bold text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            <Sparkles size={11} className="mr-1 inline" aria-hidden="true" />
            {atalho.rotulo}
          </button>
        ))}
      </div>

      <form onSubmit={executar} className="space-y-2">
        <label htmlFor="zara-comando" className="block text-[11px] font-bold text-slate-300">
          Pedido para {agente?.nome || 'Zara'}
        </label>
        <textarea
          id="zara-comando"
          value={comando}
          onChange={(event) => setComando(event.target.value)}
          rows={3}
          maxLength={5000}
          className="w-full resize-y rounded-xl border border-slate-700 bg-[#020408] px-3 py-2.5 text-xs leading-relaxed text-white outline-none focus:border-emerald-500"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-slate-500">
            Contexto operacional lido no servidor, limitado à imobiliária autenticada.
          </span>
          <button
            type="submit"
            disabled={carregando || !comando.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#10b981] px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {carregando ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={14} />}
            {carregando ? 'Analisando...' : 'Executar agente'}
          </button>
        </div>
      </form>

      {erro && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{erro}</span>
        </div>
      )}

      {resultado && (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-[#020408] p-4" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wide text-emerald-400">{resultado.delegacaoLabel}</p>
              <h3 className="mt-1 text-sm font-bold text-white">{resultado.resumoExecutivo}</h3>
            </div>
            {resultado.respostaIA?.provedor && (
              <span className="rounded-full border border-slate-700 px-2 py-1 text-[9px] font-bold text-slate-400">
                IA · {resultado.respostaIA.provedor}
              </span>
            )}
          </div>

          {resultado.respostaIA?.texto && (
            <p className="whitespace-pre-line text-xs leading-relaxed text-slate-200">{resultado.respostaIA.texto}</p>
          )}

          {resultado.alertas?.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] text-amber-200">
              {resultado.alertas.map((alerta, indice) => <li key={`${indice}-${alerta}`}>• {alerta}</li>)}
            </ul>
          )}

          {resultado.tabelaResumo?.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="min-w-full text-left text-[10px]">
                <tbody>
                  {resultado.tabelaResumo.slice(0, 25).map((linha, indice) => (
                    <tr key={indice} className="border-b border-slate-800 last:border-0">
                      {Object.entries(linha).map(([chave, valor]) => (
                        <td key={chave} className="px-3 py-2 align-top text-slate-300">
                          <span className="font-bold text-slate-100">{chave}: </span>
                          {typeof valor === 'object' ? JSON.stringify(valor) : formatarValor(valor)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
