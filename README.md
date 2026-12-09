<div align="center">

<img src="src-tauri/icons/128x128@2x.png" alt="Titus Notes" width="120" height="120" />

# Titus Notes

**Notas de reunião com gravação, transcrição local e IA — para macOS (Apple Silicon).**

Aplicativo desktop mono-usuário para organizar reuniões, projetos, pessoas e tarefas.
Seus dados ficam no seu Mac; os recursos de rede são opcionais e explícitos.

</div>

---

## 🎯 Visão geral

Titus Notes é um app desktop (Tauri 2 + React) para quem vive de reuniões. Você grava o
áudio do encontro (microfone **e** áudio do sistema), transcreve localmente, gera resumos
com IA e mantém tudo conectado a projetos, pessoas e tarefas. Com os modelos locais,
você pode trabalhar sem login e sem servidor.

## Recursos nativos da Apple

No macOS 26 ou posterior, você pode usar os dois recursos de forma independente.

1. Em **Configurações → Transcrição local**, escolha **Apple Speech**, selecione o idioma
   falado e baixe o idioma se necessário. Selecione **Ao vivo** para acompanhar a reunião
   ou **Pós-processada** para transcrever um arquivo na aba Transcrição.
   Durante a gravação, a fala em andamento pode mudar. Só os trechos confirmados são
   salvos, em ordem de tempo. Com áudio do sistema, os canais recebem os rótulos
   **Você** e **Outros**. A identificação individual de vozes ainda requer Parakeet e Nemotron.
2. Em **Configurações → Configuração de AIs**, escolha
   **Apple Intelligence** e clique em **Salvar**. Ative o Apple Intelligence nos Ajustes
   do Sistema em um Mac compatível. O Titus usa o modelo local para sumários, chat, itens de ação e perfis. Os templates da nota continuam disponíveis.
   Para fontes longas, resume trechos e consolida o resultado. Confira nomes e prazos.
   No chat e nas outras gerações, conteúdos acima do limite de contexto retornam uma mensagem
   para reduzir o conteúdo ou escolher outro provedor.

O macOS gerencia os downloads dos modelos. O processamento Apple dessas duas etapas
fica no Mac. Se um recurso estiver indisponível, o Titus informa o erro e você pode
selecionar outro provedor. Se a opção antiga de sumários Apple estava ativa, ela passa
a selecionar Apple Intelligence como provedor geral. Você pode alterar essa escolha nas configurações.

## ✨ Funcionalidades

### 📝 Notas de reunião
- Editor de texto rico (Lexical): negrito, itálico, listas, títulos, código, citações
- Menções a pessoas com `@` e comandos rápidos com `/`
- Associação a projetos e marcação de participantes
- Painel lateral com índice de títulos e referências
- Salvamento imediato ao mudar data, projeto ou pessoas

### 🎙️ Gravação e transcrição
- Captura simultânea de **microfone + áudio do sistema** (mixados num MP3 mono
  16 kHz / 32 kbps para ouvir, e em **canais separados** durante a gravação)
- **Mute do microfone durante a gravação** sem interromper o áudio do sistema,
  preservando a duração e os timestamps da reunião
- **Transcrição 100% local** com Parakeet v3 (`parakeet-tdt-0.6b-v3`, ONNX) — o modelo é
  baixado uma única vez sob demanda
- **Modo de transcrição configurável** (Configurações → Transcrição local):
  **lote** (padrão; pós-gravação, com canais separados e mais preciso) ou **ao vivo**
  (preenche o transcript em tempo real durante a reunião, em janelas)
- **Transcrição por canais com rótulo de locutor**: o seu microfone e o áudio do sistema
  são transcritos **separadamente** (cada um no nível nativo, sem o desbalanceamento da
  mistura) e mesclados por tempo, marcando **(Você)** e **(Outros)**. Isso garante que a
  voz remota apareça no texto e dá atribuição de quem falou de graça
- Limpeza automática de áudios antigos (por idade, agendável)
- **Diarização local com Nemotron 3 (Core ML)**: na aba Transcrição de uma nota
  com áudio finalizado, separa até oito vozes e permite ouvir um trecho, dar nomes
  ou vincular pessoas cadastradas. “Sou eu” identifica suas falas para os itens de ação.
  Requer download único de ~102 MB e o modelo Parakeet para o texto.

### 🤖 Inteligência artificial
- Resumos de notas e projetos com **templates** personalizáveis
- **Itens de ação**: extrai os próximos passos da reunião (anotações + transcrição +
  sumários) e cria **tarefas** já vinculadas ao projeto, responsável e vencimento
- **Separa os SEUS itens de ação**: usa a transcrição rotulada por canal (o que **você**
  falou vs. **outros**) e seus nome/apelidos do perfil para marcar o que ficou com você —
  "deixa comigo" dito por você vira tarefa sua com certeza. Filtro **"Somente meus"** no painel
- Chat contextual sobre uma nota ou um projeto
- Perfis de pessoas gerados por IA
- Provedor configurável entre Ollama, OpenAI, Codex e Apple Intelligence.

### 👥 Pessoas e organograma
- Cadastro de perfis com avatar, cargo, departamento, empresa e contato
- **Organograma** hierárquico com busca que destaca/rola e zoom para árvores largas
- Notas e projetos relacionados a cada pessoa

### 📁 Projetos e tarefas
- Projetos com descrição em Markdown, status, pessoas e notas vinculadas
- Resumo do projeto por IA e chat dedicado
- Tarefas com responsável, projeto, vencimento e filtros

### 🗂️ Produtividade
- **Painel** com visão geral, notas recentes e tarefas pendentes
- **Calendário** integrado a notas e tarefas
- **Busca global** (`⌘K`) em notas (incluindo **corpo de transcrições e resumos**),
  pessoas, projetos e tarefas — com trecho de contexto e termo destacado
- **Tags** em notas, projetos e tarefas — eixo de organização transversal, com
  autocomplete, chips coloridos, busca por tag e filtro por tag na lista de notas

### 🔄 Dados, backup e atualizações
- Banco de dados local em JSON (pasta configurável)
- Exportação de todos os dados em `.zip`
- **Backup remoto opcional em S3** (credenciais suas, agendamento e retenção)
- **Importação do Hyprnote** (automática ou manual)
- **Auto-atualização assinada** (minisign) via releases do GitHub

## 🔒 Privacidade

Por padrão tudo é local. Os únicos acessos de rede são **opcionais e explícitos**:

| Recurso | Quando acessa a rede |
|---|---|
| Transcrição | Download do Parakeet (HuggingFace) ou dos idiomas do Apple Speech pelo macOS |
| Diarização | Download único do modelo Nemotron 3 Core ML (HuggingFace) |
| IA / resumos | Apple Intelligence local após instalação pelo macOS, servidor Ollama configurado ou serviços externos se você escolher OpenAI ou Codex |
| Backup S3 | Apenas se você configurar credenciais |
| Atualizações | Verificação no GitHub Releases |

Nenhum dado de reunião é enviado a terceiros sem ação sua.

## 🛠️ Tecnologias

**Frontend:** Tauri 2 · React 19 · TypeScript · Lexical · Vite · Lucide
**Backend (Rust):** `cpal` e `screencapturekit` (áudio) · `mp3lame-encoder` · `transcribe-rs` (ONNX) · `symphonia` · `rust-s3` · `reqwest` · `tokio`

## 🚀 Como executar

### Pré-requisitos
- **macOS Apple Silicon** (arm64)
- **Node.js 24 LTS** e **Rust** (toolchain estável)
- Para compilar a captura de áudio do sistema é necessário um macOS recente com o
  **SDK do macOS 26** (Xcode 26) — dependência do `screencapturekit`/`apple-metal`
- Opcional: [Ollama](https://ollama.com) rodando localmente para os recursos de IA

### Desenvolvimento

```bash
npm install
npm run tauri dev
```

### Build de produção

```bash
# Script recomendado: carrega a chave de assinatura do updater e builda
./build.sh                 # build nativo (Apple Silicon), assinado
./build.sh -t universal    # binário universal (arm64 + x86_64)
./build.sh -d              # build debug rápido (sem assinatura)

# Equivalente direto pelo Tauri:
npm run tauri build
```

> A assinatura do updater usa `~/.tauri/titus-notes.key` (chave minisign). O `build.sh`
> carrega a chave automaticamente; para CI, defina os secrets
> `TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

### Releases (CI)

Um push de tag `v*` dispara o workflow [`release.yml`](.github/workflows/release.yml), que
builda no runner **macOS 26**, assina e publica o `.dmg` + artefatos do updater
(`latest.json`) automaticamente.

```bash
git tag v0.11.2 && git push origin v0.11.2
```

### Preservar permissões de gravação entre atualizações

O macOS vincula as autorizações à identidade de assinatura do executável. A
assinatura **minisign do updater** verifica o download, mas não fornece essa
identidade. Builds com assinatura **ad hoc** mudam de identidade a cada versão.

Para uso pessoal, sem conta Apple Developer, é possível reutilizar um certificado
autoassinado. Isso não fornece notarização nem remove os avisos do Gatekeeper.
A Apple descreve essa identidade no [guia de assinatura de código](https://developer.apple.com/library/archive/documentation/Security/Conceptual/CodeSigningGuide/Procedures/Procedures.html).

1. Execute **uma única vez** `bash scripts/create-macos-signing.sh`.
2. Guarde um backup seguro de `.local-signing/`, que é ignorado pelo Git.
3. Nos secrets do repositório no GitHub, cadastre:
   - `MACOS_SIGNING_CERTIFICATE`: conteúdo de `.local-signing/certificate.base64`.
   - `MACOS_SIGNING_PASSWORD`: conteúdo de `.local-signing/password.txt`.
4. O workflow importa o mesmo certificado em cada release, assina o app e remove
   os arquivos privados temporários do runner ao terminar. Não gere outro certificado a cada
   build. Sem os secrets, o workflow mantém o build atual e emite um aviso.

No runner descartável do GitHub, a confiança para assinatura usa o domínio
administrativo com `sudo -n`, sem confirmação gráfica. O workflow verifica uma
assinatura antes de compilar o app e limita a importação a 3 minutos. A limpeza
apaga diretamente os arquivos temporários, sem chamar os comandos `security`
que podem aguardar autenticação gráfica. O estado de confiança do certificado
público desaparece quando a VM do runner é descartada pelo GitHub.

Para builds locais, importe o mesmo `.local-signing/certificate.p12` no Acesso às
Chaves usando a senha gerada. Habilite confiança apenas para assinatura de código
nesse certificado e execute:

```bash
APPLE_SIGNING_IDENTITY="Titus Notes Personal Signing" ./build.sh
```

Na migração do app antigo para o certificado persistente, pode ser necessário
remover a autorização antiga e autorizar novamente uma vez. Valide a captura do
microfone e do áudio do sistema antes e depois de uma atualização entre duas
versões assinadas pelo mesmo certificado. Builds ad hoc/de desenvolvimento com o
mesmo identificador podem voltar a invalidar o vínculo; use o app instalado para
essa verificação. O sistema ainda pode solicitar consentimento por outras razões.

## 📁 Estrutura do projeto

```
titus-notes-ov/
├── src/                      # Frontend React
│   ├── views/                # Telas: Dashboard, Notes, People, Projects,
│   │                         #        Tasks, Calendar, Organograma, Settings
│   ├── components/           # Editor, Sidebar, busca, chats de IA, lexical/
│   ├── context/              # Estado global (AppContext)
│   └── types.ts
├── src-tauri/                # Backend Rust (Tauri 2)
│   ├── src/                  # lib.rs, recorder.rs, transcriber.rs, mic_monitor.rs
│   ├── capabilities/         # Permissões do Tauri
│   └── icons/                # Ícones do app
└── .github/workflows/        # release.yml
```

## 📦 Instalação (usuários)

Baixe o `.dmg` mais recente em **[Releases](../../releases/latest)**, abra e arraste para
Aplicativos. O app é assinado para o updater, porém **não é notarizado pela Apple** — na
primeira abertura use clique-direito → **Abrir** para liberar no Gatekeeper. Atualizações
seguintes chegam automaticamente pelo updater.

## 🗺️ Roadmap

- [ ] Exportação de notas (PDF / Markdown)
- [ ] Tema escuro
- [x] Tags e categorias
- [ ] Notarização Apple (remover o aviso do Gatekeeper)

## 📝 Licença

Projeto pessoal. Sugestões e issues são bem-vindas.

---

<div align="center">

**Feito com ❤️ usando Tauri + React + TypeScript**

</div>
