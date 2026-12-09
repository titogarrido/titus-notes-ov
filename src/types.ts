export interface Person {
  id: string;
  name: string;
  role: string;
  email: string;
  department: string;
  managerId: string | null;
  avatarUrl?: string;
  linkedinUrl?: string;
  companyId?: string | null;
  isContact?: boolean;
  /** Observações livres sobre a pessoa (anotações manuais). */
  observations?: string;
  aiProfile?: AIPersonProfile;
  voiceProfile?: VoiceProfile | null;
}

export interface AIPersonProfile {
  content: string;
  generatedAt: string;
  model: string;
  /** Provedor usado na geração (ausente em perfis antigos = Ollama). */
  provider?: AiProvider;
  sourceNoteCount: number;
  sourceSummaryCount: number;
}

export type CompanyType =
  | "cliente"
  | "parceiro"
  | "prospect"
  | "fornecedor"
  | "outro";

export type CompanyScope = "global" | "regional" | "local" | "";

export interface Company {
  id: string;
  name: string;
  type: CompanyType;
  sector?: string;
  sizeLabel?: string;
  scope?: CompanyScope;
  subtitle?: string;
}

export type ProjectStatus =
  | "em-andamento"
  | "quase-la"
  | "pausado"
  | "concluido"
  | "ideacao";

export interface Project {
  id: string;
  name: string;
  description: string;
  peopleIds: string[];
  status?: ProjectStatus | string;
  updatedAt?: string;
  aiSummary?: AIProjectSummary;
  /** Tags livres para organização transversal. */
  tags?: string[];
}

export interface AIProjectSummary {
  content: string;
  generatedAt: string;
  model: string;
  /** Provedor usado na geração (ausente em sumários antigos = Ollama). */
  provider?: AiProvider;
  sourceNoteCount: number;
  sourceSummaryCount: number;
  sourceTaskCount: number;
  sourcePeopleCount: number;
}

export interface Summary {
  id: string;
  templateId: string | null;
  templateName: string;
  content: string;
  generatedAt: string;
  model: string;
  /** Provedor usado na geração (ausente em sumários antigos = Ollama). */
  provider?: AiProvider;
  /** Definido quando o usuário editou manualmente o conteúdo gerado pela IA */
  editedAt?: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  /** Data da reunião (yyyy-mm-dd) — usada para agrupar/calendário. */
  date: string;
  /** Timestamp ISO da última edição — usado para "notas recentes". */
  updatedAt?: string;
  projectId: string | null;
  peopleIds: string[];
  summaries?: Summary[];
  actionItemDrafts?: ActionItemDraft[] | null;
  transcript?: string;
  /** Identidades locais a esta gravação e texto alinhado por palavra. */
  diarization?: Diarization | null;
  /** Transcrição apenas do seu microfone (o que VOCÊ falou) — base para "meus" itens de ação */
  selfTranscript?: string;
  /** Nome do arquivo de áudio em files/audio/ — vazio/ausente quando não há gravação */
  audioFile?: string;
  /** Nome do arquivo de áudio só do microfone (sidecar `*.mic.mp3`), quando houve áudio do sistema */
  micFile?: string;
  /** Tags livres para organização transversal. */
  tags?: string[];
}

export interface ActionItemDraft {
  id: string;
  include: boolean;
  title: string;
  personId: string | null;
  peopleIds: string[];
  dueDate: string;
  mine: boolean;
}

export interface VoiceSignature {
  model: string;
  embedding: number[];
  duration: number;
}
export interface VoiceProfile {
  model: string;
  samples: (VoiceSignature & { sourceNoteId: string; filename: string; createdAt: string })[];
  isSelf: boolean;
  updatedAt: string;
}
export interface VoiceMatch {
  personId: string;
  similarity: number;
  status: "automatic" | "suggested" | "confirmed";
}

export interface DiarizationSpeaker {
  id: number;
  name: string;
  personId?: string | null;
  isSelf: boolean;
  voiceSignature?: VoiceSignature | null;
  voiceMatch?: VoiceMatch | null;
}

export interface DiarizationTurn {
  start: number;
  end: number;
  speakerId: number;
}

export interface DiarizationSegment {
  start: number;
  end: number;
  speakerIds: number[];
  text: string;
}

export interface Diarization {
  filename: string;
  model: string;
  speakers: DiarizationSpeaker[];
  turns: DiarizationTurn[];
  segments: DiarizationSegment[];
  identityWarning?: string | null;
}

export type AiProvider = "ollama" | "openai" | "codex" | "apple";

export interface AiSettings {
  /** Provedor de IA ativo. Ausente = "ollama" (compatibilidade com bancos antigos). */
  provider?: AiProvider;
  /** Legado. true seleciona Apple até salvar a escolha no seletor de provedores. */
  appleSummaries?: boolean;
  /** Idioma das gerações (sumários, itens de ação, chat). */
  language: string;

  // --- Ollama (local) ---
  url: string;
  model: string;

  // --- OpenAI API (cobrança própria; chave de platform.openai.com) ---
  openaiApiKey?: string;
  openaiModel?: string;
  /** Base da API OpenAI (default https://api.openai.com/v1). Aceita proxies/compatíveis. */
  openaiBaseUrl?: string;

  // --- Codex (usa a conta do ChatGPT conectada no app) ---
  codexModel?: string;
  codexReasoningEffort?: string;

  /** Prompts customizados pelo usuário (sobrescrevem os padrões). Ausente/vazio = usa o padrão. */
  prompts?: PromptOverrides;
}

/** Sobrescritas opcionais dos prompts padrão. Vazio = usa o padrão embutido. */
export interface PromptOverrides {
  summary?: string;
  actionItems?: string;
  profile?: string;
}

/** @deprecated Use {@link AiSettings}. Mantido para compatibilidade dos imports existentes. */
export type OllamaSettings = AiSettings;

export interface SummaryTemplate {
  id: string;
  name: string;
  description: string;
  sections: string[];
}

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  dueDate: string;
  projectId: string | null;
  personId: string | null;
  sourceNoteId?: string | null;
  /** Pessoas relacionadas à tarefa, adicionadas via @menção no título. */
  peopleIds?: string[];
  /** Tags livres para organização transversal. */
  tags?: string[];
}

export interface UserProfile {
  name: string;
  avatarUrl?: string;
  /** Apelidos/variações de como te chamam nas reuniões (ex.: "Tito", "Garrido") */
  aliases?: string[];
  /** Descrição livre das suas áreas/atividades — desempate para atribuir itens implícitos */
  responsibilities?: string;
}

export interface DataRootInfo {
  current: string;
  default: string;
  isCustom: boolean;
}

export type TranscriptionMode = "batch" | "realtime";

export type S3Schedule = "off" | "daily" | "weekly";
export type HyprnoteSchedule = "off" | "30m" | "1h" | "2h" | "4h";
export type AudioCleanupAge = "1m" | "2m" | "3m";
export type AudioCleanupSchedule = "off" | "daily" | "weekly";

export interface AudioCleanupResult {
  deleted: string[];
  bytesFreed: number;
  errors: string[];
}

export interface S3Credentials {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  prefix: string;
  pathStyle: boolean;
}

export interface S3BackupItem {
  key: string;
  size: number;
  lastModified: string;
}

export interface Database {
  people: Person[];
  projects: Project[];
  notes: Note[];
  tasks: Task[];
  companies?: Company[];
  /** Empresa pré-selecionada ao cadastrar novas pessoas. Opcional. */
  defaultCompanyId?: string | null;
  settings?: OllamaSettings;
  templates?: SummaryTemplate[];
  hyprnotePath?: string;
  profile?: UserProfile;
  /** "batch" (padrão): transcreve após a gravação. "realtime": ao vivo durante a reunião. */
  transcriptionMode?: TranscriptionMode;
  /** Ausente = Parakeet. Quando definido, usa Apple Speech neste idioma. */
  appleSpeechLocale?: string;
  s3Schedule?: S3Schedule;
  s3LastBackupAt?: string;
  s3Retention?: number;
  /** Horário do dia (HH:MM, 24h) em que o backup automático deve rodar. Padrão "03:00". */
  s3BackupTime?: string;
  hyprnoteSchedule?: HyprnoteSchedule;
  hyprnoteLastImportAt?: string;
  audioCleanupAge?: AudioCleanupAge;
  audioCleanupSchedule?: AudioCleanupSchedule;
  audioCleanupLastAt?: string;
}

export interface TranscriptionModelStatus {
  ready: boolean;
  downloading: boolean;
  modelDir: string;
  bytesOnDisk: number;
  missingFiles: string[];
}

export interface ActiveTranscription {
  noteId: string;
  filename: string;
  phase: "decoding" | "diarizing" | "transcribing" | "identifying";
  processedSecs: number;
  totalSecs: number;
}

export interface ImportedHyprnoteSession {
  folderName: string;
  metaJson: string | null;
  memoMd: string | null;
  transcriptJson: string | null;
  /** [filename, content] dos sumários (.md que não começam com _) */
  summaryFiles: [string, string][];
  /** Caminho absoluto do audio.mp3/wav/... da sessão (vazio se não houver) */
  audioPath: string | null;
  /** Extensão do arquivo de áudio (sem ponto) */
  audioExt: string | null;
}
