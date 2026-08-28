import { useState, type ReactNode } from 'react'
import { IconDownloadOutline16, IconShareOutline16 } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SessionLogDownloadDialogProps } from './Dialog.tsx'
import { SessionLogDownloadDialog } from './Dialog.tsx'
import css from './HeaderAction.module.css'

export function SessionLogDownloadHeaderAction(props: SessionLogDownloadDialogProps): ReactNode {
  const { sessionId, useSessionLogDownload, request } = props
  const entry = useSessionLogDownload(state => state.bySession[String(sessionId)])
  const busy = entry?.status === 'downloading'

  return (
    <>
      <button
        type="button"
        className={css.sessionLogButton}
        disabled={busy}
        aria-busy={busy}
        onClick={() => { void request(sessionId) }}
        title={busy ? '下载中...' : 'Session log'}
      >
        <span>Session log</span>
        <IconDownloadOutline16 size={12} />
      </button>

      <PdfExportButton sessionId={sessionId} />

      {entry?.open === true ? <SessionLogDownloadDialog {...props} /> : null}
    </>
  )
}

/**
 * PDF 导出按钮组件
 */
function PdfExportButton({ sessionId }: { sessionId: string }): ReactNode {
  const [isExporting, setIsExporting] = useState(false)

  const handleExportPdf = async () => {
    try {
      setIsExporting(true)
      console.log('开始导出当前会话的聊天记录:', sessionId)

      // 直接调用PDF导出API，后端会处理会话数据获取
      const url = new URL('/api/session.pdf', window.location.origin)
      url.searchParams.set('sessionId', sessionId)
      url.searchParams.set('theme', 'github-light')

      const response = await fetch(url.toString())

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(errorText || 'PDF 导出失败')
      }

      // 下载PDF文件
      const pdfBlob = await response.blob()

      // 从响应头中获取文件名，如果没有则使用默认名称
      let filename = `会话记录-${new Date().toISOString().slice(0, 10)}.pdf`
      const contentDisposition = response.headers.get('content-disposition')
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
        if (filenameMatch && filenameMatch[1]) {
          filename = decodeURIComponent(filenameMatch[1].replace(/['"]/g, ''))
        }
      }

      const downloadUrl = URL.createObjectURL(pdfBlob)

      const a = document.createElement('a')
      a.href = downloadUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(downloadUrl)

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err)
      console.error('PDF 导出失败:', err)
      alert('PDF 导出失败: ' + errorMessage)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <button
      type="button"
      className={css.pdfExportButton}
      disabled={isExporting}
      aria-busy={isExporting}
      onClick={handleExportPdf}
      title={isExporting ? '导出中...' : '导出 PDF'}
    >
      <span>导出</span>
      <IconShareOutline16 size={12} />
    </button>
  )
}
