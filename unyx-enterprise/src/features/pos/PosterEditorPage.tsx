import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpToLine,
  Barcode,
  Brush,
  Bold,
  ChevronDown,
  Building2,
  ChevronUp,
  ListOrdered,
  Download,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  FileImage,
  Grid3X3,
  ChevronLeft,
  ChevronRight,
  ImageDown,
  ImagePlus,
  Italic,
  Layers3,
  LoaderCircle,
  Lock,
  Maximize2,
  Move,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Redo2,
  RotateCcw,
  Wand2,
  Ruler,
  Square,
  Star,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
  MoreHorizontal,
  CopyPlus,
  ClipboardPaste,
  Strikethrough,
} from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react"
import { toast } from "sonner"
import { useAuth } from "@/app/providers/auth-context"
import { useConfirmDialog } from "@/components/shared/ConfirmDialog"
import { PageHeader } from "@/components/shared/PageHeader"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select } from "@/components/ui/select"
import { TemplateCardMenu, SyncBadge } from "@/features/pos/PosterEditorWidgets"
import { PosterProductPicker } from "@/features/pos/PosterProductPicker"
import { PosterQueuePanel } from "@/features/pos/PosterQueuePanel"
import { PosterPdfDialog } from "@/features/pos/PosterPdfDialog"
import { buildPrintPdf, paperSizeMm, sheetImposition, type PdfOptions } from "@/features/pos/posterPdf"
import { PosterVersionsPanel } from "@/features/pos/PosterVersionsPanel"
import { StyleGroup, StyleSlider } from "@/features/pos/StyleSlider"
import { colorLabel, colorName } from "@/features/pos/colorNames"
import {
  AssetStorageUnavailableError,
  createAssetCache,
  supabaseAssetStore,
} from "@/features/pos/posterAssets"
import { analyzeTemplateImage, type AutoLayoutPreset } from "@/features/pos/posterAutoLayout"
import {
  DEFAULT_DOCUMENT_SETTINGS,
  documentGeometry,
  logicalPxToPt,
  cloudWorkspaceWins,
  PAPER_SIZES_MM,
  ptToLogicalPx,
  rasterDimensions,
  writeSyncMarker,
  type PosterDocumentSettings,
  type PosterGeometry,
  type PosterSyncMarker,
} from "@/features/pos/posterEditorCore"
import {
  barcodeDataUrl,
  brushPath,
  createCustomElement,
  type CustomElementKind,
  type PosterCustomElement,
} from "@/features/pos/posterEditorElements"
import {
  FIELD_KEYS,
  type PosterFieldKey,
  type EditorTab,
  type FontWeight,
  type TextAlign,
  type PosterFields,
  type PosterFieldStyle,
  type PosterStyles,
  type EditorElementId,
  type ElementBounds,
  type ResizeCorner,
  type TransformMode,
  type TransformSession,
  type SmartGuides,
  type PosterTemplate,
  EXPECTED_TEMPLATE_NAMES,
  DEFAULT_CANVAS,
  DEFAULT_FIELDS,
  FIELD_META,
  FONT_OPTIONS,
  BRAND_COLORS,
  DEFAULT_STYLES,
  POSITION_MIN,
  POSITION_MAX,
  cloneStyles,
  keepLockedStyles,
  normalizeFields,
  normalizeLayerOrders,
  normalizeQueueItem,
  normalizeStylesByTemplate,
  isPosterFieldKey,
  type PosterSnapshot,
  type PosterQueueItem,
  type PosterWorkspaceSnapshot,
  type SavedPosterVersion,
  MAX_SAVED_VERSIONS,
  VERSION_THUMBNAIL_WIDTH,
  POSTER_DRAFT_STORAGE_KEY,
  POSTER_VERSIONS_STORAGE_KEY,
  POSTER_QUICK_COLORS_STORAGE_KEY,
  POSTER_SYNC_STORAGE_KEY,
  MAX_QUICK_COLORS,
  readStoredValue,
  roundTo,
  deriveStyles,
  deriveFields,
  cloneSnapshot,
} from "@/features/pos/posterModel"
import { centsRuns, linkedCentsStyle } from "@/features/pos/posterPrice"
import {
  createSharedTemplate,
  deleteSharedTemplate,
  isSharedTemplateId,
  listSharedTemplates,
  sharedTemplateId,
  sharedTemplatePermissions,
  sharedTemplatesBranchId,
  updateSharedTemplateLayout,
  type SharedTemplateLayout,
} from "@/features/pos/posterShared"
import {
  posterFromProduct,
  postersFromRows,
  sheetTemplateCsv,
  type SheetPoster,
} from "@/features/pos/posterSheet"
import {
  textLayout,
  fitFontSize,
  anchorShiftPct,
  buildPosterSvg,
  downloadBlob,
  rasterizeSvg,
  strikeSegments,
} from "@/features/pos/posterSvg"
import {
  readFileDataUrl,
  readImageSize,
  cleanTemplateName,
  templateFromFile,
  loadPublicTemplates,
  fileSegment,
} from "@/features/pos/posterTemplates"
import { useBranches } from "@/hooks/useUnyxData"
import { branchDisplayLabel } from "@/lib/branchLabels"
import { parseSpreadsheet } from "@/lib/spreadsheet"
import { useAppStore } from "@/store/useAppStore"
import type { Product, UserProfile } from "@/types/domain"
import { useQuery, useQueryClient } from "@tanstack/react-query"

export function PosterEditorPage() {
  const { session, profile } = useAuth()
  const storageScope = session?.user.id ?? "anonymous"

  return (
    <PosterEditorWorkspace
      key={storageScope}
      storageScope={storageScope}
      organizationId={profile?.organization_id ?? null}
      profile={profile ?? null}
    />
  )
}

function PosterEditorWorkspace({
  storageScope,
  organizationId,
  profile,
}: {
  storageScope: string
  organizationId: string | null
  profile: UserProfile | null
}) {
  const draftStorageKey = `${POSTER_DRAFT_STORAGE_KEY}:${storageScope}`
  const versionsStorageKey = `${POSTER_VERSIONS_STORAGE_KEY}:${storageScope}`
  const syncStorageKey = `${POSTER_SYNC_STORAGE_KEY}:${storageScope}`
  const [draftSeed] = useState(() =>
    readStoredValue<PosterSnapshot & { queue?: PosterQueueItem[] }>(draftStorageKey)
  )
  // Biblioteca pública + templates importados por este usuário (os da filial vêm à parte).
  const [ownTemplates, setTemplates] = useState<PosterTemplate[]>(() => draftSeed?.uploadedTemplates ?? [])
  const [uploadedTemplates, setUploadedTemplates] = useState<PosterTemplate[]>(() => draftSeed?.uploadedTemplates ?? [])
  const [templatesLoading, setTemplatesLoading] = useState(true)
  const [cloudStatus, setCloudStatus] = useState<"loading" | "ready" | "error" | "local">(storageScope === "anonymous" || !organizationId ? "local" : "loading")
  const [cloudMessage, setCloudMessage] = useState<string | null>(null)
  const [cloudSaving, setCloudSaving] = useState(false)
  const assetCacheRef = useRef<ReturnType<typeof createAssetCache> | null>(null)
  const assetCache = async () => {
    assetCacheRef.current ??= createAssetCache(await supabaseAssetStore())
    return assetCacheRef.current
  }

  // ---- Templates da filial: uma filial por vez, como nas demais telas operacionais ----
  const queryClient = useQueryClient()
  const sharedPermissions = sharedTemplatePermissions(profile)
  const branches = useBranches()
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const [pickedBranchId, setPickedBranchId] = useState<string | null>(null)
  const sharedBranchId = sharedTemplatesBranchId({
    isAdmin: sharedPermissions.isAdmin,
    ownBranchId: sharedPermissions.ownBranchId,
    selectedBranchId,
    pickedBranchId,
    firstBranchId: branches.data?.[0]?.id ?? null,
  })
  const canManageShared = sharedPermissions.canManage(sharedBranchId)
  const sharedQueryKey = ["poster-shared-templates", organizationId, sharedBranchId] as const
  const sharedQuery = useQuery({
    queryKey: sharedQueryKey,
    enabled: Boolean(organizationId && sharedBranchId && storageScope !== "anonymous"),
    queryFn: async () => {
      const rows = await listSharedTemplates(organizationId!, sharedBranchId!)
      if (!rows) return null
      const cache = await assetCache()
      const loaded = await Promise.allSettled(
        rows.map(async (row) => ({
          row,
          template: {
            id: sharedTemplateId(row.id),
            name: row.name,
            width: row.width,
            height: row.height,
            dataUrl: await cache.get(row.image_path),
          } satisfies PosterTemplate,
          layout: await cache.hydrate(row.layout),
        }))
      )
      return loaded.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))
    },
  })
  // null = tabela ainda não criada no banco: a parte da filial não aparece.
  const sharedAvailable = sharedQuery.data !== null && sharedQuery.isSuccess && Boolean(sharedBranchId)
  const sharedEntries = useMemo(() => sharedQuery.data ?? [], [sharedQuery.data])
  const sharedEntryFor = (templateId: string) =>
    sharedEntries.find((entry) => entry.template.id === templateId) ?? null
  const templates = useMemo(
    () => [...ownTemplates, ...sharedEntries.map((entry) => entry.template)],
    [ownTemplates, sharedEntries]
  )
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(draftSeed?.activeTemplateId ?? null)
  // A lista de templates só ocupa espaço enquanto é usada: recolhe ao escolher um template.
  const [templatesPanelOpen, setTemplatesPanelOpen] = useState(!draftSeed?.activeTemplateId)
  const [fields, setFields] = useState<PosterFields>(
    draftSeed?.fields ? normalizeFields(draftSeed.fields) : { ...DEFAULT_FIELDS }
  )
  const [stylesByTemplate, setStylesByTemplate] = useState<Record<string, PosterStyles>>(
    () => normalizeStylesByTemplate(draftSeed?.stylesByTemplate)
  )
  const [customElementsByTemplate, setCustomElementsByTemplate] = useState<
    Record<string, PosterCustomElement[]>
  >(draftSeed?.customElementsByTemplate ?? {})
  const [layerOrderByTemplate, setLayerOrderByTemplate] = useState<
    Record<string, EditorElementId[]>
  >(draftSeed?.layerOrderByTemplate ?? {})
  const [documentSettings, setDocumentSettings] = useState<PosterDocumentSettings>(
    { ...DEFAULT_DOCUMENT_SETTINGS, ...draftSeed?.documentSettings }
  )
  const [savedVersions, setSavedVersions] = useState<SavedPosterVersion[]>(
    () => readStoredValue<SavedPosterVersion[]>(versionsStorageKey) ?? []
  )
  // Libera as travas só para organizar: não altera o cadeado de cada elemento.
  const [locksReleased, setLocksReleased] = useState(false)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [historyState, setHistoryState] = useState({ undo: 0, redo: 0 })
  const [exporting, setExporting] = useState<"png" | "pdf" | null>(null)
  const [selectedField, setSelectedField] = useState<PosterFieldKey>("produto")
  const [selectedIds, setSelectedIds] = useState<EditorElementId[]>(["produto"])
  const [transforming, setTransforming] = useState(false)
  const [smartGuides, setSmartGuides] = useState<SmartGuides>({})
  const [copiedStyle, setCopiedStyle] = useState<PosterFieldStyle | null>(null)
  const [imageReplaceTargetId, setImageReplaceTargetId] = useState<string | null>(null)
  const [clipboardCount, setClipboardCount] = useState(0)
  const [spacePressed, setSpacePressed] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const [tab, setTab] = useState<EditorTab>("fields")
  const quickColorsStorageKey = `${POSTER_QUICK_COLORS_STORAGE_KEY}:${storageScope}`
  const [quickColors, setQuickColors] = useState<string[]>(() => {
    const stored = readStoredValue<string[]>(quickColorsStorageKey)
    return Array.isArray(stored) && stored.every((color) => typeof color === "string")
      ? stored
      : [...BRAND_COLORS]
  })
  const [newQuickColor, setNewQuickColor] = useState("#F8B80A")
  const [sheetTemplateId, setSheetTemplateId] = useState("")
  const [importingSheet, setImportingSheet] = useState(false)
  const [queue, setQueue] = useState<PosterQueueItem[]>(() =>
    Array.isArray(draftSeed?.queue) ? draftSeed.queue.map(normalizeQueueItem) : []
  )
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null)
  const [zoomPercent, setZoomPercent] = useState(0)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const transformRef = useRef<TransformSession | null>(null)
  const panRef = useRef<{ clientX: number; clientY: number; scrollLeft: number; scrollTop: number } | null>(null)
  const clipboardRef = useRef<PosterCustomElement[]>([])
  const historyRef = useRef<PosterSnapshot[]>([])
  const futureRef = useRef<PosterSnapshot[]>([])
  const activeTemplate =
    templates.find((template) => template.id === activeTemplateId) ?? null
  const geometry = useMemo(
    () => documentGeometry(documentSettings, DEFAULT_CANVAS.width),
    [documentSettings]
  )
  const width = geometry.logicalWidth
  const height = geometry.logicalHeight
  const baseStyles =
    (activeTemplate ? stylesByTemplate[activeTemplate.id] : null) ?? DEFAULT_STYLES
  // Com "Centavos a 50%" ligado, o tamanho dos centavos segue o "R$ inteiro" (metade);
  // a posição e as demais propriedades continuam independentes.
  const centsLinked = documentSettings.priceCentsReduced
  const styles = useMemo<PosterStyles>(
    () => deriveStyles(baseStyles, centsLinked),
    [baseStyles, centsLinked]
  )
  // Texto exibido: os centavos aparecem com a vírgula na frente.
  const displayFields = useMemo<PosterFields>(() => deriveFields(fields), [fields])
  const layerOrder =
    (activeTemplate ? layerOrderByTemplate[activeTemplate.id] : null) ?? [...FIELD_KEYS]
  const customElements = activeTemplate
    ? customElementsByTemplate[activeTemplate.id] ?? []
    : []
  const primarySelectedId = selectedIds.at(-1) ?? selectedField
  const selectedCustomElement = customElements.find(
    (element) => element.id === primarySelectedId
  ) ?? null
  const selectedStyle = styles[selectedField]
  const canEditStyle = Boolean(activeTemplate)
  const outputSize = rasterDimensions(documentSettings)
  // Faixa do tamanho da fonte proporcional à largura do papel (A4: 6 a 500 pt; A1 e A6 acompanham).
  const pageWidthPt = (geometry.totalWidthMm / 25.4) * 72
  const fontSizeRangePt = {
    min: Math.max(2, Math.round(pageWidthPt * 0.0098)),
    max: Math.round(pageWidthPt * 0.817),
  }
  const backgroundAspectRatio =
    documentSettings.backgroundFit === "stretch"
      ? "none"
      : documentSettings.backgroundFit === "contain"
        ? "xMidYMid meet"
        : "xMidYMid slice"
  const backgroundWidth = width * documentSettings.backgroundScale
  const backgroundHeight = height * documentSettings.backgroundScale
  const backgroundX =
    (width - backgroundWidth) / 2 + (documentSettings.backgroundOffsetX / 100) * width
  const backgroundY =
    (height - backgroundHeight) / 2 + (documentSettings.backgroundOffsetY / 100) * height
  const gridWidth = 5 * geometry.mmToLogical
  const gridHeight = 5 * geometry.mmToLogical
  const selectedFontPt = Math.max(1, Math.round(logicalPxToPt(selectedStyle.fontSize, geometry)))
  const lowResolution = Boolean(
    activeTemplate &&
      (activeTemplate.width < outputSize.width * 0.8 ||
        activeTemplate.height < outputSize.height * 0.8)
  )
  const allElementBounds = layerOrder.flatMap((id): ElementBounds[] => {
    if (isPosterFieldKey(id)) {
      const style = styles[id]
      const layout = textLayout(displayFields[id], style, width)
      return [{
        id,
        x: style.x + anchorShiftPct(style, layout.width, width),
        y: style.y,
        width: Math.max(1, (layout.width / width) * 100),
        height: Math.max(1, (layout.height / height) * 100),
        rotation: style.rotation,
        opacity: style.opacity,
        locked: style.locked && !locksReleased,
      }]
    }
    const custom = customElements.find((element) => element.id === id)
    return custom
      ? [{
          id,
          x: custom.x,
          y: custom.y,
          width: custom.width,
          height: custom.height,
          rotation: custom.rotation,
          opacity: custom.opacity,
          locked: custom.locked && !locksReleased,
        }]
      : []
  })
  const primaryBounds = allElementBounds.find((bounds) => bounds.id === primarySelectedId) ?? null
  const selectedBounds = allElementBounds.filter((bounds) => selectedIds.includes(bounds.id))
  const selectionGroupBounds = selectedBounds.length
    ? {
        left: Math.min(...selectedBounds.map((bounds) => bounds.x - bounds.width / 2)),
        right: Math.max(...selectedBounds.map((bounds) => bounds.x + bounds.width / 2)),
        top: Math.min(...selectedBounds.map((bounds) => bounds.y - bounds.height / 2)),
        bottom: Math.max(...selectedBounds.map((bounds) => bounds.y + bounds.height / 2)),
      }
    : null
  const templatesPanelVisible = templatesPanelOpen || !activeTemplate

  const currentSnapshot = useMemo<PosterSnapshot>(() => ({
    fields: { ...fields },
    stylesByTemplate: structuredClone(stylesByTemplate),
    customElementsByTemplate: structuredClone(customElementsByTemplate),
    layerOrderByTemplate: structuredClone(layerOrderByTemplate),
    documentSettings: { ...documentSettings },
    activeTemplateId,
    uploadedTemplates,
  }), [activeTemplateId, customElementsByTemplate, documentSettings, fields, layerOrderByTemplate, stylesByTemplate, uploadedTemplates])

  const currentWorkspaceSnapshot = useMemo<PosterWorkspaceSnapshot>(() => ({
    ...currentSnapshot,
    activeTemplateId,
    uploadedTemplates: uploadedTemplates.map(({ id, name, width, height, dataUrl }) => ({ id, name, width, height, dataUrl })),
    queue,
    quickColors,
    versions: savedVersions,
  }), [activeTemplateId, currentSnapshot, queue, quickColors, savedVersions, uploadedTemplates])

  const checkpoint = () => {
    historyRef.current = [...historyRef.current.slice(-39), cloneSnapshot(currentSnapshot)]
    futureRef.current = []
    setHistoryState({ undo: historyRef.current.length, redo: 0 })
  }

  // Sliders gravam um único ponto de histórico por arraste (ou por tecla), não um por
  // movimento; assim "Desfazer" volta ao valor anterior ao arraste e o histórico não enche.
  const sliderHistory = {
    onPointerDown: () => checkpoint(),
    onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (
        !event.repeat &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(
          event.key
        )
      ) {
        checkpoint()
      }
    },
  }

  const { confirm, confirmDialog } = useConfirmDialog()

  const restoreSnapshot = (snapshot: PosterSnapshot) => {
    setFields(normalizeFields(snapshot.fields))
    setStylesByTemplate(normalizeStylesByTemplate(snapshot.stylesByTemplate))
    setCustomElementsByTemplate(structuredClone(snapshot.customElementsByTemplate ?? {}))
    setLayerOrderByTemplate(normalizeLayerOrders(snapshot.layerOrderByTemplate, snapshot.customElementsByTemplate))
    setDocumentSettings({ ...DEFAULT_DOCUMENT_SETTINGS, ...snapshot.documentSettings })
    if (snapshot.uploadedTemplates) {
      setUploadedTemplates(snapshot.uploadedTemplates)
      const savedTemplates = snapshot.uploadedTemplates
      setTemplates((current) => [...current, ...savedTemplates.filter((item) => !current.some((existing) => existing.id === item.id))])
    }
    if (snapshot.activeTemplateId) setActiveTemplateId(snapshot.activeTemplateId)
    transformRef.current = null
    setTransforming(false)
    setSmartGuides({})
  }

  const undo = () => {
    const previous = historyRef.current.at(-1)
    if (!previous) return
    futureRef.current = [cloneSnapshot(currentSnapshot), ...futureRef.current].slice(0, 40)
    historyRef.current = historyRef.current.slice(0, -1)
    restoreSnapshot(previous)
    setHistoryState({ undo: historyRef.current.length, redo: futureRef.current.length })
  }

  const redo = () => {
    const next = futureRef.current[0]
    if (!next) return
    historyRef.current = [...historyRef.current.slice(-39), cloneSnapshot(currentSnapshot)]
    futureRef.current = futureRef.current.slice(1)
    restoreSnapshot(next)
    setHistoryState({ undo: historyRef.current.length, redo: futureRef.current.length })
  }

  // Template da filial aberto pela primeira vez: começa com o layout salvo pela filial.
  const seedSharedLayout = (templateId: string, force = false) => {
    const entry = sharedEntryFor(templateId)
    if (!entry || (!force && stylesByTemplate[templateId])) return
    const layout = entry.layout
    setStylesByTemplate((current) => ({
      ...current,
      [templateId]: normalizeStylesByTemplate({ [templateId]: layout.styles as PosterStyles })[templateId],
    }))
    const elements = Array.isArray(layout.customElements) ? (layout.customElements as PosterCustomElement[]) : []
    setCustomElementsByTemplate((current) => ({ ...current, [templateId]: structuredClone(elements) }))
    setLayerOrderByTemplate((current) => ({
      ...current,
      [templateId]: normalizeLayerOrders({ [templateId]: layout.layerOrder ?? [] }, { [templateId]: elements })[templateId],
    }))
    if (typeof layout.priceCentsReduced === "boolean") {
      setDocumentSettings((current) => ({ ...current, priceCentsReduced: Boolean(layout.priceCentsReduced) }))
    }
  }

  const selectTemplate = (templateId: string) => {
    seedSharedLayout(templateId)
    setActiveTemplateId(templateId)
    setZoomPercent(0)
    setSelectedIds(["produto"])
    setSelectedField("produto")
    transformRef.current = null
    setTransforming(false)
  }

  const deleteUploadedTemplate = async (template: PosterTemplate) => {
    if (!uploadedTemplates.some((item) => item.id === template.id)) return
    const queued = queue.filter((item) => item.templateId === template.id).length
    const confirmed = await confirm({
      title: `Excluir o template "${template.name}"?`,
      description:
        queued > 0
          ? `${queued} ${queued === 1 ? "cartaz da fila usa" : "cartazes da fila usam"} este template e ${queued === 1 ? "sairá" : "sairão"} da fila.`
          : "O template importado sai da lista. Os demais cartazes não mudam.",
      confirmLabel: "Excluir template",
      destructive: true,
    })
    if (!confirmed) return

    if (queued > 0) {
      setQueue((current) => current.filter((item) => item.templateId !== template.id))
      if (queue.some((item) => item.id === editingQueueId && item.templateId === template.id)) {
        setEditingQueueId(null)
      }
    }
    const remainingTemplates = templates.filter((item) => item.id !== template.id)
    setUploadedTemplates((current) => current.filter((item) => item.id !== template.id))
    setTemplates((current) => current.filter((item) => item.id !== template.id))
    setStylesByTemplate((current) => {
      const next = { ...current }
      delete next[template.id]
      return next
    })
    setLayerOrderByTemplate((current) => {
      const next = { ...current }
      delete next[template.id]
      return next
    })
    setCustomElementsByTemplate((current) => {
      const next = { ...current }
      delete next[template.id]
      return next
    })

    if (activeTemplateId === template.id) {
      const nextTemplate = remainingTemplates[0]
      if (nextTemplate) selectTemplate(nextTemplate.id)
      else {
        setActiveTemplateId(null)
        setSelectedIds([])
        setTransforming(false)
      }
    }
    toast.success("Template importado excluído.")
  }

  const templateLayout = (templateId: string): SharedTemplateLayout => ({
    styles: stylesByTemplate[templateId] ?? cloneStyles(templateId),
    customElements: customElementsByTemplate[templateId] ?? [],
    layerOrder: layerOrderByTemplate[templateId] ?? [...FIELD_KEYS],
    priceCentsReduced: documentSettings.priceCentsReduced,
  })

  const refreshShared = () => queryClient.invalidateQueries({ queryKey: sharedQueryKey })

  const shareTemplate = async (template: PosterTemplate) => {
    if (!organizationId || !sharedBranchId || !profile) return
    const branchName = branches.data?.find((branch) => branch.id === sharedBranchId)?.name ?? "filial"
    if (sharedEntries.some((entry) => entry.row.name.toLocaleLowerCase("pt-BR") === template.name.toLocaleLowerCase("pt-BR"))) {
      toast.error(`Já existe "${template.name}" na ${branchName}. Abra o da filial e use "Salvar layout na filial".`)
      return
    }
    const confirmed = await confirm({
      title: `Compartilhar "${template.name}" com a ${branchName}?`,
      description: "Todos da filial passam a ver este template com o layout atual (posições, estilos e elementos).",
      confirmLabel: "Compartilhar",
    })
    if (!confirmed) return
    try {
      const cache = await assetCache()
      const folder = `${organizationId}/branches/${sharedBranchId}`
      const imagePath = await cache.put(template.dataUrl, folder)
      const layout = await cache.dehydrate(templateLayout(template.id), folder)
      await createSharedTemplate({
        organization_id: organizationId,
        branch_id: sharedBranchId,
        name: template.name.slice(0, 80),
        image_path: imagePath,
        width: Math.round(template.width),
        height: Math.round(template.height),
        layout,
        created_by: profile.id,
      })
      await refreshShared()
      toast.success(`"${template.name}" agora aparece para a ${branchName}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível compartilhar o template.")
    }
  }

  const saveSharedLayout = async (templateId: string) => {
    const entry = sharedEntryFor(templateId)
    if (!entry || !organizationId) return
    const confirmed = await confirm({
      title: `Salvar o layout de "${entry.row.name}" na filial?`,
      description: "O layout atual passa a ser o padrão deste template para todos da filial.",
      confirmLabel: "Salvar na filial",
    })
    if (!confirmed) return
    try {
      const cache = await assetCache()
      const layout = await cache.dehydrate(templateLayout(templateId), `${organizationId}/branches/${entry.row.branch_id}`)
      await updateSharedTemplateLayout(entry.row.id, layout)
      await refreshShared()
      toast.success("Layout salvo na filial.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o layout.")
    }
  }

  const removeSharedTemplate = async (templateId: string) => {
    const entry = sharedEntryFor(templateId)
    if (!entry) return
    const confirmed = await confirm({
      title: `Excluir "${entry.row.name}" da filial?`,
      description: "O template deixa de aparecer para todos da filial. Cartazes da fila com ele ficam de fora do PDF.",
      confirmLabel: "Excluir da filial",
      destructive: true,
    })
    if (!confirmed) return
    try {
      await deleteSharedTemplate(entry.row)
      if (activeTemplateId === templateId) {
        const next = templates.find((item) => item.id !== templateId)
        if (next) selectTemplate(next.id)
      }
      await refreshShared()
      toast.success("Template excluído da filial.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir o template.")
    }
  }

  const zoomIn = () => {
    setZoomPercent((current) => (current === 0 ? 60 : Math.min(240, current + 10)))
  }

  const zoomOut = () => {
    setZoomPercent((current) => (current === 0 ? 40 : Math.max(20, current - 10)))
  }

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ""
    if (files.length === 0) return

    const results = await Promise.allSettled(files.map(templateFromFile))
    const uploaded = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : []
    )

    for (const result of results) {
      if (result.status === "rejected") {
        toast.error(result.reason instanceof Error ? result.reason.message : "Falha no upload.")
      }
    }

    if (uploaded.length === 0) return

    // Cada template importado já nasce com posições, tamanhos e cores lidos da própria imagem.
    const geometry = documentGeometry(DEFAULT_DOCUMENT_SETTINGS)
    const autoLayouts = new Map<string, AutoLayoutPreset | null>(
      await Promise.all(
        uploaded.map(async (template) => [
          template.id,
          await analyzeTemplateImage(template.dataUrl, geometry.logicalWidth, geometry.logicalHeight),
        ] as const)
      )
    )

    setUploadedTemplates((current) => {
      const next = [...current]
      for (const template of uploaded) {
        const index = next.findIndex((item) => item.id === template.id)
        if (index >= 0) next[index] = template
        else next.push(template)
      }
      return next
    })

    setTemplates((current) => {
      const next = [...current]
      for (const template of uploaded) {
        const currentIndex = next.findIndex((item) => item.id === template.id)
        if (currentIndex >= 0) {
          next[currentIndex] = template
          continue
        }
        next.push(template)
      }
      return next
    })
    setStylesByTemplate((current) => {
      const next = { ...current }
      for (const template of uploaded) {
        next[template.id] = next[template.id] ?? cloneStyles(template.id, autoLayouts.get(template.id))
      }
      return next
    })
    setLayerOrderByTemplate((current) => {
      const next = { ...current }
      for (const template of uploaded) {
        next[template.id] = next[template.id] ?? [...FIELD_KEYS]
      }
      return next
    })
    setCustomElementsByTemplate((current) => {
      const next = { ...current }
      for (const template of uploaded) {
        next[template.id] = next[template.id] ?? []
      }
      return next
    })
    const latestTemplateId = uploaded.at(-1)?.id
    if (latestTemplateId) selectTemplate(latestTemplateId)
    toast.success(uploaded.length === 1 ? "Template carregado." : "Templates carregados.")
  }

  const updateStyle = <Key extends keyof PosterFieldStyle>(
    field: PosterFieldKey,
    key: Key,
    value: PosterFieldStyle[Key],
    recordHistory = true
  ) => {
    if (!activeTemplate) return
    if (recordHistory) checkpoint()

    setStylesByTemplate((current) => {
      const templateStyles = current[activeTemplate.id] ?? cloneStyles(activeTemplate.id)
      const nextFieldStyle = {
        ...templateStyles[field],
        [key]: value,
      }
      // Ao travar os centavos com o "50%" ligado, grava o tamanho que está na tela para não mudar depois.
      if (field === "preco_centavos" && key === "locked" && value === true && centsLinked) {
        const shown = styles.preco_centavos
        Object.assign(nextFieldStyle, {
          fontSize: shown.fontSize,
          letterSpacing: shown.letterSpacing,
          strokeWidth: shown.strokeWidth,
          shadowBlur: shown.shadowBlur,
          shadowX: shown.shadowX,
          shadowY: shown.shadowY,
        })
      }
      // A posição é livre: o texto pode ficar parcialmente (ou totalmente) fora da folha.
      nextFieldStyle.x = Math.max(POSITION_MIN, Math.min(POSITION_MAX, nextFieldStyle.x))
      nextFieldStyle.y = Math.max(POSITION_MIN, Math.min(POSITION_MAX, nextFieldStyle.y))

      return {
        ...current,
        [activeTemplate.id]: {
          ...templateStyles,
          [field]: nextFieldStyle,
        },
      }
    })
  }

  const updateCustomElement = (
    elementId: string,
    patch: Partial<PosterCustomElement>,
    recordHistory = true
  ) => {
    if (!activeTemplate) return
    if (recordHistory) checkpoint()
    setCustomElementsByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: (current[activeTemplate.id] ?? []).map((element) =>
        element.id === elementId ? { ...element, ...patch, id: element.id } : element
      ),
    }))
  }

  const getInsertionPoint = (widthPercent: number, heightPercent: number) => {
    const viewport = viewportRef.current
    const svg = svgRef.current
    const visibleCenter =
      viewport && svg
        ? getSvgPoint(
            viewport.getBoundingClientRect().left + viewport.getBoundingClientRect().width / 2,
            viewport.getBoundingClientRect().top + viewport.getBoundingClientRect().height / 2
          )
        : null
    const offset = (customElements.length % 4) * 2
    const x = Math.max(
      widthPercent / 2,
      Math.min(100 - widthPercent / 2, (visibleCenter?.x ?? 50) + offset)
    )
    const y = Math.max(
      heightPercent / 2,
      Math.min(100 - heightPercent / 2, (visibleCenter?.y ?? 50) + offset)
    )
    return { x, y }
  }

  const addCustomElement = (
    kind: CustomElementKind,
    overrides: Partial<Omit<PosterCustomElement, "id" | "kind">> = {}
  ) => {
    if (!activeTemplate) return null
    checkpoint()
    const preview = createCustomElement(kind, overrides)
    const placement = getInsertionPoint(preview.width, preview.height)
    const element = createCustomElement(kind, {
      ...overrides,
      x: overrides.x ?? placement.x,
      y: overrides.y ?? placement.y,
    })
    setCustomElementsByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: [...(current[activeTemplate.id] ?? []), element],
    }))
    // Pinceladas são fundo do preço: entram no fundo da pilha (sob os textos). O resto entra no topo.
    const behindText = element.kind === "shape" && (element.shape === "brush" || element.shape === "brush2")
    setLayerOrderByTemplate((current) => {
      const order = current[activeTemplate.id] ?? [...FIELD_KEYS]
      return {
        ...current,
        [activeTemplate.id]: behindText ? [element.id, ...order] : [...order, element.id],
      }
    })
    setSelectedIds([element.id])
    setTab("layers")
    return element
  }

  const handleElementImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ""
    if (!file || !activeTemplate) return
    if (!file.type.startsWith("image/")) {
      toast.error("Selecione uma imagem válida.")
      return
    }
    try {
      const src = await readFileDataUrl(file)
      const size = await readImageSize(src, file.name)
      const elementWidth = 34
      const logicalImageWidth = (elementWidth / 100) * width
      const elementHeight = Math.min(
        70,
        ((logicalImageWidth * size.height) / size.width / height) * 100
      )
      if (imageReplaceTargetId) {
        updateCustomElement(imageReplaceTargetId, {
          name: cleanTemplateName(file.name) || "Imagem",
          src,
          width: elementWidth,
          height: Math.max(4, elementHeight),
        })
        setImageReplaceTargetId(null)
        toast.success("Imagem atualizada.")
      } else {
        addCustomElement("image", {
          name: cleanTemplateName(file.name) || "Imagem",
          src,
          width: elementWidth,
          height: Math.max(4, elementHeight),
        })
        toast.success("Imagem adicionada ao cartaz.")
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao adicionar imagem.")
    }
  }

  const fieldAsCustomElement = (field: PosterFieldKey) => {
    const fieldStyle = styles[field]
    const bounds = allElementBounds.find((item) => item.id === field)
    return createCustomElement("text", {
      name: `${FIELD_META[field].label} - copia`,
      value: displayFields[field],
      x: Math.min(96, fieldStyle.x + 2),
      y: Math.min(96, fieldStyle.y + 2),
      width: bounds?.width ?? 30,
      height: bounds?.height ?? 8,
      rotation: fieldStyle.rotation,
      opacity: fieldStyle.opacity,
      fontFamily: fieldStyle.fontFamily,
      fontSize: fieldStyle.fontSize,
      fontWeight: fieldStyle.fontWeight,
      fontStyle: fieldStyle.fontStyle,
      textAlign: fieldStyle.textAlign,
      color: fieldStyle.color,
      stroke: fieldStyle.stroke,
      strokeWidth: fieldStyle.strokeWidth,
      letterSpacing: fieldStyle.letterSpacing,
      lineHeight: fieldStyle.lineHeight,
    })
  }

  const customCopiesFromSelection = () =>
    selectedIds.flatMap((id) => {
      if (isPosterFieldKey(id)) return [fieldAsCustomElement(id)]
      const element = customElements.find((item) => item.id === id)
      return element ? [{ ...element }] : []
    })

  const appendCustomCopies = (copies: PosterCustomElement[]) => {
    if (!activeTemplate || copies.length === 0) return
    checkpoint()
    const next = copies.map((copy, index) => ({
      ...copy,
      id: `custom:${crypto.randomUUID()}`,
      name: `${copy.name} - copia`,
      x: Math.min(97, copy.x + 2 + index * 0.5),
      y: Math.min(97, copy.y + 2 + index * 0.5),
      locked: false,
    }))
    setCustomElementsByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: [...(current[activeTemplate.id] ?? []), ...next],
    }))
    setLayerOrderByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: [
        ...(current[activeTemplate.id] ?? FIELD_KEYS),
        ...next.map((element) => element.id),
      ],
    }))
    setSelectedIds(next.map((element) => element.id))
  }

  const duplicateSelected = () => appendCustomCopies(customCopiesFromSelection())

  const copySelected = () => {
    clipboardRef.current = customCopiesFromSelection()
    setClipboardCount(clipboardRef.current.length)
    if (clipboardRef.current.length > 0) toast.success("Elemento copiado.")
  }

  const pasteSelected = () => appendCustomCopies(clipboardRef.current)

  // Trava/destrava de uma vez tudo o que está selecionado (atalho: L).
  const toggleSelectedLock = () => {
    if (!activeTemplate || selectedIds.length === 0) return
    const fieldIds = selectedIds.filter(isPosterFieldKey)
    const customIds = selectedIds.filter((id) => !isPosterFieldKey(id))
    const allLocked =
      fieldIds.every((id) => styles[id].locked) &&
      customIds.every((id) => customElements.find((element) => element.id === id)?.locked)
    checkpoint()
    fieldIds.forEach((id) => updateStyle(id, "locked", !allLocked, false))
    customIds.forEach((id) => updateCustomElement(id, { locked: !allLocked }, false))
    toast.success(allLocked ? "Seleção destravada." : "Seleção travada.")
  }

  const deleteSelected = () => {
    if (!activeTemplate || selectedIds.length === 0) return
    // Elementos travados não são apagados por Delete/Backspace.
    const lockedIds = new Set(selectedBounds.filter((bounds) => bounds.locked).map((bounds) => bounds.id))
    const removableIds = selectedIds.filter((id) => !lockedIds.has(id))
    if (lockedIds.size > 0) {
      toast.info(
        removableIds.length === 0
          ? "Elemento travado: destrave (L) para excluir."
          : "Elementos travados foram mantidos."
      )
    }
    if (removableIds.length === 0) return
    checkpoint()
    const customIds = new Set(removableIds.filter((id) => !isPosterFieldKey(id)))
    setCustomElementsByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: (current[activeTemplate.id] ?? []).filter(
        (element) => !customIds.has(element.id)
      ),
    }))
    setLayerOrderByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: (current[activeTemplate.id] ?? FIELD_KEYS).filter(
        (id) => !customIds.has(id)
      ),
    }))
    setStylesByTemplate((current) => {
      const templateStyles = current[activeTemplate.id] ?? cloneStyles(activeTemplate.id)
      const next = structuredClone(templateStyles)
      removableIds.filter(isPosterFieldKey).forEach((field) => {
        next[field].visible = false
      })
      return { ...current, [activeTemplate.id]: next }
    })
    setSelectedIds(selectedIds.filter((id) => lockedIds.has(id)))
  }

  const copySelectedStyle = () => {
    if (!isPosterFieldKey(primarySelectedId)) return
    setCopiedStyle({ ...styles[primarySelectedId] })
    toast.success("Estilo copiado.")
  }

  const pasteSelectedStyle = () => {
    if (!activeTemplate || !copiedStyle) return
    const targets = selectedIds.filter(isPosterFieldKey)
    if (targets.length === 0) return
    checkpoint()
    setStylesByTemplate((current) => {
      const templateStyles = current[activeTemplate.id] ?? cloneStyles(activeTemplate.id)
      const next = structuredClone(templateStyles)
      targets.forEach((field) => {
        const { x, y, rotation, opacity, visible, locked } = next[field]
        next[field] = {
          ...copiedStyle,
          x,
          y,
          rotation,
          opacity,
          visible,
          locked,
        }
      })
      return { ...current, [activeTemplate.id]: next }
    })
    toast.success("Estilo aplicado.")
  }

  const resetStyles = () => {
    if (!activeTemplate) return
    if (isSharedTemplateId(activeTemplate.id)) {
      // Template da filial: volta ao layout salvo pela filial.
      checkpoint()
      seedSharedLayout(activeTemplate.id, true)
      setZoomPercent(0)
      toast.success("Layout da filial restaurado.")
      return
    }
    checkpoint()
    setStylesByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: keepLockedStyles(cloneStyles(activeTemplate.id), current[activeTemplate.id]),
    }))
    setZoomPercent(0)
    transformRef.current = null
    setTransforming(false)
    toast.success("Estilos redefinidos.")
  }

  // Reposiciona e redimensiona os campos conforme a arte do template (cabeçalho, pincelada, rodapé).
  const autoLayoutActiveTemplate = async () => {
    if (!activeTemplate) return
    const geometry = documentGeometry(DEFAULT_DOCUMENT_SETTINGS)
    const auto = await analyzeTemplateImage(
      activeTemplate.dataUrl,
      geometry.logicalWidth,
      geometry.logicalHeight
    )
    if (!auto) {
      toast.error("Não foi possível ler a imagem deste template.")
      return
    }
    checkpoint()
    const existingCurrency = customElements.find(
      (element) => element.name === "R$ automático do template"
    )
    const autoCurrency = auto.currency
      ? createCustomElement("text", {
          name: "R$ automático do template",
          value: "R$",
          ...auto.currency,
          fontFamily: "Arial Black",
          fontWeight: "900",
          textAlign: "middle",
          fill: "transparent",
          stroke: "none",
        })
      : null
    const currencyElement = autoCurrency
      ? { ...autoCurrency, id: existingCurrency?.id ?? autoCurrency.id }
      : null
    setStylesByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: keepLockedStyles(cloneStyles(activeTemplate.id, auto), current[activeTemplate.id]),
    }))
    setCustomElementsByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: [
        ...(current[activeTemplate.id] ?? []).filter(
          (element) => element.name !== "R$ automático do template"
        ),
        ...(currencyElement ? [currencyElement] : []),
      ],
    }))
    setLayerOrderByTemplate((current) => {
      const existingOrder = current[activeTemplate.id] ?? [...FIELD_KEYS]
      const withoutGeneratedCurrency = existingOrder.filter(
        (id) => id !== existingCurrency?.id
      )
      return {
        ...current,
        [activeTemplate.id]: currencyElement
          ? [...withoutGeneratedCurrency, currencyElement.id]
          : withoutGeneratedCurrency,
      }
    })
    setZoomPercent(0)
    transformRef.current = null
    setTransforming(false)
    toast.success("Layout ajustado ao template.")
  }

  const posterFileName = () =>
    `${fileSegment(activeTemplate?.name ?? "cartaz")}_${fileSegment(fields.produto)}`

  const posterSvgMarkup = () => {
    if (!activeTemplate) return null
    return buildPosterSvg(
      activeTemplate.dataUrl,
      displayFields,
      styles,
      customElements,
      layerOrder,
      geometry,
      documentSettings
    )
  }

  const exportSvg = () => {
    const markup = posterSvgMarkup()
    if (!markup) return
    downloadBlob(new Blob([markup], { type: "image/svg+xml" }), `${posterFileName()}.svg`)
    toast.success("SVG exportado.")
  }

  const exportPng = async () => {
    const markup = posterSvgMarkup()
    if (!markup) return
    setExporting("png")
    try {
      const canvas = await rasterizeSvg(markup, outputSize.width, outputSize.height)
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) => (value ? resolve(value) : reject(new Error("Falha ao gerar PNG."))),
          "image/png"
        )
      )
      downloadBlob(blob, `${posterFileName()}.png`)
      toast.success(`PNG exportado em ${documentSettings.dpi} DPI.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao exportar PNG.")
    } finally {
      setExporting(null)
    }
  }

  // ---- PDF: janela com tamanho do cartaz e folha da impressora (vários por folha) ----
  const [pdfDialog, setPdfDialog] = useState<PdfOptions | null>(null)
  const [lastPdfOptions, setLastPdfOptions] = useState<PdfOptions | null>(null)

  const openPdfDialog = (source: PdfOptions["source"]) => {
    setPdfDialog({
      source,
      paper: lastPdfOptions?.paper ?? documentSettings.paper,
      sheet: lastPdfOptions?.sheet ?? "same",
      fillSheet: lastPdfOptions?.fillSheet ?? true,
      quality: lastPdfOptions?.quality ?? "print",
    })
  }

  const exportVectorPdf = async (markup: string, pdfGeometry: PosterGeometry) => {
    const [{ jsPDF }] = await Promise.all([import("jspdf"), import("svg2pdf.js")])
    const parsed = new DOMParser().parseFromString(markup, "image/svg+xml")
    const svg = parsed.documentElement
    if (parsed.querySelector("parsererror") || svg.localName !== "svg") throw new Error("SVG do cartaz inválido.")
    const widthPt = (pdfGeometry.totalWidthMm / 25.4) * 72
    const heightPt = (pdfGeometry.totalHeightMm / 25.4) * 72
    const pdf = new jsPDF({ orientation: widthPt > heightPt ? "landscape" : "portrait", unit: "pt", format: [widthPt, heightPt], compress: true })
    await pdf.svg(svg, { x: 0, y: 0, width: widthPt, height: heightPt })
    return pdf.output("blob")
  }

  const generatePdf = async (options: PdfOptions) => {
    // O layout é guardado em % da folha: o mesmo cartaz serve para qualquer tamanho A.
    const imposition =
      options.sheet === "same"
        ? null
        : sheetImposition(paperSizeMm(options.paper, documentSettings.orientation), options.sheet)
    const pdfSettings: PosterDocumentSettings = {
      ...documentSettings,
      paper: options.paper,
      // Na folha com vários cartazes a sangria é recortada e as marcas vão na margem da folha.
      includeCropMarks: imposition ? false : documentSettings.includeCropMarks,
    }
    const pdfGeometry = documentGeometry(pdfSettings, DEFAULT_CANVAS.width)
    const paperLabel = PAPER_SIZES_MM[options.paper].label

    let markups: string[] = []
    let missing = 0
    if (options.source === "current") {
      if (!activeTemplate) return
      const markup = buildPosterSvg(
        activeTemplate.dataUrl,
        displayFields,
        styles,
        customElements,
        layerOrder,
        pdfGeometry,
        pdfSettings
      )
      markups = Array.from({ length: options.fillSheet && imposition ? imposition.perSheet : 1 }, () => markup)
    } else {
      for (const item of queue) {
        const template = templates.find((entry) => entry.id === item.templateId)
        if (!template) {
          missing += 1
          continue
        }
        markups.push(
          buildPosterSvg(
            template.dataUrl,
            deriveFields(item.fields),
            deriveStyles(item.styles, item.priceCentsReduced),
            item.customElements,
            item.layerOrder,
            pdfGeometry,
            pdfSettings
          )
        )
      }
    }
    if (markups.length === 0) {
      toast.error("Nenhum cartaz da fila tem template disponível.")
      return
    }

    setExporting("pdf")
    try {
      if (options.quality === "vector" && !imposition && options.source === "current") {
        downloadBlob(await exportVectorPdf(markups[0], pdfGeometry), `${posterFileName()}_${paperLabel}.pdf`)
        toast.success(`PDF vetorial ${paperLabel} exportado.`)
      } else {
        const { blob, pages } = await buildPrintPdf({
          markups,
          paperWidthMm: pdfGeometry.paperWidthMm,
          paperHeightMm: pdfGeometry.paperHeightMm,
          bleedMm: pdfSettings.bleedMm,
          dpi: pdfSettings.dpi,
          imposition,
        })
        downloadBlob(
          blob,
          options.source === "queue" ? `cartazes_${pages}_paginas.pdf` : `${posterFileName()}_${paperLabel}.pdf`
        )
        toast.success(
          `PDF com ${markups.length} ${markups.length === 1 ? "cartaz" : "cartazes"} ${paperLabel} em ${pages} ${
            pages === 1 ? "página" : "páginas"
          }.`,
          {
            description:
              missing > 0
                ? `${missing} ${missing === 1 ? "cartaz ficou" : "cartazes ficaram"} de fora porque o template foi removido.`
                : undefined,
          }
        )
      }
      setLastPdfOptions(options)
      setPdfDialog(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao exportar PDF.")
    } finally {
      setExporting(null)
    }
  }

  // ---- Fila de cartazes: vários cartazes, um único PDF (uma página por cartaz) ----
  const buildQueueItem = (id: string = crypto.randomUUID()): PosterQueueItem | null => {
    if (!activeTemplate) return null
    return {
      id,
      templateId: activeTemplate.id,
      fields: { ...fields },
      styles: structuredClone(baseStyles),
      customElements: structuredClone(customElements),
      layerOrder: [...layerOrder],
      priceCentsReduced: documentSettings.priceCentsReduced,
      createdAt: new Date().toISOString(),
    }
  }

  // Cores rápidas editáveis: salvas na nuvem (junto do espaço de trabalho) e em cache neste navegador.
  const saveQuickColors = (next: string[]) => {
    setQuickColors(next)
    try {
      window.localStorage.setItem(quickColorsStorageKey, JSON.stringify(next))
    } catch {
      toast.error("Não foi possível salvar as cores rápidas.")
    }
  }

  const addQuickColor = (color: string) => {
    const normalized = color.toUpperCase()
    if (quickColors.some((item) => item.toUpperCase() === normalized)) {
      toast.info(`${colorName(color)} já está nas cores rápidas.`)
      return
    }
    if (quickColors.length >= MAX_QUICK_COLORS) {
      toast.error(`O limite é de ${MAX_QUICK_COLORS} cores rápidas. Remova alguma antes de adicionar.`)
      return
    }
    saveQuickColors([...quickColors, normalized])
  }

  // Ajusta o layout aos textos de um cartaz: nome e descrição longos encolhem para caber em até
  // 2 linhas e os centavos se reencaixam ao lado do valor. Campos travados ficam como estão.
  const fitStylesToFields = (base: PosterStyles, posterFields: PosterFields, reduced: boolean) => {
    const itemStyles = structuredClone(base)
    if (!itemStyles.produto.locked) {
      itemStyles.produto.fontSize = fitFontSize(posterFields.produto, itemStyles.produto, width, 2)
    }
    if (!itemStyles.descricao.locked) {
      itemStyles.descricao.fontSize = fitFontSize(posterFields.descricao, itemStyles.descricao, width, 2)
    }
    if (!itemStyles.complemento.locked) {
      itemStyles.complemento.fontSize = fitFontSize(posterFields.complemento, itemStyles.complemento, width, 2)
    }
    if (!itemStyles.preco_centavos.locked) {
      const placed = linkedCentsStyle(itemStyles.preco_reais, posterFields.preco_reais, width, height, reduced)
      itemStyles.preco_centavos = {
        ...itemStyles.preco_centavos,
        x: placed.x,
        y: placed.y,
        textAlign: placed.textAlign,
        maxWidth: placed.maxWidth,
        ...(reduced
          ? {
              fontSize: placed.fontSize,
              letterSpacing: placed.letterSpacing,
              strokeWidth: placed.strokeWidth,
              shadowBlur: placed.shadowBlur,
              shadowX: placed.shadowX,
              shadowY: placed.shadowY,
            }
          : {}),
      }
    }
    return itemStyles
  }

  // Cada cartaz (linha da planilha ou produto do cadastro) vira um item da fila no template dado,
  // partindo do estilo atual dele (o que você vê ao escolhê-lo) e dos elementos extras.
  const queueItemsFromPosters = (posters: SheetPoster[], templateId: string): PosterQueueItem[] => {
    // Template da filial ainda não aberto: parte do layout salvo pela filial.
    const sharedLayout = stylesByTemplate[templateId] ? null : sharedEntryFor(templateId)?.layout
    const sharedElements = Array.isArray(sharedLayout?.customElements)
      ? (sharedLayout.customElements as PosterCustomElement[])
      : null
    const baseTemplateStyles =
      stylesByTemplate[templateId] ??
      (sharedLayout?.styles
        ? normalizeStylesByTemplate({ [templateId]: sharedLayout.styles as PosterStyles })[templateId]
        : cloneStyles(templateId))
    const templateElements = customElementsByTemplate[templateId] ?? sharedElements ?? []
    const templateLayers = layerOrderByTemplate[templateId] ?? sharedLayout?.layerOrder ?? [...FIELD_KEYS]
    const reduced = documentSettings.priceCentsReduced
    return posters.map((poster) => {
      const posterFields: PosterFields = { ...DEFAULT_FIELDS, ...poster }
      return {
        id: crypto.randomUUID(),
        templateId,
        fields: posterFields,
        styles: fitStylesToFields(baseTemplateStyles, posterFields, reduced),
        customElements: structuredClone(templateElements),
        layerOrder: [...templateLayers],
        priceCentsReduced: reduced,
        createdAt: new Date().toISOString(),
      }
    })
  }

  // Complemento, validade e rodapé são da campanha: ficam ao trocar de produto.
  const campaignTexts = () => ({
    complemento: fields.complemento,
    validade: fields.validade,
    observacao: fields.observacao,
  })

  // Produto do cadastro no cartaz aberto: troca nome, descrição, preço e unidade.
  const applyProductToPoster = (product: Product) => {
    if (!activeTemplate) return
    checkpoint()
    const nextFields: PosterFields = { ...fields, ...posterFromProduct(product, campaignTexts()) }
    setFields(nextFields)
    setStylesByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: fitStylesToFields(
        current[activeTemplate.id] ?? cloneStyles(activeTemplate.id),
        nextFields,
        documentSettings.priceCentsReduced
      ),
    }))
    if (product.price <= 0) toast.info(`${product.name} está sem preço no cadastro: preencha o valor.`)
  }

  // Vários produtos do cadastro viram cartazes na fila, no template aberto.
  const addProductsToQueue = (products: Product[]) => {
    if (!activeTemplate || products.length === 0) return
    const items = queueItemsFromPosters(
      products.map((product) => posterFromProduct(product, campaignTexts())),
      activeTemplate.id
    )
    setQueue((current) => [...current, ...items])
    const withoutPrice = products.filter((product) => product.price <= 0).length
    toast.success(`${items.length} ${items.length === 1 ? "cartaz adicionado" : "cartazes adicionados"} à fila.`, {
      description: withoutPrice > 0 ? `${withoutPrice} sem preço no cadastro: confira antes de imprimir.` : undefined,
    })
  }

  // Importa uma planilha (.xlsx/.csv): cada linha vira um cartaz na fila, no template escolhido.
  const importSheetToQueue = async (file: File) => {
    const templateId = sheetTemplateId || activeTemplate?.id || templates[0]?.id
    const template = templates.find((entry) => entry.id === templateId)
    if (!template) {
      toast.error("Escolha um template antes de importar a planilha.")
      return
    }
    setImportingSheet(true)
    try {
      const rows = await parseSpreadsheet(file)
      const { posters, skipped, truncated } = postersFromRows(rows)
      if (posters.length === 0) {
        throw new Error("Nenhuma linha com a coluna Produto preenchida foi encontrada.")
      }

      const items = queueItemsFromPosters(posters, template.id)

      setQueue((current) => [...current, ...items])
      const notes = [
        skipped > 0 ? `${skipped} linha(s) sem Produto ignorada(s)` : "",
        truncated ? "limite de 200 cartazes por planilha" : "",
      ].filter(Boolean)
      toast.success(
        `${items.length} ${items.length === 1 ? "cartaz adicionado" : "cartazes adicionados"} à fila${
          notes.length ? ` (${notes.join("; ")})` : ""
        }.`
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao importar a planilha.")
    } finally {
      setImportingSheet(false)
    }
  }

  const downloadSheetTemplate = () => {
    downloadBlob(
      new Blob([sheetTemplateCsv()], { type: "text/csv;charset=utf-8" }),
      "modelo_cartazes.csv"
    )
  }

  const addToQueue = () => {
    if (editingQueueId) {
      const updated = buildQueueItem(editingQueueId)
      if (!updated) return
      setQueue((current) => current.map((item) => (item.id === editingQueueId ? updated : item)))
      setEditingQueueId(null)
      toast.success("Cartaz da fila atualizado.")
      return
    }
    const item = buildQueueItem()
    if (!item) return
    setQueue((current) => [...current, item])
    toast.success(`Cartaz adicionado à fila (${queue.length + 1}).`)
  }

  const loadQueueItem = (item: PosterQueueItem) => {
    if (!templates.some((template) => template.id === item.templateId)) {
      toast.error("O template deste cartaz não existe mais.")
      return
    }
    checkpoint()
    setActiveTemplateId(item.templateId)
    setFields({ ...item.fields })
    setStylesByTemplate((current) => ({ ...current, [item.templateId]: structuredClone(item.styles) }))
    setCustomElementsByTemplate((current) => ({
      ...current,
      [item.templateId]: structuredClone(item.customElements),
    }))
    setLayerOrderByTemplate((current) => ({ ...current, [item.templateId]: [...item.layerOrder] }))
    setDocumentSettings((current) => ({ ...current, priceCentsReduced: item.priceCentsReduced }))
    setSelectedIds([])
    setEditingQueueId(item.id)
    setTab("fields")
    setTemplatesPanelOpen(false)
  }

  // Navega pela fila (‹ ›): salva as alterações do cartaz aberto e carrega o vizinho.
  const queuePosition = editingQueueId
    ? queue.findIndex((item) => item.id === editingQueueId)
    : -1
  const goToQueueItem = (delta: -1 | 1) => {
    if (queue.length === 0) return
    let list = queue
    if (editingQueueId && queuePosition >= 0) {
      const updated = buildQueueItem(editingQueueId)
      if (updated) {
        list = queue.map((item) => (item.id === editingQueueId ? updated : item))
        setQueue(list)
      }
    }
    const base = queuePosition >= 0 ? queuePosition : delta === 1 ? -1 : list.length
    const target = list[(base + delta + list.length) % list.length]
    if (target) loadQueueItem(target)
  }

  const removeQueueItem = (id: string) => {
    setQueue((current) => current.filter((item) => item.id !== id))
    if (editingQueueId === id) setEditingQueueId(null)
  }

  const duplicateQueueItem = (item: PosterQueueItem) => {
    setQueue((current) => {
      const index = current.findIndex((entry) => entry.id === item.id)
      const copy = { ...structuredClone(item), id: crypto.randomUUID(), createdAt: new Date().toISOString() }
      return [...current.slice(0, index + 1), copy, ...current.slice(index + 1)]
    })
  }

  const moveQueueItem = (id: string, direction: -1 | 1) => {
    setQueue((current) => {
      const index = current.findIndex((item) => item.id === id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= current.length) return current
      const next = current.slice()
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const clearQueue = async () => {
    const total = queue.length
    const confirmed = await confirm({
      title: "Limpar a fila inteira?",
      description: `Os ${total} ${total === 1 ? "cartaz sai" : "cartazes saem"} da fila. Esta ação não pode ser desfeita.`,
      confirmLabel: "Limpar fila",
      destructive: true,
    })
    if (!confirmed) return
    setQueue([])
    setEditingQueueId(null)
    toast.success("Fila limpa.")
  }

  // Sem template não há cartaz para mostrar/ocultar o campo: o botão nem aparece.
  const fieldVisibilityToggle = (key: PosterFieldKey) =>
    canEditStyle ? (
    <button
      type="button"
      title={styles[key].visible ? `Ocultar ${FIELD_META[key].label} no cartaz` : `Mostrar ${FIELD_META[key].label} no cartaz`}
      aria-label={styles[key].visible ? `Ocultar ${FIELD_META[key].label}` : `Mostrar ${FIELD_META[key].label}`}
      aria-pressed={styles[key].visible}
      onClick={() => updateStyle(key, "visible", !styles[key].visible)}
      className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-slate-800 ${
        styles[key].visible ? "text-slate-400" : "text-amber-400"
      }`}
    >
      {styles[key].visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
    </button>
    ) : null

  const guidesVisible = documentSettings.showGuides || documentSettings.showRulers || documentSettings.showGrid

  const updateDocument = <Key extends keyof PosterDocumentSettings>(
    key: Key,
    value: PosterDocumentSettings[Key],
    recordHistory = true
  ) => {
    if (recordHistory) checkpoint()
    setDocumentSettings((current) => ({ ...current, [key]: value }))
  }

  const updateLayerOrder = (elementId: EditorElementId, direction: -1 | 1) => {
    if (!activeTemplate) return
    const currentIndex = layerOrder.indexOf(elementId)
    const nextIndex = currentIndex + direction
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= layerOrder.length) return
    checkpoint()
    const next = [...layerOrder]
    ;[next[currentIndex], next[nextIndex]] = [next[nextIndex], next[currentIndex]]
    setLayerOrderByTemplate((current) => ({ ...current, [activeTemplate.id]: next }))
  }

  const persistVersions = (next: SavedPosterVersion[]) => {
    setSavedVersions(next)
    try {
      window.localStorage.setItem(versionsStorageKey, JSON.stringify(next))
    } catch {
      // O cache local é opcional: a alteração segue para a nuvem com o espaço de trabalho.
    }
  }

  const versionThumbnail = async () => {
    try {
      const markup = posterSvgMarkup()
      if (!markup) return undefined
      const width = VERSION_THUMBNAIL_WIDTH
      const height = Math.max(1, Math.round((width * outputSize.height) / outputSize.width))
      const canvas = await rasterizeSvg(markup, width, height)
      return canvas.toDataURL("image/jpeg", 0.7)
    } catch {
      // Sem miniatura a versão continua válida.
      return undefined
    }
  }

  const saveVersion = async (name: string | undefined) => {
    const isFull = savedVersions.length >= MAX_SAVED_VERSIONS
    if (
      isFull &&
      !(await confirm({
        title: "Descartar a versão mais antiga?",
        description: `Você já tem ${MAX_SAVED_VERSIONS} versões salvas. Ao salvar esta, a mais antiga será descartada.`,
        confirmLabel: "Salvar mesmo assim",
      }))
    ) {
      return
    }
    const version: SavedPosterVersion = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      name,
      thumbnail: await versionThumbnail(),
      // Os templates importados já estão no espaço de trabalho; não se repetem em cada versão.
      snapshot: { ...cloneSnapshot(currentSnapshot), uploadedTemplates: undefined } as unknown as PosterSnapshot,
    }
    persistVersions([version, ...savedVersions].slice(0, MAX_SAVED_VERSIONS))
    toast.success("Versão salva.")
  }

  const renameVersion = (versionId: string, name: string | undefined) => {
    persistVersions(savedVersions.map((item) => (item.id === versionId ? { ...item, name } : item)))
  }

  const deleteVersion = async (version: SavedPosterVersion) => {
    const confirmed = await confirm({
      title: "Excluir esta versão salva?",
      description: version.name ? `"${version.name}" deixa de aparecer na lista de versões.` : undefined,
      confirmLabel: "Excluir versão",
      destructive: true,
    })
    if (!confirmed) return
    persistVersions(savedVersions.filter((item) => item.id !== version.id))
    toast.success("Versão excluída.")
  }

  const restoreVersion = async (version: SavedPosterVersion) => {
    const templateId = version.snapshot.activeTemplateId
    if (templateId && !templates.some((item) => item.id === templateId)) {
      toast.error("O template desta versão não existe mais; não é possível restaurá-la.")
      return
    }
    // Restaurar também troca o layout de todos os cartazes da fila: pergunta antes.
    if (
      queue.length > 0 &&
      version.snapshot.activeTemplateId &&
      version.snapshot.stylesByTemplate?.[version.snapshot.activeTemplateId] &&
      !(await confirm({
        title: "Restaurar a versão e aplicar na fila?",
        description: `O layout desta versão (posições, estilos e elementos) também será aplicado aos ${queue.length} ${queue.length === 1 ? "cartaz" : "cartazes"} da fila. Textos e templates de cada cartaz não mudam. Dá para desfazer com Ctrl+Z.`,
        confirmLabel: "Restaurar",
      }))
    ) {
      return
    }
    checkpoint()
    restoreSnapshot(cloneSnapshot(version.snapshot))
    // Os cartazes da fila recebem o mesmo layout da versão (posições, estilos, camadas e elementos
    // adicionados); cada um mantém o seu template e os seus textos.
    const layoutTemplateId = version.snapshot.activeTemplateId
    const layoutStyles = layoutTemplateId ? version.snapshot.stylesByTemplate?.[layoutTemplateId] : undefined
    if (layoutTemplateId && layoutStyles && queue.length > 0) {
      const layoutElements = version.snapshot.customElementsByTemplate?.[layoutTemplateId] ?? []
      const layoutOrder = normalizeLayerOrders(
        { [layoutTemplateId]: version.snapshot.layerOrderByTemplate?.[layoutTemplateId] ?? [] },
        { [layoutTemplateId]: layoutElements }
      )[layoutTemplateId]
      const centsReduced = Boolean(version.snapshot.documentSettings?.priceCentsReduced)
      setQueue((items) =>
        items.map((item) => ({
          ...item,
          styles: normalizeStylesByTemplate({ [item.templateId]: layoutStyles })[item.templateId],
          customElements: structuredClone(layoutElements),
          layerOrder: structuredClone(layoutOrder),
          priceCentsReduced: centsReduced,
        }))
      )
    }
    // A seleção anterior pode apontar para elementos que a versão não tem.
    setSelectedIds(["produto"])
    setSelectedField("produto")
    toast.success("Versão restaurada.")
  }

  const getSvgPoint = (clientX: number, clientY: number) => {
    const svgNode = svgRef.current
    if (!svgNode) return null

    const rect = svgNode.getBoundingClientRect()
    if (!rect.width || !rect.height) return null

    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    }
  }

  const applyElementBounds = (
    updates: Record<EditorElementId, Partial<ElementBounds>>,
    session: TransformSession | null = null
  ) => {
    if (!activeTemplate) return
    setStylesByTemplate((current) => {
      const templateStyles = current[activeTemplate.id] ?? cloneStyles(activeTemplate.id)
      const next = structuredClone(templateStyles)
      Object.entries(updates).forEach(([id, patch]) => {
        if (!isPosterFieldKey(id)) return
        const baseBounds = session?.initial[id]
        const baseStyle = session?.fieldStyles[id]
        next[id] = {
          ...next[id],
          ...(patch.y === undefined ? {} : { y: roundTo(patch.y, 2) }),
          ...(patch.rotation === undefined ? {} : { rotation: roundTo(patch.rotation, 1) }),
          ...(patch.opacity === undefined ? {} : { opacity: roundTo(patch.opacity, 2) }),
        }
        if (baseBounds && baseStyle && (patch.width !== undefined || patch.height !== undefined)) {
          const widthScale = (patch.width ?? baseBounds.width) / baseBounds.width
          const heightScale = (patch.height ?? baseBounds.height) / baseBounds.height
          const fontScale = Math.max(0.08, heightScale)
          next[id].fontSize = roundTo(Math.max(3, baseStyle.fontSize * fontScale), 1)
          next[id].maxWidth = roundTo(
            Math.max(5, Math.min(180, baseStyle.maxWidth * (widthScale / fontScale))),
            1
          )
        }
        if (patch.x !== undefined) {
          // patch.x é o centro da caixa; o estilo guarda o ponto de ancoragem do texto.
          const layout = textLayout(displayFields[id], next[id], width)
          next[id].x = roundTo(patch.x - anchorShiftPct(next[id], layout.width, width), 2)
        }
      })
      return { ...current, [activeTemplate.id]: next }
    })
    setCustomElementsByTemplate((current) => ({
      ...current,
      [activeTemplate.id]: (current[activeTemplate.id] ?? []).map((element) => {
        const patch = updates[element.id]
        return patch
          ? {
              ...element,
              ...(patch.x === undefined ? {} : { x: patch.x }),
              ...(patch.y === undefined ? {} : { y: patch.y }),
              ...(patch.width === undefined ? {} : { width: patch.width }),
              ...(patch.height === undefined ? {} : { height: patch.height }),
              ...(patch.rotation === undefined ? {} : { rotation: patch.rotation }),
              ...(patch.opacity === undefined ? {} : { opacity: patch.opacity }),
            }
          : element
      }),
    }))
  }

  const selectElement = (id: EditorElementId, additive = false) => {
    if (isPosterFieldKey(id)) setSelectedField(id)
    setSelectedIds((current) => {
      if (!additive) return current.includes(id) ? current : [id]
      return current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id]
    })
  }

  // Liga/desliga "Centavos a 50%": reposiciona os centavos ao lado do "R$ inteiro".
  const setCentsReduced = (reduced: boolean) => {
    if (!activeTemplate) return
    checkpoint()
    setDocumentSettings((current) => ({ ...current, priceCentsReduced: reduced }))
    setStylesByTemplate((current) => {
      const templateStyles = current[activeTemplate.id] ?? cloneStyles(activeTemplate.id)
      // Centavos travados mantêm posição e tamanho; só o modo "50%" é alterado.
      if (templateStyles.preco_centavos.locked) return current
      const placed = linkedCentsStyle(templateStyles.preco_reais, fields.preco_reais, width, height, reduced)
      return {
        ...current,
        [activeTemplate.id]: {
          ...templateStyles,
          preco_centavos: {
            ...templateStyles.preco_centavos,
            x: placed.x,
            y: placed.y,
            fontSize: placed.fontSize,
            letterSpacing: placed.letterSpacing,
            strokeWidth: placed.strokeWidth,
            shadowBlur: placed.shadowBlur,
            shadowX: placed.shadowX,
            shadowY: placed.shadowY,
            textAlign: placed.textAlign,
            maxWidth: placed.maxWidth,
          },
        },
      }
    })
  }

  // Mantém o tamanho atual dos centavos e solta do "R$ inteiro" (sem pular na tela).
  const unlinkCentsSize = () => {
    if (!activeTemplate) return
    const current = styles.preco_centavos
    setDocumentSettings((settings) => ({ ...settings, priceCentsReduced: false }))
    setStylesByTemplate((all) => {
      const templateStyles = all[activeTemplate.id] ?? cloneStyles(activeTemplate.id)
      return {
        ...all,
        [activeTemplate.id]: {
          ...templateStyles,
          preco_centavos: {
            ...templateStyles.preco_centavos,
            fontSize: current.fontSize,
            letterSpacing: current.letterSpacing,
            strokeWidth: current.strokeWidth,
            shadowBlur: current.shadowBlur,
            shadowX: current.shadowX,
            shadowY: current.shadowY,
          },
        },
      }
    })
  }

  const startTransform = (
    event: ReactPointerEvent<SVGElement>,
    id: EditorElementId,
    mode: TransformMode
  ) => {
    if (spacePressed) return
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    const bounds = allElementBounds.find((item) => item.id === id)
    if (!activeTemplate || !bounds) return
    selectElement(id, additive)
    if (additive || bounds.locked) return

    const point = getSvgPoint(event.clientX, event.clientY)
    if (!point) return
    const activeIds = selectedIds.includes(id) ? selectedIds : [id]
    const initial = Object.fromEntries(
      allElementBounds
        .filter((item) => activeIds.includes(item.id) && !item.locked)
        .map((item) => [item.id, { ...item }])
    )
    if (Object.keys(initial).length === 0) return
    checkpoint()
    // Redimensionar os centavos à mão desliga o "50%": o tamanho passa a ser independente.
    if (id === "preco_centavos" && centsLinked && mode !== "move" && mode !== "rotate") {
      unlinkCentsSize()
    }
    event.preventDefault()
    event.stopPropagation()
    svgRef.current?.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    transformRef.current = {
      mode,
      startX: point.x,
      startY: point.y,
      primaryId: id,
      initial,
      fieldStyles: Object.fromEntries(
        Object.keys(initial)
          .filter(isPosterFieldKey)
          .map((field) => [field, { ...styles[field] }])
      ),
      startAngle:
        Math.atan2(
          ((point.y - bounds.y) / 100) * height,
          ((point.x - bounds.x) / 100) * width
        ) * (180 / Math.PI),
    }
    setTransforming(true)
  }

  const snapMovement = (
    primary: ElementBounds,
    nextX: number,
    nextY: number,
    excludedIds: string[]
  ) => {
    const targetsX = [
      50,
      (geometry.safeX / width) * 100,
      ((geometry.safeX + geometry.safeWidth) / width) * 100,
    ]
    const targetsY = [
      50,
      (geometry.safeY / height) * 100,
      ((geometry.safeY + geometry.safeHeight) / height) * 100,
    ]
    allElementBounds
      .filter((bounds) => !excludedIds.includes(bounds.id))
      .forEach((bounds) => {
        targetsX.push(bounds.x, bounds.x - bounds.width / 2, bounds.x + bounds.width / 2)
        targetsY.push(bounds.y, bounds.y - bounds.height / 2, bounds.y + bounds.height / 2)
      })
    const movingX = [nextX, nextX - primary.width / 2, nextX + primary.width / 2]
    const movingY = [nextY, nextY - primary.height / 2, nextY + primary.height / 2]
    let correctionX = 0
    let correctionY = 0
    let bestX = 0.7
    let bestY = 0.7
    let guideX: number | undefined
    let guideY: number | undefined

    targetsX.forEach((target) => movingX.forEach((moving) => {
      const distance = Math.abs(target - moving)
      if (distance < bestX) {
        bestX = distance
        correctionX = target - moving
        guideX = target
      }
    }))
    targetsY.forEach((target) => movingY.forEach((moving) => {
      const distance = Math.abs(target - moving)
      if (distance < bestY) {
        bestY = distance
        correctionY = target - moving
        guideY = target
      }
    }))

    return { x: nextX + correctionX, y: nextY + correctionY, guideX, guideY }
  }

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const session = transformRef.current
    if (!activeTemplate || !session) return

    const point = getSvgPoint(event.clientX, event.clientY)
    if (!point) return
    const primary = session.initial[session.primaryId]
    if (!primary) return

    if (session.mode === "move") {
      let deltaX = point.x - session.startX
      let deltaY = point.y - session.startY
      const gridX = (5 / geometry.totalWidthMm) * 100
      const gridY = (5 / geometry.totalHeightMm) * 100
      if (documentSettings.snapToGrid) {
        deltaX = Math.round((primary.x + deltaX) / gridX) * gridX - primary.x
        deltaY = Math.round((primary.y + deltaY) / gridY) * gridY - primary.y
      }
      const snapped = snapMovement(
        primary,
        primary.x + deltaX,
        primary.y + deltaY,
        Object.keys(session.initial)
      )
      deltaX = snapped.x - primary.x
      deltaY = snapped.y - primary.y
      setSmartGuides({ x: snapped.guideX, y: snapped.guideY })
      const updates = Object.fromEntries(
        Object.values(session.initial).map((bounds) => [
          bounds.id,
          {
            x: Math.max(POSITION_MIN, Math.min(POSITION_MAX, bounds.x + deltaX)),
            y: Math.max(POSITION_MIN, Math.min(POSITION_MAX, bounds.y + deltaY)),
          },
        ])
      )
      applyElementBounds(updates, session)
      return
    }

    if (session.mode === "rotate") {
      const angle =
        Math.atan2(
          ((point.y - primary.y) / 100) * height,
          ((point.x - primary.x) / 100) * width
        ) * (180 / Math.PI)
      let rotation = primary.rotation + angle - session.startAngle
      const snapAngle = Math.round(rotation / 15) * 15
      if (event.shiftKey || Math.abs(rotation - snapAngle) < 2.5) rotation = snapAngle
      applyElementBounds({ [primary.id]: { rotation } }, session)
      return
    }

    const radians = (-primary.rotation * Math.PI) / 180
    const deltaLogicalX = ((point.x - primary.x) / 100) * width
    const deltaLogicalY = ((point.y - primary.y) / 100) * height
    const localPoint = {
      x:
        primary.x +
        ((deltaLogicalX * Math.cos(radians) - deltaLogicalY * Math.sin(radians)) /
          width) *
          100,
      y:
        primary.y +
        ((deltaLogicalX * Math.sin(radians) + deltaLogicalY * Math.cos(radians)) /
          height) *
          100,
    }
    const left = primary.x - primary.width / 2
    const right = primary.x + primary.width / 2
    const top = primary.y - primary.height / 2
    const bottom = primary.y + primary.height / 2
    let nextLeft = left
    let nextRight = right
    let nextTop = top
    let nextBottom = bottom
    if (session.mode.includes("w")) nextLeft = Math.min(localPoint.x, right - 1)
    if (session.mode.includes("e")) nextRight = Math.max(localPoint.x, left + 1)
    if (session.mode.includes("n")) nextTop = Math.min(localPoint.y, bottom - 1)
    if (session.mode.includes("s")) nextBottom = Math.max(localPoint.y, top + 1)
    let nextWidth = nextRight - nextLeft
    let nextHeight = nextBottom - nextTop
    if (event.shiftKey) {
      const aspect = primary.width / primary.height
      if (nextWidth / nextHeight > aspect) nextWidth = nextHeight * aspect
      else nextHeight = nextWidth / aspect
      if (session.mode.includes("w")) nextLeft = right - nextWidth
      else nextRight = left + nextWidth
      if (session.mode.includes("n")) nextTop = bottom - nextHeight
      else nextBottom = top + nextHeight
    }
    const localCenterX = (nextLeft + nextRight) / 2
    const localCenterY = (nextTop + nextBottom) / 2
    const centerOffsetX = ((localCenterX - primary.x) / 100) * width
    const centerOffsetY = ((localCenterY - primary.y) / 100) * height
    const forwardRadians = (primary.rotation * Math.PI) / 180
    const transformedCenterX =
      primary.x +
      ((centerOffsetX * Math.cos(forwardRadians) -
        centerOffsetY * Math.sin(forwardRadians)) /
        width) *
        100
    const transformedCenterY =
      primary.y +
      ((centerOffsetX * Math.sin(forwardRadians) +
        centerOffsetY * Math.cos(forwardRadians)) /
        height) *
        100
    applyElementBounds(
      {
        [primary.id]: {
          x: transformedCenterX,
          y: transformedCenterY,
          width: nextWidth,
          height: nextHeight,
        },
      },
      session
    )
  }

  const handleCanvasKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    const command = event.ctrlKey || event.metaKey
    if (command && event.key.toLowerCase() === "z") {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
      return
    }
    if (command && event.key.toLowerCase() === "y") {
      event.preventDefault()
      redo()
      return
    }
    if (command && event.key.toLowerCase() === "c") {
      event.preventDefault()
      copySelected()
      return
    }
    if (command && event.key.toLowerCase() === "v") {
      event.preventDefault()
      pasteSelected()
      return
    }
    if (command && event.key.toLowerCase() === "d") {
      event.preventDefault()
      duplicateSelected()
      return
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault()
      deleteSelected()
      return
    }
    if (!command && event.key.toLowerCase() === "l") {
      event.preventDefault()
      toggleSelectedLock()
      return
    }
    if (event.key === " ") {
      event.preventDefault()
      setSpacePressed(true)
      return
    }
    if (!activeTemplate || !event.key.startsWith("Arrow") || selectedBounds.length === 0) return
    event.preventDefault()
    // Segurar a seta grava um único ponto de desfazer, não um por repetição da tecla.
    if (!event.repeat) checkpoint()
    const distance = event.shiftKey ? 5 : 0.5
    const deltaX = event.key === "ArrowLeft" ? -distance : event.key === "ArrowRight" ? distance : 0
    const deltaY = event.key === "ArrowUp" ? -distance : event.key === "ArrowDown" ? distance : 0
    applyElementBounds(
      Object.fromEntries(
        selectedBounds
          .filter((bounds) => !bounds.locked)
          .map((bounds) => [bounds.id, { x: bounds.x + deltaX, y: bounds.y + deltaY }])
      )
    )
  }

  const alignSelectedElements = (
    alignment: "left" | "center-x" | "right" | "top" | "center-y" | "bottom"
  ) => {
    if (!selectionGroupBounds || selectedBounds.length === 0) return
    checkpoint()
    const safeLeft = (geometry.safeX / width) * 100
    const safeRight = ((geometry.safeX + geometry.safeWidth) / width) * 100
    const safeTop = (geometry.safeY / height) * 100
    const safeBottom = ((geometry.safeY + geometry.safeHeight) / height) * 100
    const updates: Record<string, Partial<ElementBounds>> = {}
    selectedBounds.filter((bounds) => !bounds.locked).forEach((bounds) => {
      if (alignment === "left") {
        const target = selectedBounds.length === 1 ? safeLeft : selectionGroupBounds.left
        updates[bounds.id] = { x: target + bounds.width / 2 }
      } else if (alignment === "center-x") {
        const target = selectedBounds.length === 1
          ? 50
          : (selectionGroupBounds.left + selectionGroupBounds.right) / 2
        updates[bounds.id] = { x: target }
      } else if (alignment === "right") {
        const target = selectedBounds.length === 1 ? safeRight : selectionGroupBounds.right
        updates[bounds.id] = { x: target - bounds.width / 2 }
      } else if (alignment === "top") {
        const target = selectedBounds.length === 1 ? safeTop : selectionGroupBounds.top
        updates[bounds.id] = { y: target + bounds.height / 2 }
      } else if (alignment === "center-y") {
        const target = selectedBounds.length === 1
          ? 50
          : (selectionGroupBounds.top + selectionGroupBounds.bottom) / 2
        updates[bounds.id] = { y: target }
      } else {
        const target = selectedBounds.length === 1 ? safeBottom : selectionGroupBounds.bottom
        updates[bounds.id] = { y: target - bounds.height / 2 }
      }
    })
    applyElementBounds(updates)
  }

  const distributeSelectedElements = (axis: "horizontal" | "vertical") => {
    if (selectedBounds.length < 3) return
    checkpoint()
    const sorted = [...selectedBounds].sort((a, b) =>
      axis === "horizontal" ? a.x - b.x : a.y - b.y
    )
    const start = axis === "horizontal" ? sorted[0].x : sorted[0].y
    const end = axis === "horizontal" ? sorted.at(-1)?.x ?? start : sorted.at(-1)?.y ?? start
    const interval = (end - start) / (sorted.length - 1)
    applyElementBounds(
      Object.fromEntries(
        sorted.flatMap((bounds, index): Array<[string, Partial<ElementBounds>]> =>
          bounds.locked
            ? []
            : [[
                bounds.id,
                axis === "horizontal"
                  ? { x: start + interval * index }
                  : { y: start + interval * index },
              ]]
        )
      )
    )
  }

  const centerSelectionOnCanvas = () => {
    if (!selectionGroupBounds) return
    checkpoint()
    const groupCenterX = (selectionGroupBounds.left + selectionGroupBounds.right) / 2
    const groupCenterY = (selectionGroupBounds.top + selectionGroupBounds.bottom) / 2
    applyElementBounds(
      Object.fromEntries(
        selectedBounds
          .filter((bounds) => !bounds.locked)
          .map((bounds) => [
            bounds.id,
            { x: bounds.x + 50 - groupCenterX, y: bounds.y + 50 - groupCenterY },
          ])
      )
    )
  }

  const updatePrimaryTransform = (
    key: "x" | "y" | "width" | "height" | "rotation" | "opacity",
    value: number
  ) => {
    if (!primaryBounds || primaryBounds.locked) return
    const normalizedValue =
      key === "x"
        ? Math.max(POSITION_MIN, Math.min(POSITION_MAX, value))
        : key === "y"
          ? Math.max(POSITION_MIN, Math.min(POSITION_MAX, value))
          : key === "width" || key === "height"
            ? Math.max(1, Math.min(300, value))
            : key === "opacity"
              ? Math.max(0, Math.min(1, value))
              : Math.max(-180, Math.min(180, value))
    checkpoint()
    const session: TransformSession = {
      mode: "se",
      startX: 0,
      startY: 0,
      primaryId: primaryBounds.id,
      initial: { [primaryBounds.id]: primaryBounds },
      fieldStyles: isPosterFieldKey(primaryBounds.id)
        ? { [primaryBounds.id]: { ...styles[primaryBounds.id] } }
        : {},
      startAngle: 0,
    }
    applyElementBounds({ [primaryBounds.id]: { [key]: normalizedValue } }, session)
  }

  const handleViewportPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current
    if (!viewport || (!spacePressed && event.button !== 1)) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    panRef.current = {
      clientX: event.clientX,
      clientY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
    }
    setIsPanning(true)
  }

  const handleViewportPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current
    const pan = panRef.current
    if (!viewport || !pan) return
    viewport.scrollLeft = pan.scrollLeft - (event.clientX - pan.clientX)
    viewport.scrollTop = pan.scrollTop - (event.clientY - pan.clientY)
  }

  const stopPanning = () => {
    panRef.current = null
    setIsPanning(false)
  }

  const handleViewportWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    const viewport = viewportRef.current
    const svg = svgRef.current
    if (!viewport || !svg) return
    const svgRect = svg.getBoundingClientRect()
    const currentZoom = zoomPercent || (svgRect.width / width) * 100
    const nextZoom = Math.max(20, Math.min(240, currentZoom + (event.deltaY < 0 ? 10 : -10)))
    const pointX = (event.clientX - svgRect.left) / svgRect.width
    const pointY = (event.clientY - svgRect.top) / svgRect.height
    setZoomPercent(nextZoom)
    window.requestAnimationFrame(() => {
      const nextRect = svg.getBoundingClientRect()
      viewport.scrollLeft +=
        nextRect.left + nextRect.width * pointX - event.clientX
      viewport.scrollTop += nextRect.top + nextRect.height * pointY - event.clientY
    })
  }

  useEffect(() => {
    const handlePointerUp = () => {
      transformRef.current = null
      panRef.current = null
      setTransforming(false)
      setIsPanning(false)
      setSmartGuides({})
    }
    window.addEventListener("pointerup", handlePointerUp)
    window.addEventListener("pointercancel", handlePointerUp)
    return () => {
      window.removeEventListener("pointerup", handlePointerUp)
      window.removeEventListener("pointercancel", handlePointerUp)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      // Versões e cores rápidas já têm chave própria; repeti-las aqui só enchia o armazenamento.
      const { versions: _versions, quickColors: _quickColors, ...snapshot } = currentWorkspaceSnapshot
      void _versions
      void _quickColors
      // Enquanto a nuvem carrega, as mudanças são do próprio carregamento; depois disso,
      // tudo o que muda aqui fica pendente até a nuvem confirmar a gravação.
      if (cloudStatus === "ready" || cloudStatus === "error") {
        writeSyncMarker(syncStorageKey, { pending: true, at: new Date().toISOString() })
      }
      try {
        window.localStorage.setItem(draftStorageKey, JSON.stringify(snapshot))
        setLastSavedAt(new Date().toISOString())
      } catch {
        // Um id fixo evita repetir o aviso a cada alteração quando o armazenamento está cheio.
        toast.error(
          cloudStatus === "ready"
            ? "Armazenamento do navegador cheio: o rascunho segue salvo só na nuvem."
            : "Armazenamento do navegador cheio: não foi possível salvar o rascunho local.",
          { id: "poster-draft-storage" }
        )
      }
    }, 700)

    return () => window.clearTimeout(timer)
  }, [
    cloudStatus,
    syncStorageKey,
    customElementsByTemplate,
    documentSettings,
    draftStorageKey,
    fields,
    layerOrderByTemplate,
    stylesByTemplate,
    activeTemplateId,
    uploadedTemplates,
    currentWorkspaceSnapshot,
  ])

  useEffect(() => {
    let cancelled = false

    void loadPublicTemplates()
      .then((loaded) => {
        if (cancelled) return

        setTemplates((current) => {
          const next = [...current]
          for (const template of loaded) {
            if (!next.some((item) => item.id === template.id)) {
              next.push(template)
            }
          }
          return next
        })
        setStylesByTemplate((current) => {
          const next = { ...current }
          for (const template of loaded) {
            next[template.id] = next[template.id] ?? cloneStyles(template.id)
          }
          return next
        })
        setLayerOrderByTemplate((current) => {
          const next = { ...current }
          for (const template of loaded) {
            next[template.id] = next[template.id] ?? [...FIELD_KEYS]
          }
          return next
        })
        setCustomElementsByTemplate((current) => {
          const next = { ...current }
          for (const template of loaded) {
            next[template.id] = next[template.id] ?? []
          }
          return next
        })
        setActiveTemplateId((current) => current ?? loaded[0]?.id ?? null)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Falha ao carregar templates.")
        }
      })
      .finally(() => {
        if (!cancelled) setTemplatesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (templatesLoading || cloudStatus !== "loading") return
    if (!organizationId || storageScope === "anonymous") return
    let cancelled = false
    void (async () => {
      try {
        const { supabase } = await import("@/lib/supabase")
        const { data, error } = await supabase
          .from("poster_editor_workspaces" as never)
          .select("workspace, updated_at" as never)
          .eq("auth_user_id" as never, storageScope)
          .maybeSingle()
        if (error) throw error
        if (cancelled) return
        const row = data as unknown as { workspace?: PosterWorkspaceSnapshot; updated_at?: string } | null
        // Imagens guardadas no Storage voltam a ser embutidas (o SVG do cartaz precisa delas).
        const workspace = row?.workspace ? await (await assetCache()).hydrate(row.workspace) : undefined
        if (cancelled) return
        // Alterações feitas aqui que não chegaram à nuvem (sem conexão, aba fechada antes de
        // sincronizar) não são apagadas por uma cópia mais antiga da nuvem: seguem para ela.
        const marker = readStoredValue<PosterSyncMarker>(syncStorageKey)
        const keepLocal = Boolean(workspace) && !cloudWorkspaceWins(marker, row?.updated_at)
        if (keepLocal) {
          toast.info("Alterações deste navegador que não tinham chegado à nuvem foram mantidas.", {
            id: "poster-keep-local",
          })
        }
        if (workspace && !keepLocal) {
          const savedTemplates = Array.isArray(workspace.uploadedTemplates) ? workspace.uploadedTemplates : []
          setUploadedTemplates(savedTemplates)
          setTemplates((current) => [...current, ...savedTemplates.filter((item) => !current.some((existing) => existing.id === item.id))])
          restoreSnapshot(workspace)
          if (Array.isArray(workspace.queue)) setQueue(workspace.queue.map(normalizeQueueItem))
          // Cores rápidas e versões agora ficam na nuvem; se ainda não existem lá, vale o que há neste navegador.
          if (Array.isArray(workspace.quickColors) && workspace.quickColors.every((c) => typeof c === "string")) {
            setQuickColors(workspace.quickColors)
          }
          if (Array.isArray(workspace.versions)) setSavedVersions(workspace.versions)
          setActiveTemplateId(workspace.activeTemplateId ?? savedTemplates[0]?.id ?? null)
        }
        setCloudStatus("ready")
      } catch (error) {
        if (!cancelled) {
          setCloudStatus("error")
          setCloudMessage(error instanceof Error ? error.message : "Sincronização indisponível")
        }
      }
    })()
    return () => { cancelled = true }
  }, [cloudStatus, organizationId, storageScope, syncStorageKey, templatesLoading])

  const cloudWriteQueue = useRef(Promise.resolve())
  const assetsAvailableRef = useRef(true)
  const latestWorkspaceRef = useRef(currentWorkspaceSnapshot)
  useEffect(() => {
    latestWorkspaceRef.current = currentWorkspaceSnapshot
  }, [currentWorkspaceSnapshot])
  useEffect(() => {
    if (cloudStatus !== "ready" || !organizationId || storageScope === "anonymous") return
    const timer = window.setTimeout(() => {
      const workspace = currentWorkspaceSnapshot
      setCloudSaving(true)
      cloudWriteQueue.current = cloudWriteQueue.current.then(async () => {
        const { supabase } = await import("@/lib/supabase")
        let payload: PosterWorkspaceSnapshot = workspace
        if (assetsAvailableRef.current) {
          try {
            payload = await (await assetCache()).dehydrate(workspace, `${organizationId}/users/${storageScope}`)
          } catch (error) {
            // Sem o bucket (SQL ainda não aplicado), segue como antes: imagens embutidas.
            if (!(error instanceof AssetStorageUnavailableError)) throw error
            assetsAvailableRef.current = false
          }
        }
        const { error } = await supabase.from("poster_editor_workspaces" as never).upsert({
          auth_user_id: storageScope,
          organization_id: organizationId,
          workspace: payload,
          updated_at: new Date().toISOString(),
        } as never, { onConflict: "auth_user_id" })
        if (error) throw error
        // Só limpa a pendência se nada mudou depois desta gravação.
        if (latestWorkspaceRef.current === workspace) {
          writeSyncMarker(syncStorageKey, { pending: false, at: new Date().toISOString() })
        }
        setCloudMessage(null)
      }).catch((error: unknown) => {
        setCloudMessage(error instanceof Error ? error.message : "Falha de sincronização")
      }).finally(() => setCloudSaving(false))
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [cloudStatus, currentWorkspaceSnapshot, organizationId, storageScope, syncStorageKey])

  return (
    <>
      {confirmDialog}
      {pdfDialog ? (
        <PosterPdfDialog
          initial={pdfDialog}
          queueCount={queue.length}
          orientation={documentSettings.orientation}
          dpi={documentSettings.dpi}
          busy={exporting === "pdf"}
          onClose={() => setPdfDialog(null)}
          onGenerate={(options) => void generatePdf(options)}
        />
      ) : null}
      <input
        id="poster-template-upload"
        className="sr-only"
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,.svg,image/svg+xml"
        multiple
        onChange={(event) => void handleUpload(event)}
      />
      <input
        id="poster-element-image-upload"
        className="sr-only"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={(event) => void handleElementImageUpload(event)}
      />
      <PageHeader
        large
        title="Editor de cartazes"
        description="Monte ofertas e avisos prontos para impressão."
        action={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="md:hidden" aria-label="Mais ações" title="Mais ações">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-60 [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]_svg]:size-4 [&_[role=menuitem]_svg]:shrink-0"
              >
                <DropdownMenuItem onSelect={() => document.getElementById("poster-template-upload")?.click()}>
                  <Upload />
                  Importar template
                </DropdownMenuItem>
                {activeTemplate ? (
                  <>
                    <DropdownMenuItem onSelect={resetStyles}>
                      <RotateCcw />
                      Restaurar layout
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void autoLayoutActiveTemplate()}>
                      <Wand2 />
                      Ajuste automático à arte
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button asChild variant="outline" className="max-md:hidden">
              <label htmlFor="poster-template-upload" className="cursor-pointer">
                <Upload data-icon="inline-start" />
                Importar template
              </label>
            </Button>
            <Button variant="outline" className="max-md:hidden" onClick={resetStyles} disabled={!activeTemplate}>
              <RotateCcw data-icon="inline-start" />
              Restaurar layout
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="max-md:hidden"
                  disabled={!activeTemplate}
                  title="Escolha uma versão salva ou o ajuste automático à arte do template"
                >
                  <Wand2 data-icon="inline-start" />
                  Ajustar ao template
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="max-h-96 w-72 overflow-y-auto [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]_svg]:size-4 [&_[role=menuitem]_svg]:shrink-0"
              >
                <DropdownMenuItem onSelect={() => void autoLayoutActiveTemplate()}>
                  <Wand2 />
                  Ajuste automático à arte
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Versões salvas</DropdownMenuLabel>
                {savedVersions.length === 0 ? (
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">Nenhuma versão salva ainda.</p>
                ) : (
                  savedVersions.map((version) => {
                    const templateName = templates.find((item) => item.id === version.snapshot.activeTemplateId)?.name
                    return (
                      <DropdownMenuItem key={version.id} onSelect={() => void restoreVersion(version)}>
                        {version.thumbnail ? (
                          <img src={version.thumbnail} alt="" className="h-10 w-8 shrink-0 rounded-sm border bg-white object-contain" />
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {version.name ?? new Date(version.createdAt).toLocaleDateString("pt-BR")}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {templateName ? `${templateName} · ` : ""}
                            {new Date(version.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                          </span>
                        </span>
                      </DropdownMenuItem>
                    )
                  })
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button disabled={!activeTemplate || exporting !== null}>
                  {exporting ? (
                    <LoaderCircle data-icon="inline-start" className="animate-spin" />
                  ) : (
                    <Download data-icon="inline-start" />
                  )}
                  Exportar
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="[&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]_svg]:size-4 [&_[role=menuitem]_svg]:shrink-0"
              >
                <DropdownMenuItem onSelect={() => void exportPng()}>
                  <ImageDown />
                  PNG em {documentSettings.dpi} DPI
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openPdfDialog("current")}>
                  <FileDown />
                  PDF para impressão…
                </DropdownMenuItem>
                {queue.length > 0 ? (
                  <DropdownMenuItem onSelect={() => openPdfDialog("queue")}>
                    <FileDown />
                    PDF da fila ({queue.length})…
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={exportSvg}>
                  <Download />
                  SVG editável
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <div className="p-1.5 md:p-2">
        <div className={`poster-editor-workspace poster-surface grid min-h-[42rem] overflow-hidden rounded-lg border bg-slate-950 text-slate-100 shadow-sm lg:h-[calc(100dvh-9rem)] lg:min-h-[34rem] ${templatesPanelVisible ? "lg:grid-cols-[15rem_minmax(0,1fr)_22rem]" : "lg:grid-cols-[minmax(0,1fr)_22rem]"}`}>
          {templatesPanelVisible ? (
          <aside className="flex min-h-0 flex-col border-b border-slate-800 bg-slate-900/80 lg:border-b-0 lg:border-r">
            <div className="flex min-h-11 items-center justify-between border-b border-slate-800 px-3 py-2">
              <p className="text-xs font-semibold uppercase text-slate-400">Templates</p>
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                {templates.length}
              </span>
            </div>
            {sharedPermissions.isAdmin && !selectedBranchId && (branches.data?.length ?? 0) > 1 && sharedQuery.data !== null ? (
              <div className="flex items-center gap-1.5 border-b border-slate-800 px-2 py-1.5">
                <Building2 className="size-3.5 shrink-0 text-slate-400" />
                <Select
                  tone="dark"
                  aria-label="Filial dos templates compartilhados"
                  className="h-8 flex-1 text-xs"
                  value={sharedBranchId ?? ""}
                  onValueChange={(value) => setPickedBranchId(value || null)}
                  options={(branches.data ?? []).map((branch) => ({
                    value: branch.id,
                    label: branchDisplayLabel(branch, branches.data ?? []),
                  }))}
                />
              </div>
            ) : null}

            <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto p-2">
              {templatesLoading ? (
                <div className="col-span-2 flex min-h-32 items-center justify-center rounded-lg border border-dashed border-slate-700 text-slate-400">
                  <LoaderCircle className="mr-2 size-4 animate-spin" />
                  <span className="text-xs">Carregando templates</span>
                </div>
              ) : templates.length === 0 ? (
                <div className="col-span-2 rounded-lg border border-dashed border-slate-700 p-3 text-slate-400">
                  <FileImage className="mb-2 size-5" />
                  <p className="text-xs font-medium text-slate-300">Nenhum template</p>
                  <div className="mt-3 space-y-1">
                    {EXPECTED_TEMPLATE_NAMES.map((name) => (
                      <p
                        key={name}
                        className="truncate rounded bg-slate-800/70 px-1.5 py-1 text-[0.7rem]"
                      >
                        {name}
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}

              {templates.map((template) => (
                <div key={template.id} className="relative min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      selectTemplate(template.id)
                      setTemplatesPanelOpen(false)
                    }}
                    className={`w-full overflow-hidden rounded-lg border p-1 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary ${
                      activeTemplateId === template.id
                        ? "border-primary bg-slate-800"
                        : "border-slate-800 bg-slate-900 hover:border-slate-600"
                    }`}
                  >
                    <span className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-md bg-slate-950 p-1">
                      <img
                        src={template.dataUrl}
                        alt={template.name}
                        className="h-full w-full object-contain"
                      />
                    </span>
                    <span className="mt-1 block truncate px-1 text-[11px] text-slate-300">
                      {template.name}
                    </span>
                  </button>
                  {isSharedTemplateId(template.id) ? (
                    <span
                      title="Compartilhado com a filial"
                      className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-100 shadow"
                    >
                      <Building2 className="size-3" />
                      Filial
                    </span>
                  ) : null}
                  <TemplateCardMenu
                    templateName={template.name}
                    canDelete={uploadedTemplates.some((item) => item.id === template.id)}
                    canShare={sharedAvailable && canManageShared && !isSharedTemplateId(template.id)}
                    canManageShared={isSharedTemplateId(template.id) && canManageShared}
                    onDelete={() => void deleteUploadedTemplate(template)}
                    onShare={() => void shareTemplate(template)}
                    onSaveShared={() => void saveSharedLayout(template.id)}
                    onRemoveShared={() => void removeSharedTemplate(template.id)}
                  />
                </div>
              ))}
            </div>
          </aside>
          ) : null}

          <section className="flex min-h-[34rem] min-w-0 flex-col bg-slate-950 lg:min-h-0">
            <div className="flex flex-col gap-2 border-b border-slate-800 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-700 px-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  onClick={() => setTemplatesPanelOpen((open) => !open)}
                  aria-expanded={templatesPanelVisible}
                  aria-label={templatesPanelVisible ? "Ocultar templates" : "Mostrar templates"}
                  title={templatesPanelVisible ? "Ocultar templates" : "Mostrar templates"}
                  disabled={!activeTemplate}
                >
                  {templatesPanelVisible ? (
                    <PanelLeftClose className="size-4" />
                  ) : (
                    <PanelLeftOpen className="size-4" />
                  )}
                  Templates
                </button>
              {queue.length > 0 ? (
                <button
                  type="button"
                  aria-label="Cartaz anterior da fila"
                  title="Cartaz anterior da fila"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800"
                  onClick={() => goToQueueItem(-1)}
                >
                  <ChevronLeft className="size-4" />
                </button>
              ) : null}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {queue.length > 0
                    ? `Cartaz ${queuePosition >= 0 ? queuePosition + 1 : "–"} de ${queue.length} · ${
                        fields.produto || "sem nome"
                      }`
                    : (activeTemplate?.name ?? "Preview")}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {queue.length > 0 ? `${activeTemplate?.name ?? "Preview"} · ` : ""}
                  {PAPER_SIZES_MM[documentSettings.paper].label} {geometry.paperWidthMm} x{" "}
                  {geometry.paperHeightMm} mm + {documentSettings.bleedMm} mm
                </p>
              </div>
              {queue.length > 0 ? (
                <button
                  type="button"
                  aria-label="Próximo cartaz da fila"
                  title="Próximo cartaz da fila"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800"
                  onClick={() => goToQueueItem(1)}
                >
                  <ChevronRight className="size-4" />
                </button>
              ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
              <SyncBadge
                status={cloudStatus}
                saving={cloudSaving}
                failed={Boolean(cloudMessage)}
                detail={cloudMessage}
                onRetry={() => {
                  setCloudMessage(null)
                  setCloudStatus("loading")
                }}
              />
              <span className="hidden max-w-40 truncate rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-300 sm:inline">
                {selectedCustomElement?.name ?? FIELD_META[selectedField].label}
              </span>
              </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700 px-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                      disabled={!activeTemplate}
                    >
                      <Plus className="size-4" />
                      Adicionar
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    side="bottom"
                    sideOffset={8}
                    collisionPadding={16}
                    className="z-[80] max-h-[calc(100dvh-8rem)] w-60 overflow-y-auto [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]_svg]:size-4 [&_[role=menuitem]_svg]:shrink-0"
                  >
                    <DropdownMenuItem onSelect={() => addCustomElement("text")}>
                      <Type /> Texto livre
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        addCustomElement("text", {
                          name: "Cifrão R$",
                          value: "R$",
                          width: 15,
                          height: 9,
                          fontSize: 68,
                        })
                      }
                    >
                      <span className="w-4 shrink-0 text-center text-xs font-bold">R$</span> Cifrão de preço
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        addCustomElement("text", {
                          name: "Vírgula decimal",
                          value: ",",
                          width: 8,
                          height: 10,
                          fontSize: 86,
                        })
                      }
                    >
                      <span className="w-4 shrink-0 text-center text-lg font-black leading-none">,</span> Vírgula decimal
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        setImageReplaceTargetId(null)
                        document.getElementById("poster-element-image-upload")?.click()
                      }}
                    >
                      <ImagePlus /> Imagem ou logotipo
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => addCustomElement("shape")}>
                      <Square /> Retângulo
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => addCustomElement("shape", { name: "Círculo", shape: "ellipse" })}
                    >
                      <span className="size-4 shrink-0 rounded-full border-2" /> Círculo
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => addCustomElement("shape", { name: "Estrela", shape: "star" })}
                    >
                      <Star /> Estrela
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        addCustomElement("shape", {
                          name: "Pincelada",
                          shape: "brush",
                          fill: "#FFD400",
                          stroke: "none",
                          strokeWidth: 0,
                          width: 60,
                          height: 23,
                        })
                      }
                    >
                      <Brush /> Pincelada
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        addCustomElement("shape", {
                          name: "Pincelada 2",
                          shape: "brush2",
                          fill: "#FFD400",
                          stroke: "none",
                          strokeWidth: 0,
                          width: 60,
                          height: 24,
                        })
                      }
                    >
                      <Brush /> Pincelada 2
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => addCustomElement("badge")}>
                      <Star /> Selo de oferta
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => addCustomElement("barcode")}>
                      <Barcode /> Código de barras
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                  onClick={duplicateSelected}
                  disabled={selectedIds.length === 0}
                  aria-label="Duplicar seleção"
                  title="Duplicar seleção"
                >
                  <Copy className="size-4" />
                </button>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                  onClick={deleteSelected}
                  disabled={selectedIds.length === 0}
                  aria-label="Excluir seleção"
                  title="Excluir seleção"
                >
                  <Trash2 className="size-4" />
                </button>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                  onClick={toggleSelectedLock}
                  disabled={selectedIds.length === 0}
                  aria-label="Travar ou destravar seleção"
                  title="Travar/destravar a seleção (L)"
                >
                  <Lock className="size-4" />
                </button>
                <button
                  type="button"
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-xs transition-colors ${locksReleased ? "border-amber-500 bg-amber-500/15 text-amber-300" : "border-slate-700 text-slate-400 hover:bg-slate-800"}`}
                  onClick={() => setLocksReleased((current) => !current)}
                  aria-pressed={locksReleased}
                  aria-label="Liberar todas as travas para organizar"
                  title="Libera todas as travas temporariamente para organizar; ao desligar, elas voltam"
                >
                  {locksReleased ? <Unlock className="size-4" /> : <Lock className="size-4" />}
                  <span className="max-sm:hidden">{locksReleased ? "Travas liberadas" : "Liberar travas"}</span>
                </button>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-300 disabled:opacity-30"
                  onClick={undo}
                  disabled={historyState.undo === 0}
                  aria-label="Desfazer"
                  title="Desfazer"
                >
                  <Undo2 className="size-4" />
                </button>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-300 disabled:opacity-30"
                  onClick={redo}
                  disabled={historyState.redo === 0}
                  aria-label="Refazer"
                  title="Refazer"
                >
                  <Redo2 className="size-4" />
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-xs transition-colors ${
                    guidesVisible
                      ? "border-primary bg-primary/10 text-slate-100"
                      : "border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-300"
                  }`}
                  onClick={() =>
                    // Só muda a visualização no editor: nada disso sai no PNG/PDF.
                    setDocumentSettings((current) =>
                      guidesVisible
                        ? { ...current, showGuides: false, showRulers: false, showGrid: false }
                        : { ...current, showGuides: true, showRulers: true }
                    )
                  }
                  aria-pressed={guidesVisible}
                  aria-label="Mostrar guias de corte, margem e réguas"
                  title={guidesVisible ? "Ocultar guias e réguas (não saem na impressão)" : "Mostrar guias de corte, margem segura e réguas"}
                >
                  <Grid3X3 className="size-4" />
                  <span className="max-sm:hidden">Guias</span>
                </button>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-300"
                  onClick={zoomOut}
                  aria-label="Diminuir zoom"
                  title="Diminuir zoom"
                >
                  <ZoomOut className="size-4" />
                </button>
                <span className="min-w-12 text-center text-[11px] font-medium text-slate-400">
                  {zoomPercent === 0 ? "Ajustar" : `${zoomPercent}%`}
                </span>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-300"
                  onClick={zoomIn}
                  aria-label="Aumentar zoom"
                  title="Aumentar zoom"
                >
                  <ZoomIn className="size-4" />
                </button>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-slate-700 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-300"
                  onClick={() => setZoomPercent(0)}
                  aria-label="Ajustar cartaz à tela"
                  title="Ajustar à tela"
                >
                  <Maximize2 className="size-4" />
                </button>
              </div>
              </div>
            </div>

            <div
              ref={viewportRef}
              className={`min-h-0 flex-1 overflow-auto bg-slate-950 ${isPanning ? "cursor-grabbing" : spacePressed ? "cursor-grab" : ""}`}
              onPointerDown={handleViewportPointerDown}
              onPointerMove={handleViewportPointerMove}
              onPointerUp={stopPanning}
              onPointerCancel={stopPanning}
              onWheel={handleViewportWheel}
            >
              <div
                className={`flex items-center justify-center p-3 sm:p-4 ${
                  zoomPercent === 0 ? "h-full w-full" : "min-h-full min-w-full"
                }`}
              >
              <svg
                ref={svgRef}
                tabIndex={0}
                aria-label="Área de edição do cartaz"
                width={width}
                height={height}
                viewBox={`0 0 ${width} ${height}`}
                className={`block h-auto shrink-0 select-none rounded-lg bg-slate-900 shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  zoomPercent === 0 ? "max-h-full w-auto max-w-full" : "max-w-none"
                }`}
                overflow="visible"
                style={{
                  cursor: transforming ? "grabbing" : spacePressed ? "grab" : "default",
                  touchAction: "none",
                  width: zoomPercent === 0 ? undefined : `${(width * zoomPercent) / 100}px`,
                }}
                onPointerMove={handlePointerMove}
                onKeyDown={handleCanvasKeyDown}
                onKeyUp={(event) => {
                  if (event.key === " ") setSpacePressed(false)
                }}
                onBlur={() => setSpacePressed(false)}
                onPointerDown={(event) => {
                  if (event.target === event.currentTarget && !spacePressed) {
                    event.currentTarget.focus()
                    setSelectedIds([])
                  }
                }}
              >
                  <defs>
                    <pattern
                      id="poster-grid"
                      width={gridWidth}
                      height={gridHeight}
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d={`M ${gridWidth} 0 L 0 0 0 ${gridHeight}`}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="0.55"
                        opacity="0.45"
                      />
                    </pattern>
                    {layerOrder.filter(isPosterFieldKey).map((key) => (
                      <filter
                        key={key}
                        id={`preview-shadow-${key}`}
                        x="-50%"
                        y="-50%"
                        width="200%"
                        height="200%"
                      >
                        <feGaussianBlur stdDeviation={styles[key].shadowBlur} />
                      </filter>
                    ))}
                    <filter id="preview-background-controls" colorInterpolationFilters="sRGB">
                      <feComponentTransfer result="contrast">
                        <feFuncR type="linear" slope={documentSettings.backgroundContrast} intercept={0.5 - 0.5 * documentSettings.backgroundContrast} />
                        <feFuncG type="linear" slope={documentSettings.backgroundContrast} intercept={0.5 - 0.5 * documentSettings.backgroundContrast} />
                        <feFuncB type="linear" slope={documentSettings.backgroundContrast} intercept={0.5 - 0.5 * documentSettings.backgroundContrast} />
                      </feComponentTransfer>
                      <feComponentTransfer in="contrast">
                        <feFuncR type="linear" slope={documentSettings.backgroundBrightness} />
                        <feFuncG type="linear" slope={documentSettings.backgroundBrightness} />
                        <feFuncB type="linear" slope={documentSettings.backgroundBrightness} />
                      </feComponentTransfer>
                    </filter>
                  </defs>
                  {activeTemplate ? (
                    <image
                      href={activeTemplate.dataUrl}
                      x={backgroundX}
                      y={backgroundY}
                      width={backgroundWidth}
                      height={backgroundHeight}
                      preserveAspectRatio={backgroundAspectRatio}
                      opacity={documentSettings.backgroundOpacity}
                      filter="url(#preview-background-controls)"
                      style={{ pointerEvents: "none" }}
                    />
                  ) : (
                    <>
                      <rect width={width} height={height} fill="#111827" />
                      <text
                        x={width / 2}
                        y={height / 2}
                        textAnchor="middle"
                        fill="#475569"
                        fontFamily="Arial"
                        fontSize="28"
                      >
                        Nenhum template
                      </text>
                    </>
                  )}

                  {activeTemplate && documentSettings.showGrid ? (
                    <rect width={width} height={height} fill="url(#poster-grid)" style={{ pointerEvents: "none" }} />
                  ) : null}

                  {activeTemplate && documentSettings.showGuides ? (
                    <g style={{ pointerEvents: "none" }}>
                      <rect
                        x={geometry.trimX}
                        y={geometry.trimY}
                        width={geometry.trimWidth}
                        height={geometry.trimHeight}
                        fill="none"
                        stroke="#ef4444"
                        strokeWidth="1.2"
                        strokeDasharray="8 5"
                      />
                      <rect
                        x={geometry.safeX}
                        y={geometry.safeY}
                        width={geometry.safeWidth}
                        height={geometry.safeHeight}
                        fill="none"
                        stroke="#22c55e"
                        strokeWidth="1.2"
                        strokeDasharray="7 5"
                      />
                      <line
                        x1={width / 2}
                        y1={geometry.trimY}
                        x2={width / 2}
                        y2={geometry.trimY + geometry.trimHeight}
                        stroke="#a78bfa"
                        strokeWidth="0.9"
                        strokeDasharray="10 7"
                        opacity="0.8"
                      />
                      <line
                        x1={geometry.trimX}
                        y1={height / 2}
                        x2={geometry.trimX + geometry.trimWidth}
                        y2={height / 2}
                        stroke="#a78bfa"
                        strokeWidth="0.9"
                        strokeDasharray="10 7"
                        opacity="0.8"
                      />
                    </g>
                  ) : null}

                  {activeTemplate && documentSettings.showRulers ? (
                    <g fill="#e2e8f0" stroke="#e2e8f0" opacity="0.8" style={{ pointerEvents: "none" }}>
                      {Array.from({ length: Math.floor(geometry.totalWidthMm / 10) + 1 }, (_, index) => {
                        const x = index * 10 * geometry.mmToLogical
                        return (
                          <g key={`ruler-x-${index}`}>
                            <line x1={x} y1={0} x2={x} y2={index % 5 === 0 ? 12 : 7} strokeWidth="0.7" />
                            {index % 5 === 0 ? (
                              <text x={x + 2} y={20} fontSize="9" stroke="none">{index * 10}</text>
                            ) : null}
                          </g>
                        )
                      })}
                      {Array.from({ length: Math.floor(geometry.totalHeightMm / 10) + 1 }, (_, index) => {
                        const y = index * 10 * geometry.mmToLogical
                        return (
                          <g key={`ruler-y-${index}`}>
                            <line x1={0} y1={y} x2={index % 5 === 0 ? 12 : 7} y2={y} strokeWidth="0.7" />
                            {index % 5 === 0 ? (
                              <text x={14} y={y + 9} fontSize="9" stroke="none">{index * 10}</text>
                            ) : null}
                          </g>
                        )
                      })}
                    </g>
                  ) : null}

                  {smartGuides.x !== undefined ? (
                    <line
                      x1={(smartGuides.x / 100) * width}
                      y1={0}
                      x2={(smartGuides.x / 100) * width}
                      y2={height}
                      stroke="#22d3ee"
                      strokeWidth="1.2"
                      strokeDasharray="6 4"
                      style={{ pointerEvents: "none" }}
                    />
                  ) : null}
                  {smartGuides.y !== undefined ? (
                    <line
                      x1={0}
                      y1={(smartGuides.y / 100) * height}
                      x2={width}
                      y2={(smartGuides.y / 100) * height}
                      stroke="#22d3ee"
                      strokeWidth="1.2"
                      strokeDasharray="6 4"
                      style={{ pointerEvents: "none" }}
                    />
                  ) : null}

                  {layerOrder.map((id) => {
                    if (isPosterFieldKey(id)) {
                      const style = styles[id]
                      if (!style.visible || !displayFields[id]) return null
                      const x = (style.x / 100) * width
                      const y = (style.y / 100) * height
                      const layout = textLayout(displayFields[id], style, width)
                      const firstLineY = y - ((layout.lines.length - 1) * layout.lineHeight) / 2
                      const textProps = {
                        x,
                        textAnchor: style.textAlign,
                        dominantBaseline: "middle" as const,
                        fontFamily: style.fontFamily,
                        fontSize: layout.fontSize,
                        fontWeight: style.fontWeight,
                        fontStyle: style.fontStyle,
                        letterSpacing: style.letterSpacing,
                      }
                      const runs =
                        id === "preco_centavos" && layout.lines.length === 1
                          ? centsRuns(layout.lines[0], style, layout.fontSize, x, firstLineY)
                          : null
                      const renderLines = () =>
                        runs
                          ? runs.map((run, index) => (
                              <tspan
                                key={`${id}-run-${index}`}
                                x={run.x}
                                y={run.y}
                                textAnchor="start"
                                fontSize={run.fontSize}
                              >
                                {run.text}
                              </tspan>
                            ))
                          : layout.lines.map((line, index) => (
                              <tspan key={`${id}-${index}`} x={x} y={firstLineY + index * layout.lineHeight}>
                                {line}
                              </tspan>
                            ))
                      return (
                        <g
                          key={id}
                          transform={`rotate(${style.rotation} ${x} ${y})`}
                          opacity={style.opacity}
                          onPointerDown={(event) => startTransform(event, id, "move")}
                          style={{ cursor: style.locked && !locksReleased ? "default" : "grab" }}
                        >
                          {style.shadowBlur > 0 || style.shadowX !== 0 || style.shadowY !== 0 ? (
                            <text
                              {...textProps}
                              fill={style.shadowColor}
                              opacity="0.65"
                              transform={`translate(${style.shadowX} ${style.shadowY})`}
                              filter={`url(#preview-shadow-${id})`}
                              style={{ pointerEvents: "none", userSelect: "none" }}
                            >
                              {renderLines()}
                            </text>
                          ) : null}
                          <text
                            {...textProps}
                            fill={style.color}
                            stroke={style.stroke !== "none" ? style.stroke : undefined}
                            strokeWidth={style.stroke !== "none" ? style.strokeWidth : undefined}
                            paintOrder="stroke fill"
                            strokeLinejoin="round"
                            style={{ userSelect: "none" }}
                          >
                            {renderLines()}
                          </text>
                          {strikeSegments(id, layout.lines, style, layout.fontSize, x, firstLineY, layout.lineHeight).map(
                            (line, index) => (
                              <line
                                key={`${id}-strike-${index}`}
                                x1={line.x1}
                                x2={line.x2}
                                y1={line.y}
                                y2={line.y}
                                stroke={style.color}
                                strokeWidth={line.thickness}
                                strokeLinecap="round"
                              />
                            )
                          )}
                        </g>
                      )
                    }

                    const element = customElements.find((item) => item.id === id)
                    if (!element?.visible) return null
                    const x = (element.x / 100) * width
                    const y = (element.y / 100) * height
                    const elementWidth = (element.width / 100) * width
                    const elementHeight = (element.height / 100) * height
                    const left = -elementWidth / 2
                    const top = -elementHeight / 2
                    const lines = element.value.replace(/\r/g, "").split("\n")
                    const fittedFontSize = Math.max(
                      4,
                      Math.min(
                        element.fontSize,
                        elementHeight / Math.max(1, lines.length * element.lineHeight),
                        elementWidth /
                          Math.max(1, ...lines.map((line) => line.length * 0.58))
                      )
                    )
                    const firstLineY =
                      -((lines.length - 1) * fittedFontSize * element.lineHeight) / 2
                    const starPoints = Array.from({ length: 10 }, (_, index) => {
                      const angle = -Math.PI / 2 + (index * Math.PI) / 5
                      const radius =
                        index % 2 === 0
                          ? Math.min(elementWidth, elementHeight) / 2
                          : Math.min(elementWidth, elementHeight) * 0.23
                      return `${Math.cos(angle) * radius},${Math.sin(angle) * radius}`
                    }).join(" ")
                    const textX =
                      element.textAlign === "start"
                        ? left
                        : element.textAlign === "end"
                          ? -left
                          : 0

                    return (
                      <g
                        key={id}
                        transform={`translate(${x} ${y}) rotate(${element.rotation})`}
                        opacity={element.opacity}
                        onPointerDown={(event) => startTransform(event, id, "move")}
                        style={{ cursor: element.locked && !locksReleased ? "default" : "grab" }}
                      >
                        {element.kind === "image" && element.src ? (
                          <image
                            href={element.src}
                            x={left}
                            y={top}
                            width={elementWidth}
                            height={elementHeight}
                            preserveAspectRatio="xMidYMid meet"
                          />
                        ) : element.kind === "barcode" ? (
                          <image
                            href={barcodeDataUrl(element.value, element.color, element.fill)}
                            x={left}
                            y={top}
                            width={elementWidth}
                            height={elementHeight}
                            preserveAspectRatio="xMidYMid meet"
                          />
                        ) : element.kind === "shape" ? (
                          element.shape === "ellipse" ? (
                            <ellipse
                              cx="0"
                              cy="0"
                              rx={elementWidth / 2}
                              ry={elementHeight / 2}
                              fill={element.fill}
                              stroke={element.stroke !== "none" ? element.stroke : undefined}
                              strokeWidth={element.strokeWidth}
                            />
                          ) : element.shape === "brush" || element.shape === "brush2" ? (
                            <path
                              d={brushPath(elementWidth, elementHeight, element.shape)}
                              transform={`translate(${left} ${top})`}
                              fill={element.fill}
                              stroke={element.stroke !== "none" ? element.stroke : undefined}
                              strokeWidth={element.strokeWidth}
                            />
                          ) : element.shape === "star" ? (
                            <polygon
                              points={starPoints}
                              fill={element.fill}
                              stroke={element.stroke !== "none" ? element.stroke : undefined}
                              strokeWidth={element.strokeWidth}
                            />
                          ) : (
                            <rect
                              x={left}
                              y={top}
                              width={elementWidth}
                              height={elementHeight}
                              rx={element.borderRadius}
                              fill={element.fill}
                              stroke={element.stroke !== "none" ? element.stroke : undefined}
                              strokeWidth={element.strokeWidth}
                            />
                          )
                        ) : (
                          <>
                            {element.kind === "badge" ? (
                              <rect
                                x={left}
                                y={top}
                                width={elementWidth}
                                height={elementHeight}
                                rx={element.borderRadius}
                                fill={element.fill}
                                stroke={element.stroke !== "none" ? element.stroke : undefined}
                                strokeWidth={element.strokeWidth}
                              />
                            ) : null}
                            <text
                              x={textX}
                              textAnchor={element.textAlign}
                              dominantBaseline="middle"
                              fontFamily={element.fontFamily}
                              fontSize={fittedFontSize}
                              fontWeight={element.fontWeight}
                              fontStyle={element.fontStyle}
                              letterSpacing={element.letterSpacing}
                              fill={element.color}
                              stroke={element.stroke !== "none" ? element.stroke : undefined}
                              strokeWidth={element.strokeWidth}
                              paintOrder="stroke fill"
                              strokeLinejoin="round"
                            >
                              {lines.map((line, index) => (
                                <tspan
                                  key={`${id}-line-${index}`}
                                  x={textX}
                                  y={firstLineY + index * fittedFontSize * element.lineHeight}
                                >
                                  {line}
                                </tspan>
                              ))}
                            </text>
                          </>
                        )}
                      </g>
                    )
                  })}

                  {selectedBounds.map((bounds) => {
                    const x = (bounds.x / 100) * width
                    const y = (bounds.y / 100) * height
                    const boxWidth = (bounds.width / 100) * width
                    const boxHeight = (bounds.height / 100) * height
                    const singleSelection = selectedBounds.length === 1
                    return (
                      <g
                        key={`selection-${bounds.id}`}
                        transform={`translate(${x} ${y}) rotate(${bounds.rotation})`}
                      >
                        <rect
                          x={-boxWidth / 2 - 5}
                          y={-boxHeight / 2 - 5}
                          width={boxWidth + 10}
                          height={boxHeight + 10}
                          fill="none"
                          stroke={bounds.locked ? "#f59e0b" : "#22d3ee"}
                          strokeWidth="1.5"
                          strokeDasharray={selectedBounds.length > 1 ? "7 4" : undefined}
                          style={{ pointerEvents: "none" }}
                        />
                        {singleSelection && !bounds.locked ? (
                          <>
                            {(
                              [
                                ["nw", -boxWidth / 2 - 5, -boxHeight / 2 - 5],
                                ["ne", boxWidth / 2 + 5, -boxHeight / 2 - 5],
                                ["se", boxWidth / 2 + 5, boxHeight / 2 + 5],
                                ["sw", -boxWidth / 2 - 5, boxHeight / 2 + 5],
                                ["e", boxWidth / 2 + 5, 0],
                                ["w", -boxWidth / 2 - 5, 0],
                              ] satisfies Array<[ResizeCorner, number, number]>
                            ).map(([corner, handleX, handleY]) => (
                              <rect
                                key={corner}
                                x={handleX - 5}
                                y={handleY - 5}
                                width="10"
                                height="10"
                                rx="2"
                                fill="#f8fafc"
                                stroke="#0891b2"
                                strokeWidth="1.5"
                                onPointerDown={(event) => startTransform(event, bounds.id, corner)}
                                style={{ cursor: `${corner}-resize` }}
                              />
                            ))}
                            <line
                              x1="0"
                              y1={-boxHeight / 2 - 5}
                              x2="0"
                              y2={-boxHeight / 2 - 28}
                              stroke="#22d3ee"
                              strokeWidth="1.5"
                            />
                            <circle
                              cx="0"
                              cy={-boxHeight / 2 - 34}
                              r="6"
                              fill="#f8fafc"
                              stroke="#0891b2"
                              strokeWidth="1.5"
                              onPointerDown={(event) => startTransform(event, bounds.id, "rotate")}
                              style={{ cursor: "grab" }}
                            />
                          </>
                        ) : null}
                      </g>
                    )
                  })}

                  {selectionGroupBounds && selectedBounds.length > 1 ? (
                    <g style={{ pointerEvents: "none" }}>
                      <rect
                        x={(selectionGroupBounds.left / 100) * width}
                        y={(selectionGroupBounds.top / 100) * height}
                        width={((selectionGroupBounds.right - selectionGroupBounds.left) / 100) * width}
                        height={((selectionGroupBounds.bottom - selectionGroupBounds.top) / 100) * height}
                        fill="none"
                        stroke="#a78bfa"
                        strokeWidth="1.6"
                        strokeDasharray="10 5"
                      />
                      <line
                        x1={((selectionGroupBounds.left + selectionGroupBounds.right) / 200) * width}
                        y1={(selectionGroupBounds.top / 100) * height}
                        x2={((selectionGroupBounds.left + selectionGroupBounds.right) / 200) * width}
                        y2={(selectionGroupBounds.bottom / 100) * height}
                        stroke="#a78bfa"
                        strokeWidth="1"
                        strokeDasharray="5 4"
                      />
                      <line
                        x1={(selectionGroupBounds.left / 100) * width}
                        y1={((selectionGroupBounds.top + selectionGroupBounds.bottom) / 200) * height}
                        x2={(selectionGroupBounds.right / 100) * width}
                        y2={((selectionGroupBounds.top + selectionGroupBounds.bottom) / 200) * height}
                        stroke="#a78bfa"
                        strokeWidth="1"
                        strokeDasharray="5 4"
                      />
                    </g>
                  ) : null}
              </svg>
              </div>
            </div>
          </section>

          <aside className="flex min-h-0 flex-col border-t border-slate-800 bg-slate-900/80 lg:border-l lg:border-t-0">
            <div className="grid grid-cols-5 border-b border-slate-800">
              {(
                [
                  ["fields", "Texto", Type],
                  ["style", "Estilo", Palette],
                  ["document", "Página", Ruler],
                  ["layers", "Camadas", Layers3],
                  ["queue", queue.length > 0 ? `Fila (${queue.length})` : "Fila", ListOrdered],
                ] satisfies Array<[EditorTab, string, typeof Type]>
              ).map(([tabId, label, Icon]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setTab(tabId)}
                  aria-current={tab === tabId ? "page" : undefined}
                  className={`flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 border-b-2 text-xs font-semibold transition-colors ${
                    tab === tabId
                      ? "border-primary bg-primary/10 text-slate-100"
                      : "border-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  }`}
                >
                  <Icon className="size-4" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
              {tab === "fields" ? (
                <>
                <section className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2">
                  <p className="mb-1.5 text-xs font-semibold text-slate-300">Produto do cadastro</p>
                  {activeTemplate ? (
                    <PosterProductPicker mode="single" onPick={([product]) => applyProductToPoster(product)} />
                  ) : (
                    <p className="text-xs text-slate-400">Escolha um template para preencher pelo cadastro.</p>
                  )}
                </section>
                {(
                  [
                    ["Textos", ["produto", "descricao", "complemento"], 0],
                    ["Preço", ["preco_reais", "preco_centavos", "unidade"], 3],
                    ["De / Por", ["preco_de", "preco_por"], 2],
                    ["Rodapé", ["validade", "observacao"], 0],
                  ] satisfies Array<[string, PosterFieldKey[], 0 | 2 | 3]>
                ).map(([groupLabel, keys, columnCount]) => {
                  const columns = columnCount > 0
                  return (
                  <section key={groupLabel} className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2">
                    <p className="mb-1.5 text-xs font-semibold text-slate-300">{groupLabel}</p>
                    <div className={columnCount === 3 ? "grid grid-cols-3 gap-1.5" : columnCount === 2 ? "grid grid-cols-2 gap-1.5" : "space-y-1"}>
                      {keys.map((key) => (
                        <div
                          key={key}
                          className={`rounded-md px-1 py-1 transition-colors ${
                            selectedField === key ? "bg-primary/10 ring-1 ring-primary" : ""
                          } ${columns ? "" : "flex items-center gap-1.5"}`}
                        >
                          <div className={`flex items-center justify-between gap-1 ${columns ? "mb-1" : "w-20 shrink-0"}`}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedField(key)
                                setSelectedIds([key])
                              }}
                              className="min-w-0 truncate text-left text-xs text-slate-400 hover:text-slate-100"
                              title={`Selecionar ${FIELD_META[key].label} no cartaz`}
                            >
                              {FIELD_META[key].label}
                            </button>
                            {columns ? fieldVisibilityToggle(key) : null}
                          </div>
                          <input
                            value={fields[key]}
                            aria-label={FIELD_META[key].label}
                            onFocus={() => {
                              setSelectedField(key)
                              setSelectedIds([key])
                              checkpoint()
                            }}
                            onChange={(event) =>
                              setFields((current) => ({
                                ...current,
                                [key]: event.target.value,
                              }))
                            }
                            placeholder={FIELD_META[key].hint}
                            maxLength={240}
                            className="h-8 w-full min-w-0 rounded-md border border-slate-700 bg-slate-950 px-2 text-sm text-white outline-none placeholder:text-slate-600 focus:border-primary focus:ring-2 focus:ring-primary/30"
                          />
                          {columns ? null : fieldVisibilityToggle(key)}
                        </div>
                      ))}
                    </div>
                    {groupLabel === "De / Por" ? (
                      fields.preco_de.trim() ? (
                        canEditStyle ? (
                          <label className="mt-1.5 flex cursor-pointer items-center gap-2 px-1 text-xs text-slate-300">
                            <input
                              type="checkbox"
                              checked={styles.preco_de.strike}
                              onChange={(event) => updateStyle("preco_de", "strike", event.target.checked)}
                            />
                            Riscar o preço DE
                          </label>
                        ) : null
                      ) : (
                        <p className="mt-1 px-1 text-[0.7rem] text-slate-400">
                          Preencha o Preço DE para mostrar &quot;DE R$ … POR&quot; acima do preço.
                        </p>
                      )
                    ) : null}
                    {columnCount === 3 && canEditStyle ? (
                      <label className="mt-1.5 flex cursor-pointer items-center gap-2 px-1 text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={centsLinked}
                          onChange={(event) => setCentsReduced(event.target.checked)}
                        />
                        Centavos a 50% do tamanho
                      </label>
                    ) : null}
                  </section>
                  )
                })}
                </>
              ) : tab === "style" ? (
                <>
                  <div className="sticky -top-2.5 z-10 -mx-2.5 -mt-2.5 flex flex-wrap gap-1.5 border-b border-slate-800 bg-slate-900 px-2.5 pb-2 pt-2.5">
                    {FIELD_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSelectedField(key)
                          setSelectedIds([key])
                        }}
                        className={`rounded-md px-2 py-1 text-xs transition-colors ${
                          selectedField === key
                            ? "bg-primary text-primary-foreground"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {FIELD_META[key].label}
                      </button>
                    ))}
                  </div>

                  {!activeTemplate ? (
                    <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-200">
                      Selecione ou importe um template para habilitar os ajustes de estilo.
                    </p>
                  ) : null}

                  <section className="space-y-4 rounded-lg border border-slate-800 bg-slate-900 p-3.5">
                    {/* O campo já aparece marcado nos botões acima; cor vem primeiro por ser o ajuste mais usado. */}
                    <StyleGroup title="Cores e contorno" defaultOpen={true}>
                    <div>
                      <p className="mb-1.5 text-xs text-slate-400">Cores rápidas</p>
                      <div className="grid grid-cols-8 gap-1.5">
                        {quickColors.map((color) => (
                          <div key={color} className="group relative">
                            <button
                              type="button"
                              title={colorLabel(color)}
                              aria-label={`Usar cor ${colorLabel(color)}`}
                              disabled={!canEditStyle}
                              onClick={() => updateStyle(selectedField, "color", color)}
                              className={`aspect-square w-full rounded-md border disabled:cursor-not-allowed disabled:opacity-40 ${selectedStyle.color === color ? "border-white ring-1 ring-white" : "border-slate-700"}`}
                              style={{ backgroundColor: color }}
                            />
                            <button
                              type="button"
                              title={`Remover ${colorName(color)}`}
                              aria-label={`Remover cor ${colorLabel(color)} das cores rápidas`}
                              onClick={() => saveQuickColors(quickColors.filter((item) => item !== color))}
                              className="absolute -right-1 -top-1 hidden size-4 items-center justify-center rounded-full bg-slate-950 text-[10px] leading-none text-white ring-1 ring-slate-500 group-focus-within:flex group-hover:flex"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <input
                          type="color"
                          aria-label="Escolher cor para adicionar"
                          title={colorLabel(newQuickColor)}
                          value={newQuickColor}
                          onChange={(event) => setNewQuickColor(event.target.value)}
                          className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => addQuickColor(newQuickColor)}
                          className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-slate-700 px-2 text-[0.7rem] text-slate-300 hover:bg-slate-800"
                        >
                          <Plus className="size-3" />
                          Adicionar {colorName(newQuickColor)}
                        </button>
                        <button
                          type="button"
                          title="Usar a cor atual do texto"
                          onClick={() => addQuickColor(selectedStyle.color)}
                          disabled={!canEditStyle}
                          className="inline-flex h-7 items-center justify-center rounded-md border border-slate-700 px-2 text-[0.7rem] text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                        >
                          Cor atual
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => saveQuickColors([...BRAND_COLORS])}
                        className="mt-1.5 text-[0.65rem] text-slate-500 hover:text-slate-300"
                      >
                        Restaurar cores originais
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-slate-400">
                        Texto
                        <span className="mt-1 flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-1.5">
                          <input
                            type="color"
                            value={selectedStyle.color}
                            disabled={!canEditStyle}
                            onChange={(event) =>
                              updateStyle(selectedField, "color", event.target.value)
                            }
                            className="size-6 cursor-pointer border-0 bg-transparent disabled:opacity-40"
                          />
                          <span
                            className="truncate text-[0.65rem] text-slate-300"
                            title={colorLabel(selectedStyle.color)}
                          >
                            {colorName(selectedStyle.color)}
                          </span>
                        </span>
                      </label>
                      <label className="text-xs text-slate-400">
                        Contorno
                        <span className="mt-1 flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-1.5">
                          <input
                            type="color"
                            value={
                              selectedStyle.stroke === "none"
                                ? "#000000"
                                : selectedStyle.stroke
                            }
                            disabled={!canEditStyle}
                            onChange={(event) =>
                              updateStyle(selectedField, "stroke", event.target.value)
                            }
                            className="size-6 cursor-pointer border-0 bg-transparent disabled:opacity-40"
                          />
                          <span
                            className="truncate text-[0.65rem] text-slate-300"
                            title={colorLabel(selectedStyle.stroke)}
                          >
                            {colorName(selectedStyle.stroke)}
                          </span>
                        </span>
                      </label>
                    </div>

                    <StyleSlider
                      label="Largura do contorno"
                      unit="px"
                      min={0}
                      max={6}
                      step={0.5}
                      decimals={1}
                      value={selectedStyle.strokeWidth}
                      defaultValue={DEFAULT_STYLES[selectedField].strokeWidth}
                      disabled={!canEditStyle}
                      history={sliderHistory}
                      onChange={(value, record) => {
                        updateStyle(selectedField, "strokeWidth", value, record)
                        updateStyle(
                          selectedField,
                          "stroke",
                          value === 0 ? "none" : selectedStyle.stroke === "none" ? "#000000" : selectedStyle.stroke,
                          false
                        )
                      }}
                    />

                    </StyleGroup>
                    <StyleGroup title="Tipografia" defaultOpen={true}>
                    <label className="block text-xs text-slate-400">
                      Família tipográfica
                      <Select
                        tone="dark"
                        className="mt-1 h-9 text-xs"
                        value={selectedStyle.fontFamily}
                        disabled={!canEditStyle}
                        onValueChange={(value) => updateStyle(selectedField, "fontFamily", value)}
                        options={FONT_OPTIONS.map((font) => ({
                          value: font,
                          label: font,
                          style: { fontFamily: font },
                        }))}
                      />
                    </label>

                    <div className="grid grid-cols-6 gap-1">
                      <button
                        type="button"
                        title="Negrito"
                        aria-label="Negrito"
                        disabled={!canEditStyle}
                        onClick={() =>
                          updateStyle(
                            selectedField,
                            "fontWeight",
                            selectedStyle.fontWeight === "700" ? "400" : "700"
                          )
                        }
                        className={`inline-flex h-8 items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-40 ${selectedStyle.fontWeight !== "400" ? "bg-primary text-white" : "bg-slate-800 text-slate-300"}`}
                      >
                        <Bold className="size-4" />
                      </button>
                      <button
                        type="button"
                        title="Itálico"
                        aria-label="Itálico"
                        disabled={!canEditStyle}
                        onClick={() =>
                          updateStyle(
                            selectedField,
                            "fontStyle",
                            selectedStyle.fontStyle === "italic" ? "normal" : "italic"
                          )
                        }
                        className={`inline-flex h-8 items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-40 ${selectedStyle.fontStyle === "italic" ? "bg-primary text-white" : "bg-slate-800 text-slate-300"}`}
                      >
                        <Italic className="size-4" />
                      </button>
                      <button
                        type="button"
                        title="Riscado (ex.: preço antigo)"
                        aria-label="Riscado"
                        aria-pressed={selectedStyle.strike}
                        disabled={!canEditStyle}
                        onClick={() => updateStyle(selectedField, "strike", !selectedStyle.strike)}
                        className={`inline-flex h-8 items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-40 ${selectedStyle.strike ? "bg-primary text-white" : "bg-slate-800 text-slate-300"}`}
                      >
                        <Strikethrough className="size-4" />
                      </button>
                      {(
                        [
                          ["start", AlignLeft, "Alinhar à esquerda"],
                          ["middle", AlignCenter, "Centralizar"],
                          ["end", AlignRight, "Alinhar à direita"],
                        ] satisfies Array<[TextAlign, typeof AlignLeft, string]>
                      ).map(([alignment, Icon, label]) => (
                        <button
                          key={alignment}
                          type="button"
                          title={label}
                          aria-label={label}
                          disabled={!canEditStyle}
                          onClick={() => updateStyle(selectedField, "textAlign", alignment)}
                          className={`inline-flex h-8 items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-40 ${selectedStyle.textAlign === alignment ? "bg-primary text-white" : "bg-slate-800 text-slate-300"}`}
                        >
                          <Icon className="size-4" />
                        </button>
                      ))}
                    </div>

                    <div>
                      <p className="mb-1 text-xs text-slate-400">Peso</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            ["400", "Normal"],
                            ["700", "Bold"],
                            ["900", "Black"],
                          ] satisfies Array<[FontWeight, string]>
                        ).map(([fontWeight, label]) => (
                          <button
                            key={fontWeight}
                            type="button"
                            disabled={!canEditStyle}
                            onClick={() =>
                              updateStyle(selectedField, "fontWeight", fontWeight)
                            }
                            className={`h-8 rounded-md text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                              selectedStyle.fontWeight === fontWeight
                                ? "bg-primary text-primary-foreground"
                                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <StyleSlider
                      label="Tamanho"
                      unit="pt"
                      min={fontSizeRangePt.min}
                      max={fontSizeRangePt.max}
                      value={selectedFontPt}
                      defaultValue={Math.round(logicalPxToPt(DEFAULT_STYLES[selectedField].fontSize, geometry))}
                      disabled={!canEditStyle || (selectedField === "preco_centavos" && centsLinked)}
                      history={sliderHistory}
                      onChange={(value, record) =>
                        updateStyle(selectedField, "fontSize", ptToLogicalPx(value, geometry), record)
                      }
                    />
                    {selectedField === "preco_centavos" && centsLinked ? (
                      <p className="-mt-2 text-[0.65rem] text-slate-500">
                        O tamanho dos centavos segue o R$ inteiro (50%). Desmarque a opção na aba
                        Texto para ajustar sozinho.
                      </p>
                    ) : null}

                    </StyleGroup>
                    <StyleGroup title="Espaçamento" defaultOpen={false}>
                    <StyleSlider
                      label="Largura máxima"
                      unit="%"
                      min={10}
                      max={100}
                      value={selectedStyle.maxWidth}
                      defaultValue={DEFAULT_STYLES[selectedField].maxWidth}
                      disabled={!canEditStyle}
                      history={sliderHistory}
                      onChange={(value, record) => updateStyle(selectedField, "maxWidth", value, record)}
                    />

                    <StyleSlider
                      label="Entrelinha"
                      min={0.8}
                      max={2}
                      step={0.1}
                      decimals={1}
                      value={selectedStyle.lineHeight}
                      defaultValue={DEFAULT_STYLES[selectedField].lineHeight}
                      disabled={!canEditStyle}
                      history={sliderHistory}
                      onChange={(value, record) => updateStyle(selectedField, "lineHeight", value, record)}
                    />

                    <StyleSlider
                      label="Espaçamento entre letras"
                      unit="px"
                      min={-4}
                      max={16}
                      step={0.5}
                      decimals={1}
                      value={selectedStyle.letterSpacing}
                      defaultValue={DEFAULT_STYLES[selectedField].letterSpacing}
                      disabled={!canEditStyle}
                      history={sliderHistory}
                      onChange={(value, record) => updateStyle(selectedField, "letterSpacing", value, record)}
                    />

                    </StyleGroup>
                    <StyleGroup title="Posição" defaultOpen={false}>
                    <StyleSlider
                      label="Posição X"
                      unit="%"
                      min={POSITION_MIN}
                      max={POSITION_MAX}
                      step={0.5}
                      decimals={1}
                      value={selectedStyle.x}
                      defaultValue={DEFAULT_STYLES[selectedField].x}
                      disabled={!canEditStyle}
                      history={sliderHistory}
                      onChange={(value, record) => updateStyle(selectedField, "x", value, record)}
                    />

                    <StyleSlider
                      label="Posição Y"
                      unit="%"
                      min={POSITION_MIN}
                      max={POSITION_MAX}
                      step={0.5}
                      decimals={1}
                      value={selectedStyle.y}
                      defaultValue={DEFAULT_STYLES[selectedField].y}
                      disabled={!canEditStyle}
                      history={sliderHistory}
                      onChange={(value, record) => updateStyle(selectedField, "y", value, record)}
                    />

                    </StyleGroup>
                    <StyleGroup title="Sombra" defaultOpen={false}>
                    <div>
                      <div className="grid grid-cols-[1fr_5rem] gap-2">
                        <StyleSlider
                          label="Desfoque da sombra"
                          unit="px"
                          min={0}
                          max={20}
                          value={selectedStyle.shadowBlur}
                          defaultValue={DEFAULT_STYLES[selectedField].shadowBlur}
                          disabled={!canEditStyle}
                          history={sliderHistory}
                          onChange={(value, record) => updateStyle(selectedField, "shadowBlur", value, record)}
                        />
                        <label className="text-xs text-slate-400">
                          Cor
                          <input
                            type="color"
                            value={selectedStyle.shadowColor}
                            disabled={!canEditStyle}
                            onChange={(event) =>
                              updateStyle(selectedField, "shadowColor", event.target.value)
                            }
                            className="mt-1 block h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        <span className="mt-0.5 block truncate text-[0.6rem] text-slate-500">
                            {colorName(selectedStyle.shadowColor)}
                          </span>
                        </label>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        <StyleSlider
                          label="Sombra X"
                          unit="px"
                          min={-20}
                          max={20}
                          value={selectedStyle.shadowX}
                          defaultValue={DEFAULT_STYLES[selectedField].shadowX}
                          disabled={!canEditStyle}
                          history={sliderHistory}
                          onChange={(value, record) => updateStyle(selectedField, "shadowX", value, record)}
                        />
                        <StyleSlider
                          label="Sombra Y"
                          unit="px"
                          min={-20}
                          max={20}
                          value={selectedStyle.shadowY}
                          defaultValue={DEFAULT_STYLES[selectedField].shadowY}
                          disabled={!canEditStyle}
                          history={sliderHistory}
                          onChange={(value, record) => updateStyle(selectedField, "shadowY", value, record)}
                        />
                      </div>
                    </div>

                    </StyleGroup>
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3">
                      <button
                        type="button"
                        disabled={!canEditStyle}
                        onClick={() =>
                          updateStyle(selectedField, "visible", !selectedStyle.visible)
                        }
                        className="flex h-9 items-center justify-center gap-2 rounded-md bg-slate-800 text-xs text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {selectedStyle.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                        {selectedStyle.visible ? "Visível" : "Oculto"}
                      </button>
                      <button
                        type="button"
                        disabled={!canEditStyle}
                        onClick={() =>
                          updateStyle(selectedField, "locked", !selectedStyle.locked)
                        }
                        className="flex h-9 items-center justify-center gap-2 rounded-md bg-slate-800 text-xs text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {selectedStyle.locked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
                        {selectedStyle.locked ? "Bloqueado" : "Livre"}
                      </button>
                    </div>
                  </section>
                </>
              ) : tab === "queue" ? (
                <PosterQueuePanel
                  queue={queue}
                  templates={templates}
                  activeTemplateId={activeTemplate?.id ?? null}
                  editingQueueId={editingQueueId}
                  exporting={exporting}
                  importingSheet={importingSheet}
                  sheetTemplateId={sheetTemplateId}
                  onAddCurrent={addToQueue}
                  onCancelEditing={() => setEditingQueueId(null)}
                  onAddProducts={addProductsToQueue}
                  onSheetTemplateChange={setSheetTemplateId}
                  onImportSheet={(file) => void importSheetToQueue(file)}
                  onDownloadSheetTemplate={downloadSheetTemplate}
                  onEdit={loadQueueItem}
                  onDuplicate={duplicateQueueItem}
                  onMove={moveQueueItem}
                  onRemove={removeQueueItem}
                  onExport={() => openPdfDialog("queue")}
                  onClear={() => void clearQueue()}
                />
              ) : tab === "document" ? (
                <>
                  {/* Impressão e fundo são assuntos diferentes: dois grupos que abrem e fecham. */}
                  <section className="space-y-4 rounded-lg border border-slate-800 bg-slate-900 p-3.5">
                    <StyleGroup title="Impressão" defaultOpen={true}>
                    <label className="block text-xs text-slate-400">
                      Formato
                      <Select
                        tone="dark"
                        className="mt-1 h-9 text-xs"
                        value={documentSettings.paper}
                        onValueChange={(value) =>
                          updateDocument("paper", value as PosterDocumentSettings["paper"])
                        }
                        options={Object.entries(PAPER_SIZES_MM).map(([value, paper]) => ({
                          value,
                          label: `${paper.label} - ${paper.width} x ${paper.height} mm`,
                        }))}
                      />
                    </label>

                    <div>
                      <p className="mb-1.5 text-xs text-slate-400">Orientação</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            ["portrait", "Retrato"],
                            ["landscape", "Paisagem"],
                          ] satisfies Array<[
                            PosterDocumentSettings["orientation"],
                            string,
                          ]>
                        ).map(([orientation, label]) => (
                          <button
                            key={orientation}
                            type="button"
                            onClick={() => updateDocument("orientation", orientation)}
                            className={`h-9 rounded-md text-xs ${documentSettings.orientation === orientation ? "bg-primary text-white" : "bg-slate-800 text-slate-300"}`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-slate-400">
                        Sangria (mm)
                        <input
                          type="number"
                          min="0"
                          max="20"
                          step="0.5"
                          value={documentSettings.bleedMm}
                          onChange={(event) =>
                            updateDocument("bleedMm", Math.max(0, Number(event.target.value)))
                          }
                          className="mt-1 h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-sm text-white outline-none focus:border-primary"
                        />
                      </label>
                      <label className="text-xs text-slate-400">
                        Margem segura (mm)
                        <input
                          type="number"
                          min="0"
                          max="40"
                          step="1"
                          value={documentSettings.safeMarginMm}
                          onChange={(event) =>
                            updateDocument(
                              "safeMarginMm",
                              Math.max(0, Number(event.target.value))
                            )
                          }
                          className="mt-1 h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-sm text-white outline-none focus:border-primary"
                        />
                      </label>
                    </div>

                    <div>
                      <p className="mb-1.5 text-xs text-slate-400">Resolução</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {([150, 300] as const).map((dpi) => (
                          <button
                            key={dpi}
                            type="button"
                            onClick={() => updateDocument("dpi", dpi)}
                            className={`h-9 rounded-md text-xs ${documentSettings.dpi === dpi ? "bg-primary text-white" : "bg-slate-800 text-slate-300"}`}
                          >
                            {dpi} DPI
                          </button>
                        ))}
                      </div>
                    </div>

                    </StyleGroup>
                    <StyleGroup title="Fundo do template" defaultOpen={false}>
                    <label className="block text-xs text-slate-400">
                      Ajuste do fundo
                      <Select
                        tone="dark"
                        className="mt-1 h-9 text-xs"
                        value={documentSettings.backgroundFit}
                        onValueChange={(value) =>
                          updateDocument(
                            "backgroundFit",
                            value as PosterDocumentSettings["backgroundFit"]
                          )
                        }
                        options={[
                          { value: "cover", label: "Preencher e recortar" },
                          { value: "contain", label: "Exibir imagem inteira" },
                          { value: "stretch", label: "Esticar até as bordas" },
                        ]}
                      />
                    </label>

                    <div>
                      <div className="space-y-3">
                        {(
                          [
                            ["backgroundOpacity", "Opacidade", 0, 1, 0.05],
                            ["backgroundBrightness", "Brilho", 0.4, 1.8, 0.05],
                            ["backgroundContrast", "Contraste", 0.4, 1.8, 0.05],
                            ["backgroundScale", "Escala", 0.5, 2, 0.05],
                            ["backgroundOffsetX", "Posição X", -50, 50, 1],
                            ["backgroundOffsetY", "Posição Y", -50, 50, 1],
                          ] satisfies Array<[
                            keyof PosterDocumentSettings,
                            string,
                            number,
                            number,
                            number,
                          ]>
                        ).map(([key, label, min, max, step]) => (
                          <StyleSlider
                            key={key}
                            label={label}
                            min={min}
                            max={max}
                            step={step}
                            decimals={step < 1 ? 2 : 0}
                            value={Number(documentSettings[key])}
                            defaultValue={Number(DEFAULT_DOCUMENT_SETTINGS[key])}
                            history={sliderHistory}
                            onChange={(value, record) => updateDocument(key, value as never, record)}
                          />
                        ))}
                      </div>
                    </div>
                    </StyleGroup>
                    <StyleGroup title="Guias do editor" defaultOpen={false}>
                    <div className="space-y-3">
                      {(
                        [
                          ["showGuides", "Corte e margem segura"],
                          ["showGrid", "Grade de 5 mm"],
                          ["showRulers", "Réguas em milímetros"],
                          ["snapToGrid", "Encaixar na grade"],
                          ["includeCropMarks", "Marcas de corte na exportação"],
                        ] satisfies Array<[keyof PosterDocumentSettings, string]>
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center justify-between gap-3 text-xs text-slate-300"
                        >
                          {label}
                          <input
                            type="checkbox"
                            checked={Boolean(documentSettings[key])}
                            onChange={(event) =>
                              updateDocument(key, event.target.checked as never)
                            }
                            className="size-4 accent-primary"
                          />
                        </label>
                      ))}
                    </div>
                    </StyleGroup>
                  </section>

                  <section
                    className={`rounded-lg border p-3 ${lowResolution ? "border-amber-500/50 bg-amber-500/10" : "border-emerald-500/40 bg-emerald-500/10"}`}
                  >
                    <div className="flex items-start gap-2">
                      {lowResolution ? (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
                      ) : (
                        <FileImage className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                      )}
                      <div className="min-w-0 text-xs">
                        <p className="font-semibold text-slate-100">
                          {lowResolution ? "Imagem abaixo da resolução ideal" : "Resolução adequada"}
                        </p>
                        <p className="mt-1 text-slate-400">
                          Saida: {outputSize.width} x {outputSize.height} px
                        </p>
                        {activeTemplate ? (
                          <p className="text-slate-500">
                            Fundo: {activeTemplate.width} x {activeTemplate.height} px
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </section>
                </>
              ) : (
                <>
                  {primaryBounds ? (
                    <section className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-slate-100">
                            Alinhar e organizar
                          </p>
                          <p className="text-[0.65rem] text-slate-500">
                            {selectedBounds.length} selecionado(s)
                          </p>
                        </div>
                        <Move className="size-4 text-primary" />
                      </div>

                      <div>
                        <p className="mb-1.5 text-[0.65rem] text-slate-400">Alinhamento</p>
                        <div className="grid grid-cols-6 gap-1">
                          {(
                            [
                              ["left", AlignLeft, "Alinhar à esquerda"],
                              ["center-x", AlignCenter, "Centralizar horizontalmente"],
                              ["right", AlignRight, "Alinhar à direita"],
                              ["top", ArrowUpToLine, "Alinhar ao topo"],
                              ["center-y", Move, "Centralizar verticalmente"],
                              ["bottom", ArrowDownToLine, "Alinhar abaixo"],
                            ] satisfies Array<[
                              "left" | "center-x" | "right" | "top" | "center-y" | "bottom",
                              typeof AlignLeft,
                              string,
                            ]>
                          ).map(([alignment, Icon, label]) => (
                            <button
                              key={alignment}
                              type="button"
                              title={label}
                              aria-label={label}
                              onClick={() => alignSelectedElements(alignment)}
                              className="inline-flex h-8 items-center justify-center rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700"
                            >
                              <Icon className="size-3.5" />
                            </button>
                          ))}
                        </div>
                        {/* Distribuir só aparece com 3 ou mais: no lugar, a dica de como liberar. */}
                        <div className={`mt-1 grid gap-1 ${selectedBounds.length >= 3 ? "grid-cols-3" : "grid-cols-1"}`}>
                          {selectedBounds.length >= 3 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => distributeSelectedElements("horizontal")}
                                title="Espaçamento igual na horizontal"
                                className="h-8 rounded-md bg-slate-800 text-xs text-slate-300 hover:bg-slate-700"
                              >
                                Distribuir H
                              </button>
                              <button
                                type="button"
                                onClick={() => distributeSelectedElements("vertical")}
                                title="Espaçamento igual na vertical"
                                className="h-8 rounded-md bg-slate-800 text-xs text-slate-300 hover:bg-slate-700"
                              >
                                Distribuir V
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            onClick={centerSelectionOnCanvas}
                            title="Centralizar a seleção no cartaz"
                            className="h-8 rounded-md bg-slate-800 text-xs text-slate-300 hover:bg-slate-700"
                          >
                            Centralizar no cartaz
                          </button>
                        </div>
                        {selectedBounds.length < 3 ? (
                          <p className="mt-1 text-[0.7rem] text-slate-400">
                            Selecione 3 ou mais (Shift + clique) para distribuir com espaço igual.
                          </p>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-2 gap-1 border-t border-slate-800 pt-3">
                        {(
                          [
                            ["copy", "Copiar", Copy],
                            ["duplicate", "Duplicar", CopyPlus],
                            ...(clipboardCount > 0 ? [["paste", `Colar (${clipboardCount})`, ClipboardPaste]] : []),
                            ["delete", "Excluir", Trash2],
                          ] as Array<["copy" | "duplicate" | "paste" | "delete", string, typeof Copy]>
                        ).map(([action, label, Icon]) => (
                          <button
                            key={action}
                            type="button"
                            onClick={() => {
                              if (action === "copy") copySelected()
                              else if (action === "duplicate") duplicateSelected()
                              else if (action === "paste") pasteSelected()
                              else deleteSelected()
                            }}
                            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-xs ${
                              action === "delete" ? "bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            }`}
                          >
                            <Icon className="size-3.5" />
                            {label}
                          </button>
                        ))}
                      </div>

                      {isPosterFieldKey(primarySelectedId) ? (
                        <div className={`grid gap-1 ${copiedStyle ? "grid-cols-2" : "grid-cols-1"}`}>
                          <button
                            type="button"
                            onClick={copySelectedStyle}
                            title="Copia fonte, tamanho e cores para aplicar em outro texto"
                            className="h-8 rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Copiar estilo
                          </button>
                          {copiedStyle ? (
                            <button
                              type="button"
                              onClick={pasteSelectedStyle}
                              className="h-8 rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                            >
                              Aplicar estilo
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </section>
                  ) : null}

                  {selectedCustomElement ? (
                    <section className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-100">Propriedades</p>
                        {selectedCustomElement.kind === "barcode" ? (
                          <Barcode className="size-4 text-primary" />
                        ) : selectedCustomElement.kind === "image" ? (
                          <ImagePlus className="size-4 text-primary" />
                        ) : (
                          <Palette className="size-4 text-primary" />
                        )}
                      </div>

                      <label className="block text-[0.65rem] text-slate-400">
                        Nome da camada
                        <input
                          value={selectedCustomElement.name}
                          maxLength={60}
                          onChange={(event) =>
                            updateCustomElement(selectedCustomElement.id, { name: event.target.value })
                          }
                          className="mt-1 h-8 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs text-white outline-none focus:border-primary"
                        />
                      </label>

                      {selectedCustomElement.kind !== "image" && selectedCustomElement.kind !== "shape" ? (
                        <label className="block text-[0.65rem] text-slate-400">
                          {selectedCustomElement.kind === "barcode" ? "Código" : "Texto"}
                          <textarea
                            value={selectedCustomElement.value}
                            maxLength={240}
                            rows={2}
                            onChange={(event) =>
                              updateCustomElement(selectedCustomElement.id, { value: event.target.value })
                            }
                            className="mt-1 w-full resize-y rounded-md border border-slate-700 bg-slate-950 p-2 text-xs text-white outline-none focus:border-primary"
                          />
                        </label>
                      ) : null}

                      {selectedCustomElement.kind === "text" || selectedCustomElement.kind === "badge" ? (
                        <>
                          <label className="block text-[0.65rem] text-slate-400">
                            Fonte
                            <Select
                              tone="dark"
                              className="mt-1 h-8 text-xs"
                              value={selectedCustomElement.fontFamily}
                              onValueChange={(value) =>
                                updateCustomElement(selectedCustomElement.id, { fontFamily: value })
                              }
                              options={FONT_OPTIONS.map((font) => ({
                                value: font,
                                label: font,
                                style: { fontFamily: font },
                              }))}
                            />
                          </label>
                          <StyleSlider
                            label="Tamanho"
                            unit="pt"
                            min={fontSizeRangePt.min}
                            max={fontSizeRangePt.max}
                            value={Math.round(logicalPxToPt(selectedCustomElement.fontSize, geometry))}
                            history={sliderHistory}
                            onChange={(value, record) =>
                              updateCustomElement(
                                selectedCustomElement.id,
                                { fontSize: ptToLogicalPx(value, geometry) },
                                record
                              )
                            }
                          />
                          <div className="grid grid-cols-5 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateCustomElement(selectedCustomElement.id, {
                                  fontWeight: selectedCustomElement.fontWeight === "400" ? "900" : "400",
                                })
                              }
                              className="inline-flex h-8 items-center justify-center rounded-md bg-slate-800 text-slate-300"
                            >
                              <Bold className="size-3.5" aria-hidden />
                              <span className="sr-only">Negrito</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateCustomElement(selectedCustomElement.id, {
                                  fontStyle: selectedCustomElement.fontStyle === "italic" ? "normal" : "italic",
                                })
                              }
                              className="inline-flex h-8 items-center justify-center rounded-md bg-slate-800 text-slate-300"
                            >
                              <Italic className="size-3.5" aria-hidden />
                              <span className="sr-only">Itálico</span>
                            </button>
                            {(["start", "middle", "end"] as const).map((alignment, index) => {
                              const Icon = [AlignLeft, AlignCenter, AlignRight][index]
                              return (
                                <button
                                  key={alignment}
                                  type="button"
                                  onClick={() =>
                                    updateCustomElement(selectedCustomElement.id, { textAlign: alignment })
                                  }
                                  className={`inline-flex h-8 items-center justify-center rounded-md ${selectedCustomElement.textAlign === alignment ? "bg-primary text-white" : "bg-slate-800 text-slate-300"}`}
                                >
                                  <Icon className="size-3.5" />
                                </button>
                              )
                            })}
                          </div>
                        </>
                      ) : null}

                      {selectedCustomElement.kind === "shape" ? (
                        <label className="block text-[0.65rem] text-slate-400">
                          Forma
                          <Select
                            tone="dark"
                            className="mt-1 h-8 text-xs"
                            value={selectedCustomElement.shape}
                            onValueChange={(value) =>
                              updateCustomElement(selectedCustomElement.id, {
                                shape: value as PosterCustomElement["shape"],
                              })
                            }
                            options={[
                              { value: "rectangle", label: "Retângulo" },
                              { value: "ellipse", label: "Círculo / elipse" },
                              { value: "star", label: "Estrela" },
                              { value: "brush", label: "Pincelada" },
                              { value: "brush2", label: "Pincelada 2" },
                            ]}
                          />
                        </label>
                      ) : null}

                      {selectedCustomElement.kind !== "image" ? (
                        <div className="grid grid-cols-3 gap-2">
                          <label className="text-[0.65rem] text-slate-400">
                            Texto
                            <input
                              type="color"
                              value={selectedCustomElement.color}
                              onChange={(event) =>
                                updateCustomElement(selectedCustomElement.id, { color: event.target.value })
                              }
                              className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950"
                            />
                            <span className="mt-0.5 block truncate text-[0.6rem] text-slate-500">
                              {colorName(selectedCustomElement.color)}
                            </span>
                          </label>
                          <label className="text-[0.65rem] text-slate-400">
                            Fundo
                            <input
                              type="color"
                              value={selectedCustomElement.fill === "transparent" ? "#ffffff" : selectedCustomElement.fill}
                              onChange={(event) =>
                                updateCustomElement(selectedCustomElement.id, { fill: event.target.value })
                              }
                              className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950"
                            />
                            <span className="mt-0.5 block truncate text-[0.6rem] text-slate-500">
                              {colorName(selectedCustomElement.fill)}
                            </span>
                          </label>
                          <label className="text-[0.65rem] text-slate-400">
                            Borda
                            <input
                              type="color"
                              value={selectedCustomElement.stroke === "none" ? "#ffffff" : selectedCustomElement.stroke}
                              onChange={(event) =>
                                updateCustomElement(selectedCustomElement.id, {
                                  stroke: event.target.value,
                                  strokeWidth: Math.max(1, selectedCustomElement.strokeWidth),
                                })
                              }
                              className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950"
                            />
                            <span className="mt-0.5 block truncate text-[0.6rem] text-slate-500">
                              {colorName(selectedCustomElement.stroke)}
                            </span>
                          </label>
                        </div>
                      ) : null}

                      {selectedCustomElement.kind === "image" ? (
                        <Button asChild variant="outline" size="sm" className="w-full border-slate-700 bg-slate-950">
                          <label
                            htmlFor="poster-element-image-upload"
                            className="cursor-pointer"
                            onClick={() => setImageReplaceTargetId(selectedCustomElement.id)}
                          >
                            <ImagePlus data-icon="inline-start" /> Trocar imagem
                          </label>
                        </Button>
                      ) : null}
                    </section>
                  ) : null}

                  <section className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-100">Camadas</p>
                        <p className="text-[0.7rem] text-slate-400">A de cima fica na frente</p>
                      </div>
                      <Layers3 className="size-4 text-primary" />
                    </div>
                    <div className="space-y-1.5">
                      {[...layerOrder].reverse().map((elementId) => {
                        const originalIndex = layerOrder.indexOf(elementId)
                        const field = isPosterFieldKey(elementId) ? elementId : null
                        const custom = customElements.find((element) => element.id === elementId)
                        if (!field && !custom) return null
                        const name = field ? FIELD_META[field].label : custom?.name ?? "Elemento"
                        const visible = field ? styles[field].visible : custom?.visible ?? false
                        const locked = field ? styles[field].locked : custom?.locked ?? false
                        const bounds = allElementBounds.find((item) => item.id === elementId)
                        return (
                          <div
                            key={elementId}
                            className={`grid grid-cols-[minmax(0,1fr)_repeat(4,1.75rem)] items-center gap-1 rounded-md border p-1.5 ${selectedIds.includes(elementId) ? "border-primary bg-primary/10" : "border-slate-800 bg-slate-950"}`}
                          >
                            <button
                              type="button"
                              onClick={(event) =>
                                selectElement(
                                  elementId,
                                  event.shiftKey || event.metaKey || event.ctrlKey
                                )
                              }
                              className="truncate px-1 text-left text-xs font-medium text-slate-100"
                            >
                              {name}
                            </button>
                            <button
                              type="button"
                              title={visible ? "Ocultar" : "Mostrar"}
                              aria-label={visible ? "Ocultar" : "Mostrar"}
                              onClick={() =>
                                field
                                  ? updateStyle(field, "visible", !visible)
                                  : custom && updateCustomElement(custom.id, { visible: !visible })
                              }
                              className="inline-flex size-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800"
                            >
                              {visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                            </button>
                            <button
                              type="button"
                              title={locked ? "Desbloquear" : "Bloquear"}
                              aria-label={locked ? "Desbloquear" : "Bloquear"}
                              onClick={() =>
                                field
                                  ? updateStyle(field, "locked", !locked)
                                  : custom && updateCustomElement(custom.id, { locked: !locked })
                              }
                              className="inline-flex size-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800"
                            >
                              {locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                            </button>
                            <button
                              type="button"
                              title="Subir camada"
                              aria-label="Subir camada"
                              // Já na frente: o botão some em vez de ficar apagado.
                              onClick={() => updateLayerOrder(elementId, 1)}
                              className={`inline-flex size-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800 ${
                                originalIndex === layerOrder.length - 1 ? "invisible" : ""
                              }`}
                            >
                              <ChevronUp className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Descer camada"
                              aria-label="Descer camada"
                              onClick={() => updateLayerOrder(elementId, -1)}
                              className={`inline-flex size-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800 ${
                                originalIndex === 0 ? "invisible" : ""
                              }`}
                            >
                              <ChevronDown className="size-3.5" />
                            </button>
                            {bounds && elementId === primarySelectedId ? (
                      <div className="col-span-full mt-1 grid grid-cols-3 gap-1.5 px-1 pb-1">
                        {(
                          [
                            ["x", "Posição X", bounds.x, POSITION_MIN, POSITION_MAX, 0.1],
                            ["y", "Posição Y", bounds.y, POSITION_MIN, POSITION_MAX, 0.1],
                            ["width", "Largura", bounds.width, 1, 300, 0.1],
                            ["height", "Altura", bounds.height, 1, 300, 0.1],
                            ["rotation", "Rotação", bounds.rotation, -180, 180, 1],
                            ["opacity", "Opacidade", bounds.opacity, 0, 1, 0.05],
                          ] satisfies Array<[
                            "x" | "y" | "width" | "height" | "rotation" | "opacity",
                            string,
                            number,
                            number,
                            number,
                            number,
                          ]>
                        ).map(([key, label, value, min, max, step]) => (
                          <label key={key} className="text-[0.65rem] text-slate-400">
                            {label}
                            <input
                              type="number"
                              min={min}
                              max={max}
                              step={step}
                              value={Number(value.toFixed(2))}
                              onChange={(event) =>
                                updatePrimaryTransform(key, Number(event.target.value))
                              }
                              className="mt-1 h-8 w-full rounded-md border border-slate-700 bg-slate-950 px-2 text-xs text-white outline-none focus:border-primary"
                            />
                          </label>
                        ))}
                      </div>
                            ) : (
                              // Prévia do conteúdo: posição e tamanho ficam no editor da camada selecionada.
                              <p className="col-span-full truncate px-1 text-[0.7rem] text-slate-400">
                                {(field
                                  ? displayFields[field]
                                  : custom?.kind === "image"
                                    ? "Imagem"
                                    : custom?.kind === "shape"
                                      ? "Forma"
                                      : custom?.value) || "Vazio"}
                                {visible ? "" : " · oculto"}
                                {locked ? " · travado" : ""}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </section>

                  <PosterVersionsPanel
                    cloudStatus={cloudStatus}
                    cloudMessage={cloudMessage}
                    lastSavedAt={lastSavedAt}
                    versions={savedVersions}
                    canSave={Boolean(activeTemplate)}
                    onRetryCloud={() => {
                      setCloudMessage(null)
                      setCloudStatus("loading")
                    }}
                    onSave={(name) => void saveVersion(name)}
                    onRename={renameVersion}
                    onRestore={(version) => void restoreVersion(version)}
                    onDelete={(version) => void deleteVersion(version)}
                  />
                </>
              )}
            </div>
          </aside>
        </div>
      </div>
    </>
  )
}
