/**
 * PDF Export domain contract: 会话导出 PDF 功能
 *
 * 提供将聊天会话转换为 PDF 文档的 API 接口，
 * 通过 any2pdf 工具实现高质量的 Markdown 到 PDF 转换。
 */

import type { PdfExportRequest } from './pdf-export.schema'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/**
 * PDF 导出 API 接口
 */
export interface PdfExportApi {
  /**
   * 将指定会话导出为 PDF 文件
   * @param sessionId - 要导出的会话 ID
   * @param theme - PDF 主题名称
   * @param signal - 取消信号
   * @returns PDF 文件的 Response 对象，可直接作为附件下载
   */
  exportSessionToPdf(
    sessionId: SessionId,
    theme: string,
    signal: AbortSignal,
  ): Promise<Response>

  /**
   * 将 Markdown 内容转换为 PDF 文档
   * @param request - PDF 导出请求参数
   * @param signal - 取消信号
   * @returns PDF 文件的 Response 对象，可直接作为附件下载
   */
  exportToPdf(
    request: PdfExportRequest,
    signal: AbortSignal,
  ): Promise<Response>
}

// 导出类型供外部使用
export type { PdfExportRequest } from './pdf-export.schema'
