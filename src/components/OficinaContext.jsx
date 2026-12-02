import React, { createContext, useContext, useEffect, useState } from 'react';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  useAuth,
  DEFAULT_NIVEL_INTELIGENCIA,
  CREDITOS_IA_FALLBACK,
} from '../contexts/AuthContext';
import { limiteUsuariosDoPlano } from '../lib/planos';
import { ehEmailMaster } from '../lib/authCorretor';

const OficinaContext = createContext();

export function OficinaProvider({ children }) {
  const authCtx = useAuth();
  const [usuario, setUsuario] = useState(null);
  const [oficinaId, setOficinaId] = useState(null);
  const [iniciado, setIniciado] = useState(false);

  useEffect(() => {
    const auth = getAuth();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userDocRef = doc(db, 'usuarios', user.uid);
          const userSnap = await getDoc(userDocRef);

          if (userSnap.exists()) {
            const userData = userSnap.data();
            setUsuario({ uid: user.uid, ...userData });
            setOficinaId(userData.oficinaId || user.uid);
          } else {
            const papelFallback = ehEmailMaster(user.email) ? 'master' : 'dono';
            setUsuario({ uid: user.uid, email: user.email || '', papel: papelFallback });
            setOficinaId(user.uid);
          }
        } catch (error) {
          console.error('Erro no Contexto:', error);
          setOficinaId(user.uid);
        }
      } else {
        setUsuario(null);
        setOficinaId(null);
      }
      setIniciado(true);
    });

    return () => unsubscribe();
  }, []);

  if (!iniciado) {
    return <div style={{ background: '#020408', height: '100vh', width: '100vw' }}></div>;
  }

  const usuarioConsolidado = authCtx?.perfilUsuario || usuario;
  const oficinaConsolidada =
    authCtx?.dadosOficina?.id ||
    authCtx?.perfilUsuario?.oficinaId ||
    oficinaId;

  return (
    <OficinaContext.Provider
      value={{
        usuario: usuarioConsolidado,
        oficinaId: oficinaConsolidada,
        dadosOficina: authCtx?.dadosOficina || null,
        dadosImobiliaria: authCtx?.dadosImobiliaria || authCtx?.dadosOficina || null,
        nivelInteligencia: authCtx?.nivelInteligencia || DEFAULT_NIVEL_INTELIGENCIA,
        // Somente leitura: o saldo é gravado exclusivamente pelo backend (n8n)
        creditosIA:
          typeof authCtx?.creditosIA === 'number'
            ? authCtx.creditosIA
            : CREDITOS_IA_FALLBACK,
        limiteUsuarios:
          typeof authCtx?.limiteUsuarios === 'number' && authCtx.limiteUsuarios > 0
            ? authCtx.limiteUsuarios
            : limiteUsuariosDoPlano(authCtx?.dadosOficina?.plano || 'gratis'),
        membrosEquipe: Array.isArray(authCtx?.membrosEquipe) ? authCtx.membrosEquipe : [],
        quantidadeAtualCorretores:
          typeof authCtx?.quantidadeAtualCorretores === 'number'
            ? authCtx.quantidadeAtualCorretores
            : 0,
        isPro: Boolean(authCtx?.isPro),
        atualizarNivelInteligencia: authCtx?.atualizarNivelInteligencia,
      }}
    >
      {children}
    </OficinaContext.Provider>
  );
}

export function useOficina() {
  const context = useContext(OficinaContext);
  if (!context) {
    console.warn('useOficina chamado fora do provedor!');
    return {};
  }
  return context;
}
