import { api } from './client'
import type { AIStatus, AuthorityObligationRow, ClientAddress, ComposeMode,
  ConnectionTestResult, Contractor, CurrentUser, DashboardSummary,
  DocumentVisual,
  DocumentMedium, DrawingReviewRow, FolderNode, ImportedMailSummary,
  MailAccount, MailBox, MailHistoryItem, MailMessage, MailSchedulerStatus,
  MailThreadListItem, MailTone, ObligationNotification, ObligationStatus,
  Page, Permission, ProgressClientInfo, ProgressReport, Project, ProjectChecklist, ProjectDocument, ProjectForm,
  ProjectListItem, ProjectMailConfig, ProjectObligations, RepopulateResult,
  RetrievalScope, Role, SearchHit, Sector, SyncResult, TemplateStatus,
  UserListItem,
  ChecklistTemplateEdit, ContractTemplateRows, FolderItemInput,
  FolderTemplateOut, SectorTemplateOverview,
  KnowledgeCategory, KnowledgeDocument, KnowledgeHit, KnowledgeSector,
  QaAnswer, QaIntent, QaIntentOption,
  ConnectionCheck, WhatsAppLogRow, WhatsAppSendResult, WhatsAppSettings,
  WhatsAppSettingsInput, WhatsAppTemplates,
} from '@/types'

/* ------------------------------------------------------------------ auth */
export const authApi = {
  async login(username: string, password: string) {
    const { data } = await api.post<{
      user: CurrentUser
      tokens: { access_token: string; refresh_token: string }
    }>('/auth/login', { username, password })
    return data
  },
  async me() {
    const { data } = await api.get<CurrentUser>('/auth/me')
    return data
  },
  async updateMe(payload: {
    email?: string; full_name?: string; mobile?: string; designation?: string
  }) {
    const { data } = await api.patch<CurrentUser>('/auth/me', payload)
    return data
  },
  async changePassword(current_password: string, new_password: string) {
    const { data } = await api.post('/auth/change-password', {
      current_password, new_password,
    })
    return data
  },
}

/* --------------------------------------------------------------- masters */
export const sectorApi = {
  async list(includeInactive = false) {
    const { data } = await api.get<Sector[]>('/sectors', {
      params: { include_inactive: includeInactive },
    })
    return data
  },
  async create(payload: Partial<Sector>) {
    const { data } = await api.post<Sector>('/sectors', payload)
    return data
  },
  async update(id: number, payload: Partial<Sector>) {
    const { data } = await api.put<Sector>(`/sectors/${id}`, payload)
    return data
  },
}

export const contractorApi = {
  async list(params: { q?: string; page?: number; page_size?: number } = {}) {
    const { data } = await api.get<Page<Contractor>>('/contractors', {
      params: { page_size: 200, ...params },
    })
    return data
  },
  async get(id: number) {
    const { data } = await api.get<Contractor>(`/contractors/${id}`)
    return data
  },
  async create(payload: Partial<Contractor>) {
    const { data } = await api.post<Contractor>('/contractors', payload)
    return data
  },
  async update(id: number, payload: Partial<Contractor>) {
    const { data } = await api.put<Contractor>(`/contractors/${id}`, payload)
    return data
  },
  /** Ask the progress monitoring application who the stored credentials are. */
  async checkProgress(id: number) {
    const { data } = await api.post<ProgressClientInfo>(
      `/contractors/${id}/progress-check`)
    return data
  },
}

/* ------------------------------------------------------------------ rbac */
export const roleApi = {
  async list() {
    const { data } = await api.get<Role[]>('/roles')
    return data
  },
  async permissions() {
    const { data } = await api.get<Permission[]>('/roles/permissions')
    return data
  },
  async create(payload: {
    name: string; description?: string
    is_contractor_scope?: boolean; permission_codes?: string[]
  }) {
    const { data } = await api.post<Role>('/roles', payload)
    return data
  },
  async update(id: number, payload: {
    description?: string; is_contractor_scope?: boolean
    permission_codes?: string[]
  }) {
    const { data } = await api.put<Role>(`/roles/${id}`, payload)
    return data
  },
  async remove(id: number) {
    await api.delete(`/roles/${id}`)
  },
}

export const userApi = {
  async list(params: {
    q?: string; contractor_id?: number; page?: number; page_size?: number
  } = {}) {
    const { data } = await api.get<Page<UserListItem>>('/users', { params })
    return data
  },
  async create(payload: Record<string, unknown>) {
    const { data } = await api.post<UserListItem>('/users', payload)
    return data
  },
  async update(id: number, payload: Record<string, unknown>) {
    const { data } = await api.put<UserListItem>(`/users/${id}`, payload)
    return data
  },
  async deactivate(id: number) {
    await api.delete(`/users/${id}`)
  },
}

/* -------------------------------------------------------------- projects */
export interface ProjectQuery {
  page?: number
  page_size?: number
  q?: string
  sector_id?: number
  sector?: string
  contractor_id?: number
  status?: string
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
}

export const projectApi = {
  async list(params: ProjectQuery = {}) {
    const { data } = await api.get<Page<ProjectListItem>>('/projects', { params })
    return data
  },
  async get(id: number) {
    const { data } = await api.get<Project>(`/projects/${id}`)
    return data
  },
  async create(payload: ProjectForm) {
    const { data } = await api.post<Project>('/projects', payload)
    return data
  },
  async update(id: number, payload: Partial<ProjectForm>) {
    const { data } = await api.put<Project>(`/projects/${id}`, payload)
    return data
  },
  async remove(id: number) {
    await api.delete(`/projects/${id}`)
  },
  /** Progress report from the Project Progress Monitoring application. */
  async progress(id: number) {
    const { data } = await api.get<ProgressReport>(`/projects/${id}/progress`)
    return data
  },
}

/* ------------------------------------------------------------- documents */
export interface UploadPayload {
  file: File
  title?: string
  folder_id?: number
  folder_key?: string
  sub_type?: string
  save_to_vector?: boolean
  /** Permission to have charts and pictures read by AI while indexing. */
  read_images?: boolean
  medium?: string
  medium_reference?: string
  received_date?: string
  letter_ref_no?: string
  description?: string
}

export const documentApi = {
  async folders(projectId: number) {
    const { data } = await api.get<FolderNode[]>(`/projects/${projectId}/folders`)
    return data
  },
  async createFolder(projectId: number, name: string, parent_id?: number) {
    const { data } = await api.post<FolderNode>(
      `/projects/${projectId}/folders`, { name, parent_id },
    )
    return data
  },
  async list(projectId: number, params: {
    folder_id?: number; folder_key?: string; doc_type?: string
    sub_type?: string; q?: string; page?: number; page_size?: number
  } = {}) {
    const { data } = await api.get<Page<ProjectDocument>>(
      `/projects/${projectId}/documents`, { params: { page_size: 200, ...params } },
    )
    return data
  },
  async upload(projectId: number, payload: UploadPayload,
               onProgress?: (pct: number) => void) {
    const form = new FormData()
    form.append('file', payload.file)
    Object.entries(payload).forEach(([key, value]) => {
      if (key === 'file' || value === undefined || value === null || value === '') return
      form.append(key, String(value))
    })
    const { data } = await api.post<ProjectDocument>(
      `/projects/${projectId}/documents`, form,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
        },
      },
    )
    return data
  },
  async update(documentId: number, payload: Record<string, unknown>) {
    const { data } = await api.put<ProjectDocument>(`/documents/${documentId}`, payload)
    return data
  },
  async reindex(documentId: number) {
    await api.post(`/documents/${documentId}/reindex`)
  },
  /** Charts and pictures read from the document, as saved data. */
  async visuals(documentId: number) {
    const { data } = await api.get<DocumentVisual[]>(`/documents/${documentId}/visuals`)
    return data
  },
  async remove(documentId: number, hard = false) {
    await api.delete(`/documents/${documentId}`, { params: { hard } })
  },
  /** Fetches through axios so the bearer token travels in the header. */
  async openBlob(documentId: number, download = false) {
    const { data, headers } = await api.get(`/documents/${documentId}/download`, {
      params: { inline: !download },
      responseType: 'blob',
    })
    const blob = new Blob([data], {
      type: (headers['content-type'] as string) || 'application/octet-stream',
    })
    return URL.createObjectURL(blob)
  },
}

/* ---------------------------------------------------------------- search */
export const searchApi = {
  async semantic(payload: {
    query: string; project_id?: number; contractor_id?: number
    doc_type?: string; sub_types?: string[]; sector?: string; limit?: number
  }) {
    const { data } = await api.post<SearchHit[]>('/search', payload)
    return data
  },
  async health() {
    const { data } = await api.get('/search/health')
    return data as { ok: boolean; points?: number; error?: string }
  },
}

/* ------------------------------------------------------------------ mail */
export const mailApi = {
  /** Read an uploaded letter for its layout. The file is never stored. */
  async formatSample(file: File) {
    const form = new FormData()
    form.append('file', file)
    // The client defaults to JSON, which would send the form as an empty
    // body — the same header the document upload sets.
    const { data } = await api.post<{
      file_name: string; characters: number; excerpt: string; text: string
    }>('/mail/format-sample', form,
       { headers: { 'Content-Type': 'multipart/form-data' } })
    return data
  },
  async threads(params: {
    project_id?: number; q?: string; box?: MailBox
    page?: number; page_size?: number
  } = {}) {
    const { data } = await api.get<Page<MailThreadListItem>>('/mail/threads', { params })
    return data
  },
  async thread(id: number) {
    const { data } = await api.get(`/mail/threads/${id}`)
    return data as { id: number; subject: string; messages: MailMessage[] }
  },
  async messages(params: {
    project_id?: number; thread_id?: number
    direction?: 'INBOUND' | 'OUTBOUND'; status?: string
    /** One of the four boxes — direction and status in a single word. */
    box?: MailBox; unread?: boolean
    q?: string; page?: number; page_size?: number
  }) {
    const { data } = await api.get<Page<MailMessage>>('/mail/messages', { params })
    return data
  },
  async create(payload: Record<string, unknown>) {
    const { data } = await api.post<MailMessage>('/mail/messages', payload)
    return data
  },
  async update(id: number, payload: Record<string, unknown>) {
    const { data } = await api.put<MailMessage>(`/mail/messages/${id}`, payload)
    return data
  },
  async send(id: number, payload: Record<string, unknown> = {}) {
    const { data } = await api.post<MailMessage>(`/mail/messages/${id}/send`, payload)
    return data
  },
  async remove(id: number) {
    await api.delete(`/mail/messages/${id}`)
  },
  async aiStatus() {
    const { data } = await api.get<AIStatus>('/mail/ai/status')
    return data
  },

  /** The four compose modes: MANUAL, AI, HYBRID and BULLETS. */
  async compose(payload: {
    project_id: number
    subject: string
    mode: ComposeMode
    tone?: MailTone
    instruction?: string
    bullets?: string[]
    user_content?: string
    body?: string
    /** What the AI reads first: the letters, the contract documents, or both. */
    scope?: RetrievalScope
    /** A letter to copy the layout of — its text, read on the server. */
    format_sample?: string
    format_sample_name?: string
    /** Replying: the AI is given the whole chain this letter belongs to. */
    reply_to_message_id?: number
    thread_id?: number
    recipient?: string
    cc?: string
    save_as_draft?: boolean
    /** Also attach the drafted letter to itself as a Word file. */
    attach_as_docx?: boolean
  }) {
    const { data } = await api.post<{
      subject: string; body: string; model: string
      references: MailMessage['references']; message: MailMessage | null
    }>('/mail/compose', payload)
    return data
  },

  /** Transmit a draft over SMTP through the contractor's mailbox. */
  async sendEmail(messageId: number, payload: {
    mail_account_id?: number
    to?: string
    cc?: string
    attachment_document_ids?: number[]
  } = {}) {
    const { data } = await api.post<MailMessage>(
      `/mail/messages/${messageId}/send-email`, payload)
    return data
  },

  /** Fallback for contractors with no mailbox: upload .eml files or files. */
  async importMail(payload: {
    files: File[]
    project_id: number
    subject?: string
    source_channel?: DocumentMedium
    sender_name?: string
    received_date?: string
    letter_ref_no?: string
    body?: string
    index_attachments?: boolean
    /** Which box to file it in. Defaults to the Inbox on the server. */
    box?: MailBox
  }) {
    const form = new FormData()
    payload.files.forEach((f) => form.append('files', f))
    Object.entries(payload).forEach(([key, value]) => {
      if (key === 'files' || value === undefined || value === null || value === '') return
      form.append(key, String(value))
    })
    const { data } = await api.post<ImportedMailSummary>('/mail/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  async aiGenerate(payload: {
    project_id: number; subject: string; instruction?: string
    reply_to_message_id?: number; tone?: string; save_as_draft?: boolean
    thread_id?: number
  }) {
    const { data } = await api.post<{
      subject: string; body: string; model: string
      references: MailMessage['references']; message: MailMessage | null
    }>('/mail/ai/generate', payload)
    return data
  },
  async aiRefine(payload: {
    message_id: number; instruction?: string
    use_references?: boolean; save?: boolean
  }) {
    const { data } = await api.post<{
      subject: string; body: string; model: string
      references: MailMessage['references']; message: MailMessage | null
    }>('/mail/ai/refine', payload)
    return data
  },
}

/* ------------------------------------------------------------- dashboard */
export const dashboardApi = {
  async summary() {
    const { data } = await api.get<DashboardSummary>('/dashboard')
    return data
  },
}


/* --------------------------------------------------------- mail accounts */
export const mailAccountApi = {
  async list(params: { contractor_id?: number } = {}) {
    const { data } = await api.get<Page<MailAccount>>('/mail-accounts', { params })
    return data
  },
  async get(id: number) {
    const { data } = await api.get<MailAccount>(`/mail-accounts/${id}`)
    return data
  },
  async create(payload: Record<string, unknown>) {
    const { data } = await api.post<MailAccount>('/mail-accounts', payload)
    return data
  },
  async update(id: number, payload: Record<string, unknown>) {
    const { data } = await api.put<MailAccount>(`/mail-accounts/${id}`, payload)
    return data
  },
  async remove(id: number) {
    await api.delete(`/mail-accounts/${id}`)
  },
  /** Verify credentials without importing or sending anything. */
  async test(id: number) {
    const { data } = await api.post<ConnectionTestResult>(
      `/mail-accounts/${id}/test`)
    return data
  },
  /** `wait` runs the fetch inline and returns the counts. */
  async sync(id: number, wait = true) {
    const { data } = await api.post<SyncResult>(
      `/mail-accounts/${id}/sync`, {}, { params: { wait } })
    return data
  },
}

/* ----------------------------------------------------------- obligations */
export type ObligationKind =
  | 'physical-milestone' | 'general-damage' | 'authority-obligation'
  | 'drawing-review'

export const obligationApi = {
  /** Every obligation of a project, with the deadline the rule engine computed. */
  async list(projectId: number, params: { as_of?: string; overdue_only?: boolean } = {}) {
    const { data } = await api.get<ProjectObligations>(
      `/projects/${projectId}/obligations`, { params },
    )
    return data
  },
  /** Recompute deadlines from the templates. */
  async rebuild(projectId: number, refreshTerms = false) {
    const { data } = await api.post<{
      obligations: Record<string, number>
    }>(`/projects/${projectId}/obligations/rebuild`,
      null, { params: { refresh_terms: refreshTerms } })
    return data
  },
  /**
   * `completed_on` is the day the work actually happened — any past date is
   * accepted, a future one is refused. `slot` picks which clock of a
   * two-review drawing row is being closed.
   */
  async updateProgress(kind: ObligationKind, id: number, payload: {
    status?: ObligationStatus
    completed_on?: string | null
    remark?: string | null
    slot?: 'AUTHORITY' | 'RDSO'
  }) {
    const { data } = await api.patch(`/obligations/${kind}/${id}/progress`, payload)
    return data
  },
  /** The `DS` anchor — setting it is what starts both review clocks. */
  async setDrawingSubmission(id: number, submitted_on: string | null) {
    const { data } = await api.patch<DrawingReviewRow>(
      `/obligations/drawing-review/${id}/submission`, { submitted_on },
    )
    return data
  },
  /** Records the event that starts an Authority obligation's clock. */
  async setAuthorityTrigger(id: number, triggered_on: string | null) {
    const { data } = await api.patch<AuthorityObligationRow>(
      `/obligations/authority-obligation/${id}/trigger`, { triggered_on },
    )
    return data
  },
  async notifications(projectId: number, upcomingOnly = false) {
    const { data } = await api.get<ObligationNotification[]>(
      `/projects/${projectId}/notifications`,
      { params: { upcoming_only: upcomingOnly } },
    )
    return data
  },
}

/* ------------------------------------------------------ per-project email */
export const projectMailApi = {
  /** The project's mailbox, its client addresses, and how much mail it holds. */
  async config(projectId: number) {
    const { data } = await api.get<ProjectMailConfig>(
      `/projects/${projectId}/mail-config`)
    return data
  },
  async addresses(projectId: number) {
    const { data } = await api.get<ClientAddress[]>(
      `/projects/${projectId}/client-addresses`)
    return data
  },
  /** `email` may be a full address or "@domain" for a whole domain. */
  async addAddress(projectId: number, payload: {
    email: string; label?: string | null
  }) {
    const { data } = await api.post<ClientAddress>(
      `/projects/${projectId}/client-addresses`, payload)
    return data
  },
  async updateAddress(projectId: number, addressId: number, payload: {
    email?: string; label?: string | null; is_active?: boolean
  }) {
    const { data } = await api.put<ClientAddress>(
      `/projects/${projectId}/client-addresses/${addressId}`, payload)
    return data
  },
  async removeAddress(projectId: number, addressId: number) {
    await api.delete(`/projects/${projectId}/client-addresses/${addressId}`)
  },
  /** Both directions, newest first, each entry with its attachments. */
  async history(projectId: number, params: {
    direction?: 'INBOUND' | 'OUTBOUND'; q?: string; limit?: number
  } = {}) {
    const { data } = await api.get<MailHistoryItem[]>(
      `/projects/${projectId}/mail-history`, { params })
    return data
  },
  /** `wait` polls inline and returns the counts rather than queueing it. */
  async sync(projectId: number, wait = true) {
    const { data } = await api.post<SyncResult>(
      `/projects/${projectId}/mail-sync`, null, { params: { wait } })
    return data
  },
  async scheduler() {
    const { data } = await api.get<MailSchedulerStatus>('/mail/scheduler')
    return data
  },
  async runScheduler() {
    const { data } = await api.post('/mail/scheduler/run')
    return data
  },
}

/* ------------------------------------ status of drawing & design checklist */
export const checklistApi = {
  async get(projectId: number) {
    const { data } = await api.get<ProjectChecklist>(
      `/projects/${projectId}/drawing-checklist`)
    return data
  },
  /** Saves the whole grid; the server validates it against the template. */
  async save(projectId: number, drawing_types: Array<{
    key: string
    items: Array<{ id?: string; name: string; values: Record<string, string>; remark?: string | null }>
  }>) {
    const { data } = await api.put<ProjectChecklist>(
      `/projects/${projectId}/drawing-checklist`, { drawing_types })
    return data
  },
  /** Blank name means "continue the sheet's numbering". */
  async addItem(projectId: number, drawing_type: string, name?: string) {
    const { data } = await api.post<ProjectChecklist>(
      `/projects/${projectId}/drawing-checklist/items`, { drawing_type, name })
    return data
  },
  async removeItem(projectId: number, itemId: string) {
    const { data } = await api.delete<ProjectChecklist>(
      `/projects/${projectId}/drawing-checklist/items/${itemId}`)
    return data
  },
  /** Correct the date one status change took effect (never a future date). */
  async setHistoryDate(projectId: number, body: {
    item_id: string; checkpoint: string; index: number; date: string
  }) {
    const { data } = await api.patch<ProjectChecklist>(
      `/projects/${projectId}/drawing-checklist/history`, body)
    return data
  },
  async reset(projectId: number) {
    const { data } = await api.post<ProjectChecklist>(
      `/projects/${projectId}/drawing-checklist/reset`)
    return data
  },
  /** Downloads through axios so the bearer token travels in the header. */
  async exportBlob(projectId: number) {
    const { data, headers } = await api.get(
      `/projects/${projectId}/drawing-checklist/export`, { responseType: 'blob' })
    const disposition = String(headers['content-disposition'] || '')
    const match = disposition.match(/filename\*=UTF-8''([^;]+)/)
    return {
      url: URL.createObjectURL(new Blob([data], {
        type: (headers['content-type'] as string)
          || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })),
      filename: match ? decodeURIComponent(match[1]) : 'status-of-drawing-design.xlsx',
    }
  },
}

/* ------------------------------------------------- shipped template data */
export const templateApi = {
  async status() {
    const { data } = await api.get<TemplateStatus>('/templates')
    return data
  },
  async repopulate() {
    const { data } = await api.post<RepopulateResult>('/templates/repopulate')
    return data
  },
}

/**
 * Authoring a sector's templates.
 *
 * The obligation editor is generated from `columns`, which the server sends
 * with the rows — a template kind gains a column in one place, not two.
 */
export const templateAdminApi = {
  async overview() {
    const { data } = await api.get<SectorTemplateOverview>('/templates/sectors')
    return data
  },

  /* --------------------------------------------------------- obligations */
  async createContract(body: {
    sector_id: number; kind: string; label?: string; copy_from_id?: number | null
  }) {
    const { data } = await api.post<ContractTemplateRows>('/templates/contract', body)
    return data
  },
  async contractRows(templateId: number) {
    const { data } = await api.get<ContractTemplateRows>(
      `/templates/contract/${templateId}`)
    return data
  },
  async updateContract(templateId: number, body: {
    label?: string; description?: string | null; is_active?: boolean
  }) {
    const { data } = await api.put<ContractTemplateRows>(
      `/templates/contract/${templateId}`, body)
    return data
  },
  async deleteContract(templateId: number) {
    const { data } = await api.delete<{ detail: string }>(
      `/templates/contract/${templateId}`)
    return data
  },
  async createRow(templateId: number, values: Record<string, unknown>) {
    const { data } = await api.post(`/templates/contract/${templateId}/rows`,
                                    { values })
    return data
  },
  async updateRow(templateId: number, rowId: number,
                  values: Record<string, unknown>) {
    const { data } = await api.put(
      `/templates/contract/${templateId}/rows/${rowId}`, { values })
    return data
  },
  async deleteRow(templateId: number, rowId: number) {
    await api.delete(`/templates/contract/${templateId}/rows/${rowId}`)
  },

  /* ------------------------------------------------------------ folders */
  async createFolders(body: {
    sector_id: number; name?: string; copy_from_sector_id?: number | null
  }) {
    const { data } = await api.post<FolderTemplateOut>('/templates/folders', body)
    return data
  },
  async folders(templateId: number) {
    const { data } = await api.get<FolderTemplateOut>(
      `/templates/folders/${templateId}`)
    return data
  },
  async deleteFolders(templateId: number) {
    const { data } = await api.delete<{ detail: string }>(
      `/templates/folders/${templateId}`)
    return data
  },
  async createFolderItem(templateId: number, body: FolderItemInput) {
    const { data } = await api.post<FolderTemplateOut>(
      `/templates/folders/${templateId}/items`, body)
    return data
  },
  async updateFolderItem(templateId: number, itemId: number,
                         body: FolderItemInput) {
    const { data } = await api.put<FolderTemplateOut>(
      `/templates/folders/${templateId}/items/${itemId}`, body)
    return data
  },
  async deleteFolderItem(templateId: number, itemId: number) {
    const { data } = await api.delete<FolderTemplateOut>(
      `/templates/folders/${templateId}/items/${itemId}`)
    return data
  },

  /* ---------------------------------------------------------- checklist */
  async createChecklist(body: {
    sector_id: number; label?: string; copy_from_sector_id?: number | null
  }) {
    const { data } = await api.post<ChecklistTemplateEdit>('/templates/checklist',
                                                           body)
    return data
  },
  async checklist(templateId: number) {
    const { data } = await api.get<ChecklistTemplateEdit>(
      `/templates/checklist/${templateId}`)
    return data
  },
  async saveChecklist(templateId: number, body: Partial<ChecklistTemplateEdit>) {
    const { data } = await api.put<ChecklistTemplateEdit>(
      `/templates/checklist/${templateId}`, body)
    return data
  },
  async deleteChecklist(templateId: number) {
    const { data } = await api.delete<{ detail: string }>(
      `/templates/checklist/${templateId}`)
    return data
  },
}

/** Download any letter as a Word document, through axios so the token travels. */
export async function downloadLetterDocx(messageId: number) {
  const { data, headers } = await api.get(
    `/mail/messages/${messageId}/export.docx`, { responseType: 'blob' })
  const disposition = String(headers['content-disposition'] || '')
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/)
  return {
    url: URL.createObjectURL(new Blob([data], {
      type: (headers['content-type'] as string)
        || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })),
    filename: match ? decodeURIComponent(match[1]) : 'letter.docx',
  }
}

/** Unread letters per box. Drives the badges and the dashboard tiles. */
export const mailUnread = {
  async counts(projectId?: number) {
    const { data } = await api.get<{
      boxes: Partial<Record<MailBox, number>>; total: number
    }>('/mail/unread', { params: projectId ? { project_id: projectId } : {} })
    return data
  },
  async markRead(messageId: number, read = true) {
    const { data } = await api.post<MailMessage>(
      `/mail/messages/${messageId}/read`, null, { params: { read } })
    return data
  },
  async markAllRead(projectId: number, box?: MailBox) {
    const { data } = await api.post<{ detail: string }>(
      '/mail/messages/read-all', null,
      { params: { project_id: projectId, ...(box ? { box } : {}) } })
    return data
  },
}


/* -------------------------------------------- the sector knowledge base */

/**
 * Reference material held per sector rather than per contract. Uploading is
 * the super administrator's; reading and searching is open to anyone who may
 * search a contract, because it is the same library for every contractor.
 */
export const knowledgeApi = {
  async sectors() {
    const { data } = await api.get<KnowledgeSector[]>('/knowledge/sectors')
    return data
  },
  async list(params: {
    sector_id?: number; category_id?: number; q?: string
  } = {}) {
    const { data } = await api.get<KnowledgeDocument[]>('/knowledge', { params })
    return data
  },

  /* The kinds of material the library is filed under, and their upkeep. */
  async categories(params: {
    sector_id?: number; include_inactive?: boolean
  } = {}) {
    const { data } = await api.get<KnowledgeCategory[]>(
      '/knowledge/categories', { params })
    return data
  },
  async createCategory(body: {
    sector_id: number; name: string; description?: string; display_order?: number
  }) {
    const { data } = await api.post<KnowledgeCategory>(
      '/knowledge/categories', body)
    return data
  },
  async updateCategory(id: number, body: {
    name?: string; description?: string | null
    display_order?: number; is_active?: boolean
  }) {
    const { data } = await api.put<KnowledgeCategory>(
      `/knowledge/categories/${id}`, body)
    return data
  },
  async deleteCategory(id: number) {
    const { data } = await api.delete<{ detail: string }>(
      `/knowledge/categories/${id}`)
    return data
  },
  async upload(body: {
    file: File
    sector_id: number
    category_id: number
    title?: string
    description?: string
    tags?: string
  }) {
    const form = new FormData()
    form.append('file', body.file)
    form.append('sector_id', String(body.sector_id))
    form.append('category_id', String(body.category_id))
    if (body.title) form.append('title', body.title)
    if (body.description) form.append('description', body.description)
    if (body.tags) form.append('tags', body.tags)
    const { data } = await api.post<KnowledgeDocument>('/knowledge', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  /** Content search — what is *inside* the documents, sector by sector. */
  async search(body: {
    query: string
    sector_id?: number | null
    category_id?: number | null
    limit?: number
  }) {
    const { data } = await api.post<KnowledgeHit[]>('/knowledge/search', body)
    return data
  },
  async reindex(id: number) {
    const { data } = await api.post<KnowledgeDocument>(`/knowledge/${id}/reindex`)
    return data
  },
  async remove(id: number) {
    const { data } = await api.delete<{ detail: string }>(`/knowledge/${id}`)
    return data
  },
}

/**
 * Fetch the file through axios rather than linking straight at the API.
 *
 * A plain <a href> cannot carry the bearer token, and the server reads it
 * from the header only — so the file comes back as a blob and is handed to
 * the browser from memory. The same approach the letter export uses.
 */
export async function openKnowledgeDocument(documentId: number,
                                            download = false) {
  const { data, headers } = await api.get(
    `/knowledge/${documentId}/download`,
    { params: { inline: !download }, responseType: 'blob' })
  const blob = new Blob([data], {
    type: (headers['content-type'] as string) || 'application/octet-stream',
  })
  const disposition = String(headers['content-disposition'] || '')
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/)
  return {
    url: URL.createObjectURL(blob),
    filename: match ? decodeURIComponent(match[1]) : `document-${documentId}`,
  }
}


/* ------------------------------------------------------- project Q & A */

/**
 * Ask a question about a project. Without an intent the question is routed
 * by its own words; with one, the user has overruled that.
 */
export const qaApi = {
  async intents() {
    const { data } = await api.get<{
      intents: QaIntentOption[]
      ai_available: boolean
      project_data_live: boolean
    }>('/qa/intents')
    return data
  },
  async ask(projectId: number, body: {
    question: string
    intent?: QaIntent | null
    limit?: number
  }) {
    const { data } = await api.post<QaAnswer>(`/projects/${projectId}/qa`, body)
    return data
  },
}

/* -------------------------------------------------------------- whatsapp */
export const whatsappApi = {
  async settings() {
    const { data } = await api.get<WhatsAppSettings>('/whatsapp/settings')
    return data
  },
  async saveSettings(payload: WhatsAppSettingsInput) {
    const { data } = await api.put<WhatsAppSettings>('/whatsapp/settings', payload)
    return data
  },
  async check() {
    const { data } = await api.post<ConnectionCheck>('/whatsapp/check')
    return data
  },
  async templates() {
    const { data } = await api.get<WhatsAppTemplates>('/whatsapp/templates')
    return data
  },
  async testSend(payload: {
    template_name: string; phone_number: string; language?: string
    variables: Record<string, string>
  }) {
    const { data } = await api.post<WhatsAppSendResult>('/whatsapp/test-send', payload)
    return data
  },
  async log(params: { status?: 'SENT' | 'FAILED'; page?: number; page_size?: number }) {
    const { data } = await api.get<Page<WhatsAppLogRow>>('/whatsapp/log', { params })
    return data
  },
  async retry(id: number) {
    const { data } = await api.post<WhatsAppSendResult>(`/whatsapp/log/${id}/retry`)
    return data
  },
}
