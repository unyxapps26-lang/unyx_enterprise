import { useEffect, useMemo, useState } from "react"
import type { DragEvent } from "react"
import { AlertTriangle, Archive, CheckCircle2, CircleDot, Clock3, Plus, Search, StickyNote } from "lucide-react"

import { useAuth } from "@/app/providers/auth-context"
import { PageHeader } from "@/components/shared/PageHeader"
import { StateBlock } from "@/components/shared/StateBlock"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { MetricGrid } from "@/features/erp/ui"
import { localDateKey } from "@/features/operational/utils"
import {
  useArchivedNotes,
  useBranches,
  useDeleteOperationalNote,
  useNotesBoard,
  useUpdateOperationalNote,
} from "@/hooks/useUnyxData"
import { cn } from "@/lib/utils"
import { useAppStore } from "@/store/useAppStore"
import type { OperationalNote, OperationalNoteStatus, OperationalSupportPriority } from "@/types/domain"
import { NoteCard } from "./NoteCard"
import { NoteDialog, ResolveNoteDialog } from "./NoteDialogs"
import {
  isOverdue,
  knownCategories,
  matchesSearch,
  noteColumns,
  notePermissions,
  priorityLabel,
  sortNotes,
} from "./noteUtils"

const ARCHIVED_PAGE = 40

export function OperationalNotesPage() {
  const { profile } = useAuth()
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const permissions = useMemo(() => notePermissions(profile ?? null), [profile])
  const branches = useBranches()

  // Uma filial por vez: o quadro nunca mistura pendências de lojas diferentes.
  const [pickedBranchId, setPickedBranchId] = useState("")
  const branchPickerVisible = permissions.isAdmin && !selectedBranchId
  const boardBranchId = permissions.isAdmin
    ? selectedBranchId || pickedBranchId || branches.data?.[0]?.id || null
    : profile?.branch_id ?? null

  const [searchText, setSearchText] = useState("")
  const [priorityFilter, setPriorityFilter] = useState<OperationalSupportPriority | "all">("all")
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [archivedLimit, setArchivedLimit] = useState(ARCHIVED_PAGE)
  const [now, setNow] = useState(() => Date.now())
  const [dialog, setDialog] = useState<{ key: number; editing: OperationalNote | null } | null>(null)
  const [resolving, setResolving] = useState<OperationalNote | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<OperationalNote | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState<OperationalNoteStatus | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const board = useNotesBoard(boardBranchId)
  const archived = useArchivedNotes(boardBranchId, archivedLimit, showArchived)
  const updateNote = useUpdateOperationalNote()
  const deleteNote = useDeleteOperationalNote()

  const boardNotes = useMemo(() => board.data ?? [], [board.data])
  const allNotes = useMemo(
    () => [...boardNotes, ...(showArchived ? archived.data ?? [] : [])],
    [archived.data, boardNotes, showArchived]
  )
  const categories = useMemo(() => knownCategories(allNotes), [allNotes])

  const metrics = useMemo(() => {
    const today = localDateKey()
    const pending = boardNotes.filter((note) => note.status === "open" || note.status === "in_review")
    return {
      pending: pending.length,
      overdue: pending.filter((note) => isOverdue(note, now)).length,
      urgent: pending.filter((note) => note.priority === "urgent").length,
      resolvedToday: boardNotes.filter(
        (note) =>
          note.status === "resolved" &&
          note.resolved_at &&
          localDateKey(new Date(note.resolved_at)) === today
      ).length,
    }
  }, [boardNotes, now])

  const filteredNotes = useMemo(
    () =>
      allNotes.filter((note) => {
        if (priorityFilter !== "all" && note.priority !== priorityFilter) return false
        if (onlyOverdue && !isOverdue(note, now)) return false
        return matchesSearch(note, searchText.trim())
      }),
    [allNotes, now, onlyOverdue, priorityFilter, searchText]
  )

  const visibleColumns = noteColumns.filter(
    (column) => column.status !== "archived" || showArchived || draggingId !== null
  )
  const hasFilter = Boolean(searchText.trim() || priorityFilter !== "all" || onlyOverdue)

  function moveNote(note: OperationalNote, status: OperationalNoteStatus) {
    if (note.status === status) return
    // Resolver pede o que foi feito antes de mover.
    if (status === "resolved") {
      setResolving(note)
      return
    }
    updateNote.mutate({ noteId: note.id, values: { status } })
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>, status: OperationalNoteStatus) {
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
    setDragOverStatus(status)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>, status: OperationalNoteStatus) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setDragOverStatus((current) => (current === status ? null : current))
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, status: OperationalNoteStatus) {
    event.preventDefault()
    const noteId = event.dataTransfer.getData("text/plain") || draggingId
    const note = allNotes.find((item) => item.id === noteId)
    setDraggingId(null)
    setDragOverStatus(null)
    if (note && permissions.canWrite(note)) moveNote(note, status)
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteNote.mutateAsync(deleteTarget.id)
    } catch {
      return // o aviso já aparece no canto da tela
    }
    setDeleteTarget(null)
  }

  const pendingNoteId = updateNote.isPending ? updateNote.variables?.noteId : null

  return (
    <>
      <PageHeader
        large
        title="Anotações"
        description="Pendências, ocorrências e lembretes operacionais para fiscais de frente de loja."
        action={
          permissions.canCreate && boardBranchId ? (
            <Button onClick={() => setDialog((current) => ({ key: (current?.key ?? 0) + 1, editing: null }))}>
              <Plus className="size-4" />
              Nova anotação
            </Button>
          ) : undefined
        }
      />

      <div className="space-y-4 p-4 sm:p-5">
        {!boardBranchId ? (
          <StateBlock
            title={permissions.isAdmin ? "Nenhuma filial cadastrada" : "Usuário sem filial"}
            description={
              permissions.isAdmin
                ? "Cadastre uma filial para registrar anotações."
                : "Peça ao administrador para vincular seu usuário a uma filial."
            }
          />
        ) : (
          <>
            <MetricGrid
              metrics={[
                {
                  title: "Pendentes",
                  value: metrics.pending,
                  detail: "Em aberto e em análise",
                  icon: <CircleDot />,
                },
                {
                  title: "Atrasadas",
                  value: metrics.overdue,
                  detail: "Pendentes com prazo vencido",
                  icon: <Clock3 />,
                  tone: metrics.overdue > 0 ? "warning" : "",
                },
                {
                  title: "Urgentes",
                  value: metrics.urgent,
                  detail: "Pendentes com prioridade urgente",
                  icon: <AlertTriangle />,
                  tone: metrics.urgent > 0 ? "danger" : "",
                },
                {
                  title: "Resolvidas hoje",
                  value: metrics.resolvedToday,
                  detail: "Marcadas como resolvidas hoje",
                  icon: <CheckCircle2 />,
                },
              ]}
            />

            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-[color:var(--bg-surface)] p-2 shadow-sm">
              {branchPickerVisible ? (
                <Select
                  aria-label="Filial do quadro"
                  className="w-full sm:w-48"
                  value={boardBranchId}
                  onValueChange={setPickedBranchId}
                  options={(branches.data ?? []).map((branch) => ({ value: branch.id, label: branch.name }))}
                />
              ) : null}
              <label className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Buscar anotação..."
                  aria-label="Buscar anotação"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                />
              </label>
              <Select
                aria-label="Filtrar por prioridade"
                className="w-full sm:w-44"
                value={priorityFilter}
                onValueChange={(value) => setPriorityFilter(value as OperationalSupportPriority | "all")}
                options={[
                  { value: "all", label: "Todas as prioridades" },
                  ...(Object.keys(priorityLabel) as OperationalSupportPriority[]).map((priority) => ({
                    value: priority,
                    label: priorityLabel[priority],
                  })),
                ]}
              />
              <Button
                type="button"
                size="sm"
                variant={onlyOverdue ? "default" : "outline"}
                aria-pressed={onlyOverdue}
                onClick={() => setOnlyOverdue((current) => !current)}
              >
                <Clock3 className="size-3.5" />
                Atrasadas ({metrics.overdue})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={showArchived ? "default" : "outline"}
                aria-pressed={showArchived}
                className="sm:ml-auto"
                onClick={() => setShowArchived((current) => !current)}
              >
                <Archive className="size-3.5" />
                {showArchived ? "Ocultar arquivadas" : "Ver arquivadas"}
              </Button>
            </div>

            {board.isLoading ? (
              <StateBlock type="loading" title="Carregando anotações" />
            ) : board.isError ? (
              <StateBlock type="error" title="Erro ao carregar anotações" description={board.error.message} />
            ) : allNotes.length === 0 ? (
              <StateBlock
                title="Nenhuma anotação"
                description="Registre pendências, ocorrências e orientações para a frente de loja."
              />
            ) : filteredNotes.length === 0 && hasFilter ? (
              <StateBlock
                title="Nenhuma anotação neste filtro"
                description="Ajuste a busca, a prioridade ou o filtro de atrasadas."
              />
            ) : (
              <div
                className={cn(
                  "grid items-start gap-3",
                  visibleColumns.length === 3 && "lg:grid-cols-3",
                  visibleColumns.length >= 4 && "lg:grid-cols-2 2xl:grid-cols-4"
                )}
              >
                {visibleColumns.map((column) => {
                  const Icon = column.icon
                  const columnNotes = sortNotes(
                    filteredNotes.filter((note) => note.status === column.status),
                    now
                  )
                  return (
                    <section
                      key={column.status}
                      className="overflow-hidden rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--bg-surface-soft)] shadow-sm"
                    >
                      <div className="flex h-11 items-center justify-between gap-2 border-b border-[color:var(--border-soft)] px-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md", column.tone)}>
                            <Icon className="size-3.5" />
                          </span>
                          <span className="truncate text-sm font-semibold text-[color:var(--text-primary)]">
                            {column.title}
                          </span>
                        </div>
                        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", column.tone)}>
                          {columnNotes.length}
                        </span>
                      </div>

                      <div
                        className={cn(
                          "min-h-40 space-y-2 p-2 transition-colors",
                          dragOverStatus === column.status && "bg-[color:var(--bg-surface)]"
                        )}
                        onDragOver={(event) => handleDragOver(event, column.status)}
                        onDragLeave={(event) => handleDragLeave(event, column.status)}
                        onDrop={(event) => handleDrop(event, column.status)}
                      >
                        {column.status === "archived" && archived.isLoading ? (
                          <p className="py-6 text-center text-xs text-[color:var(--text-muted)]">Carregando...</p>
                        ) : columnNotes.length === 0 ? (
                          <div className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[color:var(--border-soft)] text-center text-xs text-[color:var(--text-muted)]">
                            <StickyNote className="size-4 opacity-50" />
                            <span>{draggingId ? "Solte aqui" : column.empty}</span>
                          </div>
                        ) : (
                          columnNotes.map((note) => (
                            <NoteCard
                              key={note.id}
                              note={note}
                              overdue={isOverdue(note, now)}
                              pending={pendingNoteId === note.id}
                              canWrite={permissions.canWrite(note)}
                              canDelete={permissions.canDelete(note)}
                              dragging={draggingId === note.id}
                              onDragStart={(event) => {
                                setDraggingId(note.id)
                                event.dataTransfer.effectAllowed = "move"
                                event.dataTransfer.setData("text/plain", note.id)
                              }}
                              onDragEnd={() => {
                                setDraggingId(null)
                                setDragOverStatus(null)
                              }}
                              onMove={(status) => moveNote(note, status)}
                              onEdit={() => setDialog((current) => ({ key: (current?.key ?? 0) + 1, editing: note }))}
                              onDelete={() => setDeleteTarget(note)}
                            />
                          ))
                        )}
                        {column.status === "archived" && (archived.data ?? []).length >= archivedLimit ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="w-full"
                            disabled={archived.isFetching}
                            onClick={() => setArchivedLimit((current) => current + ARCHIVED_PAGE)}
                          >
                            {archived.isFetching ? "Carregando..." : "Carregar mais arquivadas"}
                          </Button>
                        ) : null}
                      </div>
                    </section>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      {dialog && boardBranchId ? (
        <NoteDialog
          key={dialog.key}
          editing={dialog.editing}
          boardBranchId={boardBranchId}
          permissions={permissions}
          categories={categories}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {resolving ? <ResolveNoteDialog note={resolving} onClose={() => setResolving(null)} /> : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir anotação</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Deseja excluir permanentemente "{deleteTarget?.title}"? Esta ação não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={deleteNote.isPending} onClick={() => void confirmDelete()}>
              {deleteNote.isPending ? "Excluindo..." : "Excluir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
