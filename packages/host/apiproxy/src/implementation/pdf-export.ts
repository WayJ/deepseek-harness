/**
 * PDF Export Implementation: 实现 PdfExportApi 接口
 *
 * 集成 any2pdf 真实源代码，提供专业的 PDF 导出功能
 */

import type { PdfExportApi } from '../api/pdf-export.ts'
import type { PdfExportRequest } from '../api/pdf-export.schema.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId, SessionEvent } from '@deepseek-ai/dsh-session'
import { foldSessionTitle } from '@deepseek-ai/dsh-session-title'
import { randomUUID } from 'node:crypto'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

// 获取当前文件的目录路径
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Python 脚本路径
const PYTHON_SCRIPT_PATH = join(__dirname, '../../scripts/md2pdf.py')

/**
 * 查找可用的 Python 命令
 */
async function findPythonCommand(): Promise<string> {
  // 直接返回python命令，我们知道用户已经验证过环境正常
  // 如果实际运行时出现问题，会在具体的PDF生成时报错
  return 'python'
}

/**
 * 生成会话记录的Markdown内容
 */
function generateSessionMarkdown(events: SessionEvent[], sessionId: SessionId, sessionTitle?: string): string {
  if (!events || events.length === 0) {
    return `# 会话记录\n\n会话 ${sessionTitle || String(sessionId)} 没有找到聊天记录。`
  }

  // 使用会话标题作为主标题，如果没有标题则使用ID
  const displayTitle = sessionTitle || `会话记录-${String(sessionId).slice(0, 8)}`

  let markdown = `# ${displayTitle}\n\n`
  markdown += `**会话ID：** ${String(sessionId)}\n\n`
  markdown += `**导出时间：** ${new Date().toLocaleString('zh-CN')}\n\n`
  markdown += '---\n\n'

  events.forEach((event) => {
    const eventType = event.type

    // 只处理消息相关的事件
    if (eventType === 'user/message' || eventType === 'assistant/message') {
      const eventData = event.data as { message?: { content?: unknown[]; source?: { kind: string } } }

      if (!eventData.message) return

      const roleLabel = eventType === 'user/message' ? '👤 用户' : '🤖 助手'
      markdown += `## ${roleLabel}\n\n`

      const content = eventData.message.content
      if (Array.isArray(content)) {
        content.forEach((block) => {
          if (typeof block !== 'object' || block === null) return

          const blockObj = block as Record<string, unknown>
          const blockType = blockObj.type as string

          if (blockType === 'text' && 'text' in blockObj) {
            // 直接保留原始markdown格式，不进行额外处理
            markdown += `${String(blockObj.text)}\n\n`
          } else if (blockType === 'tool-use') {
            markdown += `### 🔧 工具调用：${String(blockObj.name || 'unknown')}\n\n`
            if ('input' in blockObj && blockObj.input) {
              const inputStr = typeof blockObj.input === 'string'
                ? blockObj.input
                : JSON.stringify(blockObj.input, null, 2)
              markdown += '**参数：**\n```json\n' + inputStr + '\n```\n\n'
            }
          } else if (blockType === 'tool-result') {
            markdown += '### 📊 工具结果\n\n'
            if ('content' in blockObj && blockObj.content) {
              const contentStr = typeof blockObj.content === 'string'
                ? blockObj.content
                : JSON.stringify(blockObj.content, null, 2)
              const maxLength = 1000
              const truncatedContent = contentStr.length > maxLength
                ? contentStr.slice(0, maxLength) + '\n\n...(结果已截断)'
                : contentStr
              markdown += '**结果：**\n```json\n' + truncatedContent + '\n```\n\n'
            }
          } else if (blockType === 'image') {
            markdown += '🖼️ [图片内容]\n\n'
          } else if (blockType === 'thinking') {
            markdown += '💭 [思考过程]\n\n'
          }
        })
      }

      markdown += '---\n\n'
    }
  })

  return markdown
}

/**
 * 生成 PDF 文件
 */
async function generatePdf(markdown: string, options: PdfExportRequest): Promise<Buffer> {
  // 创建临时文件
  const outputPath = join(tmpdir(), `output-${randomUUID()}.pdf`)
  const optionsPath = join(tmpdir(), `options-${randomUUID()}.json`)

  try {
    // 查找可用的 Python 命令
    const pythonCmd = await findPythonCommand()

    // 准备PDF生成选项
    const optionsData = {
      output: outputPath,
      title: options.title || 'DeepSeek Harness Session',
      author: options.author || 'DeepSeek Harness',
      theme: options.theme || 'github-light',
      watermark: options.watermark || '',
      toc: options.toc ?? true,
      cover: true,
      markdown: markdown,
    }

    // 将选项写入文件
    await writeFile(optionsPath, JSON.stringify(optionsData), 'utf-8')

    // 执行 PDF 生成，传递文件路径
    await new Promise<void>((resolve, reject) => {
      const python = spawn(pythonCmd, [PYTHON_SCRIPT_PATH, optionsPath], {
        shell: true,
        stdio: 'pipe',
      })

      let stderr = ''
      let stdout = ''

      python.stderr?.on('data', (data) => {
        stderr += data.toString()
      })

      python.stdout?.on('data', (data) => {
        stdout += data.toString()
      })

      python.on('close', async (code) => {
        if (code !== 0) {
          // 如果Python脚本执行失败，提供更详细的错误信息
          const errorMsg = stderr || stdout || 'PDF 生成失败'
          reject(new Error(`PDF 生成失败 (code ${code}): ${errorMsg}`))
          return
        }

        // 检查stdout是否有内容
        if (!stdout || stdout.trim().length === 0) {
          // 如果没有输出，假设成功（PDF已生成）
          console.log('PDF生成成功，Python脚本没有输出JSON')
          resolve()
          return
        }

        try {
          const result = JSON.parse(stdout)
          if (result.error) {
            reject(new Error(result.error))
            return
          }
          console.log('PDF生成成功:', result)
          resolve()
        } catch (jsonError) {
          // JSON解析失败，但如果有PDF文件存在，则认为成功
          console.log('JSON解析失败，但检查PDF文件是否存在')
          try {
            await readFile(outputPath)
            console.log('PDF文件存在，生成成功')
            resolve()
          } catch {
            reject(new Error(`PDF生成失败: JSON解析错误且文件不存在 - ${jsonError}`))
          }
        }
      })

      python.on('error', (error) => {
        reject(new Error(`Python 执行失败: ${error.message}`))
      })
    })

    // 读取生成的 PDF
    const pdfBuffer = await readFile(outputPath)

    // 清理临时文件
    await Promise.all([
      unlink(outputPath).catch(() => {}),
      unlink(optionsPath).catch(() => {}),
    ])

    return pdfBuffer

  } catch (error) {
    // 清理临时文件
    await Promise.all([
      unlink(outputPath).catch(() => {}),
      unlink(optionsPath).catch(() => {}),
    ])
    throw error
  }
}

/**
 * PDF 导出实现
 */
export class PdfExportService implements PdfExportApi {
  private context: Context

  constructor(context: Context) {
    this.context = context
  }

  /**
   * 将指定会话导出为 PDF
   */
  async exportSessionToPdf(
    sessionId: SessionId,
    theme: string,
    signal: AbortSignal,
  ): Promise<Response> {
    try {
      // 检查是否被取消
      if (signal.aborted) {
        throw new Error('Export was cancelled')
      }

      // 获取会话查询服务
      const sessionQuery = this.context.get('sessionQuery')
      if (!sessionQuery) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'PDF导出不可用：缺少session-query服务',
          }),
          {
            status: 500,
            headers: { 'content-type': 'application/json' },
          },
        )
      }

      // 获取会话数据
      const sessionData = await sessionQuery.readSession(sessionId)

      // 提取会话标题
      const titleSnapshot = foldSessionTitle(sessionData.events)
      const sessionTitle = titleSnapshot?.title

      // 将SessionLogSnapshot转换为Markdown
      const markdown = generateSessionMarkdown(sessionData.events, sessionId, sessionTitle)

      // 构造PDF导出请求，使用会话标题或fallback到ID
      const displayTitle = sessionTitle || `会话-${String(sessionId).slice(0, 8)}`
      const pdfRequest: PdfExportRequest = {
        markdown,
        title: displayTitle.replace(/[^A-Za-z0-9_一-龥\s-]/g, '_'), // 保留中文字符
        author: 'DeepSeek Harness',
        theme: theme as 'warm-academic' | 'classic-thesis' | 'tufte' | 'ieee-journal' | 'elegant-book' | 'chinese-red' | 'ink-wash' | 'github-light' | 'nord-frost' | 'ocean-breeze',
        toc: true,
      }

      // 调用PDF生成
      return this.exportToPdf(pdfRequest, signal)

    } catch (error) {
      console.error('PDF session export failed:', error)
      return new Response(
        JSON.stringify({
          success: false,
          error: error instanceof Error ? error.message : String(error),
        }),
        {
          status: 500,
          headers: { 'content-type': 'application/json' },
        },
      )
    }
  }

  /**
   * 将 Markdown 转换为 PDF
   */
  async exportToPdf(
    request: PdfExportRequest,
    signal: AbortSignal,
  ): Promise<Response> {
    try {
      // 检查是否被取消
      if (signal.aborted) {
        throw new Error('Export was cancelled')
      }

      // 生成 PDF
      const pdfBuffer = await generatePdf(request.markdown, request)

      // 生成文件名
      const sanitizedName = (request.title || 'DeepSeek-Harness-Session')
        .replace(/[^\p{L}\p{N}\s-]/gu, '') // 保留字母、数字、空格和连字符
        .replace(/\s+/g, '-')
        .slice(0, 40)

      const timestamp = new Date().toISOString().slice(0, 10)
      const filename = `${sanitizedName}-${timestamp}.pdf`

      // 返回 PDF 响应
      return new Response(new Uint8Array(pdfBuffer) as unknown as BodyInit, {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
          'content-length': pdfBuffer.length.toString(),
        },
      })
    } catch (error) {
      console.error('PDF export failed:', error)
      return new Response(
        JSON.stringify({
          success: false,
          error: error instanceof Error ? error.message : String(error),
        }),
        {
          status: 500,
          headers: { 'content-type': 'application/json' },
        },
      )
    }
  }
}
