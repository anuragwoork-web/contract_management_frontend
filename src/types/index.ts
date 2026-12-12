export type VectorStatus =
  | 'NOT_REQUIRED' | 'PENDING' | 'PROCESSING' | 'INDEXED' | 'FAILED'

export type DocumentMedium =
  | 'PORTAL' | 'EMAIL' | 'POST' | 'WHATSAPP' | 'HAND_DELIVERY' | 'COURIER' | 'OTHER'

export type ContractType = 'EPC' | 'NON_EPC'
export type ProjectStatus =
  | 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ON_HOLD' | 'TERMINATED'
export type MailDirection = 'INBOUND' | 'OUTBOUND'
export type MailStatus = 'DRAFT' | 'SENT' | 'ARCHIVED'
export type ComposeMode = 'MANUAL' | 'AI' | 'HYBRID' | 'BULLETS'
export type MailTone = 'VERY_FORMAL' | 'FORMAL' | 'STRICT' | 'ANGRY'
/** What the AI is allowed to read before drafting a letter. */
export type RetrievalScope =
  'CORRESPONDENCE' | 'DOCUMENTS' | 'BOTH' | 'KNOWLEDGE' | 'NONE'
export type SyncStatus = 'NEVER_RUN' | 'RUNNING' | 'OK' | 'FAILED' | 'DISABLED'

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface ContractorBrief { id: number; code: string; name: string }

export interface Contractor extends ContractorBrief {
  address?: string | null
  authorized_rep_name?: string | null
  authorized_rep_mobile?: string | null
  email?: string | null
  gst_no?: string | null
  pan_no?: string | null
  is_active: boolean
  project_count: number
  /** Issued by the Project Progress Monitoring application. */
  progress_client_id?: string | null
  /** Write-only: sent when set or changed, never returned. */
  progress_client_secret?: string | null
  progress_configured?: boolean
}

export interface Sector {
  id: number
  slug: string
  name: string
  display_order: number
  color: string
  is_active: boolean
  project_count: number
}

export interface Permission {
  id: number; code: string; module: string; description: string
}

export interface Role {
  id: number
  name: string
  description: string
  is_system: boolean
  is_contractor_scope: boolean
  permissions: Permission[]
}

export interface CurrentUser {
  id: number
  email: string
  username: string
  full_name: string
  mobile?: string | null
  designation?: string | null
  is_active: boolean
  is_superadmin: boolean
  contractor_id?: number | null
  contractor?: ContractorBrief | null
  role_names: string[]
  permission_codes: string[]
}

export interface UserListItem {
  id: number
  email: string
  username: string
  full_name: string
  mobile?: string | null
  designation?: string | null
  is_active: boolean
  is_superadmin: boolean
  contractor_id?: number | null
  roles: { id: number; name: string; is_contractor_scope: boolean }[]
}

export interface Milestone {
  label: string
  days: number | null
  target_date: string | null
  financial_progress: number | null
}

/** Section 1 of the contractor form — mirrors the requirement table. */
/** One stretch of the alignment. A contract can cover several. */
export interface Chainage {
  start_km?: string | number | null
  end_km?: string | number | null
  length_km?: string | number | null
}

export interface ProjectForm {
  name_detail: string
  abbreviated_title: string
  project_code?: string | null
  chainages?: Chainage[]
  /**
   * The agency is the contractor, so this is no longer asked for — the server
   * fills it from the contractor. Kept on the type because the grid, letters
   * and search all read it back.
   */
  agency_name?: string | null
  agency_address?: string | null
  agency_rep_name?: string | null
  agency_rep_mobile?: string | null
  agency_rep_email?: string | null
  zonal_railway?: string | null
  authority_name?: string | null
  authority_designation?: string | null
  authority_mobile?: string | null
  authority_email?: string | null
  sub_authority_name?: string | null
  sub_authority_designation?: string | null
  sub_authority_mobile?: string | null
  sub_authority_email?: string | null
  st_officer_designation?: string | null
  st_officer_mobile?: string | null
  st_officer_email?: string | null
  electrical_officer_designation?: string | null
  electrical_officer_mobile?: string | null
  electrical_officer_email?: string | null
  project_incharge_name?: string | null
  project_incharge_mobile?: string | null
  project_incharge_email?: string | null
  pmc_team_leader_name?: string | null
  pmc_team_leader_mobile?: string | null
  pmc_team_leader_email?: string | null
  design_consultant_name?: string | null
  design_consultant_mobile?: string | null
  design_consultant_email?: string | null
  contract_type?: ContractType | null
  contract_cost_crore?: string | number | null
  loa_date?: string | null
  agreement_date?: string | null
  cmc_start_date?: string | null
  appointed_date?: string | null
  fmi1_days?: number | null
  fmi2_days?: number | null
  fmi3_days?: number | null
  fmi4_days?: number | null
  extended_completion_date?: string | null
  /** Late-contract deadline anchors (DPROVISIONAL / DCOMPLETION). */
  provisional_completion_date?: string | null
  completion_certificate_date?: string | null
  status: ProjectStatus
  remarks?: string | null
  sector_id: number
  contractor_id?: number | null
}

export interface Project extends Omit<ProjectForm, 'contractor_id'> {
  id: number
  contractor_id: number
  /** This project's own Qdrant collection, contract_mgmt_{contractor}_{project}. */
  vector_collection?: string | null
  scheduled_completion_date?: string | null
  created_on_behalf: boolean
  created_by_id?: number | null
  contractor?: Contractor | null
  sector?: Sector | null
  milestones: Milestone[]
  document_count: number
  /** Progress monitoring is set up for this project's contractor. */
  progress_enabled?: boolean
  /** Which template kinds this project's sector has — see SectorTemplates. */
  templates?: SectorTemplates
}

/**
 * What the project's sector has been set up with. Each project tab uses it to
 * tell "nothing recorded yet" apart from "nobody has authored a template for
 * this sector", which are very different empty screens.
 */
export interface SectorTemplates {
  sector_name?: string | null
  documents: boolean
  obligations: boolean
  checklist: boolean
}

export interface ProjectListItem {
  id: number
  project_code?: string | null
  abbreviated_title: string
  agency_name: string
  contractor_id: number
  contractor_name?: string | null
  sector_id: number
  sector_slug?: string | null
  sector_name?: string | null
  contract_cost_crore?: string | null
  cmc_start_date?: string | null
  appointed_date?: string | null
  fmi4_days?: number | null
  scheduled_completion_date?: string | null
  extended_completion_date?: string | null
  status: ProjectStatus
  document_count: number
  progress_enabled?: boolean
}

export interface FolderNode {
  id: number
  name: string
  slug: string
  path: string
  folder_key?: string | null
  is_system: boolean
  parent_id?: number | null
  default_sub_type?: string | null
  document_count: number
  total_document_count: number
  children: FolderNode[]
}

export interface ProjectDocument {
  id: number
  project_id: number
  folder_id?: number | null
  folder_name?: string | null
  folder_key?: string | null
  doc_type: string
  sub_type?: string | null
  title: string
  original_filename: string
  relative_path: string
  mime_type?: string | null
  file_size: number
  medium: DocumentMedium
  medium_reference?: string | null
  received_date?: string | null
  letter_ref_no?: string | null
  save_to_vector: boolean
  vector_status: VectorStatus
  vector_error?: string | null
  chunk_count: number
  /** Uploaded with permission to have its charts and pictures read. */
  read_images?: boolean
  /** What the last read did, or why it did not. */
  visual_note?: string | null
  visual_count?: number
  version: number
  description?: string | null
  uploaded_by_id?: number | null
  created_at: string
}

/** A chart or picture read off a document page, kept as data. */
export interface DocumentVisual {
  id: number
  page_number?: number | null
  kind: string
  title?: string | null
  chart_type?: string | null
  x_axis?: string | null
  y_axis?: string | null
  columns: string[]
  rows: string[][]
  summary?: string | null
  /** True when values were read off the drawing rather than printed on it. */
  values_estimated: boolean
  text: string
}

export interface SearchHit {
  id: string
  score: number
  document_id?: number
  project_id?: number
  title?: string
  file_name?: string
  type?: string
  sub_type?: string
  folder_path?: string
  chunk_index?: number
  /** 1-based page of the source PDF, when the format has fixed pages. */
  page?: number | null
  text?: string
}

export interface MailReference {
  ref: number
  document_id?: number
  title?: string
  file_name?: string
  sub_type?: string
  score?: number
  excerpt?: string
}

export interface MailMessage {
  id: number
  thread_id: number
  project_id: number
  direction: MailDirection
  status: MailStatus
  subject: string
  body: string
  sender?: string | null
  recipient?: string | null
  cc?: string | null
  letter_ref_no?: string | null
  letter_date?: string | null
  medium: DocumentMedium
  medium_reference?: string | null
  is_ai_generated: boolean
  ai_model?: string | null
  revision: number
  refined_from_id?: number | null
  draft_message_id?: number | null
  document_id?: number | null
  in_reply_to_id?: number | null
  sent_at?: string | null
  created_at: string
  references: MailReference[]

  mail_account_id?: number | null
  from_email?: string | null
  to_email?: string | null
  received_at?: string | null
  attachment_count: number
  is_read: boolean
  delivered_via_smtp: boolean
  delivery_error?: string | null

  compose_mode: ComposeMode
  tone?: MailTone | null
  user_content?: string | null
  attachments: MailAttachment[]
}

export interface MailAttachment {
  id: number
  title: string
  file_name: string
  size: number
  mime_type?: string | null
  vector_status: VectorStatus
}

export interface MailAccount {
  id: number
  contractor_id: number
  label: string
  email_address: string
  display_name?: string | null

  imap_host?: string | null
  imap_port: number
  imap_ssl: boolean
  imap_username?: string | null
  imap_folder: string

  smtp_host?: string | null
  smtp_port: number
  smtp_tls: boolean
  smtp_username?: string | null

  default_project_id: number
  default_project_title?: string | null
  /** Set when this mailbox is dedicated to one project. */
  project_id?: number | null
  project_title?: string | null
  auto_match_project: boolean
  /** Only file mail from the project's configured client addresses. */
  restrict_to_known_senders: boolean
  index_attachments: boolean
  sync_since_days: number
  is_active: boolean
  sync_enabled: boolean

  sync_status: SyncStatus
  last_synced_at?: string | null
  last_error?: string | null
  total_imported: number
  imap_configured: boolean
  smtp_configured: boolean
}

export interface ToneOption {
  value: MailTone
  label: string
  description: string
}

export interface AIStatus {
  available: boolean
  model?: string | null
  tones: ToneOption[]
  modes: ComposeMode[]
}

export interface ConnectionCheck { ok: boolean; message: string }
export interface ConnectionTestResult {
  imap?: ConnectionCheck | null
  smtp?: ConnectionCheck | null
}
export interface SyncResult {
  ok: boolean; imported: number; skipped: number; error?: string | null
}
export interface ImportedMailSummary {
  imported: number
  skipped: number
  messages: MailMessage[]
  errors: string[]
}

export interface MailThreadListItem {
  id: number
  project_id: number
  subject: string
  reference_no?: string | null
  is_closed: boolean
  message_count: number
  last_activity?: string | null
  /** The boxes this subject's letters are filed in, tab order. */
  boxes: MailBox[]
  /** Where the most recent letter of the thread sits. */
  latest_box?: MailBox | null
}

export interface DashboardSummary {
  total_projects: number
  active_projects: number
  total_documents: number
  indexed_documents: number
  pending_documents: number
  failed_documents: number
  open_drafts: number
  /** Unread letters per box, plus a TOTAL. Absent boxes are ones this role
      cannot see — a contractor never gets DRAFT_OUTBOX. */
  unread_mail?: Partial<Record<MailBox | 'TOTAL', number>>
  total_contract_value_crore: number
  due_within_90_days: number
  by_sector: { slug: string; name: string; color: string; count: number }[]
  scope: 'all_contractors' | 'own_contractor'
  total_contractors?: number
  top_contractors?: { id: number; name: string; projects: number }[]
}

/* ---------------------------------------------------- project obligations */
export type DeadlineStatus =
  | 'RESOLVED' | 'PENDING_ANCHOR' | 'NO_DEADLINE' | 'UNPARSEABLE'
export type ObligationStatus = 'PENDING' | 'COMPLETED' | 'WAIVED'
export type ObligationSource =
  | 'PHYSICAL_MILESTONE' | 'GENERAL_DAMAGE' | 'AUTHORITY_OBLIGATION'
  | 'DRAWING_REVIEW'
export type NotificationChannel = 'EMAIL' | 'WHATSAPP'
export type NotificationStatus =
  | 'SCHEDULED' | 'SENT' | 'FAILED' | 'SKIPPED' | 'CANCELLED'

/** Fields every obligation row carries, whichever template it came from. */
export interface ObligationBase {
  id: number
  project_id: number
  template_row_no?: number | null

  deadline_date?: string | null
  deadline_status: DeadlineStatus
  deadline_anchor?: string | null
  offset_days?: number | null
  /** Human-readable derivation, e.g. "Appointed Date (2026-04-28) + 20 days". */
  deadline_basis?: string | null

  notification_prior_day?: number | null
  notify_on?: string | null

  status: ObligationStatus
  completed_on?: string | null
  remark?: string | null

  days_left?: number | null
  overdue: boolean
}

export interface PhysicalMilestoneRow extends ObligationBase {
  s_no?: string | null
  milestone_no?: string | null
  milestone: string
  stage?: string | null
  damages_text?: string | null
  damage_amount?: string | null
  damage_unit?: string | null
  max_value?: string | null
  damages_accrued?: string | null
}

export interface GeneralDamageRow extends ObligationBase {
  sn?: string | null
  activity: string
  quantum?: string | null
  clause?: string | null
}

export interface AuthorityObligationRow extends ObligationBase {
  s_no?: string | null
  activity: string
  quantum_of_damage?: string | null
  clause?: string | null
  triggered_on?: string | null
}

export interface DrawingReviewRow extends ObligationBase {
  s_no?: string | null
  item: string
  review_type?: string | null
  authority_review?: string | null
  rdso_review?: string | null
  submitted_on?: string | null
  rdso_deadline_date?: string | null
  rdso_deadline_status: DeadlineStatus
  rdso_offset_days?: number | null
  rdso_deadline_basis?: string | null
  rdso_notify_on?: string | null
  rdso_days_left?: number | null
  /** The RDSO review is completed independently of the Authority review. */
  rdso_status: ObligationStatus
  rdso_completed_on?: string | null
  rdso_remark?: string | null
  rdso_overdue: boolean
}

export interface ObligationSummary {
  total: number
  dated: number
  pending_anchor: number
  no_deadline: number
  unparseable: number
  overdue: number
  completed: number
}

export interface ProjectObligations {
  project_id: number
  summary: Record<string, ObligationSummary>
  physical_milestones: PhysicalMilestoneRow[]
  general_damages: GeneralDamageRow[]
  authority_obligations: AuthorityObligationRow[]
  drawing_reviews: DrawingReviewRow[]
}

export interface ObligationNotification {
  id: number
  project_id: number
  obligation_type: ObligationSource
  obligation_id: number
  deadline_slot: string
  /** "DESIGN_CONSULTANT", "AUTHORIZED_REP", or "SUPERADMIN:<user id>". */
  audience: string
  due_date: string
  scheduled_for: string
  channel: NotificationChannel
  recipient?: string | null
  subject?: string | null
  message: string
  status: NotificationStatus
  attempts: number
  sent_at?: string | null
  provider_ref?: string | null
  error?: string | null
}

/* --------------------------------------------------- per-project email */
export interface ClientAddress {
  id: number
  project_id: number
  /** A full address, or "@domain" to accept anyone at that domain. */
  email: string
  label?: string | null
  is_active: boolean
}

export interface MailAttachmentRef {
  id: number
  document_id: number
  filename?: string | null
  mime_type?: string | null
  file_size?: number | null
  folder_path?: string | null
  vector_status?: VectorStatus | null
}

export interface MailHistoryItem {
  id: number
  thread_id: number
  direction: MailDirection
  status: MailStatus
  subject: string
  body: string
  sender?: string | null
  recipient?: string | null
  cc?: string | null
  from_email?: string | null
  to_email?: string | null
  received_at?: string | null
  sent_at?: string | null
  letter_ref_no?: string | null
  medium: DocumentMedium
  delivered_via_smtp: boolean
  external_message_id?: string | null
  mail_account_id?: number | null
  attachment_count: number
  attachments: MailAttachmentRef[]
}

export interface ProjectMailConfig {
  project_id: number
  mail_account?: MailAccount | null
  client_addresses: ClientAddress[]
  /** The mailbox belongs to this project rather than being borrowed. */
  is_dedicated: boolean
  is_configured: boolean
  incoming_count: number
  outgoing_count: number
}

export interface MailSchedulerStatus {
  enabled: boolean
  interval_minutes: number
  running: boolean
  runs: number
  last_run_at?: string | null
  last_result?: Record<string, unknown> | null
  last_error?: string | null
}

/* ------------------------------------ status of drawing & design checklist */
/**
 * The words that may be chosen for a checkpoint cell. YES and NO are from the
 * old list: no longer offered, but a cell that already holds one keeps it.
 */
export type ChecklistOption =
  | 'RECEIVED' | 'RETURNED WITH REMARKS' | 'SIGNED' | 'APPROVED' | 'NA'
  | 'YES' | 'NO'

export interface Checkpoint {
  key: string
  label: string
  /** "date" for a target date (TDC); absent for the status columns. */
  type?: 'date' | null
}

/** One band of the sheet — "Drawing" or "Design". */
export interface CheckpointGroup {
  key: string
  label: string
  checkpoints: Checkpoint[]
}

/** One row: a bridge, a station, a level crossing. */
/** One change of a status cell: what it became, when, and who. */
export interface StatusChange {
  value: string
  /** The day it took effect — editable, never in the future. */
  date?: string | null
  by_id?: number | null
  by?: string | null
  recorded_at?: string | null
  /** Set before history was kept: no one and no date recorded. */
  legacy?: boolean
  date_set_by?: string | null
  date_set_at?: string | null
}

export interface ChecklistItem {
  id: string
  name: string
  /** checkpoint key -> permitted word, or '' for not yet set */
  values: Record<string, string>
  remark?: string | null
  /** checkpoint key -> its changes, oldest first. Written by the server. */
  history?: Record<string, StatusChange[]>
}

export interface ChecklistType {
  key: string
  label: string
  order: number
  /** Used to name the next row in the sheet's style: mB 1, mB 2, … */
  item_prefix?: string | null
  items: ChecklistItem[]
}

export interface ChecklistCounts {
  rows: number
  cells: number
  filled: number
  empty: number
}

export interface ProjectChecklist {
  project_id: number
  /** False when the project's sector has no checklist template. */
  available?: boolean
  sector_name?: string | null
  unavailable_reason?: string | null
  checklist_id?: number | null
  template_id?: number | null
  template_version: number
  /** False when the workbook was re-imported after this copy was built. */
  template_is_current: boolean
  title: string
  note?: string | null
  options: string[]
  groups: CheckpointGroup[]
  drawing_types: ChecklistType[]
  counts: ChecklistCounts
  updated_at?: string | null
}

/* ------------------------------------------------- shipped template data */
export interface TemplateStatusRow {
  key: string
  label: string
  sheet_name?: string | null
  row_count: number
  expected_row_count?: number | null
  is_active: boolean
  source_file?: string | null
  imported_at?: string | null
  /** The loaded rows match the shipped data exactly, not just in number. */
  current: boolean
  /** Loaded, the right number of rows, and the same rows. */
  complete: boolean
}

export interface ChecklistTemplateStatus {
  loaded: boolean
  version?: number | null
  label?: string | null
  drawing_types: number
  checkpoints: number
  expected_drawing_types: number
  expected_checkpoints: number
  source_file?: string | null
  imported_at?: string | null
  current: boolean
  complete: boolean
}

export interface TemplateStatus {
  templates: TemplateStatusRow[]
  template_rows: number
  expected_template_rows: number
  checklist: ChecklistTemplateStatus
  complete: boolean
}

export interface RepopulateResult extends TemplateStatus {
  message: string
  status: TemplateStatus
}

/* ------------------------------------------------ which box a letter is in */
/**
 * The three boxes, as a single choice. They are really a direction plus a
 * status, but nobody filing a letter thinks that way — they think "this is a
 * sent one". The attachments follow the same choice.
 */
export type MailBox =
  | 'INBOX' | 'CLIENT_DRAFT_OUTBOX' | 'DRAFT_OUTBOX' | 'OUTBOX'

/* ------------------------------------------- authoring a sector's templates */

/** One column of an obligation template, as the server declares it. */
export interface TemplateColumn {
  name: string
  label: string
  /** text | textarea | number | formula — what input to render. */
  type: string
  hint?: string | null
  required: boolean
}

export interface ContractTemplateSummary {
  id: number
  key: string
  kind: string
  label: string
  is_active: boolean
  row_count: number
  /** False for the imported working sheet, which drives no deadline. */
  editable: boolean
}

export interface SectorTemplateRow {
  sector_id: number
  sector_name: string
  sector_slug: string
  color: string
  folders: {
    id: number; name: string; is_active: boolean; folder_count: number
  } | null
  checklist: {
    id: number; label: string; version: number; is_active: boolean
    drawing_type_count: number; checkpoint_count: number
  } | null
  obligations: ContractTemplateSummary[]
}

export interface SectorTemplateOverview {
  sectors: SectorTemplateRow[]
  kinds: { kind: string; label: string }[]
}

export type TemplateRowValues = Record<string, string | number | null>

export interface ContractTemplateRows {
  template: {
    id: number; key: string; kind: string; label: string
    description?: string | null; is_active: boolean; sector_id: number | null
  }
  columns: TemplateColumn[]
  rows: (TemplateRowValues & { id: number; row_no: number })[]
}

export interface FolderTemplateItem {
  id: number
  folder_key: string
  name: string
  parent_key?: string | null
  doc_type?: string | null
  sub_type?: string | null
  display_order: number
  is_internal: boolean
}

export interface FolderTemplateOut {
  template: {
    id: number; sector_id: number; name: string
    description?: string | null; is_active: boolean
  }
  items: FolderTemplateItem[]
}

export interface FolderItemInput {
  folder_key?: string
  name?: string
  parent_key?: string | null
  doc_type?: string | null
  sub_type?: string | null
  display_order?: number
  is_internal?: boolean
}

export interface ChecklistTemplateEdit {
  id: number
  sector_id: number | null
  key: string
  label: string
  version: number
  is_active: boolean
  title: string
  note: string
  options: string[]
  groups: CheckpointGroup[]
  drawing_types: { key: string; label: string; order: number; item_prefix: string }[]
}

/* --------------------------------------------- the sector knowledge base */

export interface KnowledgeSector {
  sector_id: number
  sector_name: string
  sector_slug: string
  color: string
  document_count: number
  /** How many are searchable — a scanned file is stored but never a hit. */
  indexed_count: number
  total_bytes: number
  /** The single Qdrant collection this sector's documents live in. */
  collection: string
}

/** What kind of material a document is. Configurable, not an enum. */
export interface KnowledgeCategory {
  id: number
  /** The sector whose knowledge base this kind belongs to. */
  sector_id: number | null
  sector_name?: string | null
  slug: string
  name: string
  description?: string | null
  display_order: number
  is_active: boolean
  document_count: number
}

export interface KnowledgeDocument {
  id: number
  sector_id: number
  sector_name?: string | null
  category_id?: number | null
  category_name?: string | null
  title: string
  description?: string | null
  tags?: string | null
  original_filename: string
  mime_type?: string | null
  file_size: number
  vector_status: VectorStatus
  vector_error?: string | null
  chunk_count: number
  page_count?: number | null
  /** Scanned pages read by OCR. */
  ocr_pages?: number
  uploaded_by?: string | null
  created_at?: string | null
}

export interface KnowledgeHit {
  document_id: number
  title: string
  file_name: string
  sector_id: number
  sector_name?: string | null
  category_id?: number | null
  category_name?: string | null
  tags?: string | null
  page?: number | null
  chunk_index?: number | null
  score: number
  text: string
}

/* ------------------------------------------------------- project Q & A */

/** Where an answer came from. The three are answered quite differently. */
export type QaIntent = 'project_documents' | 'knowledge_base' | 'project_data'

export interface QaIntentOption {
  intent: QaIntent
  label: string
  description: string
}

export interface QaSource {
  ref?: number | null
  title?: string | null
  file_name?: string | null
  document_id?: number | null
  knowledge_document_id?: number | null
  sub_type?: string | null
  page?: number | null
  score?: number | null
  excerpt?: string | null
}

export interface QaAnswer {
  question: string
  answer: string
  intent: QaIntent
  intent_label: string
  /** How sure the routing was, and on what. */
  confidence: number
  method: string
  matched: string[]
  sources: QaSource[]
  /** Only for the progress intent: the snapshot behind the answer. */
  data?: Record<string, string | number | null> | null
  ai_used: boolean
  data_source_live: boolean
}

/* ------------------------------------------------ progress monitoring */

/**
 * The same six figures at every level of the progress report. Quantities come
 * as decimal strings so nothing is lost to floating point on the way.
 */
export interface ProgressFigures {
  scope_of_work: string
  actual_work_done: string
  progress_pct: string
  balance: string
  planned_start?: string | null
  planned_end?: string | null
  actual_start?: string | null
  actual_end?: string | null
}

export interface ProgressActivity extends ProgressFigures {
  id: number
  name: string
  code?: string | null
  activity_type: string
  unit?: string | null
  status: string
  planned_duration?: number | null
  actual_duration?: number | null
  agency?: string | null
  remarks?: string | null
}

export interface ProgressTask extends ProgressFigures {
  id: number
  name: string
  code?: string | null
  activity_count: number
  activities: ProgressActivity[]
}

export interface ProgressDataField {
  label: string
  value?: string | null
  field_type: string
}

export interface ProgressTaskHead extends ProgressFigures {
  id: number
  name: string
  code?: string | null
  /** Where the head sits — head names repeat from one sub-category to the next. */
  subdivision?: string | null
  category?: string | null
  subcategory?: string | null
  task_count: number
  data_fields: ProgressDataField[]
  tasks: ProgressTask[]
}

/** One sub-category (e.g. Major bridge No.1) with its own data fields and heads. */
export interface ProgressSubCategory extends ProgressFigures {
  id: number
  category: string
  name: string
  code?: string | null
  task_head_count: number
  data_fields: ProgressDataField[]
  task_heads: ProgressTaskHead[]
}

/** A sub-division of the project. An unnamed one stands for an older flat report. */
export interface ProgressSubdivision {
  id: number
  code: string
  name: string
  status?: string | null
  is_active: boolean
  figures: ProgressFigures
  task_count: number
  activity_count: number
  subcategories: ProgressSubCategory[]
}

export interface ProgressProjectSummary {
  id: number
  code: string
  name: string
  status?: string | null
  is_active: boolean
  contractor?: string | null
  zone?: string | null
  location?: string | null
  figures: ProgressFigures
  subdivision_count?: number
  task_count: number
  activity_count: number
}

/**
 * As the backend hands it over (see progress_monitoring.normalise_report):
 * Project > Sub-division > Sub-category > Task head > Task > Activity, plus
 * every head in one flat list.
 */
export interface ProgressReport {
  generated_at: string
  project: ProgressProjectSummary
  subdivisions: ProgressSubdivision[]
  task_heads: ProgressTaskHead[]
}

export interface ProgressClientInfo {
  client_id: string
  client_name: string
  scopes: string[]
}

/* -------------------------------------------------------------- whatsapp */
export interface WhatsAppSettings {
  hub_base_url: string
  key_set: boolean
  key_hint: string
  key_from: 'saved' | 'env' | 'none'
  enabled: boolean
  template_deadline_reminder: string
  template_client_greeting: string
  template_project_greeting: string
  language_deadline_reminder: string
  language_client_greeting: string
  language_project_greeting: string
  updated_at: string | null
}

export type WhatsAppSettingsInput = Partial<
  Omit<WhatsAppSettings, 'key_set' | 'key_hint' | 'key_from' | 'updated_at'>
> & { hub_api_key?: string }

export type ConnectionState =
  'ready' | 'not_ready' | 'bad_key' | 'unreachable' | 'no_key'

export interface ConnectionCheck { state: ConnectionState; message: string }

export interface HubTemplate {
  name: string
  language: string
  category: string | null
  status: string | null
  body_text: string
  variable_count: number
  example_values: string[]
}

/** One kind of message the app sends, and the Hub template chosen for it. */
export interface WhatsAppPurpose {
  kind: 'DEADLINE_REMINDER' | 'CLIENT_GREETING' | 'PROJECT_GREETING'
  label: string
  expected_variables: number
  name: string
  language: string
}

export interface WhatsAppTemplates {
  reachable: boolean
  error: string | null
  purposes: WhatsAppPurpose[]
  templates: HubTemplate[]
}

export interface WhatsAppSendResult {
  ok: boolean
  provider_ref: string
  error: string | null
  log_id: number | null
}

export type WhatsAppKind =
  'DEADLINE_REMINDER' | 'CLIENT_GREETING' | 'PROJECT_GREETING' | 'TEST'

export interface WhatsAppLogRow {
  id: number
  kind: WhatsAppKind | string
  recipient: string
  template_name: string
  language: string | null
  variables: Record<string, string> | null
  project_id: number | null
  project_name: string | null
  notification_id: number | null
  status: 'SENT' | 'FAILED'
  attempts: number
  provider_ref: string | null
  error: string | null
  sent_at: string | null
  created_at: string
  updated_at: string
}
