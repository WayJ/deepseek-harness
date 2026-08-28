/**
 * PDF Export Service: 处理会话导出 PDF 的前端逻辑
 *
 * 负责：
 * - 收集会话数据
 * - 调用 Markdown 转换器
 * - 与后端 API 通信生成 PDF
 * - 处理下载和错误
 */

import type { ChatMessageNode } from '../utils/markdown-exporter'
import { chatToMarkdown, validateMessages } from '../utils/markdown-exporter'
import type { ExportOptions } from '../utils/markdown-exporter'

/**
 * PDF 导出状态
 */
export interface ExportProgress {
  /** 当前步骤 */
  step: 'collecting' | 'converting' | 'generating' | 'downloading' | 'completed' | 'error'
  /** 进度百分比（0-100） */
  progress: number
  /** 当前步骤的描述信息 */
  message: string
  /** 错误信息（当步骤为 error 时） */
  error?: string
}

/**
 * PDF 导出结果
 */
export interface ExportResult {
  /** 是否成功 */
  success: boolean
  /** PDF 文件的 Blob URL */
  pdfUrl?: string
  /** 文件名 */
  filename?: string
  /** 错误信息（失败时） */
  error?: string
}

/**
 * 会话数据接口（简化版，用于从 dsh 会话中提取消息）
 */
export interface SessionData {
  sessionId: string
  messages: readonly ChatMessageNode[]
  metadata?: {
    title?: string
    author?: string
    startTime?: number
    endTime?: number
  }
}

/**
 * 收集当前会话的消息数据
 *
 * @param useSession - dsh 的 useSession hook
 * @param sessionId - 会话 ID
 * @returns 会话数据对象
 */
export async function collectSessionData(
  _useSession: <T>(selector: (state: unknown) => T) => T,
  sessionId: string,
): Promise<SessionData> {
  // 模拟异步数据收集过程
  return new Promise((resolve) => {
    // 这里需要从 dsh 的 session store 中获取实际数据
    // 暂时返回模拟数据，实际实现需要替换为真实的数据提取逻辑
    const sessionData: SessionData = {
      sessionId,
      messages: [], // 实际应该从 useSession 获取消息列表
      metadata: {
        title: `会话 ${sessionId}`,
        author: '国联小新智能体',
        startTime: Date.now(),
      },
    }

    resolve(sessionData)
  })
}

/**
 * 生成 PDF 文件名
 *
 * @param sessionId - 会话 ID
 * @param timestamp - 时间戳
 * @returns 文件名
 */
export function generatePdfFilename(sessionId: string, timestamp: number = Date.now()): string {
  const date = new Date(timestamp)
  const dateStr = date.toISOString().slice(0, 10) // YYYY-MM-DD
  const timeStr = date.toTimeString().slice(0, 8).replace(/:/g, '-') // HH-MM-SS
  const safeSessionId = sessionId.replace(/[^a-zA-Z0-9-_]/g, '_')
  return `dsh-session-${safeSessionId}-${dateStr}_${timeStr}.pdf`
}

/**
 * 调用后端 API 生成 PDF
 *
 * @param markdown - Markdown 内容
 * @param options - 导出选项
 * @param onProgress - 进度回调
 * @returns PDF 导出结果
 */
export async function generatePdfApi(
  markdown: string,
  options: ExportOptions,
  onProgress: (progress: ExportProgress) => void,
): Promise<ExportResult> {
  try {
    onProgress({
      step: 'generating',
      progress: 30,
      message: '正在生成 PDF 文档...',
    })

    // 调用后端 PDF 导出 API
    const response = await fetch('/api/pdf-export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        markdown,
        ...options,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`)
    }

    onProgress({
      step: 'downloading',
      progress: 90,
      message: '正在准备下载...',
    })

    // 获取 PDF 文件名（从响应头中提取）
    const contentDisposition = response.headers.get('content-disposition')
    let filename = generatePdfFilename('session')
    if (contentDisposition) {
      const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/)
      if (filenameMatch && filenameMatch[1]) {
        filename = filenameMatch[1].replace(/['"]/g, '')
      }
    }

    // 将响应转换为 Blob 并创建 URL
    const blob = await response.blob()
    const pdfUrl = URL.createObjectURL(blob)

    return {
      success: true,
      pdfUrl,
      filename,
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    return {
      success: false,
      error: errorMessage,
    }
  }
}

/**
 * 下载 PDF 文件
 *
 * @param pdfUrl - PDF 文件的 Blob URL
 * @param filename - 文件名
 */
export function downloadPdf(pdfUrl: string, filename: string): void {
  const link = document.createElement('a')
  link.href = pdfUrl
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/**
 * 完整的 PDF 导出流程
 *
 * @param sessionData - 会话数据
 * @param options - 导出选项
 * @param onProgress - 进度回调
 * @returns 导出结果
 */
export async function exportToPdf(
  sessionData: SessionData,
  options: ExportOptions = {},
  onProgress: (progress: ExportProgress) => void,
): Promise<ExportResult> {
  try {
    // Step 1: 验证数据
    onProgress({
      step: 'collecting',
      progress: 10,
      message: '正在收集会话数据...',
    })

    const validation = validateMessages(sessionData.messages)
    if (!validation.valid) {
      throw new Error(`数据验证失败: ${validation.errors.join(', ')}`)
    }

    // Step 2: 转换为 Markdown
    onProgress({
      step: 'converting',
      progress: 20,
      message: `正在转换为 Markdown (${sessionData.messages.length} 条消息)...`,
    })

    // 合并选项和会话元数据，确保没有 undefined 值
    const exportOptions: ExportOptions = {
      ...options,
      title: sessionData.metadata?.title || options.title || '国联小新智能体 会话记录',
      author: sessionData.metadata?.author || options.author || '国联小新智能体',
    }

    const markdown = chatToMarkdown(sessionData.messages, exportOptions)

    // Step 3: 生成 PDF
    const result = await generatePdfApi(markdown, exportOptions, onProgress)

    if (!result.success) {
      throw new Error(result.error || 'PDF 生成失败')
    }

    // Step 4: 下载文件
    if (result.pdfUrl && result.filename) {
      downloadPdf(result.pdfUrl, result.filename)
    }

    onProgress({
      step: 'completed',
      progress: 100,
      message: '导出完成！',
    })

    return result
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    onProgress({
      step: 'error',
      progress: 0,
      message: '导出失败',
      error: errorMessage,
    })

    return {
      success: false,
      error: errorMessage,
    }
  }
}

/**
 * 创建 PDF 导出任务的控制器
 *
 * @param useSession - dsh 的 useSession hook
 * @param sessionId - 会话 ID
 * @returns 导出控制对象
 */
export function createPdfExportController(
  useSession: <T>(selector: (state: unknown) => T) => T,
  sessionId: string,
) {
  let abortController: AbortController | null = null
  let isExporting = false

  return {
    /** 是否正在导出 */
    get isExporting() {
      return isExporting
    },

    /**
     * 开始导出
     *
     * @param options - 导出选项
     * @param onProgress - 进度回调
     * @returns 导出结果
     */
    async startExport(
      options: ExportOptions = {},
      onProgress: (progress: ExportProgress) => void = () => {},
    ): Promise<ExportResult> {
      if (isExporting) {
        throw new Error('已有导出任务正在进行中')
      }

      try {
        isExporting = true
        abortController = new AbortController()

        const sessionData = await collectSessionData(useSession, sessionId)
        return await exportToPdf(sessionData, options, onProgress)
      } finally {
        isExporting = false
        abortController = null
      }
    },

    /**
     * 取消导出
     */
    cancel(): void {
      if (abortController) {
        abortController.abort()
        abortController = null
      }
      isExporting = false
    },
  }
}
