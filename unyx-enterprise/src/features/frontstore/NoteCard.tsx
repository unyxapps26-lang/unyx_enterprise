import { useState } from "react"
import type { DragEvent } from "react"
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  CircleDot,
  Clock3,
  Edit3,
  MoreHorizontal,
  Printer,
  Trash2,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatDateTimeBR } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { OperationalNote, OperationalNoteStatus } from "@/types/domain"
import { priorityLabel, printNote, statusLabel } from "./noteUtils"

const LONG_CONTENT = 140

const priorityClass: Record<OperationalNote["priority"], string> = {
  urgent: "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300",
  high: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  normal: "",
  low: "text-muted-foreground",
}

function primaryAction(status: OperationalNoteStatus) {
  if (status === "open") return { label: "Analisar", status: "in_review" as const, icon: Clock3 }
  if (status === "in_review") return { label: "Resolver", status: "resolved" as const, icon: CheckCircle2 }
  return { label: "Reabrir", status: "open" as const, icon: CircleDot }
}

export function NoteCard({
  note,
  overdue,
  pending,
  canWrite,
  canDelete,
  dragging,
  onDragStart,
  onDragEnd,
  onMove,
  onEdit,
  onDelete,
}: {
  note: OperationalNote
  overdue: boolean
  pending: boolean
  canWrite: boolean
  canDelete: boolean
  dragging: boolean
  onDragStart: (event: DragEvent<HTMLDivElement>) => void
  onDragEnd: () => void
  onMove: (status: OperationalNoteStatus) => void
  onEdit: () => void
  onDelete: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const action = primaryAction(note.status)
  const ActionIcon = action.icon
  const isLong = note.content.length > LONG_CONTENT || note.content.split("\n").length > 3

  return (
    <div
      draggable={canWrite}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        "rounded-lg border border-[color:var(--border-soft)] bg-[color:var(--bg-surface)] p-2.5 shadow-sm transition",
        canWrite && "cursor-grab active:cursor-grabbing hover:border-[color:var(--border-strong)]",
        dragging && "opacity-40",
        pending && "opacity-70",
        overdue && "border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-semibold leading-5 text-[color:var(--text-primary)]">
            {note.title}
          </h3>
          <p className="truncate text-[11px] text-[color:var(--text-muted)]">
            {note.user_profiles?.name ?? "Usuário"} · {formatDateTimeBR(note.created_at)}
            {note.branch_id ? null : " · Toda empresa"}
          </p>
        </div>
        {note.priority !== "normal" ? (
          <Badge variant="outline" className={cn("shrink-0 gap-1", priorityClass[note.priority])}>
            {note.priority === "urgent" ? <AlertTriangle className="size-3" /> : null}
            {priorityLabel[note.priority]}
          </Badge>
        ) : null}
      </div>

      <p
        className={cn(
          "mt-2 overflow-hidden whitespace-pre-wrap break-words text-xs leading-5 text-[color:var(--text-secondary)]",
          !expanded && "max-h-15"
        )}
      >
        {note.content}
      </p>
      {isLong ? (
        <button
          type="button"
          className="text-[11px] font-medium text-[color:var(--text-muted)] underline-offset-2 hover:underline"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? "Ver menos" : "Ver mais"}
        </button>
      ) : null}

      {note.status === "resolved" && (note.resolution_note || note.resolver?.name) ? (
        <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <span className="font-medium">
            Resolvida{note.resolver?.name ? ` por ${note.resolver.name}` : ""}
            {note.resolved_at ? ` em ${formatDateTimeBR(note.resolved_at)}` : ""}
          </span>
          {note.resolution_note ? (
            <p className="mt-0.5 whitespace-pre-wrap break-words">{note.resolution_note}</p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-2 flex items-center gap-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[11px] text-[color:var(--text-muted)]">
          {note.category ? (
            <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
              {note.category}
            </Badge>
          ) : null}
          {note.sectors?.name ? <span>{note.sectors.name}</span> : null}
          {note.due_at ? (
            <span
              className={cn(
                "inline-flex items-center gap-1",
                overdue && "font-semibold text-amber-700 dark:text-amber-200"
              )}
            >
              <Clock3 className="size-3" />
              {overdue ? "Atrasada · " : ""}
              {formatDateTimeBR(note.due_at)}
            </span>
          ) : null}
        </div>

        {canWrite && note.status !== "archived" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={pending}
            onClick={() => onMove(action.status)}
          >
            <ActionIcon className="size-3.5" />
            {action.label}
          </Button>
        ) : null}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="size-7"
              aria-label={`Mais ações para ${note.title}`}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {canWrite ? (
              <DropdownMenuItem onSelect={onEdit}>
                <Edit3 className="mr-2 size-4" />
                Editar
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => printNote(note)}>
              <Printer className="mr-2 size-4" />
              Imprimir
            </DropdownMenuItem>
            {canWrite ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Mover para</DropdownMenuLabel>
                {(Object.keys(statusLabel) as OperationalNoteStatus[])
                  .filter((status) => status !== note.status)
                  .map((status) => (
                    <DropdownMenuItem key={status} disabled={pending} onSelect={() => onMove(status)}>
                      {status === "archived" ? <Archive className="mr-2 size-4" /> : <span className="mr-2 size-4" />}
                      {statusLabel[status]}
                    </DropdownMenuItem>
                  ))}
              </>
            ) : null}
            {canDelete && note.status === "archived" ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onDelete}>
                  <Trash2 className="mr-2 size-4" />
                  Excluir
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
