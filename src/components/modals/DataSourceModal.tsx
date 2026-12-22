import { useRef, useState } from 'react'
import { AlertTriangle, Check, Database, Download, Upload } from 'lucide-react'

import { Modal } from '../common/Modal.tsx'
import { CastOriginNote } from '../common/SampleBadges.tsx'
import {
  buildTemplateMatchFile,
  validateMatchFile,
} from '../../data/gridSchema.ts'
import type { ValidationResult } from '../../data/gridSchema.ts'

interface DataSourceModalProps {
  readonly usingSample: boolean
  readonly onUseSample: () => void
  readonly onUseUpload: (result: ValidationResult, fileName: string) => void
  readonly onClose: () => void
  readonly onToast: (message: string, tone: 'ok' | 'error') => void
}

export function DataSourceModal(props: DataSourceModalProps) {
  const [status, setStatus] = useState<ValidationResult | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  /** Real FileReader parse + schema validation. No mocking. */
  const readFile = (file: File) => {
    const reader = new FileReader()
    reader.onerror = () => {
      setFileName(file.name)
      setStatus({
        ok: false,
        issues: [{ path: '$', message: 'The file could not be read.' }],
        accepted: [],
        filteredCount: 0,
        summary: 'Could not read that file.',
      })
      props.onToast('Could not read that file', 'error')
    }
    reader.onload = () => {
      setFileName(file.name)
      try {
        const parsed: unknown = JSON.parse(String(reader.result))
        const result = validateMatchFile(parsed)
        setStatus(result)
        if (result.ok) {
          props.onUseUpload(result, file.name)
          props.onToast(`Loaded ${result.accepted.length} events`, 'ok')
        } else {
          props.onToast('File rejected - see details', 'error')
        }
      } catch {
        const result: ValidationResult = {
          ok: false,
          issues: [{ path: '$', message: 'File is not valid JSON.' }],
          accepted: [],
          filteredCount: 0,
          summary: 'Invalid JSON - could not parse the file.',
        }
        setStatus(result)
        props.onToast('Invalid JSON', 'error')
      }
    }
    reader.readAsText(file)
  }

  const downloadTemplate = () => {
    const blob = new Blob([JSON.stringify(buildTemplateMatchFile(), null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'timeout-grid-template.json'
    anchor.click()
    URL.revokeObjectURL(url)
    props.onToast('Template JSON downloaded', 'ok')
  }

  return (
    <Modal title="Data Source" icon={<Database size={17} />} onClose={props.onClose}>
      <div className="segmented" role="group" aria-label="Data source">
        <button aria-pressed={props.usingSample} onClick={props.onUseSample}>
          Built-in Sample Data
        </button>
        <button aria-pressed={!props.usingSample} onClick={() => inputRef.current?.click()}>
          Upload GRID JSON
        </button>
      </div>

      <div
        className={`dropzone${dragging ? ' dropzone--active' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          const file = event.dataTransfer.files[0]
          if (file !== undefined) readFile(file)
        }}
      >
        <Upload size={22} style={{ color: 'var(--fg-2)' }} />
        <p style={{ margin: '8px 0 10px' }}>
          Drop a GRID-compatible JSON file here, or
        </p>
        <button onClick={() => inputRef.current?.click()}>Choose file…</button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file !== undefined) readFile(file)
            event.target.value = ''
          }}
        />
      </div>

      {status !== null && (
        <div className={`status status--${status.ok ? 'ok' : 'error'}`} role="status">
          {status.ok ? (
            <Check size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
          ) : (
            <AlertTriangle size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
          )}
          <span>
            <strong>{fileName}</strong>
            <br />
            {status.summary}
            {status.issues.length > 0 && (
              <ul style={{ margin: '6px 0 0', paddingLeft: 17 }}>
                {status.issues.slice(0, 6).map((issue) => (
                  <li key={`${issue.path}-${issue.message}`}>
                    <code>{issue.path}</code> — {issue.message}
                  </li>
                ))}
                {status.issues.length > 6 && (
                  <li>…and {status.issues.length - 6} more.</li>
                )}
              </ul>
            )}
          </span>
        </div>
      )}

      <button onClick={downloadTemplate}>
        <Download size={14} /> Download Template JSON
      </button>

      <CastOriginNote />

      <p style={{ margin: 0, fontSize: 11.5, color: 'var(--fg-2)', lineHeight: 1.6 }}>
        Rows with <code>in_grid: false</code> are filtered out (rolled-back
        games), and a file with <code>session_valid: false</code> is rejected
        outright. GRID dataset files are never committed to this repository.
      </p>
    </Modal>
  )
}
