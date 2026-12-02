# MAPA_CHAVES.md — Mapeamento de Chaves de IA e Chamadas Frontend

Este documento mapeia todos os arquivos que referenciam variáveis de ambiente `VITE_*` com chaves/tokens de IA, bem como todos os pontos de chamada direta ou intermediada de IA (DeepSeek, Gemini, Groq, Zhipu, SiliconFlow e TypeSafe/Jev).

---

## 1. Arquivos que usam `import.meta.env.VITE_*` com Chaves de IA / Tokens

| Arquivo | Linha | Variável | Provedor / Finalidade | Status / Risco |
|---|---|---|---|---|
| `vite.config.js` | 47 | `VITE_DEEPSEEK_API_KEY` | DeepSeek API | Alto se exportada no bundle (usada no dev server para mapear para `DEEPSEEK_API_KEY`) |
| `vite.config.js` | 48 | `VITE_GROQ_API_KEY` | Groq API | Alto se exportada no bundle (mapeada para `GROQ_API_KEY`) |
| `vite.config.js` | 49 | `VITE_GEMINI_API_KEY` | Google Gemini API | Alto se exportada no bundle (mapeada para `GEMINI_API_KEY`) |
| `vite.config.js` | 50 | `VITE_ZHIPU_API_KEY` | Zhipu AI | Alto se exportada no bundle (mapeada para `ZHIPU_API_KEY`) |
| `vite.config.js` | 51 | `VITE_SILICONFLOW_API_KEY` | SiliconFlow API | Alto se exportada no bundle (mapeada para `SILICONFLOW_API_KEY`) |
| `jevDecisionEngine.js` | 47 | `VITE_TYPESAFE_API_KEY` | TypeSafe Jev AI | **Crítico**: lida no frontend/módulo via `import.meta.env.VITE_TYPESAFE_API_KEY` |
| `hermesAgentConnector.js` | 19 | `VITE_TELEGRAM_BOT_TOKEN` | Telegram Bot Token | **Crítico**: lida no frontend/módulo via `import.meta.env.VITE_TELEGRAM_BOT_TOKEN` |

> **Nota sobre `.env` local**: No arquivo `.env` local em disco, as variáveis de IA ainda constam com o prefixo legado `VITE_` (`VITE_DEEPSEEK_API_KEY`, `VITE_GEMINI_API_KEY`, `VITE_GROQ_API_KEY`, `VITE_ZHIPU_API_KEY`, `VITE_SILICONFLOW_API_KEY`). Elas precisam ser migradas para nomes sem o prefixo `VITE_` para eliminar o risco de vazamento no build do Vite.

---

## 2. Pontos de Chamada de IA pelo Frontend

### A. Chamadas Diretas a APIs Externas de IA (Sem Proxy)

| Arquivo:Linha | Provedor | Função que Chama | Destino / Endpoint | Observação |
|---|---|---|---|---|
| `jevDecisionEngine.js:270` | TypeSafe / Jev | `evaluateIntent` | `POST https://api.typesafe.ai/v1/jev/evaluate` | Chamada direta HTTP client-side |
| `jevDecisionEngine.js:312` | TypeSafe / Jev | `executeDecision` | `POST https://api.typesafe.ai/v1/jev/decisions/${id}/execute` | Chamada direta HTTP client-side |
| `jevDecisionEngine.js:342` | TypeSafe / Jev | `healthCheck` | `GET https://api.typesafe.ai/v1/jev/health` | Chamada direta HTTP client-side |
| `hermesAgentConnector.js:58` | Telegram Bot API | `sendMessage` | `POST https://api.telegram.org/bot${token}/sendMessage` | Chamada direta com token na URL |
| `hermesAgentConnector.js:174` | Telegram Bot API | `fetchUpdates` | `GET https://api.telegram.org/bot${token}/getUpdates` | Chamada direta com token na URL |
| `hermesAgentConnector.js:216` | Telegram Bot API | `setWebhook` | `GET https://api.telegram.org/bot${token}/setWebhook` | Chamada direta com token na URL |

---

### B. Chamadas Frontend ao Proxy Central (`/api/ai`)

As chamadas abaixo ocorrem a partir da interface (browser). Elas utilizam o endpoint local/serverless `POST /api/ai` autenticado com Firebase ID token (`cabecalhosIA()`), enviando a persona e o provedor desejado no payload JSON:

| Arquivo:Linha | Provedor Requisitado | Função que Chama | Contexto / Módulo |
|---|---|---|---|
| `src/hooks/useGemini.js:16` | DeepSeek (`hermesClient`) | `analyzeText` | Assistente Especialista Hermes |
| `src/hooks/hermesClient.js:9` | DeepSeek (`deepseek-chat`) | `executarAgenteHermes` | Cliente Hermes compartilhado |
| `src/agent/hermesClient.js:8` | DeepSeek (`deepseek-chat`) | `executarAgenteHermes` | Cliente Hermes (agente) |
| `src/hooks/useGroq.js:73` | Gemini / Groq / DeepSeek / Zhipu / SiliconFlow | `chamarAPI` | Camada fina de IA / Preferência do usuário |
| `src/hooks/useAgentesIA.js:73` | Groq (`openai/gpt-oss-120b`) | `chamarAgente` | Hub de Agentes (Secretária, Triagem, Fiscal, Riqueza) |
| `src/hooks/useEstudioMarketing.js:30` | Gemini | `gerarCriativosIA` | Estúdio de Marketing / Copywriting de imóveis |
| `src/hooks/useLaudoImobi.js:83` | Gemini (`gemini-3.5-flash-lite`) | `gerarLaudoComIA` | Laudo e Avaliação de Imóveis (multimodal) |
| `src/hooks/useParecer.js:34` | Gemini (`gemini-3.5-flash-lite`) | `gerarParecerIA` | Parecer de Crédito Imobiliário |
| `src/components/Especialista.jsx:210` | DeepSeek (`deepseek-chat`) | `enviarPergunta` | Chat Interativo Especialista Sofia |
| `src/components/FloatingButtons.jsx:307` | DeepSeek (`deepseek-chat`) | `handleSendMessage` | Botões Flutuantes / Atendimento Rápido |
| `src/components/abas/ReunioesAtasIA.jsx:912` | DeepSeek (`deepseek-chat`) | `gerarAtaComIA` | Geração de Atas de Reunião com IA |
| `src/components/imobi/AvaliacaoImovel.jsx:403` | Gemini | `gerarAvaliacaoIA` | Avaliação imobiliária com fotos |
| `src/components/migracao/MigracaoWizard.jsx:278` | Gemini | `inferirMapeamentoIA` | Migração e Mapeamento de XML/CRM |
| `src/lib/auditoriaZara.js:189` | DeepSeek (`deepseek-chat`) | `executarAuditoriaZara` | Auditoria matinal operacional Zara |
| `src/lib/prestacaoContas.js:665` | Gemini | `gerarMensagemProprietarioIA` | Prestação de Contas ao Proprietário |
| `src/lib/simuladorSofia.js:204` | Gemini | `responderSofiaSimulacao` | Simulador da Sofia (demonstração comercial) |
| `src/lib/simuladorTom.js:203` | Gemini | `responderTomSimulacao` | Simulador do Tom (segundo cérebro) |
| `src/agent/arenaRoleplayPrompt.js:349` | DeepSeek | `processarTurnoRoleplayIA` | Arena & Treinamento Roleplay (Turno) |
| `src/agent/arenaRoleplayPrompt.js:386` | DeepSeek | `processarAvaliacaoRoleplayIA` | Arena & Treinamento Roleplay (Avaliação) |
| `src/agent/captacaoCampoPrompt.js:186` | DeepSeek | `processarCaptacaoCampoIA` | Captação de Campo Inteligente |
| `src/agent/dueDiligencePrompt.js:308` | DeepSeek | `processarDueDiligenceIA` | Análise Jurídica Due Diligence |
| `src/agent/posVendaCarteiraPrompt.js:218` | DeepSeek | `processarPosVendaIA` | Gestão de Pós-Venda e Carteira |
| `src/agent/triagemCreditoPrompt.js:297` | DeepSeek | `processarTriagemCreditoIA` | Triagem de Crédito e Financiamento |

---

### C. Chamadas Lado Servidor (Serverless / Cron)

| Arquivo:Linha | Provedor | Função que Chama | Destino / Endpoint |
|---|---|---|---|
| `api/cron-zara.js:36` | DeepSeek | Vercel Cron (`0 11 * * *`) | `POST https://api.deepseek.com/chat/completions` |
| `api/ai.js:51` | DeepSeek | Handler `/api/ai` | `POST https://api.deepseek.com/chat/completions` |
| `api/ai.js:58` | Groq | Handler `/api/ai` | `POST https://api.groq.com/openai/v1/chat/completions` |
| `api/ai.js:77` | Zhipu | Handler `/api/ai` | `POST https://open.bigmodel.cn/api/paas/v4/chat/completions` |
| `api/ai.js:83` | SiliconFlow | Handler `/api/ai` | `POST https://api.siliconflow.cn/v1/chat/completions` |
| `api/ai.js:305` | Google Gemini | Handler `/api/ai` | `POST https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent` |
