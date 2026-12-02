# RELATÓRIO DE AUDITORIA DE CONFORMIDADE LGPD E PRIVACIDADE
**Data de Execução:** 29 de Novembro de 2026  
**Repositório:** `express-imobi-tech`  
**Branch:** `fase0-seguranca-base` (Modo Somente Leitura)  
**Ambiente:** Web App, Rotas Serverless `/api`, Provedores de IA e Portal Público

---

## 1. PÁGINAS LEGAIS

A plataforma consolida o texto dos seus documentos legais no módulo [conteudoLegal.js](file:///C:/Users/User/Desktop/express-imobi-tech/src/pages/legal/conteudoLegal.js), renderizado pela moldura unificada [PaginaLegal.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/pages/legal/PaginaLegal.jsx) nas rotas `/termos`, `/privacidade` e `/reembolso`, além do componente modal [SolicitacaoExclusaoDados.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/components/privacidade/SolicitacaoExclusaoDados.jsx).

### Tabela Comparativa de Cláusulas Obrigatórias
| Item / Critério | Termos de Uso | Política de Privacidade | Política de Reembolso | SolicitacaoExclusaoDados | conteudoLegal.js (Fonte) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Papel de Controlador / Operador** | **Sim** (Seção 5) | **Sim** (Seção 2) | **Não** | **Sim** (Linhas 6-8, 131-133) | **Sim** |
| **Lista de Fornecedores / Suboperadores** | **Não** | **Sim** (Seção 6) | **Não** | **Não** | **Sim** |
| **Transferência Internacional de Dados** | **Não** | **Sim** (Seção 7) | **Não** | **Não** | **Sim** |
| **Prazo de Retenção de Dados** | **Não** | **Sim** (Seção 8) | **Não** | **Parcial** (Linha 124) | **Sim** |
| **Contato do Encarregado (DPO) / Privacidade** | **Não** | **Sim** (Seção 14) | **Não** | **Sim** (Linha 148-151) | **Sim** |
| **Direitos do Titular (Art. 18 LGPD)** | **Sim** (Seção 5) | **Sim** (Seções 9 e 10) | **Não** (Foca no CDC) | **Sim** (Linha 31, 115-126) | **Sim** |
| **Versão e Data de Vigência** | **Sim** (Topo) | **Sim** (Topo) | **Sim** (Topo) | **Não** | **Sim** (`ATUALIZADO_EM`) |

---

## 2. CADASTRO DE USUÁRIOS E CONSENTIMENTO

- **Arquivo Auditado:** [src/Cadastro.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/Cadastro.jsx)
- **Checkbox de Aceite dos Termos e Política:** **NÃO EXISTE.**  
  O formulário de criação de conta não possui elemento `<input type="checkbox">` para aceite prévio e inequívoco. Ele utiliza apenas texto estático passivo acima do botão de submissão:
  > *"Ao continuar, você declara ter lido os Termos de Uso e a Política de Privacidade."* (`Cadastro.jsx:195-197`)
- **Gravação do Aceite (Usuário, Data/Hora, Versão):** **NÃO É GRAVADO.**  
  A função `cadastrarConta()` persiste no Firestore (`oficinas/{id}` e `usuarios/{id}`) apenas metadados operacionais (`criadoEm`, `trialInicio`, `trialFim`, `email`, `nomeOficina`). Nenhum campo relativo ao aceite de termos (`termosAceitos`, `versaoTermos`, `termosAceitosEm`, `ipAceite`) é persistido na criação da conta.  
  *(Nota técnica: O componente [AceiteLegalGate.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/components/admin/AceiteLegalGate.jsx) possui gravação estruturada com versão e timestamp, porém atua apenas como portão interno para duas abas administrativas específicas — "Minutas & Checklist" e "Simulador de Custos" —, não cobrindo o cadastro geral da plataforma).*
- **Consentimento de Marketing Separado:** **NÃO EXISTE.**  
  Não há opção separada para envio de comunicações promocionais, newsletters ou abordagens comerciais via WhatsApp/e-mail.

### Trechos Relevantes de Código (`src/Cadastro.jsx`):
```javascript
// Linhas 192-203: Aviso estático sem checkbox
{/* LGPD — coleta mínima + consentimento informado (D-22.04) */}
<p style={{ color: '#777', fontSize: '11.5px', lineHeight: 1.6, margin: '0 0 16px 0' }}>
  Coletamos apenas o necessário para criar e operar a sua conta: nome da empresa, e-mail, WhatsApp, senha e,
  se você informar, a cidade. Ao continuar, você declara ter lido os{' '}
  <Link to="/termos" style={{ color: '#10b981' }}>Termos de Uso</Link> e a{' '}
  <Link to="/privacidade" style={{ color: '#10b981' }}>Política de Privacidade</Link>. Para pedir acesso,
  correção ou exclusão dos seus dados, escreva para{' '}
  <a href="mailto:contato@expresstech.com.br?subject=LGPD%20-%20Exclus%C3%A3o%20de%20dados" style={{ color: '#10b981' }}>
    contato@expresstech.com.br
  </a>.
</p>
```
```javascript
// Linhas 43-78: Objeto gravado no cadastro sem dados de consentimento legal
await cadastrarConta({
  email: form.email,
  senha: form.senha,
  oficina: {
    nomeOficina: form.nomeOficina,
    cidade: form.cidade,
    telefone: form.telefone.replace(/\D/g, ''),
    email: form.email,
    plano: 'gratis',
    isPro: false,
    trialInicio: agora,
    trialFim: fimTrial,
    ativo: true,
    criadoEm: agora,
    modulosAtivos: ['os', 'oleo', 'alinhamento']
  },
  usuario: {
    nome: form.nomeOficina,
    email: form.email,
    papel: 'dono',
    permissoes: { /* ... */ }
  }
});
```

---

## 3. SOLICITAÇÃO DE EXCLUSÃO DE DADOS E EXPORTAÇÃO

- **Arquivo Auditado:** [src/components/privacidade/SolicitacaoExclusaoDados.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/components/privacidade/SolicitacaoExclusaoDados.jsx)
- **O que a tela faz de fato:**  
  O modal **NÃO executa exclusão automatizada** de nenhum registro no banco de dados Firestore nem em buckets do Storage. Ele atua exclusivamente como gerador de modelo de mensagem, fornecendo:
  1. Um link `mailto:` pré-formatado direcionado a `contato@expresstech.com.br` com o assunto `LGPD - Exclusão de dados`;
  2. Um botão para copiar o corpo do texto para a área de transferência (`Copiar texto do pedido`);
  3. Informações textuais sobre a distinção de papéis (a imobiliária como controladora dos dados dos leads e a Express Tech como operadora).
- **Existe função de exportação de dados do usuário (Portabilidade)?**  
  **NÃO EXISTE.**  
  Não há mecanismo ou endpoint que permita ao titular da conta ou ao cliente final baixar um arquivo consolidado contendo todos os seus dados pessoais e histórico cadastral em formato interoperável (JSON/CSV completo da conta), conforme exige o Art. 18, V da LGPD. As únicas rotinas de exportação existentes no sistema são parciais e voltadas a ferramentas operacionais:
  - `exportarLeadsMapsCsv` ([src/lib/radarMaps.js](file:///C:/Users/User/Desktop/express-imobi-tech/src/lib/radarMaps.js)): exporta leads prospectados no Google Maps;
  - `exportarHistorico` ([src/hooks/useOficinaBD.js](file:///C:/Users/User/Desktop/express-imobi-tech/src/hooks/useOficinaBD.js)): exporta histórico da conversa com assistente em JSON.

---

## 4. DADOS ENVIADOS ÀS INTELIGÊNCIAS ARTIFICIAIS (LLMs)

Todas as requisições de IA do frontend passam pelo proxy serverless `/api/ai`. Abaixo está o mapeamento dos campos pessoais enviados por cada agente:

| Agente / Módulo | Campos Pessoais Transmitidos | Provedor / Modelo Principal | Mascaramento Prévio no Código? |
| :--- | :--- | :--- | :---: |
| **Pólen (Sofia WhatsApp)**<br>`src/agent/sofiaPrompt.js`<br>`src/lib/simuladorSofia.js` | Nome da imobiliária, nome do corretor, nome do cliente (se informado no chat) e o **histórico integral de mensagens trocadas** pelo lead no WhatsApp/Simulador. | DeepSeek (`deepseek-chat`) via `/api/ai` | **NÃO.** Há apenas uma instrução em linguagem natural no prompt ("NUNCA peça CPF"), mas nenhum filtro ou regex mascara telefone, e-mail ou dados informados pelo lead na mensagem. |
| **Zara (Diretora Operacional)**<br>`src/lib/auditoriaZara.js`<br>`api/cron-zara.js` | Lista de leads atrasados contendo: `id` do lead, `nome` em texto claro, tempo de espera e `corretor` responsável. | DeepSeek (`deepseek-chat`) via `/api/ai` e cron diário | **NÃO.** O nome completo do cliente/lead é serializado em JSON e enviado sem anonimização. *(Telefone e e-mail não são incluídos no array montado).* |
| **Tom (Diretor Estratégico)**<br>`src/lib/simuladorTom.js`<br>`src/agent/arenaRoleplayPrompt.js` | Nome da imobiliária, contadores numéricos agregados da operação e o texto digitado livremente pelo corretor/gestor no prompt de estratégia. | DeepSeek / Groq / Gemini via `/api/ai` | **PARCIAL.** Não envia nomes de leads por padrão (trabalha com contagens), usando sanitização `linhaSegura()`, mas não mascara texto livre digitado pelo usuário. |
| **Sofia (WhatsApp Atendimento)**<br>`src/components/admin/SofiaWhatsAppTab.jsx` | Mesma infraestrutura da atendente Pólen (`sofiaPrompt.js`). | DeepSeek via `/api/ai` | **NÃO.** Mesma regra da Pólen. |
| **Triagem de Crédito**<br>`src/agent/triagemCreditoPrompt.js`<br>`src/components/imobi/TriagemCredito.jsx` | Renda familiar bruta exata, idade do comprador mais velho, composição de renda, quantidade de dependentes, saldo de FGTS, valor do imóvel pretendido e **observações livres do corretor** (onde podem constar dados pessoais). | DeepSeek (`deepseek-chat`) via `/api/ai` | **NÃO.** Não coleta CPF estruturado na ficha rápida, mas todos os dados socioeconômicos e notas livres são transmitidos em texto claro. |
| **Captação por Voz em Campo**<br>`src/agent/captacaoCampoPrompt.js`<br>`src/components/imobi/CaptacaoNicho.jsx` | **Transcrição textual completa do áudio gravado** em campo pelo corretor (via Web Speech API), endereço do imóvel e valor pedido. | DeepSeek (`deepseek-chat`) via `/api/ai` | **NÃO.** Qualquer menção falada sobre nome de proprietário, telefone, vizinhos ou dados de contato vai integralmente para o prompt. |

---

## 5. TRIAGEM DE CRÉDITO E ROLETA DE LEADS (DECISÃO AUTOMATIZADA)

### 5.1 Triagem de Financiamento Habitacional
- **A decisão é puramente automatizada?**  
  **NÃO.** O módulo emite um cálculo prévio parametrizado ("Score de Enquadramento" de 0 a 100 e status `APROVAVEL`, `AJUSTE_ENTRADA` ou `IMPEDIMENTO`) gerando um rascunho de dossiê técnico. O código declara expressamente que a análise é um apoio preliminar e deve ser validada por um correspondente bancário humano.
- **Explicação ao titular:**  
  O sistema gera justificativas técnicas em texto no dossiê (ex.: limite prudencial de comprometimento de 30% da renda, idade máxima de 80,5 anos), porém o dossiê é voltado ao corretor/correspondente, não sendo disponibilizado diretamente ao comprador.
- **Registro da decisão:**  
  **NÃO HÁ REGISTRO AUDITÁVEL.** As simulações não gravam log histórico imutável contendo os critérios matemáticos aplicados, inviabilizando o atendimento ao Art. 20 da LGPD caso o titular solicite revisão dos critérios do score.

### 5.2 Roleta de Distribuição de Leads
- **A decisão é puramente automatizada?**  
  **PARCIAL.** A roleta ([src/AdminNovo.jsx:750-815](file:///C:/Users/User/Desktop/express-imobi-tech/src/AdminNovo.jsx)) implementa um algoritmo rotativo (*round-robin*) baseado na ordem da fila e disponibilidade dos corretores. A redistribuição pode rodar automaticamente ou ser disparada manualmente pelo gestor.
- **Revisão humana:** O gestor pode intervir e reatribuir o lead a qualquer momento no CRM.
- **Transparência ao titular:** O lead não é informado sobre a existência de triagem automatizada ou critérios de distribuição algorítmica.

---

## 6. RASTREADORES, ANALYTICS E BANNER DE COOKIES

- **Google Analytics / Meta Pixel / Hotjar / Firebase Analytics:**  
  **NENHUM RASTREADOR ATIVO.**  
  - No [index.html](file:///C:/Users/User/Desktop/express-imobi-tech/index.html), não há scripts de terceiros, tags `gtag`, pixels da Meta ou contêineres do Google Tag Manager.
  - No [src/lib/firebase.js](file:///C:/Users/User/Desktop/express-imobi-tech/src/lib/firebase.js), o Firebase Analytics **não é inicializado** (apenas Firestore, Auth e Storage são carregados).
- **Banner de Cookies:**  
  **EXISTE E ESTÁ EM CONFORMIDADE.**  
  Implementado em [src/components/CookieBanner.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/components/CookieBanner.jsx) e gerenciado por [src/lib/consentimentoCookies.js](file:///C:/Users/User/Desktop/express-imobi-tech/src/lib/consentimentoCookies.js).
  - O banner adota modelo *opt-in* estrito (scripts analíticos futuros permanecem bloqueados até aceite explícito);
  - Grava a decisão no `localStorage` com chave `lgpdConsent`, versão do termo e data/hora;
  - Permite reabertura das preferências a qualquer momento por meio de botões visíveis no rodapé de todas as telas.

---

## 7. RETENÇÃO E ROTINAS DE DESCARTE / ANONIMIZAÇÃO

- **Rotinas automáticas de exclusão / anonimização:**  
  **INEXISTENTES.**  
  Não há nenhum cron job, Cloud Function, gatilho do Firestore ou rotina de backend configurada para expirar, anonimizar ou descartar dados antigos.
- **Tempo de guarda dos dados:**  
  **INDETERMINADO (PERMANENTE).**  
  Todos os leads (`leads_imobi`), imóveis (`imoveis_imobi`), mensagens de chat, documentos no Firebase Storage e auditorias da Zara permanecem salvos indefinidamente no banco de dados.  
  Embora a Política de Privacidade informe que os dados são mantidos "enquanto a conta estiver ativa", não há nenhuma implementação técnica de expiração de dados (*Time To Live* - TTL) ou rotina pós-cancelamento.

---

## 8. MARKETING, PROMESSAS E PROVAS TÉCNICAS NO CÓDIGO

Varredura das alegações promocionais presentes no código e na interface:

| Promessa / Número de Marketing | Arquivo e Linha | Evidência Técnica no Código | Avaliação de Risco |
| :--- | :--- | :--- | :--- |
| **"Atendimento 24h no WhatsApp"** | `src/Home.jsx:72`<br>`src/Home.jsx:483`<br>`src/AdminNovo.jsx:225`<br>`src/agent/sofiaPrompt.js:167` | **Sem prova de infraestrutura autônoma.** O webhook do WhatsApp depende de servidor intermediário e créditos de API de terceiros. Se a Vercel ou o provedor externo falhar, não há alta disponibilidade garantida. | **Médio** (Risco de descumprimento de oferta - CDC Art. 30). |
| **"Roleta 100% rotativa e justa"** | `src/AdminNovo.jsx:788`<br>`src/data/cerebroSofia.js:136` | **Parcialmente inverídico.** O ponteiro da roleta é volátil (armazenado em estado React local `useState` do navegador do gestor), voltando a zero ao recarregar a tela ou se dois gestores operarem simultâneos. | **Médio** (Propaganda enganosa técnica). |
| **"Resultados garantidos / Bônus comercial"** | `src/components/admin/PainelDiretorComercialEstrategia.jsx:38, 48-49` | **Sem comprovação empírica.** Não existem modelos estatísticos ou dados reais que comprovem incremento de vendas. | **Baixo** (Trata-se de sugestão operacional interna). |
| **Selos de Segurança / LGPD** | `src/Home.jsx:598` | **Positivo.** A Home não exibe selos falsos de certificadoras externas (exibe apenas o link funcional "Excluir meus dados · LGPD"). No legado interno há referências residuais a "Selo Oficina Legal" (`Ajuda.jsx:494`). | **Baixo.** |

---

## 9. PREÇOS, CHECKOUT E FLUXO DE CANCELAMENTO

- **Discriminação de Preço Total e Taxa de Implantação:**  
  - Para assinaturas básicas de software (PRO: R$ 39,90/mês ou R$ 34,90 no anual; PLUS: R$ 99,90/mês ou R$ 89,90 no anual), o preço é claro e direciona aos links de checkout Asaas (`VITE_ASAAS_LINK_*`).
  - Para serviços que envolvem taxa de setup/implantação assistida (ex.: Presença Digital "Setup R$ 690 + Gestão R$ 490/mês" e IA Pólen/Tom "a partir de R$ 450"), **o checkout não é transparente**: os botões redirecionam para o WhatsApp da equipe comercial para negociação direta, sem exibição prévia do contrato detalhado.
- **Aviso prévio antes da renovação automática:**  
  **NÃO EXISTE.**  
  O sistema não possui rotina de envio de e-mail ou notificação alertando sobre a proximidade da renovação automática (especialmente crítica nos planos de ciclo anual, conforme diretrizes do CDC e jurisprudência do STJ).
- **Cancelamento Facilitado (Quantos cliques?):**  
  **NÃO HÁ CANCELAMENTO AUTOMÁTICO.**  
  Na tela [src/components/Meuplano.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/components/Meuplano.jsx) (linhas 130-140), o código traz o comentário explícito:
  ```javascript
  /** Plano atual / downgrade — passa pelo comercial, nunca auto-cancela. */
  ```
  O botão "Falar sobre downgrade" abre um link do WhatsApp (`https://wa.me/...`) pré-formatado exigindo contato com o comercial. **São necessários múltiplos passos e interação humana**, violando a regra de cancelamento em canal tão facilitado quanto o de contratação (Decreto nº 7.962/2013, art. 5º).

---

## 10. RODAPÉ, DADOS DA EMPRESA E CANAL DE DENÚNCIA

- **CNPJ da Empresa:** **NÃO APARECE.**  
  O objeto `EMPRESA` em [src/pages/legal/conteudoLegal.js:30-41](file:///C:/Users/User/Desktop/express-imobi-tech/src/pages/legal/conteudoLegal.js) e o rodapé [RodapeLegal.jsx](file:///C:/Users/User/Desktop/express-imobi-tech/src/components/ui/RodapeLegal.jsx) não divulgam o número do CNPJ da Express Tech.
- **Endereço Físico:** **INCOMPLETO.**  
  Informa apenas `"Araguari e Uberlândia — Triângulo Mineiro / MG"`, sem logradouro, número, bairro ou CEP (exigência expressa do Decreto do Comércio Eletrônico nº 7.962/2013, Art. 2º, I).
- **Canais de Contato:** **SIM.** E-mail institucional (`contato@expresstech.com.br`) e WhatsApp comercial devidamente visíveis.
- **Canal de Denúncia de Conteúdo / Direitos Autorais na Vitrine Pública:** **NÃO EXISTE.**  
  O portal público de imóveis não oferece formulário ou canal específico para denúncia de anúncios indevidos, imóveis com fotos violando direitos autorais de terceiros ou fraudes.

---

## 11. AUDITORIA DE LICENÇAS DE DEPENDÊNCIAS

Execução de `npx license-checker --summary` na raiz do projeto:

### Resumo das 668 Dependências Auditadas
```text
├─ MIT: 574
├─ Apache-2.0: 113
├─ ISC: 44
├─ BSD-3-Clause: 18
├─ BSD-2-Clause: 10
├─ BlueOak-1.0.0: 7
├─ MPL-2.0: 2
├─ (MIT OR CC0-1.0): 2
├─ Python-2.0: 1
├─ CC-BY-4.0: 1
├─ (MPL-2.0 OR Apache-2.0): 1
├─ UNLICENSED: 1 (o próprio pacote express-ai@0.0.0)
├─ (AFL-2.1 OR BSD-3-Clause): 1
├─ (MIT AND Zlib): 1
├─ MIT*: 1
├─ 0BSD: 1
└─ MIT AND ISC: 1
```
- **Dependências com Licenças AGPL ou GPL:** **0 (NENHUMA).**  
  Todas as bibliotecas adotam licenças permissivas comerciais, sem risco de contaminação *copyleft* sobre o código proprietário da aplicação.

---

## 12. PLANO E ROTINA DE RESPOSTA A INCIDENTES DE SEGURANÇA

- **Existe plano formal de resposta a incidentes?**  
  **NÃO.**  
- **Existe responsável nomeado, canal de alerta ou fluxo de registro?**  
  **NÃO.**  
  A plataforma cita genericamente na Política de Privacidade (`conteudoLegal.js:308`) que *"comunicamos os titulares e a ANPD conforme a LGPD"*, porém não há nenhum procedimento operacional padrão (SOP), matriz de severidade de incidentes, registro de eventos adversos ou automação técnica de notificação em caso de vazamento.

---

## TABELA DE CONFORMIDADE, RISCO E PLANO DE AÇÃO

| Item Auditado | Situação | Nível de Risco | Correção Sugerida |
| :--- | :---: | :---: | :--- |
| **1. Páginas Legais** | Parcial | **Médio** | Incluir endereço completo, CNPJ e detalhamento de prazos de retenção nos Termos e na Política de Privacidade. |
| **2. Cadastro (Consentimento)** | Não existe | **Alto** | Inserir checkbox obrigatório de aceite prévio dos Termos/Privacidade e gravar no Firestore (`termosAceitosEm`, `versaoTermos`, `usuarioEmail`). Criar checkbox opt-in separado para marketing. |
| **3. Exclusão e Exportação** | Parcial | **Alto** | Criar endpoint ou rotina administrativa para exclusão real no Firestore/Storage e desenvolver botão de exportação consolidada dos dados do titular em JSON (Portabilidade Art. 18, V). |
| **4. Dados Pessoais em IAs** | Parcial | **Alto** | Implementar camada de anonimização/mascaramento no proxy `/api/ai` para filtrar telefones, e-mails e nomes de leads antes do envio a provedores externos (DeepSeek/Groq). |
| **5. Decisão Automatizada** | Parcial | **Médio** | Inserir aviso de decisão assistida na triagem e criar log persistente dos critérios do score para atendimento a pedidos de revisão do titular (Art. 20 LGPD). |
| **6. Rastreadores e Cookies** | Existe | **Baixo** | Manter o bloqueio preventivo de scripts de terceiros e a governança via `consentimentoCookies.js`. |
| **7. Retenção e Descarte** | Não existe | **Alto** | Definir tabela formal de retenção e implementar rotina periódica (Cloud Scheduler / Function) para exclusão ou anonimização de leads inativos e arquivos órfãos no Storage. |
| **8. Promessas de Marketing** | Parcial | **Médio** | Ajustar termos como "100% garantido" e "24h autônomo" para frases que reflitam a dependência de serviços externos e a volatilidade da roleta. |
| **9. Cancelamento e Checkout** | Parcial | **Alto** | Criar botão de auto-cancelamento direto na tela `Meu Plano` (sem intermediação obrigatória do WhatsApp) e implementar e-mail de aviso prévio de renovação de planos anuais. |
| **10. CNPJ e Canal de Denúncia** | Parcial | **Médio** | Exibir o CNPJ e o endereço completo no rodapé institucional. Criar botão "Denunciar anúncio/conteúdo" na vitrine pública de imóveis. |
| **11. Licenças de Terceiros** | Existe | **Baixo** | Nenhuma ação necessária (todas as dependências são permissivas). |
| **12. Resposta a Incidentes** | Não existe | **Alto** | Redigir e aprovar o Procedimento de Resposta a Incidentes de Segurança com fluxo de contenção, responsável técnico (DPO) e modelo de notificação à ANPD em até 3 dias úteis. |
