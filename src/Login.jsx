import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import {
  extrairImobiliariaConvite,
  rotaPadraoPorPapel,
} from './lib/authCorretor';

/**
 * Login.jsx — Tela de acesso operacional do Corretor (/login)
 * ============================================================================
 * Aplica a mesma validação direta por UID (sem queries globais negadas pelas
 * Firestore Rules) e o auto-cadastro / vínculo seguro de perfil em
 * `usuarios/{uid}` e `oficinas/{uid}` tanto para e-mail/senha quanto Google.
 * Suporta link de convite de equipe (`/login?imob=<imobiliariaId>`).
 * ============================================================================
 */
export default function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { autenticarComEmail, autenticarComGoogle } = useAuth() || {};

  const imobiliariaConviteId = extrairImobiliariaConvite(location.search);
  // Corretor convidado por imobiliária nasce como 'corretor' vinculado ao tenant;
  // corretor autônomo cria seu próprio workspace com acesso completo ao painel operacional.
  const papelPreferido = imobiliariaConviteId ? 'corretor' : 'dono';

  const handleLoginEmail = async (e) => {
    e.preventDefault();
    setCarregando(true);
    setErro('');

    try {
      const resultado = await autenticarComEmail({
        email,
        senha,
        papelPreferido,
        imobiliariaConviteId,
      });

      if (!resultado?.ok) {
        setErro(resultado?.erro || 'Não foi possível entrar. Verifique seus dados.');
        return;
      }

      navigate(rotaPadraoPorPapel(resultado.papel), { replace: true });
    } catch (error) {
      console.error('Erro no login do corretor:', error);
      setErro(error?.message || 'Erro ao realizar login. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const handleLoginGoogle = async () => {
    setCarregando(true);
    setErro('');

    try {
      const resultado = await autenticarComGoogle({
        papelPreferido,
        imobiliariaConviteId,
      });

      if (!resultado?.ok) {
        setErro(resultado?.erro || 'Acesso com Google cancelado ou falhou.');
        return;
      }

      navigate(rotaPadraoPorPapel(resultado.papel), { replace: true });
    } catch (error) {
      console.error('Erro no login Google do corretor:', error);
      setErro(error?.message || 'Acesso com Google cancelado ou falhou.');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020408] flex flex-col items-center justify-center p-4 text-white">
      <div className="w-full max-w-sm bg-[#020408] border border-[#10b981]/30 p-8 rounded-2xl shadow-[0_0_30px_rgba(16,185,129,0.12)] my-6">
        {/* CABEÇALHO */}
        <div className="text-center mb-8">
          <span className="inline-block px-3 py-1 rounded-full bg-[#10b981]/15 border border-[#10b981]/30 text-[#10b981] text-[10px] font-black tracking-[0.2em] uppercase mb-3">
            Express Imobi Tech
          </span>
          <h1 className="text-3xl font-bold tracking-widest text-white mb-2">
            ÁREA DO <span className="text-[#10b981] drop-shadow-[0_0_8px_rgba(16,185,129,0.8)]">CORRETOR</span>
          </h1>
          <p className="text-gray-400 text-[10px] tracking-[0.2em] uppercase">
            PAINEL OPERACIONAL • LEADS, VISITAS E IMÓVEIS
          </p>
        </div>

        {imobiliariaConviteId && (
          <div className="bg-emerald-950/40 text-emerald-300 p-3 rounded-lg mb-5 text-xs text-center border border-[#10b981]/40">
            Convite da imobiliária identificado. Entre com seu e-mail ou Google para liberar seu perfil de corretor.
          </div>
        )}

        {/* MENSAGEM DE ERRO */}
        {erro && (
          <div
            role="alert"
            className="bg-emerald-900/20 text-[#10b981] p-3 rounded-lg mb-6 text-sm text-center border border-[#10b981]/40"
          >
            {erro}
          </div>
        )}

        {/* FORMULÁRIO E-MAIL / SENHA */}
        <form onSubmit={handleLoginEmail} className="space-y-4">
          <div>
            <label
              htmlFor="corretor-email"
              className="text-[#10b981] text-[11px] font-bold tracking-widest uppercase mb-2 flex items-center gap-2"
            >
              📧 E-MAIL DO CORRETOR
            </label>
            <input
              id="corretor-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="w-full p-4 bg-[#0a0f18] border border-slate-800 rounded-xl focus:border-[#10b981] outline-none text-white text-center tracking-wider transition-colors"
              placeholder="corretor@imobiliaria.com"
            />
          </div>

          <div>
            <label
              htmlFor="corretor-senha"
              className="text-[#10b981] text-[11px] font-bold tracking-widest uppercase mb-2 mt-4 flex items-center gap-2"
            >
              🔑 SENHA
            </label>
            <input
              id="corretor-senha"
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full p-4 bg-[#0a0f18] border border-slate-800 rounded-xl focus:border-[#10b981] outline-none text-white text-center tracking-[0.3em] transition-colors"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={carregando}
            className="w-full bg-[#10b981] hover:bg-emerald-400 disabled:opacity-60 text-[#020408] font-black py-4 rounded-xl transition-colors text-sm tracking-widest mt-6 shadow-[0_0_15px_rgba(16,185,129,0.3)] cursor-pointer"
          >
            {carregando ? '⏳ ENTRANDO...' : 'ENTRAR NO PAINEL'}
          </button>
        </form>

        <div className="flex items-center my-6">
          <div className="flex-1 h-[1px] bg-slate-800" />
          <span className="text-slate-500 text-[10px] font-bold px-4 tracking-widest uppercase">Ou</span>
          <div className="flex-1 h-[1px] bg-slate-800" />
        </div>

        <button
          onClick={handleLoginGoogle}
          type="button"
          disabled={carregando}
          className="w-full bg-white hover:bg-gray-200 disabled:opacity-60 text-black font-bold py-3.5 rounded-xl transition-colors text-[11px] tracking-widest flex items-center justify-center gap-3 shadow-md cursor-pointer"
        >
          <img
            src="https://upload.wikimedia.org/wikipedia/commons/c/c1/Google_%22G%22_logo.svg"
            alt="Google"
            className="w-5 h-5"
          />
          ENTRAR COM O GOOGLE
        </button>

        <p className="text-center text-gray-500 text-[11px] mt-5">
          É gestor ou administrador?{' '}
          <Link
            to="/login-admin"
            className="text-[#10b981] hover:text-emerald-400 font-bold transition-colors"
          >
            Acesso do Painel Executivo
          </Link>
        </p>

        <p className="text-center text-gray-500 text-[10px] mt-3">
          Primeiro acesso autônomo?{' '}
          <Link to="/cadastro" className="text-[#10b981] hover:text-emerald-400 font-bold transition-colors">
            Criar conta grátis
          </Link>
        </p>

        <div className="mt-8 pt-6 border-t border-slate-900 text-center">
          <a
            href="/portal"
            className="text-gray-500 hover:text-[#10b981] text-[11px] font-bold tracking-widest transition-colors flex items-center justify-center gap-2"
          >
            ← VOLTAR AO PORTAL DO CLIENTE
          </a>
        </div>
      </div>
    </div>
  );
}
