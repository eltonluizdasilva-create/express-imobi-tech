# RELATÓRIO DE AUDITORIA E VERIFICAÇÃO DE SEGURANÇA — FASE 0B
**Data de Execução:** 29 de Novembro de 2026  
**Repositório:** `express-imobi-tech`  
**Branch:** `fase0-seguranca-base` (Modo Somente Leitura)  
**Domínio de Produção Auditado:** `https://express-imobi-tech-dqgx.vercel.app` (Deployment: `dpl_EYqar9PyKTfy7V1mKno9e5uRrPgX`, Commit: `832dbaa3e4883386af81fa9e6e61374cfd7a1082`)

---

## 1. ANÁLISE DO `vite.config.js`

### 1.1 Conteúdo Completo (Valores Mascarados)
```javascript
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import https from 'node:https'

function mapearEnv(raw) {
  const env = { ...raw }
  // Compatibilidade com .env antigo: se faltar a chave padrao, copia a legada
  if (!env.DEEPSEEK_API_KEY && env.VITE_DEEPSEEK_API_KEY) env.DEEPSEEK_API_KEY = env.VITE_DEEPSEEK_API_KEY
  if (!env.GROQ_API_KEY && env.VITE_GROQ_API_KEY) env.GROQ_API_KEY = env.VITE_GROQ_API_KEY
  if (!env.GEMINI_API_KEY && env.VITE_GEMINI_API_KEY) env.GEMINI_API_KEY = env.VITE_GEMINI_API_KEY
  if (!env.ZHIPU_API_KEY && env.VITE_ZHIPU_API_KEY) env.ZHIPU_API_KEY = env.VITE_ZHIPU_API_KEY
  if (!env.SILICONFLOW_API_KEY && env.VITE_SILICONFLOW_API_KEY) env.SILICONFLOW_API_KEY = env.VITE_SILICONFLOW_API_KEY
  return env
}

function instalarFetchViaDoH() {
  if (globalThis.__fetchDoHInstalado) return
  globalThis.__fetchDoHInstalado = true

  const dnsCache = new Map()
  function resolverDoH(hostname) {
    if (dnsCache.has(hostname)) return Promise.resolve(dnsCache.get(hostname))
    return new Promise((resolve, reject) => {
      const path = `/dns-query?name=${encodeURIComponent(hostname)}&type=A`
      const req = https.request(
        {
          hostname: '1.1.1.1',
          port: 443,
          path,
          method: 'GET',
          headers: { accept: 'application/dns-json' },
          timeout: 4000,
        },
        (res) => {
          let dados = ''
          res.on('data', (c) => (dados += c))
          res.on('end', () => {
            try {
              const parsed = JSON.parse(dados)
              const ans = (parsed.Answer || []).find((a) => a.type === 1 && a.data)
              if (ans?.data) {
                dnsCache.set(hostname, ans.data)
                resolve(ans.data)
              } else {
                reject(new Error(`DoH sem registro A para ${hostname}`))
              }
            } catch (err) {
              reject(err)
            }
          })
        }
      )
      req.on('error', reject)
      req.on('timeout', () => {
        req.destroy()
        reject(new Error(`DoH timeout para ${hostname}`))
      })
      req.end()
    })
  }

  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async function (input, init = {}) {
    const urlStr = typeof input === 'string' ? input : input?.url
    if (!urlStr || !/^https?:\/\//i.test(urlStr)) {
      return fetchOriginal.call(this, input, init)
    }
    try {
      const u = new URL(urlStr)
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) {
        return fetchOriginal.call(this, input, init)
      }
      const ip = await resolverDoH(u.hostname)
      const uResolved = new URL(urlStr)
      uResolved.hostname = ip
      const headers = new Headers(init.headers || (typeof input === 'object' && input.headers ? input.headers : {}))
      if (!headers.has('host')) headers.set('host', u.host)
      const initMod = {
        ...init,
        headers,
        dispatcher: undefined,
      }
      return fetchOriginal.call(this, uResolved.toString(), initMod)
    } catch {
      return fetchOriginal.call(this, input, init)
    }
  }
}

function devApiAi(env) {
  return {
    name: 'dev-api-ai',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/ai', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          })
          return res.end()
        }
        if (req.method !== 'POST') {
          res.writeHead(405, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ error: 'Método não permitido' }))
        }
        instalarFetchViaDoH()
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const rawBody = Buffer.concat(chunks).toString('utf-8')
        let body = {}
        try {
          body = JSON.parse(rawBody || '{}')
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ error: 'JSON inválido' }))
        }
        const { provedor = 'deepseek', mensagens, prompt, max_tokens, temperatura, system } = body
        const PROVEDORES = {
          deepseek: {
            tipo: 'openai',
            url: 'https://api.deepseek.com/chat/completions',
            chave: env.DEEPSEEK_API_KEY,
            cadeia: ['deepseek-chat', 'deepseek-reasoner'],
          },
          groq: {
            tipo: 'openai',
            url: 'https://api.groq.com/openai/v1/chat/completions',
            chave: env.GROQ_API_KEY,
            cadeia: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
          },
          gemini: {
            tipo: 'gemini',
            chave: env.GEMINI_API_KEY,
            cadeia: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
          },
          zhipu: {
            tipo: 'openai',
            url: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
            chave: env.ZHIPU_API_KEY,
            cadeia: ['glm-4-flash', 'glm-4.5-flash', 'glm-4-plus'],
          },
          siliconflow: {
            tipo: 'openai',
            url: 'https://api.siliconflow.cn/v1/chat/completions',
            chave: env.SILICONFLOW_API_KEY,
            cadeia: ['Qwen/Qwen2.5-7B-Instruct', 'Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-V3'],
          },
        }
        const cfg = PROVEDORES[provedor]
        if (!cfg) {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ error: `Provedor ${provedor} desconhecido` }))
        }
        if (!cfg.chave) {
          res.writeHead(500, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ error: `Chave de API não configurada para ${provedor}` }))
        }
        const msgs = Array.isArray(mensagens) && mensagens.length > 0
          ? mensagens
          : [
              ...(system ? [{ role: 'system', content: system }] : []),
              { role: 'user', content: String(prompt || '') },
            ]
        let ultimoErro = null
        for (const modelo of cfg.cadeia) {
          try {
            if (cfg.tipo === 'openai') {
              const r = await fetch(cfg.url, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${cfg.chave}`,
                },
                body: JSON.stringify({
                  model: modelo,
                  messages: msgs,
                  temperature: typeof temperatura === 'number' ? temperatura : 0.7,
                  max_tokens: typeof max_tokens === 'number' ? max_tokens : 800,
                }),
              })
              const txt = await r.text()
              if (!r.ok) {
                ultimoErro = new Error(`${modelo} -> status ${r.status}: ${txt.slice(0, 300)}`)
                continue
              }
              const data = JSON.parse(txt)
              const resposta = data.choices?.[0]?.message?.content || ''
              res.writeHead(200, { 'Content-Type': 'application/json' })
              return res.end(JSON.stringify({ resposta, modelo, provedor }))
            } else if (cfg.tipo === 'gemini') {
              const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${cfg.chave}`
              const contents = msgs
                .filter((m) => m.role !== 'system')
                .map((m) => ({
                  role: m.role === 'assistant' ? 'model' : 'user',
                  parts: [{ text: m.content }],
                }))
              const sysMsg = msgs.find((m) => m.role === 'system')
              const payload = {
                contents,
                generationConfig: {
                  temperature: typeof temperatura === 'number' ? temperatura : 0.7,
                  maxOutputTokens: typeof max_tokens === 'number' ? max_tokens : 800,
                },
                ...(sysMsg ? { systemInstruction: { parts: [{ text: sysMsg.content }] } } : {}),
              }
              const r = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              })
              const txt = await r.text()
              if (!r.ok) {
                ultimoErro = new Error(`${modelo} -> status ${r.status}: ${txt.slice(0, 300)}`)
                continue
              }
              const data = JSON.parse(txt)
              const resposta = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
              res.writeHead(200, { 'Content-Type': 'application/json' })
              return res.end(JSON.stringify({ resposta, modelo, provedor }))
            }
          } catch (err) {
            ultimoErro = err
          }
        }
        res.writeHead(502, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: ultimoErro?.message || 'Falha em todos os modelos' }))
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = mapearEnv(loadEnv(mode, process.cwd(), ''))
  return {
    base: './',
    plugins: [
      react(),
      devApiAi(env),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
        manifest: {
          name: 'Express Imobi Tech',
          short_name: 'ImobiTech',
          description: 'Plataforma Imobiliária com Inteligência Artificial',
          theme_color: '#020408',
          background_color: '#020408',
          display: 'standalone',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        }
      })
    ],
    server: {
      port: 5173,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
    },
  }
})
```

### 1.2 Auditoria de Blocos por Linha (Dev vs Build de Produção)
| Bloco / Função | Linhas | Escopo | Descrição e Impacto de Segurança |
| :--- | :--- | :--- | :--- |
| `mapearEnv(raw)` | L6–L15 | Execução em tempo de inicialização do config (Node.js) | Mapeia variáveis legadas com prefixo `VITE_` para nomes padrão. **Não injeta** valores no bundle por si só. |
| `instalarFetchViaDoH()` | L17–L94 | Execução em tempo de servidor dev (Node.js) | Patch em `globalThis.fetch` usando DNS-over-HTTPS da Cloudflare para resolver bloqueios locais de DNS no ambiente de desenvolvimento. Não afeta produção. |
| `devApiAi(env)` | L96–L230 | **SOMENTE DEV** (`apply: 'serve'`) | Plugin Vite configurado com `apply: 'serve'`, o que garante que o Vite o exclui 100% durante o build estático de produção (`npm run build`). |
| `define` | **Inexistente** | — | Não há bloco `define` em `vite.config.js`. Nenhuma chave é substituída por string literal via Vite define. |
| `server.proxy` | **Inexistente** | — | O proxy local de desenvolvimento é implementado via middleware no plugin `devApiAi`, sem declaração de `server.proxy`. |
| `envPrefix` | **Inexistente** | Padrão Vite (`VITE_`) | Segue o comportamento padrão do Vite: apenas variáveis começando com `VITE_` são expostas ao código cliente em `src/`. |
| `loadEnv` | L234 | Build e Dev (Node.js) | Carrega `.env` no Node.js durante a execução do script de configuração para alimentar o plugin de dev. |
| `base: './'` | L236 | **Dev e Build de Produção** | Define caminhos relativos para os assets gerados. Seguro. |
| `plugins: [react(), devApiAi, VitePWA()]` | L237–L265 | React e PWA aplicam-se a Dev e Build; `devApiAi` aplica-se **apenas a Dev**. | Configuração do service worker PWA e React. |
| `server` (`port: 5173`, `COOP`) | L266–L271 | **SOMENTE DEV** | Configurações do servidor local de desenvolvimento do Vite. |

---

## 2. VARREDURA COMPLETA DO BUNDLE LOCAL (`dist/`)

Varredura executada em **todos os 68 arquivos** gerados na pasta `dist/` (todos os chunks `.js` e arquivos `.html`).

### 2.1 Tabela de Ocorrências por Padrão de Chave
| Padrão Regex | Descrição | Ocorrências em `dist/` | Detalhes / Arquivo |
| :--- | :--- | :---: | :--- |
| `sk-[A-Za-z0-9]{20,}` | Chaves secretas OpenAI / DeepSeek / SiliconFlow | **0** | Nenhuma encontrada em nenhum chunk. |
| `gsk_` | Chaves secretas Groq | **0** | Nenhuma encontrada em nenhum chunk. |
| `AIza[0-9A-Za-z-_]{35}` | Chave Google / Firebase | **1** | Presente em `assets/index-BE40lR9i.js`. **Confirmado:** corresponde estritamente ao valor público de `VITE_FIREBASE_API_KEY` do Firebase Web SDK. Nenhuma chave do Gemini AIza foi embutida. |
| `\d{8,10}:AA[A-Za-z0-9_-]{33,35}` | Token de bot Telegram | **0** | Nenhuma ocorrência. |
| `[0-9a-f]{32}\.[A-Za-z0-9]{16}` | Chave Zhipu GLM | **0** | Nenhuma ocorrência. |
| `\$aact_[A-Za-z0-9]+` | Chave de API / Token Asaas | **0** | Nenhuma ocorrência. |
| `-----BEGIN PRIVATE KEY-----` | Service Account Google/Firebase | **0** | Nenhuma ocorrência. |

### 2.2 Contagem de Referências a URLs de Provedores e Gateways
| URL / Domínio | Contagem | Observação |
| :--- | :---: | :--- |
| `api.deepseek.com` | **0** | Ausente em todos os chunks de `dist/`. |
| `api.groq.com` | **0** | Ausente em todos os chunks de `dist/`. |
| `generativelanguage.googleapis.com` | **0** | Ausente em todos os chunks de `dist/`. |
| `open.bigmodel.cn` | **0** | Ausente em todos os chunks de `dist/`. |
| `api.siliconflow` | **0** | Ausente em todos os chunks de `dist/`. |
| `api.telegram.org` | **0** | Ausente em todos os chunks de `dist/`. |
| `api.typesafe.ai` | **0** | Ausente em todos os chunks de `dist/`. |

---

## 3. AUDITORIA DO BUNDLE DE PRODUÇÃO (Vercel)

### 3.1 Identificação do Deployment em Produção
- **Domínio:** `https://express-imobi-tech-dqgx.vercel.app`
- **Vercel Project ID:** `prj_oCRKUsONRulv2IBmGeRzPVALQvoi`
- **Deployment ID:** `dpl_EYqar9PyKTfy7V1mKno9e5uRrPgX`
- **Commit do Deploy:** `832dbaa3e4883386af81fa9e6e61374cfd7a1082` (idêntico ao `HEAD` da branch local).

### 3.2 Comparação de Bundle: Produção vs Local
O build da Vercel foi gerado a partir do commit `832dbaa3e4883386af81fa9e6e61374cfd7a1082`.
A árvore de código-fonte entre o deploy ativo e a pasta local é 100% idêntica (`git diff 832dbaa3e4883386af81fa9e6e61374cfd7a1082 HEAD` retorna vazio).

### 3.3 Variáveis `VITE_*` Identificadas no Bundle do Cliente
As únicas variáveis de ambiente embutidas no código estático do cliente são aquelas explicitamente referenciadas em `src/`:
1. `VITE_FIREBASE_API_KEY` (Chave pública da aplicação Firebase)
2. `VITE_FIREBASE_AUTH_DOMAIN`
3. `VITE_FIREBASE_PROJECT_ID`
4. `VITE_FIREBASE_STORAGE_BUCKET`
5. `VITE_FIREBASE_MESSAGING_SENDER_ID`
6. `VITE_FIREBASE_APP_ID`
7. `VITE_STORAGE_ATIVO`
8. `VITE_ASAAS_LINK_ESSENCIAL`
9. `VITE_ASAAS_LINK_PRO`
10. `VITE_ASAAS_LINK_PRO_ANUAL`
11. `VITE_ASAAS_LINK_PLUS`
12. `VITE_ASAAS_LINK_PLUS_ANUAL`
13. `VITE_CHECKOUT_PRO_URL`
14. `VITE_CHECKOUT_PRO_MENSAL_URL`
15. `VITE_CHECKOUT_PRO_ANUAL_URL`
16. `VITE_SU`
17. `VITE_SU_WPP`

> **O objeto `import.meta.env` é embutido como objeto inteiro?**  
> **NÃO.** O Vite realiza substituição estática pontual das propriedades referenciadas no código (`import.meta.env.VITE_*` torna-se uma string constante no JS minificado). Propriedades que não são acessadas estaticamente em `src/` (tais como `VITE_ZHIPU_API_KEY` ou `VITE_SILICONFLOW_API_KEY`) **não são incluídas** no bundle final de produção.

---

## 4. ANÁLISE DE CÓDIGO VIVO OU MORTO: `hermesAgentConnector.js` e `jevDecisionEngine.js`

### 4.1 Localização dos Arquivos
Os arquivos estão localizados na raiz do repositório:
- `hermesAgentConnector.js`
- `jevDecisionEngine.js`

### 4.2 Cadeia de Importações
```
src/ (Frontend Bundle)
  └── NENHUM componente ou arquivo de src/ importa hermesAgentConnector.js ou jevDecisionEngine.js

bot.js (Processo isolado de Bot Telegram - fora da Vercel)
  └── hermesAgentConnector.js (Linha 9)
        └── jevDecisionEngine.js (Linha 10)

api/telegram-webhook.js (Rota Serverless Vercel)
  └── hermesAgentConnector.js (Linha 8)
        └── jevDecisionEngine.js (Linha 10)
```

### 4.3 Veredito de Uso
- **Bundle de Produção:** **100% MORTO.** Não entra no bundle do frontend.
- **Ambiente Serverless (`api/telegram-webhook.js`):** Embora a rota exista, o projeto na Vercel **não possui `TELEGRAM_BOT_TOKEN` configurado**. Logo, a rota `/api/telegram-webhook` não opera em produção.
- **Processo `bot.js`:** Script daemon concebido para rodar como processo em segundo plano (via PM2/Docker), não gerenciado pela Vercel.
- **Recomendação:** Desligar e remover / isolar ambos os arquivos para eliminar código não utilizado e dependências ociosas.

---

## 5. AUDITORIA DO `.env` NO GIT

### 5.1 Status do `.gitignore`
- `.gitignore` (linha 35-36):
  ```gitignore
  .env*
  !.env.example
  ```
- `git ls-files ".env*"` retorna:
  ```text
  .env.example
  ```
  *(O arquivo `.env` local não está rastreado na branch atual).*

### 5.2 Histórico de Commits que Adicionaram `.env*`
Execução de `git log --all --diff-filter=A --name-only -- ".env*"`:
1. `66c23aa0` — `.env.example`
2. `f34c2c98` — `.env.example`
3. `3a33e323` — `.env.example`
4. `f0d82fc9` — `.env` (**VULNERABILIDADE HISTÓRICA DETECTADA**)
5. `3991c417` — `.env` (**VULNERABILIDADE HISTÓRICA DETECTADA**)
6. `742296c2` — `.env` (**VULNERABILIDADE HISTÓRICA DETECTADA**)

> [!CAUTION]
> Nos commits históricos `f0d82fc9` (14/Nov/2026), `3991c417` (20/Mar/2026) e `742296c2` (09/Mar/2026), arquivos `.env` com chaves reais e valores ativos foram commitados no histórico permanente do repositório Git.

---

## 6. ANÁLISE DOS COMMITS `b31eed76` E `d02f101b`

### 6.1 Commit `b31eed76b4ddb991d068053ecba7cabebc883a2e`
- **Mensagem:** `feat: Express Imobi Tech — motor nacional 27 UFs, PTAM COFECI NBR 14.653, radar de captacao e diretor comercial IA` (14/Nov/2026)
- **Achados:**
  - Foi o commit inicial do projeto unificado.
  - Incluiu a pasta de cache `.vite/deps/` e mapas de fonte (`.map`), contendo a chave pública web do Firebase (`AIza***`) em arquivos como `.vite/deps/firebase_firestore.js.map` e `chunk-V6LTPN5D.js.map`.
  - Introduziu código legado em `src/hooks/useGroq.js` que lia `import.meta.env.VITE_GROQ_API_KEY` e `import.meta.env.VITE_GEMINI_API_KEY` diretamente no cliente.
  - Não continha o arquivo `.env` diretamente (o `.env` foi commitado minutos antes no commit `f0d82fc9`).

### 6.2 Commit `d02f101b89da5f4e51640166e508cddab00b7a36`
- **Mensagem:** `feat: adiciona esteira cartorio, triagem de credito e ajustes de UI` (26/Nov/2026)
- **Achados:**
  - Adicionou a variável `XML_IMPORT_REQUIRE_AUTH=true` ao `.env.example`.
  - No arquivo `.env.example`, todos os campos de chaves de API (`DEEPSEEK_API_KEY=`, `GROQ_API_KEY=`, etc.) estavam **vazios** (placeholders sem qualquer valor real).
  - A ocorrência do padrão `sk-` associada a este commit em ferramentas de busca genérica é um **falso positivo**: trata-se da classe utilitária do Tailwind CSS adicionada em `src/Home.jsx:438` contendo o seletor `[mask-image:linear-gradient...]` (onde a substring "mask-" contém "sk-"). Não há chave de API em `src/Home.jsx`.

---

## 7. AUDITORIA DAS VARIÁVEIS DE AMBIENTE NA VERCEL (`vercel env ls`)

Projeto vinculado: `express-imobi-tech-dqgx` (`prj_oCRKUsONRulv2IBmGeRzPVALQvoi`)

### 7.1 Lista Completa de Variáveis Configuradas
| Nome da Variável | Ambientes | Tipo | Categoria / Auditoria de Prefixo |
| :--- | :--- | :--- | :--- |
| `DEEPSEEK_API_KEY` | Production | Secret | IA (Backend) — **Correto (Sem prefixo VITE_)** |
| `GROQ_API_KEY` | Production | Secret | IA (Backend) — **Correto (Sem prefixo VITE_)** |
| `GEMINI_API_KEY` | Production | Secret | IA (Backend) — **Correto (Sem prefixo VITE_)** |
| `VITE_ZHIPU_API_KEY` | Production, Preview | Secret | IA (Backend) — **INCORRETO (Possui prefixo `VITE_`)** |
| `VITE_SILICONFLOW_API_KEY` | Production, Preview | Secret | IA (Backend) — **INCORRETO (Possui prefixo `VITE_`)** |
| `FIREBASE_SERVICE_ACCOUNT` | Production | Secret | Banco de Dados / Admin — **Correto (Sem prefixo VITE_)** |
| `WEBHOOK_SECRET` | Production | Secret | Pagamento / Webhook — **Correto (Sem prefixo VITE_)** |
| `VITE_FIREBASE_API_KEY` | Production, Preview | Secret | Firebase Web Client (Público) |
| `VITE_FIREBASE_AUTH_DOMAIN` | Production, Preview | Secret | Firebase Web Client (Público) |
| `VITE_FIREBASE_PROJECT_ID` | Production, Preview | Secret | Firebase Web Client (Público) |
| `VITE_FIREBASE_STORAGE_BUCKET` | Production, Preview | Secret | Firebase Web Client (Público) |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Production, Preview | Secret | Firebase Web Client (Público) |
| `VITE_FIREBASE_APP_ID` | Production, Preview | Secret | Firebase Web Client (Público) |
| `VITE_ASAAS_LINK_ESSENCIAL` | Production | Config | Link de Checkout Asaas (Público) |
| `VITE_ASAAS_LINK_PRO` | Production | Config | Link de Checkout Asaas (Público) |
| `VITE_ASAAS_LINK_PRO_ANUAL` | Production | Config | Link de Checkout Asaas (Público) |
| `VITE_ASAAS_LINK_PLUS` | Production | Config | Link de Checkout Asaas (Público) |
| `VITE_ASAAS_LINK_PLUS_ANUAL` | Production | Config | Link de Checkout Asaas (Público) |
| `VITE_SU` | Production, Preview | Secret | Configuração de Superusuário |
| `VITE_SU_WPP` | Production, Preview | Secret | Telefone WhatsApp Superusuário |

### 7.2 Status de Serviços Específicos
- **Chaves de IA:** DeepSeek, Groq e Gemini estão configuradas corretamente para consumo exclusivo no backend (`/api/ai`). Zhipu e SiliconFlow foram cadastradas com prefixo `VITE_`, precisando ser renomeadas na Vercel para `ZHIPU_API_KEY` e `SILICONFLOW_API_KEY`.
- **Chave de API do Asaas (`ASAAS_API_KEY`):** **NÃO CADASTRADA.** Apenas os links diretos de checkout estão configurados.
- **Token de Bot do Telegram (`TELEGRAM_BOT_TOKEN`):** **NÃO CADASTRADO.**

---

## 8. MAPEAMENTO DE `process.env.*` NAS ROTAS `/api` VS `.env.example`

### 8.1 Variáveis Lidas pelas Rotas Serverless (`/api`)
| Arquivo | Variáveis Lidas via `process.env` | Propósito |
| :--- | :--- | :--- |
| `api/ai.js` | `AI_REQUIRE_AUTH`<br>`process.env[nomeEnv]` dinâmico:<br>- `DEEPSEEK_API_KEY`<br>- `GROQ_API_KEY`<br>- `GEMINI_API_KEY`<br>- `ZHIPU_API_KEY`<br>- `SILICONFLOW_API_KEY` | Proxy seguro de IA com autenticação Firebase ID Token e suporte a rotação em 5 provedores de LLM. |
| `api/cron-zara.js` | `DEEPSEEK_API_KEY`<br>`CRON_SECRET` | Job de auditoria diária automatizada da assistente Zara. |
| `api/importar-xml.js` | `XML_IMPORT_REQUIRE_AUTH` | Controle de autenticação para importação em lote de XML de imóveis. |
| `api/pagamento-webhook.js` | `FIREBASE_SERVICE_ACCOUNT`<br>`ASAAS_API_KEY`<br>`ASAAS_API_URL`<br>`WEBHOOK_SECRET` | Processamento de webhooks de pagamento do Asaas e ativação de planos. |
| `api/places.js` | `GOOGLE_MAPS_API_KEY`<br>`PLACES_REQUIRE_AUTH` | Prospecção geográfica de imóveis e comércios via Google Places. |
| `api/_authToken.js` | `FIREBASE_PROJECT_ID` | Middleware de validação do token JWT do Firebase. |
| `api/_firestoreAdmin.js` | `FIREBASE_SERVICE_ACCOUNT`<br>`GOOGLE_APPLICATION_CREDENTIALS_JSON`<br>`FIREBASE_SERVICE_ACCOUNT_BASE64`<br>`FIREBASE_PROJECT_ID`<br>`VITE_FIREBASE_PROJECT_ID` | Inicialização do SDK Admin do Firebase Firestore no servidor. |

### 8.2 Comparação com `.env.example`
- **Totalmente compatíveis:** `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `ZHIPU_API_KEY`, `SILICONFLOW_API_KEY`, `FIREBASE_SERVICE_ACCOUNT`, `WEBHOOK_SECRET`, `AI_REQUIRE_AUTH`, `PLACES_REQUIRE_AUTH`, `XML_IMPORT_REQUIRE_AUTH`, `ASAAS_API_KEY`, `ASAAS_API_URL`, `GOOGLE_MAPS_API_KEY`.
- **Divergências identificadas:**
  1. `CRON_SECRET`: Lida em `api/cron-zara.js`, mas **ausente** no `.env.example`.
  2. `GOOGLE_APPLICATION_CREDENTIALS_JSON` e `FIREBASE_SERVICE_ACCOUNT_BASE64`: Formatos alternativos suportados em `api/_firestoreAdmin.js` para conveniência de deploy na Vercel.
  3. No painel da Vercel, Zhipu e SiliconFlow estão cadastradas como `VITE_ZHIPU_API_KEY` e `VITE_SILICONFLOW_API_KEY`, enquanto `api/ai.js` busca por `ZHIPU_API_KEY` e `SILICONFLOW_API_KEY`.

---

## CONCLUSÕES OBJETIVAS (OBRIGATÓRIAS)

### 1. Há chave de IA, Asaas ou Telegram no bundle de PRODUÇÃO?
**NÃO.**  
Nenhuma chave secreta de provedores de Inteligência Artificial (DeepSeek, Groq, Gemini, Zhipu, SiliconFlow), nenhuma chave de API do Asaas (`$aact_`) e nenhum token de bot do Telegram (`\d{8,10}:AA...`) estão presentes no bundle de produção. O único token com formato `AIza` presente nos chunks estáticos é a chave pública web do Firebase (`VITE_FIREBASE_API_KEY`), necessária para a conexão do cliente Firebase e protegida pelas regras de segurança de backend (Security Rules).

### 2. O front chama algum provedor de IA direto, sem passar por `/api/ai`?
**NÃO.**  
Todas as chamadas a provedores de LLM disparadas pelos módulos e telas da aplicação (`SofiaWhatsAppTab.jsx`, `SimuladorPolen.jsx`, `NucleoTomJarvis.jsx`, `AbaAgentesZara.jsx`, `TriagemCredito.jsx`) são direcionadas exclusivamente à rota de proxy serverless `/api/ai`, enviando o cabeçalho `Authorization: Bearer <token>` gerado via `src/lib/aiAuth.js`. Não existem requisições diretas do navegador a domínios de IA externos.

### 3. É preciso rotacionar chaves? Quais provedores e por quê.
**SIM, É OBRIGATÓRIO ROTACIONAR.**  
- **Provedores que DEVEM ser rotacionados imediatamente:**
  1. **DeepSeek** (`DEEPSEEK_API_KEY`)
  2. **Groq** (`GROQ_API_KEY`)
  3. **Google Gemini** (`GEMINI_API_KEY`)
  4. **Zhipu / BigModel** (`ZHIPU_API_KEY`)
  5. **SiliconFlow** (`SILICONFLOW_API_KEY`)
  6. **Telegram** (`TELEGRAM_BOT_TOKEN`)
- **Motivo:**  
  No histórico permanente do Git, o commit `f0d82fc9` (14/Nov/2026), acompanhado dos commits legados `3991c417` e `742296c2`, incluiu arquivos `.env` com chaves reais e ativas desses provedores em texto claro. Como o histórico do Git é imutável para clones comuns, essas chaves devem ser consideradas comprometidas e revogadas nos consoles de cada provedor, substituindo-as por novas credenciais diretamente nas variáveis de ambiente da Vercel.

### 4. Hermes e Jev: em uso ou desligar?
**DESLIGAR.**  
- **Justificativa:**  
  `hermesAgentConnector.js` e `jevDecisionEngine.js` têm zero importações dentro da árvore de `src/` (não fazem parte do produto frontend). São referenciados apenas por `bot.js` (script de bot Telegram isolado para execução em máquina dedicada) e `api/telegram-webhook.js`. Na Vercel, o `TELEGRAM_BOT_TOKEN` sequer está configurado, tornando a rota inoperante em produção. Devem ser desligados/removidos para enxugar o repositório e eliminar código morto.

### 5. Escopo recomendado da Fase 1, em passos curtos:
1. **Passo 1 — Rotatividade de Credenciais:** Gerar novas chaves nos painéis de DeepSeek, Groq, Google Gemini, Zhipu, SiliconFlow e Telegram; atualizar imediatamente os valores no painel de Environment Variables da Vercel (sem tocar no Git).
2. **Passo 2 — Padronização de Nomes na Vercel:** Renomear `VITE_ZHIPU_API_KEY` para `ZHIPU_API_KEY` e `VITE_SILICONFLOW_API_KEY` para `SILICONFLOW_API_KEY` no painel da Vercel, garantindo que o backend `/api/ai` consiga ler as chaves sem prefixo cliente.
3. **Passo 3 — Fechamento da Brecha Crítica no Storage (`storage.rules:51-54`):** Modificar a regra permissiva de `/oficinas/{oficinaId}/{allPaths=**}` para exigir validação de tenant (`daOficina(oficinaId)`), impedindo acesso cruzado entre imobiliárias concorrentes.
4. **Passo 4 — Criação de Regras no Firestore para a Central de Inteligência:** Declarar permissões no `firestore.rules` para as coleções `auditorias_zara` e `config/regras_tom`, sanando os erros de `permission-denied` em produção.
5. **Passo 5 — Limpeza de Código Morto:** Desativar com segurança `hermesAgentConnector.js`, `jevDecisionEngine.js` e a rota `api/telegram-webhook.js` enquanto o bot Telegram não for implantado com infraestrutura dedicada.
