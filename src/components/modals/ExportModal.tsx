import { Copy, Download, Share2 } from 'lucide-react'

import { Modal } from '../common/Modal.tsx'

interface ExportModalProps {
  readonly onDownloadPng: () => void
  readonly onCopyBrief: () => void
  readonly briefPreview: string
  readonly onClose: () => void
}

/** Share Link is deliberately absent - cut from MVP scope. */
export function ExportModal(props: ExportModalProps) {
  return (
    <Modal title="Export" icon={<Share2 size={17} />} onClose={props.onClose}>
      <div className="row" style={{ gap: 8 }}>
        <button onClick={props.onDownloadPng}>
          <Download size={14} /> Download Tactical PNG
        </button>
        <button onClick={props.onCopyBrief}>
          <Copy size={14} /> Copy Text Brief
        </button>
      </div>

      <div>
        <h3 className="panel__title">Brief preview</h3>
        <pre
          style={{
            margin: 0,
            padding: 11,
            background: 'var(--bg-0)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-sm)',
            fontSize: 11.5,
            lineHeight: 1.6,
            whiteSpace: 'pre-wrap',
            maxHeight: 260,
            overflowY: 'auto',
            fontFamily: 'var(--mono)',
          }}
        >
          {props.briefPreview}
        </pre>
      </div>
    </Modal>
  )
}
