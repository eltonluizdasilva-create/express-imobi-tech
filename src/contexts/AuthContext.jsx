import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { db } from '../lib/firebase';
import { collection, doc, getDoc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { isPlanoPro, limiteUsuariosDoPlano } from '../lib/planos';
import {
  ehEmailMaster,
  garantirPerfilAcesso,
  traduzirErroAuth,
} from '../lib/authCorretor';

const AuthContext = createContext(null);

/**
 * FONTE ÚNICA DA VERDADE (Plano, Faturamento e IA):
 * Coleção raiz da organização `oficinas/{id}`.
 * O documento pessoal `usuarios/{uid}` é usado APENAS para identidade/vínculo
 * (oficinaId, papel, permissões, onboarding) e NUNCA para isPro, plano, creditosIA ou nivelInteligencia.
 */
export const COLECAO_ORGANIZACAO = 'oficinas';

export const DEFAULT_NIVEL_INTELIGENCIA = 'padrao';
/** Franquia inicial de créditos de IA (uso gratuito) e escala da barra de progresso. */
export const FRANQUIA_BASE_CREDITOS_IA = 1000;
/**
 * Fallback usado quando o backend ainda NÃO gravou `creditosIA` no documento da
 * organização. Campo ausente = "franquia inicial ainda não provisionada", NÃO
 * "saldo zerado" — por isso o fallback é a franquia base. Saldo realmente
 * zerado chega como número 0 pelo snapshot e continua sendo exibido como 0.
 */
export const CREDITOS_IA_FALLBACK = FRANQUIA_BASE_CREDITOS_IA;
export const DEFAULT_LIMITE_USUARIOS = 1;

const normalizarNivel = (valor) =>
  valor === 'avancado' || valor === 'padrao' ? valor : DEFAULT_NIVEL_INTELIGENCIA;

/**
 * `creditosIA` é ESTRITAMENTE SOMENTE LEITURA no frontend.
 * Saldo, recargas e descontos são gravados exclusivamente pelo backend (Webhook n8n).
 */
const normalizarCreditos = (valor) =>
  typeof valor === 'number' && !Number.isNaN(valor) ? Math.max(0, valor) : CREDITOS_IA_FALLBACK;

/**
 * Assentos da conta: o campo `limiteUsuarios` de `oficinas/{id}` é gravado pelo
 * backend/comercial (é ele que sobe quando o cliente compra assento extra).
 * Quando ele ainda NÃO existe, o limite vem do catálogo pelo plano:
 * Grátis 1 · PRO 1 · PLUS 3. Nunca cair num número fixo aqui.
 */
const normalizarLimite = (valor, plano) =>
  typeof valor === 'number' && !Number.isNaN(valor) && valor > 0
    ? valor
    : limiteUsuariosDoPlano(plano || 'gratis');

/**
 * Lê o documento raiz da organização (`oficinas/{id}`).
 * - Se existir: apenas LÊ e normaliza (nenhuma escrita de campos de faturamento/IA).
 * - Se não existir e `podeCriar === true` (dono do próprio tenant): cria o documento
 *   mínimo da organização SEM `creditosIA`, `limiteUsuarios` ou `isPro` (plano sempre gratuito).
 * - Para corretores vinculados a uma imobiliária (`podeCriar === false`), nunca tenta
 *   criar/sobrescrever o documento da organização e devolve fallback seguro de leitura.
 */
export async function gerenciarDocumentoImobiliaria(
  oficinaId,
  dadosBase = {},
  { podeCriar = true } = {}
) {
  if (!oficinaId) return null;
  const oficinaRef = doc(db, COLECAO_ORGANIZACAO, oficinaId);

  try {
    const oficinaSnap = await getDoc(oficinaRef);

    if (oficinaSnap.exists()) {
      const ofiData = oficinaSnap.data() || {};
      return {
        ...ofiData,
        id: oficinaId,
        nivelInteligencia: normalizarNivel(ofiData.nivelInteligencia),
        creditosIA: normalizarCreditos(ofiData.creditosIA),
        limiteUsuarios: normalizarLimite(ofiData.limiteUsuarios, ofiData.plano),
      };
    }
  } catch (e) {
    console.warn('Aviso ao ler documento raiz da organização:', e?.message);
    return {
      uid: oficinaId,
      id: oficinaId,
      plano: 'gratuito',
      nome: dadosBase.nome || 'Minha Imobiliária',
      nomeOficina: dadosBase.nome || 'Minha Imobiliária',
      ativo: true,
      nivelInteligencia: DEFAULT_NIVEL_INTELIGENCIA,
      creditosIA: CREDITOS_IA_FALLBACK,
      limiteUsuarios: DEFAULT_LIMITE_USUARIOS,
    };
  }

  const nomeOrg = dadosBase.nome || 'Minha Imobiliária';
  // Firestore Rules exige plano gratuito na auto-criação (`planoGratuitoValido()`).
  const planoCriacao = ['gratuito', 'gratis', 'grátis', 'free'].includes(
    String(dadosBase.plano || '').toLowerCase()
  )
    ? dadosBase.plano
    : 'gratuito';

  const novoDocRaiz = {
    uid: oficinaId,
    plano: planoCriacao,
    nome: nomeOrg,
    nomeOficina: nomeOrg,
    ativo: true,
    nivelInteligencia: DEFAULT_NIVEL_INTELIGENCIA,
  };

  if (podeCriar) {
    try {
      await setDoc(oficinaRef, novoDocRaiz, { merge: true });
    } catch (e) {
      console.warn('Aviso ao criar documento raiz da organização:', e?.message);
    }
  }

  return {
    ...novoDocRaiz,
    id: oficinaId,
    creditosIA: CREDITOS_IA_FALLBACK,
    limiteUsuarios: DEFAULT_LIMITE_USUARIOS,
  };
}

export function AuthProvider({ children }) {
  const [logado, setLogado] = useState(false);
  const [carregandoAuth, setCarregandoAuth] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [perfilUsuario, setPerfilUsuario] = useState(null);
  const [isMasterConta, setIsMasterConta] = useState(false);
  const [papelLogado, setPapelLogado] = useState(null);
  const [permissoesLogado, setPermissoesLogado] = useState(null);
  const [dadosOficina, setDadosOficina] = useState(null);
  const [nivelInteligencia, setNivelInteligencia] = useState(DEFAULT_NIVEL_INTELIGENCIA);
  // Saldo de IA: somente leitura (atualizado apenas pelo onSnapshot do documento da organização)
  const [creditosIA, setCreditosIASomenteSnapshot] = useState(CREDITOS_IA_FALLBACK);
  // Distingue "campo gravado pelo backend" (true) de "ainda não provisionado" (false).
  const [creditosIAProvisionado, setCreditosIAProvisionado] = useState(false);
  const [limiteUsuarios, setLimiteUsuarios] = useState(DEFAULT_LIMITE_USUARIOS);
  const [membrosEquipe, setMembrosEquipe] = useState([]);
  const [bloqueado, setBloqueado] = useState(null);
  const [modulosOperacionais, setModulosOperacionais] = useState([]);
  const [dataFimTrial, setDataFimTrial] = useState(null);
  const [trialExpirou, setTrialExpirou] = useState(false);
  const [mostrarOnboarding, setMostrarOnboarding] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [senhaInput, setSenhaInput] = useState('');
  const [erroLogin, setErroLogin] = useState('');
  const cadastroEmAndamento = useRef(null);
  const ultimoPerfilResolvidoRef = useRef(null);
  const uidSessaoAtivaRef = useRef(null);

  const cadastrarConta = useCallback(async ({ email, senha, oficina, usuario }) => {
    let concluirCadastro;
    const cadastroConcluido = new Promise((resolve) => {
      concluirCadastro = resolve;
    });
    cadastroEmAndamento.current = cadastroConcluido;

    try {
      const cred = await createUserWithEmailAndPassword(getAuth(), email, senha);
      const uid = cred.user.uid;
      const batch = writeBatch(db);

      batch.set(doc(db, COLECAO_ORGANIZACAO, uid), { ...oficina, uid });
      batch.set(doc(db, 'usuarios', uid), { ...usuario, uid, oficinaId: uid });
      await batch.commit();

      return cred;
    } finally {
      concluirCadastro();
      if (cadastroEmAndamento.current === cadastroConcluido) {
        cadastroEmAndamento.current = null;
      }
    }
  }, []);

  useEffect(() => {
    const auth = getAuth();
    let unsubOficina = null;
    let unsubEquipe = null;

    const aplicarDadosOrganizacao = (orgId, data) => {
      const nivelSinc = normalizarNivel(data.nivelInteligencia);
      const creditosSinc = normalizarCreditos(data.creditosIA);
      const limiteSinc = normalizarLimite(data.limiteUsuarios, data.plano);

      setNivelInteligencia(nivelSinc);
      setCreditosIASomenteSnapshot(creditosSinc);
      setCreditosIAProvisionado(
        typeof data.creditosIA === 'number' && !Number.isNaN(data.creditosIA)
      );
      setLimiteUsuarios(limiteSinc);
      setDadosOficina((prev) => ({
        ...(prev || {}),
        ...data,
        id: orgId,
        nivelInteligencia: nivelSinc,
        creditosIA: creditosSinc,
        limiteUsuarios: limiteSinc,
      }));

      if (data.trialFim) setDataFimTrial(data.trialFim);
      else if (data.dataFimTrial) setDataFimTrial(data.dataFimTrial);
    };

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (unsubOficina) {
        unsubOficina();
        unsubOficina = null;
      }
      if (unsubEquipe) {
        unsubEquipe();
        unsubEquipe = null;
      }

      if (!user) {
        uidSessaoAtivaRef.current = null;
        ultimoPerfilResolvidoRef.current = null;
        setLogado(false);
        setCurrentUser(null);
        setCurrentUserId(null);
        setPerfilUsuario(null);
        setIsMasterConta(false);
        setPapelLogado(null);
        setPermissoesLogado(null);
        setDadosOficina(null);
        setNivelInteligencia(DEFAULT_NIVEL_INTELIGENCIA);
        setCreditosIASomenteSnapshot(CREDITOS_IA_FALLBACK);
        setCreditosIAProvisionado(false);
        setLimiteUsuarios(DEFAULT_LIMITE_USUARIOS);
        setMembrosEquipe([]);
        setMostrarOnboarding(false);
        setCarregandoAuth(false);
        return;
      }

      try {
        if (cadastroEmAndamento.current) {
          // Aguarda login/cadastro serializado antes de mudar estado ou fazer bootstrap.
          await cadastroEmAndamento.current;
        }

        // Se o fluxo de login recusou acesso e executou signOut(), aborta sem piscar a rota.
        if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
          setCarregandoAuth(false);
          return;
        }

        // Evita desmontar o painel (/admin -> TelaCarregamento -> reset de abaAtiva)
        // quando o Firebase reemite o mesmo usuário já autenticado (ex.: refresh de ID token).
        const jaAutenticadoMesmoUid = uidSessaoAtivaRef.current === user.uid;
        if (!jaAutenticadoMesmoUid) {
          setCarregandoAuth(true);
        }
        setCurrentUser(user);
        setCurrentUserId(user.uid);

        const isMaster = ehEmailMaster(user.email);
        setIsMasterConta(isMaster);

        let resolvido =
          ultimoPerfilResolvidoRef.current?.uid === user.uid
            ? ultimoPerfilResolvidoRef.current
            : null;
        ultimoPerfilResolvidoRef.current = null;

        if (!resolvido) {
          resolvido = await garantirPerfilAcesso(db, user, {
            papelPreferido: 'dono',
          });
        }

        if (!resolvido?.autorizado) {
          await signOut(auth);
          setErroLogin(resolvido?.motivo || 'Acesso não autorizado para esta conta.');
          setLogado(false);
          return;
        }

        const dados = resolvido.perfil || {};
        const targetOficinaId = resolvido.oficinaId || dados.oficinaId || user.uid;
        const papelFinal = isMaster ? 'master' : (resolvido.papel || dados.papel || 'dono');
        const nomeBase = isMaster
          ? 'Admin Master'
          : (dados.nome || user.displayName || 'Nova Imobiliária');

        setPerfilUsuario({ uid: user.uid, ...dados, oficinaId: targetOficinaId, papel: papelFinal });
        setPapelLogado(papelFinal);
        setMostrarOnboarding(!isMaster && dados.onboardingFeito === false);
        setPermissoesLogado(dados.permissoes || {});

        if (Array.isArray(dados.modulosOperacionais)) {
          setModulosOperacionais(dados.modulosOperacionais);
        }

        // Documento da organização: fonte única de plano, isPro, creditosIA e nivelInteligencia
        const ofiConsolidada = await gerenciarDocumentoImobiliaria(
          targetOficinaId,
          {
            plano: 'gratuito',
            nome: nomeBase,
          },
          { podeCriar: targetOficinaId === user.uid }
        );

        if (ofiConsolidada) {
          aplicarDadosOrganizacao(targetOficinaId, ofiConsolidada);
        }

        uidSessaoAtivaRef.current = user.uid;
        setLogado(true);

        // Listener em tempo real (somente leitura) do documento da organização
        unsubOficina = onSnapshot(
          doc(db, COLECAO_ORGANIZACAO, targetOficinaId),
          (snap) => {
            if (!snap.exists()) return;
            aplicarDadosOrganizacao(targetOficinaId, snap.data() || {});
          },
          (err) => console.warn('Aviso listener tempo real organização:', err?.message)
        );

        // Listener em tempo real na subcoleção `equipe` da organização
        unsubEquipe = onSnapshot(
          collection(db, COLECAO_ORGANIZACAO, targetOficinaId, 'equipe'),
          (snap) => {
            const listaEquipe = (snap?.docs || []).map((d) => ({
              id: d.id,
              ...d.data(),
            }));
            setMembrosEquipe(listaEquipe);
          },
          (err) => console.warn('Aviso listener tempo real subcoleção equipe:', err?.message)
        );
      } catch (err) {
        console.error('Erro Auth:', err);
        setErroLogin(traduzirErroAuth(err));
      } finally {
        // 🚀 A GARANTIA FINAL: Independente do que aconteça, tira a tela de "Identificando"
        setCarregandoAuth(false);
      }
    });
    return () => {
      if (unsubOficina) unsubOficina();
      if (unsubEquipe) unsubEquipe();
      unsubscribe();
    };
  }, []);

  // isPro derivado EXCLUSIVAMENTE do plano real da organização.
  // `dadosOficina.isPro` e `planoAssinante` são campos legados: quando ficavam
  // `true` numa conta que voltou ao Grátis, o crachá do /admin anunciava
  // "Plano PRO Ativo" e o Meu Plano mostrava "Grátis". `isPlanoPro()` resolve
  // os aliases do catálogo (`essencial_plus` → pro, `profissional` → plus).
  const isPro = useMemo(() => {
    if (isMasterConta) return true;
    return isPlanoPro(dadosOficina?.plano);
  }, [dadosOficina, isMasterConta]);

  const quantidadeAtualCorretores = useMemo(
    () => (Array.isArray(membrosEquipe) ? membrosEquipe.length : 0),
    [membrosEquipe]
  );

  /**
   * ÚNICA escrita de IA permitida no frontend: `nivelInteligencia` no documento da organização.
   * Sempre usa a organização autenticada (não aceita IDs externos) e respeita o bloqueio PRO.
   */
  const atualizarNivelInteligencia = useCallback(
    async (novoNivel) => {
      const nivelValido = novoNivel === 'avancado' ? 'avancado' : 'padrao';
      const targetId = dadosOficina?.id;

      if (!targetId) return false;
      if (nivelValido === 'avancado' && !isPro) {
        throw new Error('Motor PRO disponível apenas para organizações com plano PRO.');
      }

      const nivelAnterior = nivelInteligencia;
      setNivelInteligencia(nivelValido);

      try {
        await setDoc(
          doc(db, COLECAO_ORGANIZACAO, targetId),
          { nivelInteligencia: nivelValido },
          { merge: true }
        );
        return true;
      } catch (err) {
        setNivelInteligencia(nivelAnterior);
        console.error('Erro ao atualizar nivelInteligencia no Firestore:', err);
        throw err;
      }
    },
    [dadosOficina?.id, isPro, nivelInteligencia]
  );

  const autenticarComEmail = useCallback(
    async ({ email, senha, papelPreferido = 'dono', imobiliariaConviteId = null }) => {
      setErroLogin('');
      let concluirFluxo;
      const fluxoEmAndamento = new Promise((resolve) => {
        concluirFluxo = resolve;
      });
      cadastroEmAndamento.current = fluxoEmAndamento;

      try {
        const auth = getAuth();
        const cred = await signInWithEmailAndPassword(auth, String(email || '').trim(), senha);
        const resultado = await garantirPerfilAcesso(db, cred.user, {
          papelPreferido,
          imobiliariaConviteId,
        });

        if (!resultado?.autorizado) {
          await signOut(auth);
          const msg = resultado?.motivo || 'Este e-mail não está autorizado no sistema.';
          setErroLogin(msg);
          return { ok: false, erro: msg };
        }

        ultimoPerfilResolvidoRef.current = { uid: cred.user.uid, ...resultado };
        return { ok: true, ...resultado };
      } catch (error) {
        console.error('Erro no login por email:', error);
        if (getAuth().currentUser && error?.code === 'permission-denied') {
          await signOut(getAuth()).catch(() => {});
        }
        const msg = traduzirErroAuth(error, 'email');
        setErroLogin(msg);
        return { ok: false, erro: msg };
      } finally {
        concluirFluxo();
        if (cadastroEmAndamento.current === fluxoEmAndamento) {
          cadastroEmAndamento.current = null;
        }
      }
    },
    []
  );

  const autenticarComGoogle = useCallback(
    async ({ papelPreferido = 'dono', imobiliariaConviteId = null } = {}) => {
      setErroLogin('');
      let concluirFluxo;
      const fluxoEmAndamento = new Promise((resolve) => {
        concluirFluxo = resolve;
      });
      cadastroEmAndamento.current = fluxoEmAndamento;

      try {
        const auth = getAuth();
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const result = await signInWithPopup(auth, provider);
        const resultado = await garantirPerfilAcesso(db, result.user, {
          papelPreferido,
          imobiliariaConviteId,
        });

        if (!resultado?.autorizado) {
          await signOut(auth);
          const msg = resultado?.motivo || 'Este e-mail Google não está autorizado no sistema.';
          setErroLogin(msg);
          return { ok: false, erro: msg };
        }

        ultimoPerfilResolvidoRef.current = { uid: result.user.uid, ...resultado };
        return { ok: true, ...resultado };
      } catch (error) {
        console.error('Erro no login com Google:', error);
        if (getAuth().currentUser && error?.code === 'permission-denied') {
          await signOut(getAuth()).catch(() => {});
        }
        const msg = traduzirErroAuth(error, 'google');
        setErroLogin(msg);
        return { ok: false, erro: msg };
      } finally {
        concluirFluxo();
        if (cadastroEmAndamento.current === fluxoEmAndamento) {
          cadastroEmAndamento.current = null;
        }
      }
    },
    []
  );

  const fazerLogin = useCallback(
    async (email, senha) => {
      const res = await autenticarComEmail({ email, senha, papelPreferido: 'dono' });
      return Boolean(res?.ok);
    },
    [autenticarComEmail]
  );

  const fazerLoginGoogle = useCallback(
    async (opcoes = {}) => {
      const res = await autenticarComGoogle(opcoes);
      return Boolean(res?.ok);
    },
    [autenticarComGoogle]
  );

  const fazerLogout = useCallback(() => {
    signOut(getAuth()).then(() => { window.location.href = '/'; });
  }, []);

  const value = useMemo(() => ({
    logado,
    carregandoAuth,
    loading: carregandoAuth,
    currentUser,
    currentUserId,
    perfilUsuario,
    papelLogado,
    permissoesLogado,
    dadosOficina,
    dadosImobiliaria: dadosOficina,
    nivelInteligencia,
    creditosIA, // somente leitura — sem setter exposto
    creditosIAProvisionado, // false = backend ainda não gravou o campo
    limiteUsuarios,
    membrosEquipe,
    setMembrosEquipe,
    quantidadeAtualCorretores,
    isPro,
    atualizarNivelInteligencia,
    bloqueado,
    modulosOperacionais,
    dataFimTrial,
    trialExpirou,
    mostrarOnboarding,
    emailInput,
    setEmailInput,
    senhaInput,
    setSenhaInput,
    erroLogin,
    setErroLogin,
    setDadosOficina,
    setDadosImobiliaria: setDadosOficina,
    setBloqueado,
    setModulosOperacionais,
    setDataFimTrial,
    setTrialExpirou,
    setMostrarOnboarding,
    fazerLogin,
    fazerLoginGoogle,
    autenticarComEmail,
    autenticarComGoogle,
    fazerLogout,
    cadastrarConta,
  }), [
    logado,
    carregandoAuth,
    currentUser,
    currentUserId,
    perfilUsuario,
    papelLogado,
    permissoesLogado,
    dadosOficina,
    nivelInteligencia,
    creditosIA,
    creditosIAProvisionado,
    limiteUsuarios,
    membrosEquipe,
    quantidadeAtualCorretores,
    isPro,
    atualizarNivelInteligencia,
    bloqueado,
    modulosOperacionais,
    dataFimTrial,
    trialExpirou,
    mostrarOnboarding,
    emailInput,
    senhaInput,
    erroLogin,
    fazerLogin,
    fazerLoginGoogle,
    autenticarComEmail,
    autenticarComGoogle,
    fazerLogout,
    cadastrarConta,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
