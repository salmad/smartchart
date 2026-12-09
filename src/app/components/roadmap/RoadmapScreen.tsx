import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { Account } from '@/app/auth'
import type { RoadmapRepo } from '@/app/roadmaps'
import type { PageRef } from '@/engine/pages/tree'
import type { Theme } from '@/engine/types'
import { go } from '@/app/route'
import { useUserLookControls } from '@/app/user-look-context'
import { ScreenBody } from '../AppBar'
import type { Crumb } from '../sidebar/usePageCrumbs'
import { useRoadmap } from './useRoadmap'
import { TopBar } from './TopBar'
import { FilterBar } from './FilterBar'
import { IssueTable } from './IssueTable'
import { Gantt } from './Gantt'
import { Matrix } from './Matrix'
import { Checks } from './Checks'
import { SprintView } from './SprintView'
import { useViewSettings } from './useViewSettings'
import { useFilterFolds } from './useFilterFolds'
import { runChecks, type CheckId } from '@/engine/roadmaps/checks'
import { editLive, liveChips, liveView, matchesChips, pivotIdOf, viewFilters, type FixedLayout, type ViewSettings } from '@/engine/roadmaps/view'
import { shownState, viewNeeds } from '@/engine/roadmaps/builtins'
import { BUILTIN_IDS } from '@/engine/roadmaps/types'
import { ViewNeeds } from './ViewNeeds'
import { checkPivot, draftPivot, type PivotForm } from '@/engine/roadmaps/pivot'
import type { Pivot } from '@/engine/roadmaps/types'
import { PivotBar } from './PivotBar'
import { PivotView } from './PivotView'
import type { ChipsChange } from './useFilterPut'
import { buildIndex } from '@/engine/roadmaps/index'
import { IssuePanel } from './IssuePanel'
import { EmptyRoadmap } from './EmptyRoadmap'
import { IssuePage } from './IssuePage'

interface Props {
  id: string
  issue?: string
  repo: RoadmapRepo
  account: Account
  workspace: string | null
  canEdit: boolean
  sidebar: ReactNode
  sidebarOpen: boolean
  onToggleSidebar: () => void
  onSite: () => void
  crumbs?: Crumb[]
  onOpenPage?: (ref: PageRef) => void
  name?: string
  /** The workspace the open table belongs to, once read (a link can lead to a table of another one). */
  onWorkspace?: (id: string) => void
}

/** A roadmap in the workspace shell: the bar, the sidebar, one toolbar row, then the chosen view and the issue panel. */
export function RoadmapScreen({ id, issue: routeIssue, repo, account, canEdit, sidebar, sidebarOpen, onToggleSidebar, onSite, crumbs, onOpenPage, name, onWorkspace }: Props) {
  const { view, act } = useRoadmap(repo, id, account.id)
  const look = useUserLookControls()
  const tableColumns = useMemo(() => view.state?.roadmap.layout.columns.map((c) => c.id) ?? null, [view.state?.roadmap.layout])
  const [savedView, setSavedView] = useViewSettings(id, tableColumns)
  const table = view.state?.roadmap
  const home = table?.workspaceId
  useEffect(() => { if (home) onWorkspace?.(home) }, [home]) // eslint-disable-line react-hooks/exhaustive-deps
  // The saved view as this table can draw it: what reads a built-in that is off stops applying until it is back.
  const viewSettings = useMemo(() => (table ? liveView(table, savedView) : savedView), [table, savedView])
  // Every view edit is made on what the person sees and saved without losing what was set aside.
  const builtins = table?.builtins
  const setViewSettings = useCallback(
    (next: ViewSettings | ((v: ViewSettings) => ViewSettings)) => setSavedView((prev) => (builtins ? editLive({ builtins }, prev, next) : typeof next === 'function' ? next(prev) : next)),
    [builtins, setSavedView],
  )
  // The rows as the views draw them: flat when sub-rows are off.
  const shown = useMemo(() => (view.state ? shownState(view.state) : null), [view.state])
  // What the issue views draw: under a filter, their folds are the filter's own.
  const [issueView, onIssueView] = useFilterFolds(viewSettings, setViewSettings)
  const [panelId, setPanelId] = useState<string | null>(null)
  const [todayRequest, setTodayRequest] = useState(0)
  const title = view.state?.roadmap.name ?? name ?? ''
  const customFields = useMemo(() => view.state?.roadmap.fields ?? [], [view.state?.roadmap.fields])
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])
  // New issue bumps this; the table opens a compose row at the end for each bump (and shows itself to do it).
  const [newIssue, setNewIssue] = useState(0)
  const live = useMemo(() => shown?.issues.filter((i) => i.deletedAt === null) ?? [], [shown?.issues])
  const hasIssues = live.length > 0
  const isChecks = viewSettings.layout === 'checks'
  const isMatrix = viewSettings.layout === 'matrix'
  const isSprint = viewSettings.layout === 'sprint'
  // A table with no built-ins (Blank) has no picture to start from: its header, with ＋, is the start.
  const showTable = hasIssues || customFields.length > 0 || newIssue > 0 || (view.state?.roadmap.builtins.length ?? 1) === 0
  // The matrix needs its setup (which fields are the axes) before any issue exists; an empty Gantt is a blank grid, so
  // it shows the empty state, and New issue there opens its own row to type in.
  const showMain = showTable || isChecks || isMatrix || isSprint

  // A view missing its parts says what it needs instead of drawing empty.
  const fixed = pivotIdOf(viewSettings.layout) === null ? (viewSettings.layout as FixedLayout) : null
  const needs = table && fixed ? viewNeeds(table, fixed) : null
  const switchOn = useCallback(() => {
    if (!table || !needs) return
    act({ op: 'roadmap', builtins: BUILTIN_IDS.filter((b) => table.builtins.includes(b) || needs.builtins.includes(b)) })
  }, [act, needs, table])

  // A pivot view: the pivot is the table's, shared; how this person shows it may differ (Number shows a pivot's total
  // without clearing its rows, which a saved number pivot cannot have).
  const pivotId = pivotIdOf(viewSettings.layout)
  const pivot = pivotId && table ? table.pivots.find((p) => p.id === pivotId) ?? null : null
  const [shownForm, setShownForm] = useState<{ id: string; form: PivotForm } | null>(null)
  const [editingPivot, setEditingPivot] = useState(false)
  const pivotForm = pivot ? (shownForm?.id === pivot.id ? shownForm.form : pivot.form) : 'chart'
  const savePivot = useCallback(
    (next: Pivot) => {
      if (!table) return
      const out = act({ op: 'roadmap', pivots: table.pivots.map((p) => (p.id === next.id ? next : p)) })
      if (out !== 'ok') toast(out)
    },
    [act, table],
  )
  const onPivotForm = useCallback(
    (form: PivotForm) => {
      if (!pivot || !table) return
      const next = { ...pivot, form }
      if (checkPivot(next, table) === 'ok') { savePivot(next); setShownForm(null) }
      else setShownForm({ id: pivot.id, form })
    },
    [pivot, savePivot, table],
  )
  const onPivotChips = useCallback<ChipsChange>((next) => { if (pivot) savePivot({ ...pivot, chips: next(pivot.chips) }) }, [pivot, savePivot])
  const newPivot = useCallback(() => {
    if (!table) return
    const draft = draftPivot(table, `pv_${Math.random().toString(36).slice(2, 10)}`)
    const out = act({ op: 'roadmap', pivots: [...table.pivots, draft] })
    if (out !== 'ok') { toast(out); return }
    setViewSettings((v) => ({ ...v, layout: `pivot:${draft.id}` }))
    setEditingPivot(true)
  }, [act, setViewSettings, table])
  const deletePivot = useCallback(() => {
    if (!table || !pivot) return
    setEditingPivot(false)
    const out = act({ op: 'roadmap', pivots: table.pivots.filter((p) => p.id !== pivot.id) })
    if (out !== 'ok') { toast(out); return }
    setViewSettings((v) => ({ ...v, layout: 'table' }))
  }, [act, pivot, setViewSettings, table])

  const matchCount = useMemo(() => {
    const filters = viewFilters(customFields, viewSettings)
    if (!filters.length) return undefined
    const idx = buildIndex(live)
    return live.filter((i) => matchesChips(i, filters, today, idx)).length
  }, [customFields, live, today, viewSettings])

  const checkReport = useMemo(() => {
    const chips = liveChips(customFields, viewSettings.chips)
    return runChecks(live, { today, chips, builtins: table?.builtins ?? [] })
  }, [customFields, live, today, viewSettings.chips, table?.builtins])

  const openCheck = useCallback(
    (id: CheckId) => {
      setViewSettings((v) => {
        const chips = v.chips.filter((c) => c.on !== 'check')
        // The card counted without the search (Checks has no search box), so the table it opens drops it too.
        return { ...v, layout: 'table', search: '', chips: [...chips, { on: 'check', id }] }
      })
    },
    [setViewSettings],
  )

  useEffect(() => {
    if (routeIssue) setPanelId(null)
  }, [routeIssue])

  const openIssue = useCallback((issueId: string) => {
    if (routeIssue) go(`/r/${id}/${issueId}`)
    else setPanelId(issueId)
  }, [id, routeIssue])

  const openId = routeIssue ?? panelId
  const openIssueRow = openId ? live.find((i) => i.id === openId) ?? null : null
  // An issue body draws on the app's panel, so its palette follows the chrome (Ink on dark, Paper on light), never the Slides palette.
  const lookProps: { theme: Theme; accent?: string } = {
    theme: look?.resolvedChrome === 'light' ? 'paper' : 'ink',
    accent: look?.accent ?? undefined,
  }

  const startIssue = useCallback(() => {
    setPanelId(null)
    // Only the table and the Gantt have a place to type a title; Matrix, Sprint, Checks and a pivot hand over to the table.
    setViewSettings((v) => (v.layout === 'table' || v.layout === 'gantt' ? v : { ...v, layout: 'table' }))
    setNewIssue((n) => n + 1)
  }, [setViewSettings])
  const onNewIssue = canEdit ? startIssue : undefined

  // C starts the first issue from the empty roadmap; once a view is up it owns its own keys.
  const emptyKeys = canEdit && Boolean(view.state) && !routeIssue && !showMain
  useEffect(() => {
    if (!emptyKeys) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'c' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return
      e.preventDefault()
      startIssue()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [emptyKeys, startIssue])

  return (
    <div className="flex h-full flex-col bg-app-bg">
      <TopBar
        title={title}
        account={account}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={onToggleSidebar}
        onSite={onSite}
        crumbs={crumbs}
        onOpenPage={onOpenPage}
        layout={view.state ? viewSettings.layout : null}
        onLayout={(layout) => setViewSettings((v) => ({ ...v, layout }))}
        without={table && !table.builtins.includes('sprint') ? ['sprint'] : undefined}
        pivots={table?.pivots ?? []}
        onNewPivot={canEdit && table ? newPivot : undefined}
        alarms={checkReport.alarms}
        onNewIssue={onNewIssue}
      />
      <ScreenBody>
        {sidebar}
        <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-app-bg">
          {view.error && <p role="alert" className="m-auto max-w-sm px-8 text-center text-[13px] leading-[1.5] text-ink-2">{view.error}</p>}
          {!view.error && !view.state && <p className="m-auto text-[13px] text-ink-3">Opening the table…</p>}
          {view.state && routeIssue && openIssueRow && (
            <IssuePage
              roadmapId={id}
              issue={openIssueRow}
              roadmap={view.state.roadmap}
              fields={customFields}
              issues={live}
              members={view.members}
              canEdit={canEdit}
              act={act}
              repo={repo}
              look={lookProps}
              said={view.said}
              onBack={() => go(`/r/${id}`)}
              onOpenIssue={openIssue}
            />
          )}
          {view.state && !routeIssue && (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {pivot ? (
                <PivotBar
                  table={view.state.roadmap}
                  pivot={pivot}
                  members={view.members}
                  today={today}
                  form={pivotForm}
                  onForm={onPivotForm}
                  edit={canEdit ? { onChips: onPivotChips, onSave: savePivot, onDelete: deletePivot, editing: editingPivot, onEditing: setEditingPivot } : undefined}
                />
              ) : (
              <FilterBar
                table={view.state.roadmap}
                members={view.members}
                today={today}
                view={viewSettings}
                issueCount={live.length}
                matchCount={matchCount}
                onChange={setViewSettings}
                onToday={() => setTodayRequest((n) => n + 1)}
                waiting={needs !== null}
              />
              )}
              <div key={needs ? `needs-${viewSettings.layout}` : showMain ? viewSettings.layout : 'empty'} className="flex min-h-0 min-w-0 flex-1 flex-col animate-in fade-in-0 duration-200">
              {pivot ? (
                <PivotView pivot={pivot} state={shown ?? view.state} members={view.members} today={today} form={pivotForm} look={lookProps} />
              ) : needs ? (
                <ViewNeeds
                  layout={viewSettings.layout}
                  needs={needs}
                  onSwitchOn={canEdit ? switchOn : undefined}
                  onOpenTable={canEdit ? () => setViewSettings((v) => ({ ...v, layout: 'table' })) : undefined}
                />
              ) : !showMain ? (
                <EmptyRoadmap onNewIssue={onNewIssue} />
              ) : viewSettings.layout === 'table' ? (
                <IssueTable
                  state={shown ?? view.state}
                  view={issueView}
                  members={view.members}
                  today={today}
                  onView={onIssueView}
                  canEdit={canEdit}
                  act={act}
                  said={view.said}
                  onOpenIssue={openIssue}
                  newIssue={newIssue}
                />
              ) : viewSettings.layout === 'gantt' ? (
                <Gantt
                  state={shown ?? view.state}
                  members={view.members}
                  view={issueView}
                  today={today}
                  onView={onIssueView}
                  canEdit={canEdit}
                  act={act}
                  onOpenIssue={openIssue}
                  todayRequest={todayRequest}
                  said={view.said}
                  newIssue={newIssue}
                />
              ) : viewSettings.layout === 'sprint' ? (
                <SprintView
                  state={shown ?? view.state}
                  view={issueView}
                  members={view.members}
                  me={account.id}
                  today={today}
                  canEdit={canEdit}
                  act={act}
                  onView={onIssueView}
                  onOpenIssue={openIssue}
                />
              ) : viewSettings.layout === 'checks' ? (
                <Checks report={checkReport} hasIssues={hasIssues} onOpen={openCheck} />
              ) : (
                <Matrix
                  state={shown ?? view.state}
                  view={issueView}
                  members={view.members}
                  today={today}
                  canEdit={canEdit}
                  onView={onIssueView}
                  onOpenIssue={openIssue}
                  onOpenFields={() => setViewSettings((v) => ({ ...v, layout: 'table' }))}
                />
              )}
              </div>
            </div>
          )}
          {view.state && !routeIssue && panelId && openIssueRow && (
            <IssuePanel
              roadmapId={id}
              issue={openIssueRow}
              roadmap={view.state.roadmap}
              fields={customFields}
              issues={live}
              members={view.members}
              canEdit={canEdit}
              act={act}
              repo={repo}
              look={lookProps}
              onClose={() => setPanelId(null)}
              onFullPage={() => go(`/r/${id}/${panelId}`)}
              onOpenIssue={openIssue}
            />
          )}
        </main>
      </ScreenBody>
    </div>
  )
}
