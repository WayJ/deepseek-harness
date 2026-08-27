/**
 * Claude Code Plugin Skill Provider for DSH
 * 将 Claude Code plugin 格式的技能转换为 DSH skill provider
 */

import type { Context } from '@deepseek-ai/cordis'
import type {
  SkillCandidate,
  SkillDefinition,
  SkillProvider,
  SkillLookupOptions,
  SkillProviderControl,
} from '@deepseek-ai/dsh-skill'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import {
  parseClaudeCodePlugin,
  isClaudeCodePlugin,
  type ClaudeCodePlugin,
  type ClaudeCodeSkill,
} from './parser.js'

export const name = 'skill-cc-plugin'
export const inject = ['skills']

/**
 * Claude Code Plugin Skill Provider
 * 扫描指定目录，查找 Claude Code plugin 并转换其 skills 为 DSH skills
 */
export class ClaudeCodeSkillProvider implements SkillProvider {
  readonly name: string
  private plugins: Map<string, ClaudeCodePlugin> = new Map()

  constructor(
    _ctx: Context,
    _control: SkillProviderControl,
  ) {
    this.name = 'cc-plugin'
  }

  /**
   * 扫描指定目录查找 Claude Code plugins
   */
  async scanPath(path: string): Promise<void> {
    if (!existsSync(path)) {
      return
    }

    try {
      const entries = await readdir(path, { withFileTypes: true })

      for (const entry of entries) {
        if (!entry.isDirectory()) {
          continue
        }

        const pluginPath = join(path, entry.name)

        // Check if this is a Claude Code plugin
        if (await isClaudeCodePlugin(pluginPath)) {
          const plugin = await parseClaudeCodePlugin(pluginPath)
          if (plugin) {
            this.plugins.set(entry.name, plugin)
          }
        }
      }
    } catch (error) {
      console.error(`Failed to scan path ${path}:`, error)
    }
  }

  /**
   * List available skill candidates from all loaded Claude Code plugins
   */
  async list(options: SkillLookupOptions): Promise<readonly SkillCandidate[]> {
    // 清空之前的缓存，确保重新扫描
    this.plugins.clear()

    const candidates: SkillCandidate[] = []

    // Scan workspace if cwd provided
    if (options.cwd) {
      const workspacePluginPath = join(options.cwd, '.agents', 'plugins')
      await this.scanPath(workspacePluginPath)
    }

    // Scan user plugin directory
    const userPluginPath = join(process.env.HOME || process.env.USERPROFILE || '', '.agents', 'plugins')
    await this.scanPath(userPluginPath)

    // Convert Claude Code skills to DSH skill candidates
    for (const [pluginName, plugin] of this.plugins) {
      for (const [, skill] of plugin.skills) {
        const candidate = this.convertToCandidate(pluginName, plugin, skill)
        candidates.push(candidate)
      }
    }

    return candidates
  }

  /**
   * Get complete skill definition for a candidate
   */
  async get(candidate: SkillCandidate, _options: SkillLookupOptions): Promise<SkillDefinition | undefined> {
    const { pluginName, skillName } = candidate.metadata as {
      pluginName: string
      skillName: string
    }

    const plugin = this.plugins.get(pluginName)
    if (!plugin) {
      return undefined
    }

    const skill = plugin.skills.get(skillName)
    if (!skill) {
      return undefined
    }

    return this.convertToDefinition(candidate, skill)
  }

  /**
   * Convert Claude Code skill to DSH skill candidate
   */
  private convertToCandidate(
    pluginName: string,
    plugin: ClaudeCodePlugin,
    skill: ClaudeCodeSkill,
  ): SkillCandidate {
    // Ensure description is always a string
    const description = this.ensureString(skill.frontmatter.description, skill.skillName)

    return {
      name: skill.skillName,
      description,
      provider: this.name,
      invocation: {
        modelInvocable: true,
        userInvocable: true,
      },
      rank: 500, // High priority for Claude Code skills
      source: 'custom' as const,
      locator: {
        type: 'memory',
      },
      metadata: {
        pluginName,
        skillName: skill.skillName,
        pluginVersion: plugin.manifest.version,
        pluginDescription: plugin.manifest.description,
      },
    }
  }

  /**
   * Convert Claude Code skill to DSH skill definition
   */
  private convertToDefinition(_candidate: SkillCandidate, skill: ClaudeCodeSkill): SkillDefinition {
    // Ensure description is always a string
    const description = this.ensureString(skill.frontmatter.description, skill.skillName)

    return {
      name: skill.skillName,
      description,
      content: skill.content,
      invocation: {
        modelInvocable: true,
        userInvocable: true,
      },
      resourceBase: {
        kind: 'directory',
        path: skill.pluginPath,
      },
      source: 'custom' as const,
      provider: this.name,
      metadata: {
        pluginPath: skill.pluginPath,
        skillName: skill.skillName,
      },
    }
  }

  /**
   * Ensure a value is always a string
   */
  private ensureString(value: unknown, fallback: string): string {
    if (typeof value === 'string') {
      return value
    }
    if (value === null || value === undefined) {
      return fallback
    }
    return String(value)
  }

  /**
   * Dispose resources
   */
  async dispose(): Promise<void> {
    this.plugins.clear()
  }
}

/**
 * Main plugin entry point - 正确的 DSH Cordis plugin 方式
 */
export function apply(ctx: Context): void {
  let provider!: ClaudeCodeSkillProvider
  ctx.skills.registerProvider((control: SkillProviderControl) => {
    provider = new ClaudeCodeSkillProvider(ctx, control)
    return provider
  })

  ctx.effect(function* () {
    yield async () => {
      await provider.dispose()
    }
  }, 'skill-cc-plugin provider')
}
