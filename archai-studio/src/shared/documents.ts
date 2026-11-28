export interface DocumentInfo {
  id: number
  projectId: number
  name: string
  pages: number
  status: 'indexing' | 'ready' | 'failed'
  error: string | null
  createdAt: string
}

export interface DocProgress {
  docId: number
  done: number
  total: number
  stage: 'reading' | 'embedding' | 'ready' | 'failed'
  message?: string
}

/** A numbered source given to the model and shown under the answer. */
export interface Citation {
  n: number
  docId: number
  name: string
  page: number
  /** A short extract, for the hover text. */
  quote: string
}
