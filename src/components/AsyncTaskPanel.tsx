import { useId, useState } from 'react'
import type { TaskRecord } from '../types'
import { resumeAsyncTask, downloadAsyncTaskResult, useStore } from '../store'
import { asyncSlotLabel, asyncTaskLabel, canResumeSlot, visibleAsyncSlots } from '../lib/asyncTaskState'
import { trustedResultUrl } from '../lib/asyncImageApi'
import { copyTextToClipboard } from '../lib/clipboard'
import { ChevronDownIcon, CopyIcon, DownloadIcon, RefreshIcon } from './icons'

const actionClass = 'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-blue-600 transition hover:bg-blue-50 disabled:opacity-40 dark:text-blue-400 dark:hover:bg-blue-500/10'
const copyClass = 'ml-auto shrink-0 rounded-md p-1.5 hover:bg-gray-100 hover:text-blue-500 dark:hover:bg-white/[0.06]'
const remoteLabels = { queued: '排队中', in_progress: '生成中', completed: '已生成', failed: '生成失败' }

export default function AsyncTaskPanel({ task }: { task: TaskRecord }) {
  const detailsId = useId()
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [downloading, setDownloading] = useState<string | null>(null)
  const toast = useStore(s => s.showToast)
  const slots = visibleAsyncSlots(task)
  const active = task.status === 'running'
  const resumable = slots.some(canResumeSlot)
  const single = slots.length === 1
  const warning = slots.find(slot => slot.phase === 'unknown') ?? slots.find(slot => slot.phase === 'paused' && slot.error)
  const dot = active ? 'bg-blue-500' : task.status === 'error' ? 'bg-red-500'
    : slots.some(slot => slot.phase !== 'saved') ? 'bg-amber-500' : 'bg-emerald-500'
  const fail = (error: unknown) => toast(error instanceof Error ? error.message : String(error), 'error')
  const copy = (text: string) => { void copyTextToClipboard(text).then(() => toast('已复制', 'success')).catch(fail) }
  const download = async (slot: number, result: number) => {
    const key = `${slot}:${result}`
    setDownloading(key)
    try { await downloadAsyncTaskResult(task.id, slot, result) } catch (error) { fail(error) }
    finally { setDownloading(null) }
  }
  return (
    <section aria-label="异步任务状态" className="mb-4 border-b border-gray-200/70 pb-3 text-xs leading-5 text-gray-500 dark:border-white/[0.08] dark:text-gray-400">
      <div className="sticky -top-3 z-[1] -mt-3 flex items-center gap-1.5 bg-white pt-3 md:-top-4 md:-mt-4 md:pr-8 md:pt-4 dark:bg-gray-900">
        <span role="status" className="flex min-w-0 items-center gap-2 text-balance font-medium text-gray-800 sm:text-sm dark:text-gray-100">
          <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
          {asyncTaskLabel(task, slots)}
        </span>
        {resumable && (
          <button type="button" disabled={busy || active} className={`${actionClass} bg-blue-50 dark:bg-blue-500/10`}
            onClick={async () => { setBusy(true); try { await resumeAsyncTask(task.id) } catch (error) { fail(error) } finally { setBusy(false) } }}>
            <RefreshIcon className="hidden h-3.5 w-3.5 sm:block" />{busy ? '正在处理' : '查询状态'}
          </button>
        )}
        <button type="button" aria-label="任务详情" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(!expanded)}
          className="-mr-1 ml-auto inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-1 transition hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-white/[0.06] dark:hover:text-gray-200">
          <span><span className={resumable ? 'hidden sm:inline' : ''}>任务</span>详情</span>
          <ChevronDownIcon className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {!expanded && warning?.error && (
        <p className="mt-1 line-clamp-2 break-words text-amber-700 dark:text-amber-300">{!single && `第 ${warning.index + 1} 张：`}{warning.error}</p>
      )}
      <div id={detailsId} hidden={!expanded}>
        {expanded && <div className="divide-y divide-gray-200/70 dark:divide-white/[0.08]">
          {slots.map(slot => (
            <div key={slot.index} className="space-y-1 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                {!single && <span className="font-medium text-gray-700 dark:text-gray-200">第 {slot.index + 1} 张 · {asyncSlotLabel(slot)}</span>}
                {slot.lastCheckedAt && <span className="tabular-nums">上次查询 {new Date(slot.lastCheckedAt).toLocaleTimeString('zh-CN')}</span>}
              </div>
              {slot.remoteId && (
                <div className="flex items-center gap-2">
                  <span className="shrink-0">任务 ID</span>
                  <code className="min-w-0 break-all leading-4 text-gray-700 dark:text-gray-300">{slot.remoteId}</code>
                  <button type="button" className={copyClass}
                    title="复制 ID" aria-label="复制 ID" onClick={() => copy(slot.remoteId!)}><CopyIcon className="h-3.5 w-3.5" /></button>
                </div>
              )}
              {slot.phase === 'paused' && slot.remoteStatus && <p>上次服务端状态：{remoteLabels[slot.remoteStatus]}</p>}
              {slot.error && <p className="whitespace-pre-wrap break-words text-amber-700 dark:text-amber-300">{slot.error}</p>}
              {slot.errorResponse && (
                <details>
                  <summary className="cursor-pointer">上游错误详情</summary>
                  <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-gray-100 p-2 dark:bg-white/[0.04]">{JSON.stringify(slot.errorResponse, null, 2)}</pre>
                </details>
              )}
              {slot.results.map((result, index) => {
                let url: string
                try { url = trustedResultUrl(slot.remoteId!, result.url) } catch {
                  return <p key={index} className="text-red-500">返回的图片地址不可信，已阻止访问</p>
                }
                const disabled = downloading !== null || (active && !result.imageId)
                return (
                  <div key={index}>
                    <div className="flex items-center gap-2">
                      <span className="shrink-0">图片链接{slot.results.length > 1 && ` ${index + 1}`}</span>
                      <a href={url} title={url} aria-disabled={disabled} className="min-w-0 flex-1 truncate text-blue-600 hover:underline dark:text-blue-400"
                        onClick={e => { e.preventDefault(); if (!disabled) void download(slot.index, index) }}>{url}</a>
                      <button type="button" title="复制链接" aria-label="复制链接" className={copyClass} onClick={() => copy(url)}><CopyIcon className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-2">
                      {slot.expiresAt && <span>有效期至 {new Date(slot.expiresAt * 1000).toLocaleString('zh-CN')}</span>}
                      <button type="button" className={`${actionClass} ml-auto`} disabled={disabled} onClick={() => void download(slot.index, index)}>
                        <DownloadIcon className="h-3.5 w-3.5" />{downloading === `${slot.index}:${index}` ? '下载中' : '下载图片'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>}
        {slots.some(s => s.results.length > 0) && <p>下载使用原任务的 Key，复制链接不含 Key。网络异常时可到 CCTQ 生图记录找回。</p>}
        {task.status !== 'done' && <p>删除本地记录只停止本页查询，不取消后台生成或计费。</p>}
      </div>
    </section>
  )
}
