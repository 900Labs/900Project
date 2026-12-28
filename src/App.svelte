<script lang="ts">
  import { onMount, tick } from "svelte";
  import { DRAFT_SAFETY_COPY } from "./lib/i18n/draft-safety";
  import { version } from "../package.json";

  import UpdaterPanel from "./lib/UpdaterPanel.svelte";
  import OverviewCards from "./lib/OverviewCards.svelte";
  import PdfPreviewFrame from "./lib/PdfPreviewFrame.svelte";
  import WorkspaceHero from "./lib/WorkspaceHero.svelte";
  import BackupRecovery from "./lib/BackupRecovery.svelte";
  import OutputReceipt from "./lib/OutputReceipt.svelte";
  import ShareSummary from "./lib/ShareSummary.svelte";
  import { SHARING } from "./lib/i18n/sharing";
  import { datedOutputPath, freshOutputStamps, nextOutputStamp } from "./lib/output-names";
  import ConfirmAction from "./lib/ConfirmAction.svelte";
  import TaskFilterBar from "./lib/TaskFilterBar.svelte";
  import { FILTERS } from "./lib/i18n/filters";
  import ProjectCompletion from "./lib/ProjectCompletion.svelte";
  import TaskEditor from "./lib/TaskEditor.svelte";
  import ActiveTimer from "./lib/ActiveTimer.svelte";
  import { formatTimerClock } from "./lib/timer";
  import { dateIssue } from "./lib/task-dates";
  import { COMPLETION } from "./lib/i18n/completion";
  import { ONBOARDING } from "./lib/i18n/onboarding";
  import { DELETION } from "./lib/i18n/deletion";
  import { TIMER } from "./lib/i18n/timer";
  import {
    BACKUP_INTERVAL,
    LAST_BACKUP,
    REMINDER_OPTIONS,
    backupReminder,
  } from "./lib/backup-reminders";
  import { BACKUP_REMINDERS } from "./lib/i18n/backup-reminders";
  import {
    archiveProject,
    checkForUpdate,
    configureAppLock,
    backupWorkspace,
    createAttachment,
    createBudgetAllocation,
    createBudgetCategory,
    createBudgetExpenseEntry,
    createLabel,
    createMilestone,
    createProject,
    createRecurringTaskRule,
    createTaskDependency,
    createTask,
    createTeamMember,
    createWorkspace,
    deleteBudgetAllocation,
    deleteBudgetCategory,
    deleteAttachment,
    deleteTaskDependency,
    deleteBudgetExpenseEntry,
    deleteProjectCapacityProfile,
    deleteLabel,
    deleteMilestone,
    deleteProject,
    deleteRecurringTaskRule,
    deleteTask,
    deleteTeamMember,
    exportImportReviewHandoff,
    exportProjectBundle,
    exportProjectPdf,
    exportProjectReportCsv,
    exportSupportBundle,
    getAppLockStatus,
    importProjectBundle,
    lockAppLock,
    listAppSettings,
    listAttachments,
    listLabels,
    listMilestones,
    listProjectTemplates,
    listRecurringTaskRules,
    listProjects,
    listTaskDependencies,
    listTasks,
    listTeamMembers,
    openAttachment,
    openImportConflictAttachment,
    openWorkspace,
    projectBudgetSnapshot,
    pauseTimer,
    previewAttachment,
    previewImportConflictAttachment,
    projectDashboard,
    projectReportSnapshot,
    repairWorkspaceIntegrity,
    revealWorkspace,
    suggestedWorkspacePath,
    revealAttachment,
    revealImportConflictAttachment,
    restartForUpdate,
    resumeTimer,
    searchTaskIds,
    setMilestoneCompleted,
    setProjectCompleted,
    startTimer,
    stopTimer,
    taskTree,
    timeEntries,
    timerState,
    unlockAppLock,
    installUpdate,
    updaterStatus,
    updateAttachment,
    updateProject,
    updateTask,
    upsertProjectCapacityProfile,
    upsertAppSetting,
    upsertProjectWorkCalendar,
    workspaceIntegrityAudit,
    workspaceOverview,
    workspaceStatus,
  } from "./lib/api";
  import {
    attachmentConflictSupportsHybridResolution,
    attachmentHasInlinePreview,
    attachmentNeedsTaskReassignment,
    attachmentPreviewMessageKey,
    summarizeAttachmentConflict,
    conflictHasIncomingAttachment,
    conflictHasLocalAttachment,
    attachmentScopeSelectionsEqual,
    retainAttachmentScopeSelections,
  } from "./lib/attachments";
  import { summarizeBudgetDonors } from "./lib/budget";
  import {
    buildCalendarMonth,
    buildCalendarWeekdayLabels,
    currentCalendarDate,
    currentCalendarMonthAnchor,
    shiftCalendarMonth,
  } from "./lib/calendar";
  import {
    CURRENCY_CONFIRMATION,
    formatMoney,
    moneyFieldValue,
    moneyInputError,
    moneyInputHint,
    parseMoneyDraft,
    type MoneyDraft,
  } from "./lib/money";
  import { bindCatalog } from "./lib/i18n/ui";
  import { displayError } from "./lib/i18n/native-errors";
  import { validation } from "./lib/i18n/validation";
  import { PROJECTS } from "./lib/i18n/projects";
  import { TASKS } from "./lib/i18n/tasks";
  import { SCHEDULING } from "./lib/i18n/scheduling";
  import { formatImportConflictFieldValue } from "./lib/i18n/conflict-values";
  import { PLANNING } from "./lib/i18n/planning";
  import {
    REPORTS,
    integrityFindingCopy,
    integrityEvidenceSubjectKey,
    integrityEvidenceCopy,
    integrityRepairActionKey,
  } from "./lib/i18n/reports";
  import {
    SHARED,
    enumLabel,
    taskCount,
    visibleConflictCount,
  } from "./lib/i18n/shared";
  import { dialogFilters, pickOpenPath, pickSavePath } from "./lib/file-dialog";
  import {
    formatDate,
    formatDateTime,
    formatDueDate,
    formatDuration,
    formatUnit,
    regionalLocale,
    formatNumber,
    parseIntegerInput,
  } from "./lib/format";
  import {
    applyTaskDateDelta,
    buildGanttModel,
    chooseZoomToFit,
    formatDependencyType,
    formatLagLabel,
    GANTT_ZOOM_LEVELS,
    type GanttDragMode,
    type GanttZoom,
  } from "./lib/gantt";
  import {
    applySuggestedPath,
    slugifyProjectFileSegment,
    buildImportReviewHandoffOutputPath,
    buildSupportBundleOutputPath,
    canRepairOrphanAttachmentBlobs,
    summarizeIntegrityEvidence,
    validateSupportBundleOutputPath,
  } from "./lib/maintainer-panel";
  import {
    LOCALE_OPTIONS,
    localeDirection,
    localizeTemplateDescription,
    localizeTemplateName,
    localizeTemplateSector,
    normalizeLocale,
    translate,
    translateCalendarEventLabel,
    translateImportConflictEntityType,
    translateImportConflictFieldLabel,
    translateImportConflictGuidance,
    translateImportConflictOperation,
    translateImportConflictReason,
    type SupportedLocale,
  } from "./lib/i18n";
  import {
    buildImportConflictFallbackFocusActions,
    buildImportConflictAttachmentCapabilityOptions,
    buildImportConflictEntityTypeOptions,
    buildImportConflictGroups,
    countVisibleImportConflicts,
    filterImportConflictsByFocus,
    type ImportConflictFallbackFocusAction,
    type ImportConflictGroup,
    type ImportConflictAttachmentCapabilityFilter,
    type ImportConflictVisibilityMode,
  } from "./lib/import-conflicts";
  import {
    applyResolutionToReason,
    buildImportReviewHandoffArtifact,
    buildImportConflictResolutions,
    clearResolutionForConflict,
    clearResolutionForReason,
    conflictResolutionKey,
    countResolvedConflicts,
    retainMatchingResolutionSelections,
    summarizeSelectedResolutionStrategies,
    type ImportResolutionSelections,
  } from "./lib/import-resolutions";
  import {
    adjacentStatus,
    buildBoardColumns,
    buildVisibleTaskTree,
    getTaskStatusLabel,
    matchesTaskFilters,
    planTaskPointerDrop,
    planTaskMove,
    sortTasksByPosition,
    TASK_STATUS_ORDER,
    type TaskBoardDropTarget,
    type TaskFilters,
    type TaskMoveDirection,
  } from "./lib/task-board";
  import {
    buildTrendPath,
    burndownValues,
    burnupCompletedValues,
    burnupScopeValues,
    formatUtilizationPercent,
    peakVelocity,
    upcomingCalendarEvents,
  } from "./lib/reporting";
  import { describeRecurringRule } from "./lib/recurrence";
  import {
    formatDailyCapacity,
    formatWorkingWeekdayLabels,
    parseHolidayDateList,
    serializeHolidayDates,
  } from "./lib/schedule";
  import { updaterCanCheck } from "./lib/updater";
  import type { UpdaterPhase } from "./lib/updater";
  import type {
    AppLockStatus,
    AppOverview,
    AvailableUpdateSummary,
    AttachmentPreview,
    AttachmentSummary,
    BudgetAllocationSummary,
    BudgetCategorySummary,
    BudgetExpenseEntrySummary,
    CalendarEventSummary,
    AppSettingEntry,
    ConflictSummary,
    ExportArtifact,
    ImportConflictResolution,
    ProjectBudgetSnapshot,
    ImportReviewHandoffArtifact,
    LabelSummary,
    MilestoneSummary,
    ImportConflictResolutionStrategy,
    ImportProjectBundleResult,
    ProjectDashboard,
    ProjectReportSnapshot,
    ProjectScheduleSummary,
    ProjectSummary,
    ProjectTemplateSummary,
    RecurringTaskRuleSummary,
    TaskDependencySummary,
    TaskSummary,
    TaskUpdateRequest,
    TaskTreeNode,
    TeamMemberSummary,
    TimerStateSummary,
    TimeEntrySummary,
    UpdaterStatusSummary,
    WorkspaceIntegrityAuditReport,
    WorkspaceIntegrityRepairResult,
    WorkspaceStatus,
  } from "./lib/types";

  type TaskViewMode = "list" | "kanban" | "gantt" | "calendar";
  const IMPORT_REVIEW_MODE_BUTTON_IDS: Record<
    ImportConflictVisibilityMode,
    string
  > = {
    unresolved: "import-review-mode-unresolved",
    selected: "import-review-mode-selected",
    all: "import-review-mode-all",
  };

  let status: WorkspaceStatus | null = null;
  let overview: AppOverview | null = null;
  let projects: ProjectSummary[] = [];
  let projectTemplates: ProjectTemplateSummary[] = [];
  let appSettings: AppSettingEntry[] = [];
  let appLockStatus: AppLockStatus = { enabled: false, locked: false };
  let attachments: AttachmentSummary[] = [];
  let selectedProjectId = "";
  let selectedTaskId = "";
  let tasks: TaskSummary[] = [];
  let taskDependencies: TaskDependencySummary[] = [];
  let taskTreeRows: TaskTreeNode[] = [];
  let searchIds = new Set<string>();
  let searchGeneration = 0;
  let searchFailed = false;
  let teamMembers: TeamMemberSummary[] = [];
  let labels: LabelSummary[] = [];
  let milestones: MilestoneSummary[] = [];
  let projectDashboardSummary: ProjectDashboard | null = null;
  let projectReportSummary: ProjectReportSnapshot | null = null;
  let reportLocale: SupportedLocale = "en";
  let projectBudgetSummary: ProjectBudgetSnapshot | null = null;
  let recurringTaskRules: RecurringTaskRuleSummary[] = [];
  let workspaceTimer: TimerStateSummary | null = null;
  let timerRevision = 0;
  let timerReceipt: {
    projectId: string;
    projectName?: string;
    taskTitle: string;
    elapsedSeconds: number;
    reportRefreshFailed: boolean;
  } | null = null;
  let recentTimeEntries: TimeEntrySummary[] = [];
  type LocalMessage = (locale: SupportedLocale) => string;
  class InputError extends Error {
    readonly localize: LocalMessage;
    constructor(localize: LocalMessage) {
      super(localize(currentLocale));
      this.localize = localize;
    }
  }
  function localizedError(cause: unknown): LocalMessage {
    return cause instanceof InputError
      ? cause.localize
      : (locale) => displayError(cause, locale);
  }
  let error: string | LocalMessage = "";
  let loading = false;
  let recoveryBusy = false;
  let pendingActions = 0;
  let workspaceTransitionPending = false;
  type DraftEditor =
    | "task"
    | "dependency"
    | "budget"
    | "calendar"
    | "recurrence"
    | "team"
    | "label"
    | "milestone"
    | "attachment";
  let savingDraft: DraftEditor | null = null;
  let projectGeneration = 0;
  let editingTask: { task: TaskSummary; trigger: HTMLElement } | null = null;
  let progressReceipt: {
    kind: "projectDone" | "projectReopened" | "milestoneDone" | "milestoneReopened" | "taskSaved";
    name: string;
  } | null = null;
  let draftConfirmation: {
    scope: "project" | "workspace";
    resolve: (confirmed: boolean) => void;
  } | null = null;
  // Async results can outlive the workspace, attachment list, or review that requested them.
  let workspaceGeneration = 0;
  type DeletionRequest = {
    title: "project" | "task" | "attachment" | "record" | "capacity" | "orphanFiles";
    impact?:
      | "projectImpact"
      | "taskImpact"
      | "attachmentImpact"
      | "categoryImpact"
      | "recurrenceImpact"
      | "orphanFilesImpact";
    target?: string;
    detail?: string;
    discardsProjectDrafts?: boolean;
    execute: () => Promise<void>;
  };
  type PendingDeletion = DeletionRequest & {
    trigger?: HTMLElement;
    generation: number;
    projectId: string;
  };
  let pendingDeletion: PendingDeletion | null = null;
  let attachmentPreviewGeneration = 0;
  let importReviewGeneration = 0;
  let updaterStatusSummary: UpdaterStatusSummary | null = null;
  let availableUpdate: AvailableUpdateSummary | null = null;
  let updaterPhase: UpdaterPhase = "idle";
  let updaterChecked = false;

  type SetupField =
    | "create-path"
    | "open-path"
    | "create-passphrase"
    | "open-passphrase"
    | "unlock-pin"
    | "project-name"
    | "project-budget"
    | "task-title"
    | "task-start"
    | "task-due"
    | "milestone-due"
    | "task-estimate";
  type SetupIssue = { field: SetupField; message: LocalMessage };
  let setupIssue: SetupIssue | null = null;
  let setupReceipt: {
    kind: "projectCreated" | "taskCreated";
    name: string;
  } | null = null;
  let locationError: LocalMessage | null = null;
  let workspaceReady = false;
  let setupRefresh: {
    message: "workspaceLoadFailed" | "refreshFailed";
    projectId: string;
  } | null = null;
  let filesExpanded = true;
  let choosingCreatePath = false;
  let createPath = "";
  let createEncrypted = false;
  let createPassphrase = "";

  let openPath = "";
  let choosingOpenPath = false;
  let openEncrypted = false;
  let openPassphrase = "";

  let projectName = "";
  let projectDescription = "";
  let projectBudgetAmount: MoneyDraft = null;
  let projectBudgetCurrency = "KES";
  let projectBudgetEditProjectId = "";
  let projectBudgetEditAmount: MoneyDraft = null;
  let projectBudgetEditCurrency = "";
  let currencyConfirmed = false;
  let selectedTemplateId = "";
  let budgetCategoryName = "";
  let budgetCategoryAmount: MoneyDraft = null;
  let budgetCategoryNotes = "";
  let budgetAllocationCategoryId = "";
  let budgetAllocationDonorName = "";
  let budgetAllocationAmount: MoneyDraft = null;
  let budgetAllocationNotes = "";
  let budgetExpenseCategoryId = "";
  let budgetExpenseDonorName = "";
  let budgetExpenseDescription = "";
  let budgetExpenseAmount: MoneyDraft = null;
  let budgetExpenseDefaultDate = currentCalendarDate();
  let budgetExpenseSpentOn = budgetExpenseDefaultDate;
  let budgetExpenseNotes = "";
  let calendarNameEdit: string | null = null;
  let projectWorkCalendarCapacityMinutes = "480";
  let projectWorkCalendarHolidayText = "";
  let projectWorkCalendarWeekdays = [0, 1, 2, 3, 4];
  let projectCapacityMinutesByMember: Record<string, string> = {};
  let projectCapacityNotesByMember: Record<string, string> = {};

  let taskTitle = "";
  let taskDescription = "";
  let taskStatus = "backlog";
  let taskPriority = "medium";
  let taskStartDate = "";
  let taskDueDate = "";
  let taskParentId = "";
  let taskAssigneeId = "";
  let taskEstimatedMinutes = "";

  let taskViewMode: TaskViewMode = "kanban";
  let ganttZoom: GanttZoom = "week";
  let searchQuery = "";
  let activeSearchQuery = "";
  let statusFilter = "all";
  let assigneeFilter = "all";

  let teamMemberName = "";
  let teamMemberEmail = "";
  let teamMemberRole = "member";
  let teamMemberColor = "#2aa7b5";

  let labelName = "";
  let labelColor = "#7ecfbe";

  let milestoneTitle = "";
  let milestoneDueDate = "";
  let milestoneStatus = "pending";
  let dependencyPredecessorId = "";
  let dependencySuccessorId = "";
  let suggestedDependencySuccessorId = "";
  let dependencyType = "finish_to_start";
  let dependencyLagMinutes = "0";
  let selectedDependencyId = "";
  let recurrenceTitle = "";
  let recurrenceDescription = "";
  let recurrenceStatus = "backlog";
  let recurrencePriority = "medium";
  let recurrenceAssigneeId = "";
  let recurrenceEstimatedMinutes = "";
  let recurrenceFrequency = "weekly";
  let recurrenceIntervalCount = "1";
  let recurrenceDefaultDate = currentCalendarDate();
  let recurrenceNextRunDate = recurrenceDefaultDate;
  let recurrenceStartOffsetDays = "0";
  let recurrenceDueOffsetDays = "";

  let timerDescription = "";
  let attachmentSourcePath = "";
  let attachmentFileName = "";
  let attachmentTaskId = "";
  let attachmentScopeSelections: Record<string, string> = {};
  let expandedAttachmentPreviewId = "";
  let attachmentPreviewLoadingId = "";
  let attachmentPreviewById: Record<string, AttachmentPreview> = {};
  let pdfOutputPath = "";
  let reportCsvOutputPath = "";
  let backupOutputPath = "";
  let backupReceiptBytes: number | null = null;
  let backupReceiptPath = "";
  let outputStamps = freshOutputStamps();
  type OutputKind = keyof typeof outputStamps;
  let savedOutputPaths: Partial<Record<OutputKind, string>> = {};
  type OutputFeedback = {
    path: string;
    failure?: LocalMessage;
  };
  let outputFeedback: Partial<Record<OutputKind, OutputFeedback>> = {};
  let backupReceiptGeneration = 0;
  let backupRecordingFailed = false;
  let backupInput: HTMLInputElement;
  let recoveryPanel: BackupRecovery;
  let reminderNow = Date.now();
  $: reminder = backupReminder(appSettings, reminderNow);
  $: calendarToday = currentCalendarDate(new Date(reminderNow));
  $: reminderText = BACKUP_REMINDERS[currentLocale];
  $: lastBackupText = reminder.last
    ? `${reminderText.last} · ${formatDateTime(reminder.last, currentLocale)}`
    : reminderText.missing;
  let supportBundleOutputPath = "";
  let workspaceIntegrityReport: WorkspaceIntegrityAuditReport | null = null;
  let lastWorkspaceIntegrityRepair: WorkspaceIntegrityRepairResult | null =
    null;
  let bundleOutputPath = "";
  let bundleInputPath = "";
  let importedBundlePath = "";
  let importReviewHandoffOutputPath = "";
  let lastImportResult: ImportProjectBundleResult | null = null;
  let importRefreshFailed = false;
  $: completedImport =
    lastImportResult?.conflicts.length === 0 ? lastImportResult : null;
  $: canOpenImportedProject =
    completedImport &&
    !importRefreshFailed &&
    completedImport.project_id !== selectedProjectId &&
    projects.some(({ id }) => id === completedImport?.project_id);
  let importResolutionSelections: ImportResolutionSelections = {};
  let importConflictVisibilityMode: ImportConflictVisibilityMode = "unresolved";
  let importConflictEntityTypeFilter = "all";
  let importConflictAttachmentCapabilityFilter: ImportConflictAttachmentCapabilityFilter =
    "all";
  let importConflictEntityTypeOptions = buildImportConflictEntityTypeOptions(
    [],
  );
  let importConflictAttachmentCapabilityOptions =
    buildImportConflictAttachmentCapabilityOptions([]);
  let importConflictGroups = buildImportConflictGroups([]);
  let pendingImportResolutions: ImportConflictResolution[] = [];
  let resolvedImportConflictCount = 0;
  let queuedImportConflictCount = 0;
  let visibleImportConflictCount = 0;
  let selectedImportResolutionStrategies =
    summarizeSelectedResolutionStrategies([], {});
  let importReviewStatusMessage = "";
  let importReviewHandoffArtifact: ImportReviewHandoffArtifact | null = null;
  let importReviewHandoffSummaryText = "";
  let importReviewHandoffSummaryRows = 8;
  let importReviewHandoffSummaryCopied = false;
  let importReviewHandoffCopyFeedbackKey = "";
  let lastImportReviewHandoffExport: ExportArtifact | null = null;
  let importReviewHandoffExportFeedbackKey = "";
  let expandedConflictLocalPreviewId = "";
  let expandedConflictIncomingPreviewId = "";
  let conflictLocalPreviewLoadingId = "";
  let conflictIncomingPreviewLoadingId = "";
  let conflictLocalPreviewById: Record<string, AttachmentPreview> = {};
  let conflictIncomingPreviewById: Record<string, AttachmentPreview> = {};
  let currentLocale: SupportedLocale = "en";
  let localeLoaded = false;

  // Legacy Svelte tracks template dependencies at the call site. Rebind
  // translations and formatters on a language change without remounting forms.
  $: t = translate.bind(null, currentLocale);
  $: setup = bindCatalog(ONBOARDING, currentLocale);
  $: completion = bindCatalog(COMPLETION, currentLocale);
  $: sharedText = bindCatalog(SHARED, currentLocale);
  $: projectText = bindCatalog(PROJECTS, currentLocale);
  $: taskText = bindCatalog(TASKS, currentLocale);
  $: timerText = bindCatalog(TIMER, currentLocale);
  $: scheduling = bindCatalog(SCHEDULING, currentLocale);
  $: planText = bindCatalog(PLANNING, currentLocale);
  $: deletionText = bindCatalog(DELETION, currentLocale);
  $: reportText = bindCatalog(REPORTS, currentLocale);
  $: sharingText = bindCatalog(SHARING, currentLocale);
  $: deletionConfirmLabels = {
    project: projectText("delete"),
    task: taskText("delete"),
    attachment: reportText("deleteAttachment"),
    record: projectText("delete"),
    capacity: planText("removeCapacityOverride"),
    orphanFiles: reportText("pruneOrphanAttachmentBlobs"),
  };
  $: formatLocalizedNumber = withLocale(formatNumber, currentLocale);
  $: formatLocalizedDate = withLocale(formatDate, currentLocale);
  $: formatLocalizedDateTime = withLocale(formatDateTime, currentLocale);
  $: formatBudgetMinor = moneyFormatter(currentLocale);
  // Reuse the native formatter for unsaved preview changes. The await block
  // drops stale responses after a second switch, lock, or project change.
  $: sharePreview =
    !projectReportSummary ||
    projectReportSummary.project_id !== selectedProjectId
      ? ""
      : reportLocale === currentLocale
        ? projectReportSummary.whatsapp_share_text
        : projectReportSnapshot(selectedProjectId, currentLocale).then(
            (report) => report.whatsapp_share_text,
          );
  $: calendarEventLabel = translateCalendarEventLabel.bind(null, currentLocale);

  function moneyFormatter(locale: SupportedLocale) {
    return (value: number, currency: string | null | undefined) =>
      formatMoney(value, currency, locale);
  }

  function withLocale<T>(
    format: (value: T, locale: string) => string,
    locale: SupportedLocale,
  ) {
    return (value: T) => format(value, locale);
  }
  let calendarMonthAnchor = currentCalendarMonthAnchor();
  let calendarMonthHeading: HTMLHeadingElement | undefined;
  let appLockEnabled = false;
  let appLockPin = "";
  let currentAppLockPin = "";
  let unlockPin = "";
  let ganttDragState: {
    taskId: string;
    mode: GanttDragMode;
    originX: number;
    unitWidth: number;
    zoom: GanttZoom;
  } | null = null;
  let ganttDragUnits = 0;
  let boardPointerDragEnabled = true;
  let boardDragState: {
    taskId: string;
    target: TaskBoardDropTarget | null;
  } | null = null;
  let hoveredDependencyId = "";
  let suggestedPdfOutputPath = "";
  let suggestedReportCsvOutputPath = "";
  let suggestedBackupOutputPath = "";
  let suggestedSupportBundleOutputPath = "";
  let suggestedBundleOutputPath = "";
  let suggestedImportReviewHandoffOutputPath = "";

  let selectedProject: ProjectSummary | null = null;
  let selectedTask: TaskSummary | null = null;
  let taskLookup = new Map<string, TaskSummary>();
  let taskFilters: TaskFilters = {
    assigneeId: "all",
    status: "all",
    searchIds: null,
  };
  let boardColumns = buildBoardColumns([], taskFilters);
  let visibleTaskTreeRows: TaskTreeNode[] = [];
  let visibleMilestones: MilestoneSummary[] = [];
  let visibleLabels: LabelSummary[] = [];
  let filteredTasks: TaskSummary[] = [];
  let dependencyFormTasks: TaskSummary[] = [];
  let matchingTaskCount = 0;
  let ganttPreviewTasks: TaskSummary[] = [];
  let selectedDependency: TaskDependencySummary | null = null;
  let taskStatusOptions = TASK_STATUS_ORDER.map((status) => ({
    value: status,
    label: getTaskStatusLabel(status, currentLocale),
  }));
  let ganttModel = buildGanttModel(
    [],
    [],
    [],
    taskFilters,
    ganttZoom,
    currentLocale,
  );
  let currentProjectSchedule: ProjectScheduleSummary | null = null;
  let calendarModel = buildCalendarMonth(
    [],
    [],
    [],
    taskFilters,
    calendarMonthAnchor,
    null,
    currentLocale,
  );
  let calendarWeekdayLabels = buildCalendarWeekdayLabels(currentLocale);
  let donorBudgetSummaries = summarizeBudgetDonors(null);
  let burndownPath = "";
  let burnupCompletedPath = "";
  let burnupScopePath = "";
  let upcomingReportEvents: CalendarEventSummary[] = [];
  let latestBurndownRemaining = 0;
  let latestBurnupScope = 0;
  let latestBurnupCompleted = 0;
  let importReviewFocusRequestId = 0;

  $: selectedProject =
    projects.find((project) => project.id === selectedProjectId) ?? null;
  $: currentProjectSchedule = projectReportSummary?.schedule ?? null;
  $: projectCompleted = selectedProject?.status === "completed";
  $: blockTaskChanges = loading || projectCompleted || !!setupRefresh;
  $: taskLookup = new Map(tasks.map((task) => [task.id, task]));
  $: selectedTask = selectedTaskId
    ? (taskLookup.get(selectedTaskId) ?? null)
    : null;
  $: donorBudgetSummaries = summarizeBudgetDonors(projectBudgetSummary);
  $: if (
    selectedTaskId &&
    (!dependencySuccessorId ||
      !tasks.some((task) => task.id === dependencySuccessorId))
  ) {
    // The suggestion can outlive the task selection that filled it.
    suggestedDependencySuccessorId = selectedTaskId;
    dependencySuccessorId = selectedTaskId;
  }
  $: taskFilters = {
    assigneeId: assigneeFilter,
    status: statusFilter,
    searchIds: activeSearchQuery ? searchIds : null,
  };
  $: taskStatusOptions = TASK_STATUS_ORDER.map((status) => ({
    value: status,
    label: getTaskStatusLabel(status, currentLocale),
  }));
  $: boardColumns = buildBoardColumns(tasks, taskFilters, currentLocale);
  $: visibleTaskTreeRows = buildVisibleTaskTree(
    taskTreeRows,
    tasks,
    taskFilters,
  );
  $: visibleMilestones = selectedProjectId
    ? milestones.filter(
        (milestone) => milestone.project_id === selectedProjectId,
      )
    : milestones;
  $: visibleLabels = selectedProjectId
    ? labels.filter(
        (label) =>
          label.project_id === null || label.project_id === selectedProjectId,
      )
    : labels;
  $: filteredTasks = tasks.filter((task) =>
    matchesTaskFilters(task, taskFilters),
  );
  $: dependencyFormTasks = sortTasksByPosition(tasks);
  $: matchingTaskCount = filteredTasks.length;
  $: boardPointerDragEnabled =
    !blockTaskChanges &&
    taskFilters.assigneeId === "all" &&
    taskFilters.status === "all" &&
    taskFilters.searchIds === null;
  $: if (!boardPointerDragEnabled && boardDragState) {
    boardDragState = null;
  }
  $: ganttPreviewTasks = ganttDragState
    ? tasks.map((task) =>
        task.id === ganttDragState?.taskId
          ? applyTaskDateDelta(
              task,
              ganttDragState.mode,
              ganttDragUnits,
              ganttDragState.zoom,
            )
          : task,
      )
    : tasks;
  $: selectedDependency = selectedDependencyId
    ? (taskDependencies.find(
        (dependency) => dependency.id === selectedDependencyId,
      ) ?? null)
    : null;
  $: if (
    selectedDependencyId &&
    !taskDependencies.some(
      (dependency) => dependency.id === selectedDependencyId,
    )
  ) {
    selectedDependencyId = "";
  }
  $: ganttModel = buildGanttModel(
    ganttPreviewTasks,
    visibleMilestones,
    taskDependencies,
    taskFilters,
    ganttZoom,
    currentLocale,
  );
  $: calendarModel = buildCalendarMonth(
    tasks,
    visibleMilestones,
    teamMembers,
    taskFilters,
    calendarMonthAnchor,
    currentProjectSchedule?.work_calendar,
    currentLocale,
    calendarToday,
  );
  $: calendarWeekdayLabels = buildCalendarWeekdayLabels(currentLocale);
  // An untouched default follows the interface. An explicit edit, including
  // clearing the field, belongs to the user.
  $: projectWorkCalendarName = calendarNameEdit ?? sharedText("workWeek");
  $: burndownPath = buildTrendPath(
    burndownValues(projectReportSummary?.burndown ?? []),
    220,
    72,
  );
  $: burnupCompletedPath = buildTrendPath(
    burnupCompletedValues(projectReportSummary?.burnup ?? []),
    220,
    72,
  );
  $: burnupScopePath = buildTrendPath(
    burnupScopeValues(projectReportSummary?.burnup ?? []),
    220,
    72,
  );
  $: upcomingReportEvents = upcomingCalendarEvents(
    projectReportSummary?.calendar_events ?? [],
    calendarToday,
    14,
  );
  $: latestBurndownRemaining =
    projectReportSummary && projectReportSummary.burndown.length > 0
      ? (projectReportSummary.burndown[projectReportSummary.burndown.length - 1]
          ?.remaining_tasks ?? 0)
      : 0;
  $: latestBurnupScope =
    projectReportSummary && projectReportSummary.burnup.length > 0
      ? (projectReportSummary.burnup[projectReportSummary.burnup.length - 1]
          ?.scope_total ?? 0)
      : 0;
  $: latestBurnupCompleted =
    projectReportSummary && projectReportSummary.burnup.length > 0
      ? (projectReportSummary.burnup[projectReportSummary.burnup.length - 1]
          ?.completed_total ?? 0)
      : 0;
  $: importConflictGroups = buildImportConflictGroups(
    lastImportResult?.conflicts ?? [],
    importResolutionSelections,
    importConflictVisibilityMode,
    {
      entityType: importConflictEntityTypeFilter,
      attachmentCapability: importConflictAttachmentCapabilityFilter,
    },
  );
  $: importConflictEntityTypeOptions = buildImportConflictEntityTypeOptions(
    lastImportResult?.conflicts ?? [],
    importResolutionSelections,
    importConflictVisibilityMode,
    {
      entityType: "all",
      attachmentCapability: importConflictAttachmentCapabilityFilter,
    },
  );
  $: if (
    importConflictEntityTypeFilter !== "all" &&
    !importConflictEntityTypeOptions.some(
      (option) => option.value === importConflictEntityTypeFilter,
    )
  ) {
    importConflictEntityTypeFilter = "all";
  }
  $: importConflictAttachmentCapabilityOptions =
    buildImportConflictAttachmentCapabilityOptions(
      lastImportResult?.conflicts ?? [],
      importResolutionSelections,
      importConflictVisibilityMode,
      {
        entityType: importConflictEntityTypeFilter,
        attachmentCapability: "all",
      },
    );
  $: queuedImportConflictCount = countVisibleImportConflicts(
    lastImportResult?.conflicts ?? [],
    importResolutionSelections,
    importConflictVisibilityMode,
  );
  $: visibleImportConflictCount = importConflictGroups.reduce(
    (count, group) => count + group.count,
    0,
  );
  $: pendingImportResolutions = buildImportConflictResolutions(
    lastImportResult?.conflicts ?? [],
    importResolutionSelections,
  );
  $: resolvedImportConflictCount = countResolvedConflicts(
    lastImportResult?.conflicts ?? [],
    importResolutionSelections,
  );
  $: selectedImportResolutionStrategies = summarizeSelectedResolutionStrategies(
    lastImportResult?.conflicts ?? [],
    importResolutionSelections,
  );
  $: hasImportConflictFocusFilters =
    importConflictEntityTypeFilter !== "all" ||
    importConflictAttachmentCapabilityFilter !== "all";
  $: importReviewStatusMessage = buildImportReviewStatusMessage(
    currentLocale,
    lastImportResult,
    resolvedImportConflictCount,
    visibleImportConflictCount,
    queuedImportConflictCount,
    importConflictVisibilityMode,
    hasImportConflictFocusFilters,
  );
  $: importReviewHandoffArtifact = lastImportResult
    ? buildImportReviewHandoffArtifact({
        result: lastImportResult,
        selections: importResolutionSelections,
      })
    : null;
  $: importReviewHandoffSummaryText = importReviewHandoffArtifact
    ? buildImportReviewHandoffSummary(
        currentLocale,
        importReviewHandoffArtifact,
      )
    : "";
  $: importReviewHandoffSummaryRows = Math.min(
    16,
    Math.max(8, importReviewHandoffSummaryText.split("\n").length),
  );
  $: if (
    importReviewHandoffSummaryText !== importReviewHandoffCopyFeedbackKey
  ) {
    importReviewHandoffCopyFeedbackKey = importReviewHandoffSummaryText;
    importReviewHandoffSummaryCopied = false;
  }
  $: {
    const nextImportReviewHandoffExportFeedbackKey = importReviewHandoffArtifact
      ? JSON.stringify(importReviewHandoffArtifact)
      : "";
    if (
      nextImportReviewHandoffExportFeedbackKey !==
      importReviewHandoffExportFeedbackKey
    ) {
      importReviewHandoffExportFeedbackKey =
        nextImportReviewHandoffExportFeedbackKey;
      lastImportReviewHandoffExport = null;
      clearOutputFeedback("handoff");
    }
  }
  function defaultTemplate(templates: ProjectTemplateSummary[]) {
    return templates.find((template) => template.id === "blank")?.id ?? "";
  }

  $: previewTemplate = projectTemplates.find(({ id }) => id === selectedTemplateId);
  $: if (
    attachmentTaskId &&
    !tasks.some((task) => task.id === attachmentTaskId)
  ) {
    attachmentTaskId = "";
  }
  $: {
    const nextAttachmentScopeSelections = retainAttachmentScopeSelections(
      attachments,
      tasks,
      attachmentScopeSelections,
    );
    if (
      !attachmentScopeSelectionsEqual(
        attachmentScopeSelections,
        nextAttachmentScopeSelections,
      )
    ) {
      attachmentScopeSelections = nextAttachmentScopeSelections;
    }
  }
  $: if (selectedProject && selectedProject.id !== projectBudgetEditProjectId) {
    projectBudgetEditProjectId = selectedProject.id;
    projectBudgetEditAmount = null;
    projectBudgetEditCurrency = selectedProject.budget_currency ?? "";
    currencyConfirmed = false;
    budgetCategoryAmount = null;
    budgetAllocationAmount = null;
    budgetExpenseAmount = null;
  }
  $: budgetCurrency = selectedProject?.budget_currency ?? null;
  $: hasBudgetEntries = Boolean(
    projectBudgetSummary?.categories.length ||
    projectBudgetSummary?.allocations.length ||
    projectBudgetSummary?.expenses.length,
  );
  $: confirmCurrencyChange =
    Boolean(
      selectedProject?.budget_amount != null ||
      hasBudgetEntries ||
      budgetCategoryAmount?.text ||
      budgetAllocationAmount?.text ||
      budgetExpenseAmount?.text,
    ) &&
    projectBudgetEditCurrency.trim().toUpperCase() !==
      (budgetCurrency ?? "").trim().toUpperCase();
  $: if (
    projectBudgetSummary &&
    (!budgetAllocationCategoryId ||
      !projectBudgetSummary.categories.some(
        (category) => category.id === budgetAllocationCategoryId,
      ))
  ) {
    budgetAllocationCategoryId = projectBudgetSummary.categories[0]?.id ?? "";
  }
  $: if (
    projectBudgetSummary &&
    (!budgetExpenseCategoryId ||
      !projectBudgetSummary.categories.some(
        (category) => category.id === budgetExpenseCategoryId,
      ))
  ) {
    budgetExpenseCategoryId = projectBudgetSummary.categories[0]?.id ?? "";
  }
  $: if (selectedProject && status?.workspace_path) {
    const nextPdfOutputPath = datedOutputPath(
      buildPdfOutputPath(
        status.workspace_path,
        selectedProject.name,
      ),
      outputStamps.pdf,
    );
    const nextReportCsvOutputPath = datedOutputPath(
      buildReportCsvOutputPath(
        status.workspace_path,
        selectedProject.name,
      ),
      outputStamps.csv,
    );
    const nextBundleOutputPath = datedOutputPath(
      buildBundleOutputPath(
        status.workspace_path,
        selectedProject.name,
      ),
      outputStamps.bundle,
    );
    pdfOutputPath = applySuggestedPath(
      pdfOutputPath,
      suggestedPdfOutputPath,
      nextPdfOutputPath,
    );
    reportCsvOutputPath = applySuggestedPath(
      reportCsvOutputPath,
      suggestedReportCsvOutputPath,
      nextReportCsvOutputPath,
    );
    bundleOutputPath = applySuggestedPath(
      bundleOutputPath,
      suggestedBundleOutputPath,
      nextBundleOutputPath,
    );
    suggestedPdfOutputPath = nextPdfOutputPath;
    suggestedReportCsvOutputPath = nextReportCsvOutputPath;
    suggestedBundleOutputPath = nextBundleOutputPath;
  }
  $: if (status?.workspace_path) {
    const nextBackupOutputPath = datedOutputPath(
      buildBackupOutputPath(status.workspace_path),
      outputStamps.backup,
    );
    const nextSupportBundleOutputPath = datedOutputPath(
      buildSupportBundleOutputPath(
        status.workspace_path,
      ),
      outputStamps.support,
    );
    backupOutputPath = applySuggestedPath(
      backupOutputPath,
      suggestedBackupOutputPath,
      nextBackupOutputPath,
    );
    supportBundleOutputPath = applySuggestedPath(
      supportBundleOutputPath,
      suggestedSupportBundleOutputPath,
      nextSupportBundleOutputPath,
    );
    suggestedBackupOutputPath = nextBackupOutputPath;
    suggestedSupportBundleOutputPath = nextSupportBundleOutputPath;
  }
  $: if (status?.workspace_path && lastImportResult) {
    const nextImportReviewHandoffOutputPath = datedOutputPath(
      buildImportReviewHandoffOutputPath(
          status.workspace_path,
          lastImportResult.project_name,
        ),
      outputStamps.handoff,
    );
    importReviewHandoffOutputPath = applySuggestedPath(
      importReviewHandoffOutputPath,
      suggestedImportReviewHandoffOutputPath,
      nextImportReviewHandoffOutputPath,
    );
    suggestedImportReviewHandoffOutputPath = nextImportReviewHandoffOutputPath;
  }
  $: if (typeof document !== "undefined") {
    document.documentElement.lang = currentLocale;
    document.documentElement.dir = localeDirection(currentLocale);
  }
  $: if (
    pendingDeletion &&
    (loading ||
      !status?.is_open ||
      appLockStatus.locked ||
      pendingDeletion.generation !== workspaceGeneration ||
      pendingDeletion.projectId !== selectedProjectId)
  ) {
    pendingDeletion = null;
  }

  function requestDeletion(event: MouseEvent, request: DeletionRequest) {
    if (pendingDeletion || draftConfirmation || loading || !status?.is_open || appLockStatus.locked) {
      return;
    }
    pendingDeletion = {
      ...request,
      trigger:
        event.currentTarget instanceof HTMLElement
          ? event.currentTarget
          : undefined,
      generation: workspaceGeneration,
      projectId: selectedProjectId,
    };
  }

  function cancelDeletion() {
    pendingDeletion = null;
  }

  async function confirmDeletion() {
    const request = pendingDeletion;
    cancelDeletion();
    if (
      !request ||
      loading ||
      !status?.is_open ||
      appLockStatus.locked ||
      request.generation !== workspaceGeneration ||
      request.projectId !== selectedProjectId
    ) {
      return;
    }
    await runContextTransition(request.execute);
  }

  async function run(action: () => Promise<void>, isCurrent = () => true) {
    if (workspaceTransitionPending || recoveryBusy) {
      return;
    }

    error = "";
    pendingActions++;
    loading = true;

    try {
      await action();
    } catch (cause) {
      if (isCurrent()) {
        error = localizedError(cause);
      }
    } finally {
      pendingActions--;
      loading = pendingActions > 0 || recoveryBusy;
    }
  }

  function setRecoveryBusy(busy: boolean) {
    recoveryBusy = busy;
    loading = busy || pendingActions > 0;
  }

  async function runContextTransition(action: () => Promise<void>) {
    if (loading) return;
    await run(async () => {
      workspaceTransitionPending = true;
      try {
        await action();
      } finally {
        workspaceTransitionPending = false;
      }
    });
  }

  async function runDraftSave(editor: DraftEditor, action: () => Promise<void>) {
    if (loading) return;
    await run(async () => {
      savingDraft = editor;
      try {
        await action();
      } finally {
        savingDraft = null;
      }
    });
  }

  function confirmDiscardDrafts(scope: "project" | "workspace") {
    if (loading || draftConfirmation) return Promise.resolve(false);
    const hasDrafts =
      activeProjectHasDrafts() || (scope === "workspace" && workspaceHasDrafts());
    if (!hasDrafts) {
      return Promise.resolve(true);
    }
    return new Promise<boolean>((resolve) => {
      draftConfirmation = { scope, resolve };
    });
  }

  function finishDraftConfirmation(confirmed: boolean) {
    const confirmation = draftConfirmation;
    draftConfirmation = null;
    confirmation?.resolve(confirmed);
  }

  async function browse(
    action: (isCurrentWorkspace: () => boolean) => Promise<void>,
    isCurrent = () => true,
  ) {
    error = "";
    const generation = workspaceGeneration;
    const isCurrentWorkspace = () => generation === workspaceGeneration;

    try {
      await action(isCurrentWorkspace);
    } catch (cause) {
      if (isCurrentWorkspace() && isCurrent()) {
        error = localizedError(cause);
      }
    }
  }

  async function browseForProject(
    action: (isCurrentProject: () => boolean) => Promise<void>,
  ) {
    const generation = projectGeneration;
    const isCurrentProject = () => generation === projectGeneration;
    await browse(
      (isCurrentWorkspace) => action(() => isCurrentWorkspace() && isCurrentProject()),
      isCurrentProject,
    );
  }

  function resetAttachmentPreviewState() {
    attachmentPreviewGeneration++;
    expandedAttachmentPreviewId = "";
    attachmentPreviewLoadingId = "";
    attachmentPreviewById = {};
  }

  function resetImportConflictPreviewState() {
    expandedConflictLocalPreviewId = "";
    expandedConflictIncomingPreviewId = "";
    conflictLocalPreviewLoadingId = "";
    conflictIncomingPreviewLoadingId = "";
    conflictLocalPreviewById = {};
    conflictIncomingPreviewById = {};
  }

  function clearBackupReceipt() {
    backupReceiptGeneration++;
    backupReceiptBytes = null;
    backupReceiptPath = "";
    clearOutputFeedback("backup");
    backupRecordingFailed = false;
  }

  function hasNewPath(path: string, suggested: string, saved?: string) {
    const trimmed = path.trim();
    return trimmed !== "" && trimmed !== suggested.trim() && trimmed !== saved;
  }

  function workspaceHasDrafts() {
    return [
      timerDescription,
      projectName,
      projectDescription,
      projectBudgetAmount?.text,
      projectBudgetCurrency !== "KES",
      selectedTemplateId !== defaultTemplate(projectTemplates),
      teamMemberName,
      teamMemberEmail,
      teamMemberRole !== "member",
      teamMemberColor !== "#2aa7b5",
      appLockEnabled !== appLockStatus.enabled,
      appLockPin,
      currentAppLockPin,
      pendingImportResolutions.length,
      hasNewPath(
        backupOutputPath, suggestedBackupOutputPath, savedOutputPaths.backup,
      ),
      hasNewPath(
        supportBundleOutputPath, suggestedSupportBundleOutputPath, savedOutputPaths.support,
      ),
      hasNewPath(
        importReviewHandoffOutputPath,
        suggestedImportReviewHandoffOutputPath,
        savedOutputPaths.handoff,
      ),
      hasNewPath(bundleInputPath, "", importedBundlePath),
    ].some(Boolean);
  }

  function activeProjectHasDrafts() {
    const categoryId = projectBudgetSummary?.categories[0]?.id ?? "";
    const dependency = taskDependencies.find(
      ({ id }) => id === selectedDependencyId,
    );
    const savedCalendar = calendarDraftValues(projectReportSummary?.schedule);
    const savedCapacity = capacityDraftValues(projectReportSummary?.schedule);

    return [
      taskTitle,
      taskDescription,
      taskStartDate,
      taskDueDate,
      taskParentId,
      taskAssigneeId,
      taskEstimatedMinutes,
      taskStatus !== "backlog",
      taskPriority !== "medium",
      labelName,
      labelColor !== "#7ecfbe",
      milestoneTitle,
      milestoneDueDate,
      milestoneStatus !== "pending",
      dependencyPredecessorId !== (dependency?.predecessor_id ?? ""),
      dependencySuccessorId !==
        (dependency?.successor_id ?? suggestedDependencySuccessorId),
      dependencyType !== (dependency?.dependency_type ?? "finish_to_start"),
      dependencyLagMinutes !== String(dependency?.lag_minutes ?? 0),
      recurrenceTitle,
      recurrenceDescription,
      recurrenceAssigneeId,
      recurrenceEstimatedMinutes,
      recurrenceDueOffsetDays,
      recurrenceStatus !== "backlog",
      recurrencePriority !== "medium",
      recurrenceFrequency !== "weekly",
      recurrenceIntervalCount !== "1",
      recurrenceNextRunDate !== recurrenceDefaultDate,
      recurrenceStartOffsetDays !== "0",
      projectBudgetEditAmount !== null,
      projectBudgetEditCurrency !== (selectedProject?.budget_currency ?? ""),
      currencyConfirmed,
      budgetCategoryName,
      budgetCategoryAmount?.text,
      budgetCategoryNotes,
      budgetAllocationDonorName,
      budgetAllocationAmount?.text,
      budgetAllocationNotes,
      budgetAllocationCategoryId && budgetAllocationCategoryId !== categoryId,
      budgetExpenseDonorName,
      budgetExpenseDescription,
      budgetExpenseAmount?.text,
      budgetExpenseNotes,
      budgetExpenseSpentOn !== budgetExpenseDefaultDate,
      budgetExpenseCategoryId && budgetExpenseCategoryId !== categoryId,
      calendarNameEdit !== savedCalendar.nameEdit,
      projectWorkCalendarCapacityMinutes !== savedCalendar.minutes,
      projectWorkCalendarHolidayText !== savedCalendar.holidays,
      !sameWeekdays(projectWorkCalendarWeekdays, savedCalendar.weekdays),
      Object.entries(projectCapacityMinutesByMember).some(
        ([id, value]) => value !== (savedCapacity.minutes[id] ?? ""),
      ),
      Object.entries(projectCapacityNotesByMember).some(
        ([id, value]) => value !== (savedCapacity.notes[id] ?? ""),
      ),
      attachmentSourcePath,
      attachmentFileName,
      attachmentTaskId,
      Object.values(attachmentScopeSelections).some(Boolean),
      hasNewPath(pdfOutputPath, suggestedPdfOutputPath, savedOutputPaths.pdf),
      hasNewPath(reportCsvOutputPath, suggestedReportCsvOutputPath, savedOutputPaths.csv),
      hasNewPath(bundleOutputPath, suggestedBundleOutputPath, savedOutputPaths.bundle),
    ].some(Boolean);
  }

  function calendarDraftValues(schedule?: ProjectScheduleSummary) {
    const calendar = schedule?.work_calendar;
    return {
      nameEdit: calendar && !calendar.is_default ? calendar.name : null,
      minutes: String(calendar?.default_daily_capacity_minutes ?? 480),
      holidays: serializeHolidayDates(calendar?.holiday_dates ?? []),
      weekdays: calendar?.working_weekdays ?? [0, 1, 2, 3, 4],
    };
  }

  function capacityDraftValues(schedule?: ProjectScheduleSummary) {
    const minutes: Record<string, string> = {};
    const notes: Record<string, string> = {};
    for (const profile of schedule?.capacity_profiles ?? []) {
      minutes[profile.member_id] = String(profile.daily_capacity_minutes);
      notes[profile.member_id] = profile.notes ?? "";
    }
    return { minutes, notes };
  }

  function sameWeekdays(left: number[], right: number[]) {
    return (
      left.length === right.length && left.every((day) => right.includes(day))
    );
  }

  function mergeCapacityDraft(
    draft: Record<string, string>,
    previous: Record<string, string>,
    next: Record<string, string>,
  ) {
    const merged = { ...next };
    for (const [id, value] of Object.entries(draft)) {
      if (value !== (previous[id] ?? "")) merged[id] = value;
    }
    return merged;
  }

  function refreshScheduleDrafts(schedule: ProjectScheduleSummary) {
    const previous = projectReportSummary?.schedule;
    const oldCalendar = calendarDraftValues(previous);
    const calendar = calendarDraftValues(schedule);
    if (calendarNameEdit === oldCalendar.nameEdit) {
      calendarNameEdit = calendar.nameEdit;
    }
    if (projectWorkCalendarCapacityMinutes === oldCalendar.minutes) {
      projectWorkCalendarCapacityMinutes = calendar.minutes;
    }
    if (projectWorkCalendarHolidayText === oldCalendar.holidays) {
      projectWorkCalendarHolidayText = calendar.holidays;
    }
    if (sameWeekdays(projectWorkCalendarWeekdays, oldCalendar.weekdays)) {
      projectWorkCalendarWeekdays = [...calendar.weekdays];
    }
    const oldCapacity = capacityDraftValues(previous);
    const capacity = capacityDraftValues(schedule);
    projectCapacityMinutesByMember = mergeCapacityDraft(
      projectCapacityMinutesByMember,
      oldCapacity.minutes,
      capacity.minutes,
    );
    projectCapacityNotesByMember = mergeCapacityDraft(
      projectCapacityNotesByMember,
      oldCapacity.notes,
      capacity.notes,
    );
  }

  function applySavedSchedule(schedule: ProjectScheduleSummary) {
    refreshScheduleDrafts(schedule);
    if (projectReportSummary) {
      projectReportSummary = { ...projectReportSummary, schedule };
    }
  }

  function resetCalendarDraft(schedule?: ProjectScheduleSummary) {
    const calendar = calendarDraftValues(schedule);
    calendarNameEdit = calendar.nameEdit;
    projectWorkCalendarCapacityMinutes = calendar.minutes;
    projectWorkCalendarHolidayText = calendar.holidays;
    projectWorkCalendarWeekdays = [...calendar.weekdays];
  }

  function resetTaskDraft() {
    taskTitle = "";
    taskDescription = "";
    taskStatus = "backlog";
    taskPriority = "medium";
    taskStartDate = "";
    taskDueDate = "";
    taskParentId = "";
    taskAssigneeId = "";
    taskEstimatedMinutes = "";
  }

  function resetRecurrenceDraft() {
    recurrenceTitle = "";
    recurrenceDescription = "";
    recurrenceStatus = "backlog";
    recurrencePriority = "medium";
    recurrenceAssigneeId = "";
    recurrenceEstimatedMinutes = "";
    recurrenceFrequency = "weekly";
    recurrenceIntervalCount = "1";
    recurrenceDefaultDate = currentCalendarDate();
    recurrenceNextRunDate = recurrenceDefaultDate;
    recurrenceStartOffsetDays = "0";
    recurrenceDueOffsetDays = "";
  }

  function resetBudgetExpenseDraft() {
    budgetExpenseDonorName = "";
    budgetExpenseDescription = "";
    budgetExpenseAmount = null;
    budgetExpenseDefaultDate = currentCalendarDate();
    budgetExpenseSpentOn = budgetExpenseDefaultDate;
    budgetExpenseNotes = "";
  }

  function resetDependencyDraft() {
    dependencyPredecessorId = "";
    dependencySuccessorId = "";
    suggestedDependencySuccessorId = "";
    dependencyType = "finish_to_start";
    dependencyLagMinutes = "0";
    selectedDependencyId = "";
  }

  function resetProjectCreationDraft() {
    projectName = "";
    projectDescription = "";
    projectBudgetAmount = null;
    projectBudgetCurrency = "KES";
    selectedTemplateId = defaultTemplate(projectTemplates);
  }

  function resetTeamMemberDraft() {
    teamMemberName = "";
    teamMemberEmail = "";
    teamMemberRole = "member";
    teamMemberColor = "#2aa7b5";
  }

  function resetActiveProjectData() {
    editingTask = null;
    progressReceipt = null;
    setupReceipt = null;
    if (setupIssue?.field.startsWith("task-") || setupIssue?.field === "milestone-due") setupIssue = null;
    projectGeneration++;
    delete savedOutputPaths.pdf;
    delete savedOutputPaths.csv;
    delete savedOutputPaths.bundle;
    clearOutputFeedback("pdf", "csv", "bundle");
    const stamp = nextOutputStamp();
    outputStamps = { ...outputStamps, pdf: stamp, csv: stamp, bundle: stamp };
    selectedProjectId = "";
    selectedTaskId = "";
    resetTaskDraft();
    resetRecurrenceDraft();
    resetDependencyDraft();
    resetBudgetExpenseDraft();
    resetCalendarDraft();
    projectCapacityMinutesByMember = {};
    projectCapacityNotesByMember = {};
    projectBudgetEditProjectId = "";
    projectBudgetEditAmount = null;
    projectBudgetEditCurrency = "";
    currencyConfirmed = false;
    budgetCategoryName = "";
    budgetCategoryAmount = null;
    budgetCategoryNotes = "";
    budgetAllocationCategoryId = "";
    budgetAllocationDonorName = "";
    budgetAllocationAmount = null;
    budgetAllocationNotes = "";
    budgetExpenseCategoryId = "";
    labelName = "";
    labelColor = "#7ecfbe";
    milestoneTitle = "";
    milestoneDueDate = "";
    milestoneStatus = "pending";
    resetAttachmentPreviewState();
    attachments = [];
    attachmentTaskId = "";
    attachmentSourcePath = "";
    attachmentFileName = "";
    attachmentScopeSelections = {};
    tasks = [];
    taskDependencies = [];
    taskTreeRows = [];
    resetTaskFilters();
    hoveredDependencyId = "";
    calendarMonthAnchor = currentCalendarMonthAnchor();
    recentTimeEntries = [];
    projectDashboardSummary = null;
    projectReportSummary = null;
    projectBudgetSummary = null;
    recurringTaskRules = [];
    bundleOutputPath = "";
    suggestedBundleOutputPath = "";
    pdfOutputPath = "";
    suggestedPdfOutputPath = "";
    reportCsvOutputPath = "";
    suggestedReportCsvOutputPath = "";
    cancelPointerInteractions();
  }

  function resetWorkspaceData() {
    workspaceReady = false;
    if (appLockStatus.locked) {
      openPath = "";
      createPath = "";
      filesExpanded = false;
    }
    setupRefresh = null;
    setupIssue = null;
    locationError = null;
    clearBackupReceipt();
    cancelDeletion();
    workspaceGeneration++;
    outputStamps = freshOutputStamps();
    localeLoaded = false;
    createPassphrase = "";
    openPassphrase = "";
    appLockPin = "";
    currentAppLockPin = "";
    unlockPin = "";
    clearImportReport();
    bundleInputPath = "";
    importedBundlePath = "";
    savedOutputPaths = {};
    outputFeedback = {};
    backupOutputPath = "";
    suggestedBackupOutputPath = "";
    supportBundleOutputPath = "";
    suggestedSupportBundleOutputPath = "";
    overview = null;
    workspaceIntegrityReport = null;
    lastWorkspaceIntegrityRepair = null;
    projects = [];
    projectTemplates = [];
    resetProjectCreationDraft();
    resetTeamMemberDraft();
    appSettings = [];
    teamMembers = [];
    labels = [];
    milestones = [];
    workspaceTimer = null;
    timerDescription = "";
    timerReceipt = null;
    resetActiveProjectData();
  }

  function importConflictDisplayName(
    locale: SupportedLocale,
    conflict: ConflictSummary,
  ) {
    return (
      conflict.display_name ??
      translateImportConflictEntityType(locale, conflict.entity_type)
    );
  }

  function importConflictAccessibleLabel(
    locale: SupportedLocale,
    conflict: ConflictSummary,
  ) {
    return `${importConflictDisplayName(locale, conflict)} (${translateImportConflictEntityType(
      locale,
      conflict.entity_type,
    )} · ${conflict.entity_id})`;
  }

  function importConflictDomKey(key: string) {
    return key.replace(/[^a-zA-Z0-9_-]/g, "-");
  }

  function escapeSelectorValue(value: string) {
    return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  }

  function importReviewModeButtonSelector(mode: ImportConflictVisibilityMode) {
    return `#${IMPORT_REVIEW_MODE_BUTTON_IDS[mode]}`;
  }

  function importConflictPrimaryActionSelector(conflictKey: string) {
    return `[data-import-conflict-primary="${escapeSelectorValue(
      conflictKey,
    )}"]`;
  }

  function importConflictClearActionSelector(conflictKey: string) {
    return `[data-import-conflict-clear="${escapeSelectorValue(conflictKey)}"]`;
  }

  function importConflictStrategyButtonSelector(
    conflictKey: string,
    strategy: ImportConflictResolutionStrategy,
  ) {
    return `[data-import-conflict-action="${escapeSelectorValue(
      `${conflictKey}:${strategy}`,
    )}"]`;
  }

  function importConflictFallbackActionSelector(
    action: ImportConflictFallbackFocusAction,
  ) {
    if (action.kind === "selected") {
      return importConflictStrategyButtonSelector(
        action.conflictKey,
        action.strategy,
      );
    }

    if (action.kind === "clear") {
      return importConflictClearActionSelector(action.conflictKey);
    }

    return importConflictPrimaryActionSelector(action.conflictKey);
  }

  function importConflictReasonHeadingId(reason: string) {
    return `import-conflict-group-${importConflictDomKey(reason)}`;
  }

  function importConflictDetailsId(conflict: ConflictSummary) {
    return `import-conflict-details-${importConflictDomKey(
      conflictResolutionKey(conflict),
    )}`;
  }

  function importConflictComparePreviewId(conflict: ConflictSummary) {
    return `import-conflict-compare-${importConflictDomKey(
      conflictResolutionKey(conflict),
    )}`;
  }

  function importConflictLocalPreviewId(conflict: ConflictSummary) {
    return `import-conflict-local-preview-${importConflictDomKey(
      conflictResolutionKey(conflict),
    )}`;
  }

  function importConflictIncomingPreviewId(conflict: ConflictSummary) {
    return `import-conflict-incoming-preview-${importConflictDomKey(
      conflictResolutionKey(conflict),
    )}`;
  }

  function scheduleImportReviewFocus(selectors: string[]) {
    if (typeof document === "undefined") {
      return;
    }

    const uniqueSelectors = selectors.filter(
      (selector, index) =>
        selector.length > 0 && selectors.indexOf(selector) === index,
    );
    const requestId = ++importReviewFocusRequestId;

    void tick().then(() => {
      if (requestId !== importReviewFocusRequestId) {
        return;
      }

      for (const selector of uniqueSelectors) {
        const element = document.querySelector<HTMLElement>(selector);
        if (element && !element.matches(":disabled")) {
          element.focus();
          return;
        }
      }
    });
  }

  function buildImportReviewStatusMessage(
    locale: SupportedLocale,
    importResult: ImportProjectBundleResult | null,
    resolvedCount: number,
    visibleCount: number,
    queuedCount: number,
    visibilityMode: ImportConflictVisibilityMode,
    hasFocusFilters: boolean,
  ) {
    if (!importResult || importResult.conflicts.length === 0) {
      return "";
    }

    const fragments = [
      bindCatalog(SHARED, locale)("selected", {
        count: formatNumber(resolvedCount, locale),
        total: formatNumber(importResult.conflicts.length, locale),
      }) + ".",
      `${translate(
        locale,
        visibilityMode === "unresolved"
          ? "transfer.reviewUnresolvedOnly"
          : visibilityMode === "selected"
            ? "transfer.reviewSelectedOnly"
            : "transfer.reviewAllConflicts",
      )}.`,
    ];

    if (visibleCount === 0) {
      if (queuedCount > 0) {
        fragments.push(translate(locale, "transfer.focusFilterEmpty"));
      } else if (visibilityMode === "unresolved") {
        fragments.push(translate(locale, "transfer.unresolvedReviewComplete"));
      } else if (visibilityMode === "selected") {
        fragments.push(translate(locale, "transfer.selectedReviewEmpty"));
      } else {
        fragments.push(visibleConflictCount(locale, 0) + ".");
      }
    } else {
      fragments.push(visibleConflictCount(locale, visibleCount) + ".");
    }

    if (hasFocusFilters) {
      fragments.push(translate(locale, "transfer.focusFiltersActive"));
    }

    fragments.push(
      resolvedCount === importResult.conflicts.length
        ? translate(locale, "transfer.resolutionReady")
        : translate(locale, "transfer.resolutionPending"),
    );

    return fragments.join(" ");
  }

  async function refreshStatus() {
    const generation = workspaceGeneration;
    const nextStatus = await workspaceStatus();
    if (generation !== workspaceGeneration) {
      return;
    }

    if (
      status &&
      (status.is_open !== nextStatus.is_open ||
        status.workspace_path !== nextStatus.workspace_path)
    ) {
      resetWorkspaceData();
    }
    status = nextStatus;
  }

  async function refreshUpdaterStatus() {
    updaterStatusSummary = await updaterStatus();
    if (!updaterCanCheck(updaterStatusSummary)) {
      availableUpdate = null;
      updaterChecked = false;
      if (updaterPhase !== "installed") {
        updaterPhase = "idle";
      }
    }
  }

  async function refreshWorkspaceData(preferredProjectId = selectedProjectId) {
    await refreshStatus();
    const generation = workspaceGeneration;
    const nextAppLockStatus = await getAppLockStatus();
    if (generation !== workspaceGeneration) {
      return;
    }
    if (nextAppLockStatus.locked && !appLockStatus.locked) {
      resetWorkspaceData();
    }
    appLockStatus = nextAppLockStatus;
    if (appLockStatus.locked) {
      openPath = "";
      createPath = "";
      filesExpanded = false;
    }
    appLockEnabled = nextAppLockStatus.enabled;
    await refreshUpdaterStatus();
    if (
      generation !== workspaceGeneration ||
      !status?.is_open ||
      appLockStatus.locked
    ) {
      return;
    }

    const timerReadRevision = timerRevision;
    const [
      nextOverview,
      nextProjects,
      nextTemplates,
      nextAppSettings,
      nextTimer,
      nextTeamMembers,
      nextLabels,
      nextMilestones,
    ] = await Promise.all([
      workspaceOverview(),
      listProjects(),
      listProjectTemplates(),
      listAppSettings(),
      timerState(),
      listTeamMembers(),
      listLabels(),
      listMilestones(),
    ]);
    if (generation !== workspaceGeneration) {
      return;
    }

    overview = nextOverview;
    projects = nextProjects;
    projectTemplates = nextTemplates;
    if (!projectTemplates.some(({ id }) => id === selectedTemplateId)) {
      selectedTemplateId = defaultTemplate(projectTemplates);
    }
    appSettings = nextAppSettings;
    reminderNow = Date.now();
    if (!localeLoaded) {
      currentLocale = normalizeLocale(
        appSettings.find((setting) => setting.key === "locale")?.value ??
          currentLocale,
      );
      localeLoaded = true;
    }
    if (timerReadRevision === timerRevision) displayWorkspaceTimer(nextTimer);
    teamMembers = nextTeamMembers;
    if (
      assigneeFilter !== "all" &&
      assigneeFilter !== "unassigned" &&
      !teamMembers.some((member) => member.id === assigneeFilter)
    ) assigneeFilter = "all";
    labels = nextLabels;
    milestones = nextMilestones;

    if (
      selectedProjectId &&
      !projects.some(({ id }) => id === selectedProjectId)
    ) {
      resetActiveProjectData();
    }
    const nextProject =
      projects.find(({ id }) => id === preferredProjectId) ?? projects[0];
    if (nextProject) await refreshProjectData(nextProject.id);
    if (generation === workspaceGeneration) setupRefresh = null;
    if (generation === workspaceGeneration && !workspaceReady) {
      workspaceReady = true;
      filesExpanded = false;
    }
  }

  async function refreshProjectData(projectId: string) {
    const generation = workspaceGeneration;
    const previousProjectGeneration = projectGeneration;
    const timerReadRevision = timerRevision;
    const previewLocale = currentLocale;
    const [
      nextTasks,
      nextDependencies,
      nextTree,
      nextMilestones,
      nextDashboard,
      nextReport,
      nextBudget,
      nextRecurringRules,
      nextTimeEntries,
      nextTimer,
      nextAttachments,
    ] = await Promise.all([
      listTasks(projectId),
      listTaskDependencies(projectId),
      taskTree(projectId),
      listMilestones(),
      projectDashboard(projectId),
      projectReportSnapshot(projectId, previewLocale),
      projectBudgetSnapshot(projectId),
      listRecurringTaskRules(projectId),
      timeEntries(projectId),
      timerState(),
      listAttachments(projectId),
    ]);
    if (
      generation !== workspaceGeneration ||
      previousProjectGeneration !== projectGeneration
    ) {
      return;
    }

    // Keep the current forms available until the destination project loads.
    if (selectedProjectId !== projectId) {
      setupRefresh = null;
      resetActiveProjectData();
      selectedProjectId = projectId;
    }

    tasks = nextTasks;
    taskDependencies = nextDependencies;
    taskTreeRows = nextTree;
    milestones = nextMilestones;
    projectDashboardSummary = nextDashboard;
    reportLocale = previewLocale;
    refreshScheduleDrafts(nextReport.schedule);
    projectReportSummary = nextReport;
    projectBudgetSummary = nextBudget;
    recurringTaskRules = nextRecurringRules;
    recentTimeEntries = nextTimeEntries;
    if (timerReadRevision === timerRevision) displayWorkspaceTimer(nextTimer);
    if (timerReceipt?.projectId === projectId && timerReceipt.reportRefreshFailed) {
      timerReceipt = { ...timerReceipt, reportRefreshFailed: false };
    }
    attachments = nextAttachments;
    resetAttachmentPreviewState();

    if (!tasks.some((task) => task.id === selectedTaskId)) {
      selectedTaskId = "";
    }
    if (activeSearchQuery) await applySearch(projectId, activeSearchQuery);
  }

  // Wait for Svelte to mount the next form and remove the transition's inert state.
  async function focusStep(id: string) {
    await tick();
    const control = document.getElementById(id);
    if (!control || control.closest("[inert]") || control.matches(":disabled"))
      return;
    const disclosure = control.closest("details");
    if (disclosure) disclosure.open = true;
    control.focus({ preventScroll: true });
    const panel = control.closest<HTMLElement>(".setup-form");
    const anchor =
      panel && panel.offsetHeight < window.innerHeight - 130 ? panel : control;
    if (control.matches("[tabindex='-1']")) {
      control.scrollIntoView?.({ block: "start", inline: "nearest" });
    } else if (anchor === panel && panel.closest(".start-work")) {
      const location = document.querySelector<HTMLElement>(".file-location");
      const nav = document.getElementById("workspace-actions");
      const available = window.innerHeight - (nav?.offsetHeight ?? 0) - 40;
      if (
        location &&
        panel.getBoundingClientRect().bottom -
          location.getBoundingClientRect().top <=
          available
      ) {
        location.scrollIntoView?.({ block: "start" });
      } else {
        panel.scrollIntoView?.({ block: "center" });
      }
    } else {
      anchor.scrollIntoView?.({ block: "center", inline: "nearest" });
    }
  }

  function fieldState(
    field: SetupField,
    issue: SetupIssue | null,
    receipt = false,
  ) {
    const invalid = issue?.field === field;
    return {
      id: field,
      "aria-invalid": invalid || undefined,
      "aria-describedby": invalid
        ? field + "-error"
        : receipt
          ? "setup-result"
          : undefined,
    };
  }

  function clearEditedIssue(event: Event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (setupIssue?.field === input.id ||
      (input.id === "task-start" && setupIssue?.field === "task-due"))
      setupIssue = null;
    if (input.id === "task-title") setupReceipt = null;
  }

  function rejectField(field: SetupField, message: LocalMessage) {
    error = "";
    setupIssue = { field, message };
    return focusStep(field);
  }

  // A published change and the subsequent reads are separate operations.
  // Refresh only reads the workspace, never repeating the original command.
  async function readAfterSetup(
    message: "workspaceLoadFailed" | "refreshFailed",
    projectId = selectedProjectId,
  ) {
    setupRefresh = null;
    try {
      await refreshWorkspaceData(projectId);
    } catch {
      setupRefresh = { message, projectId };
    }
  }

  async function retrySetupRead() {
    const retry = setupRefresh;
    if (!retry || loading) return;
    if (
      retry.projectId !== selectedProjectId &&
      !(await confirmDiscardDrafts("project"))
    )
      return;
    await runContextTransition(() =>
      readAfterSetup(retry.message, retry.projectId),
    );
    await focusStep(setupRefresh ? "setup-retry" : workspaceNextStep());
  }

  async function submitSetup(
    field: SetupField,
    action: () => Promise<void>,
    next: () => string,
  ) {
    if (loading) return;
    setupIssue = null;
    setupReceipt = null;
    let invalidField: SetupField | undefined;
    const guarded = async () => {
      try {
        await action();
      } catch (cause) {
        const target =
          field === "open-path" &&
          openEncrypted &&
          (cause as { message?: string })?.message === "workspace_unreadable"
            ? "open-passphrase"
            : field;
        invalidField = target;
        setupIssue = { field: target, message: localizedError(cause) };
      }
    };
    if (field === "task-title") await runDraftSave("task", guarded);
    else await runContextTransition(guarded);
    await focusStep(invalidField ?? (setupRefresh ? "setup-retry" : next()));
  }

  function workspaceNextStep() {
    if (appLockStatus.locked) return "unlock-pin";
    if (!selectedProjectId) return "project-name";
    return tasks.length || projectCompleted ? "workspace-actions" : "task-title";
  }

  function missingWorkspaceInput(mode: "create" | "open") {
    const creating = mode === "create";
    if (!(creating ? createPath : openPath).trim()) {
      return rejectField(
        creating ? "create-path" : "open-path",
        localizedError({ message: "workspace_path_required" }),
      );
    }
    if (
      creating
        ? createEncrypted && !createPassphrase
        : openEncrypted && !openPassphrase
    ) {
      return rejectField(
        creating ? "create-passphrase" : "open-passphrase",
        localizedError({ message: "passphrase_required" }),
      );
    }
  }

  async function handleCreateWorkspace() {
    const invalid = missingWorkspaceInput("create");
    if (invalid) return invalid;
    if (!(await confirmDiscardDrafts("workspace"))) return;
    await submitSetup(
      "create-path",
      async () => {
        const request = {
          workspace_path: createPath,
          encrypted: createEncrypted,
          passphrase: createEncrypted ? createPassphrase : null,
        };
        createPassphrase = "";
        openPassphrase = "";
        const nextStatus = await createWorkspace(request);
        resetWorkspaceData();
        status = nextStatus;
        createPath = "";
        createEncrypted = false;
        openPath = nextStatus.workspace_path ?? request.workspace_path;
        openEncrypted = request.encrypted;
        await readAfterSetup("workspaceLoadFailed");
      },
      workspaceNextStep,
    );
  }

  async function openSelectedWorkspace(
    path: string,
    encrypted: boolean,
    passphrase: string | null,
  ) {
    createPassphrase = "";
    openPassphrase = "";
    const nextStatus = await openWorkspace({
      workspace_path: path,
      encrypted,
      passphrase: encrypted ? passphrase : null,
    });
    resetWorkspaceData();
    status = nextStatus;
    createPath = "";
    createEncrypted = false;
    openPath = nextStatus.workspace_path ?? path;
    openEncrypted = encrypted;
    await readAfterSetup("workspaceLoadFailed");
  }

  async function handleOpenWorkspace() {
    const invalid = missingWorkspaceInput("open");
    if (invalid) return invalid;
    if (!(await confirmDiscardDrafts("workspace"))) return;
    await submitSetup(
      "open-path",
      () => openSelectedWorkspace(openPath, openEncrypted, openPassphrase),
      workspaceNextStep,
    );
  }

  async function openRestoredWorkspace(
    path: string,
    encrypted: boolean,
    passphrase: string | null,
  ) {
    // Keep an open failure in the recovery panel so that the completed copy
    // can be retried without running another restore.
    workspaceTransitionPending = true;
    setRecoveryBusy(true);
    error = "";
    try {
      await openSelectedWorkspace(path, encrypted, passphrase);
    } finally {
      setRecoveryBusy(false);
      workspaceTransitionPending = false;
    }
    await focusStep(setupRefresh ? "setup-retry" : workspaceNextStep());
  }

  async function showWorkspaceFile() {
    locationError = null;
    const generation = workspaceGeneration;
    try {
      await revealWorkspace();
    } catch (cause) {
      if (generation === workspaceGeneration)
        locationError = localizedError(cause);
    }
  }

  async function handleBrowseCreateWorkspace() {
    if (choosingCreatePath) return;
    choosingCreatePath = true;
    try {
      await browse(async (isCurrentWorkspace) => {
        const defaultPath = createPath || (await suggestedWorkspacePath());
        if (!isCurrentWorkspace()) return;
        const path = await pickSavePath({
          title: t("dialog.workspaceCreate"),
          defaultPath,
          filters: dialogFilters("workspace", currentLocale),
        });
        if (path && path !== createPath && isCurrentWorkspace()) {
          createPath = path;
          createPassphrase = "";
          setupIssue = null;
        }
      });
    } finally {
      choosingCreatePath = false;
    }
  }

  async function handleBrowseOpenWorkspace() {
    if (choosingOpenPath) return;
    choosingOpenPath = true;
    try {
      await browse(async (isCurrentWorkspace) => {
        const path = await pickOpenPath({
          title: t("dialog.workspaceOpen"),
          defaultPath:
            openPath ||
            createPath ||
            (workspaceReady && status?.workspace_path) ||
            undefined,
          filters: dialogFilters("workspace", currentLocale),
        });

        if (path && path !== openPath && isCurrentWorkspace()) {
          openPath = path;
          openPassphrase = "";
          setupIssue = null;
        }
      });
    } finally {
      choosingOpenPath = false;
    }
  }

  function readOptionalInteger(value: string, minimum?: 0 | 1) {
    if (value === "") {
      return null;
    }

    const number = parseIntegerInput(value);
    if (number === null || (minimum !== undefined && number < minimum)) {
      throw new InputError((locale) =>
        translate(
          locale,
          minimum === 0
            ? "error.invalidNonnegativeInteger"
            : minimum === 1
              ? "error.invalidPositiveInteger"
              : "error.invalidInteger",
        ),
      );
    }
    return number;
  }

  function readBudgetAmount(
    draft: MoneyDraft,
    currency: string | null,
    stored: number | null = null,
  ): number | null {
    if (draft?.text === "") return null;
    if (!draft && stored === null) return null;
    const amount = draft ? parseMoneyDraft(draft, currency) : stored;
    if (
      amount === null ||
      !Number.isSafeInteger(amount) ||
      (draft && amount < 0)
    ) {
      throw new InputError((locale) => moneyInputError(currency, locale));
    }
    return amount;
  }

  async function handleCreateProject() {
    if (!workspaceReady || loading) return;
    if (!projectName.trim()) {
      return rejectField("project-name", (locale) =>
        validation(locale, "projectNameRequired"),
      );
    }
    let budgetAmount: number | null;
    try {
      budgetAmount = readBudgetAmount(
        projectBudgetAmount,
        projectBudgetCurrency,
      );
    } catch (cause) {
      return rejectField("project-budget", localizedError(cause));
    }

    if (!(await confirmDiscardDrafts("project"))) return;
    await submitSetup(
      "project-name",
      async () => {
        const project = await createProject(
          {
            name: projectName,
            description: projectDescription || null,
            template_id: selectedTemplateId || null,
            budget_amount: budgetAmount,
            budget_currency:
              budgetAmount === null
                ? null
                : projectBudgetCurrency.trim() || null,
          },
          currentLocale,
        );
        resetProjectCreationDraft();
        await readAfterSetup("refreshFailed", project.id);
        if (selectedProjectId === project.id) {
          setupReceipt = { kind: "projectCreated", name: project.name };
        }
      },
      () => "task-title",
    );
  }

  async function handleSaveProjectBudget() {
    if (!selectedProject) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }

    await runDraftSave("budget", async () => {
      if (confirmCurrencyChange && !currencyConfirmed) {
        throw new InputError((locale) => CURRENCY_CONFIRMATION[locale]);
      }
      const budgetAmount = readBudgetAmount(
        projectBudgetEditAmount,
        projectBudgetEditCurrency,
        selectedProject.budget_amount,
      );
      await updateProject({
        id: selectedProject.id,
        name: selectedProject.name,
        description: selectedProject.description,
        status: selectedProject.status,
        budget_amount: budgetAmount,
        budget_currency:
          budgetAmount === null && !hasBudgetEntries
            ? null
            : projectBudgetEditCurrency.trim() || null,
      });
      projects = await listProjects();
      projectBudgetEditAmount = null;
      projectBudgetEditCurrency =
        projects.find(({ id }) => id === selectedProjectId)?.budget_currency ?? "";
      currencyConfirmed = false;
      await refreshProjectData(selectedProject.id);
    });
  }

  async function handleCreateBudgetCategory() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }
    if (!budgetCategoryName.trim()) {
      error = (locale) => validation(locale, "budgetCategoryNameRequired");
      return;
    }

    await runDraftSave("budget", async () => {
      await createBudgetCategory({
        project_id: selectedProjectId,
        name: budgetCategoryName,
        amount_minor:
          readBudgetAmount(budgetCategoryAmount, budgetCurrency) ?? 0,
        notes: budgetCategoryNotes || null,
      });
      budgetCategoryName = "";
      budgetCategoryAmount = null;
      budgetCategoryNotes = "";
      await refreshProjectData(selectedProjectId);
    });
  }

  function handleDeleteBudgetCategory(
    event: MouseEvent,
    category: BudgetCategorySummary,
  ) {
    if (category.project_id !== selectedProjectId) {
      return;
    }

    requestDeletion(event, {
      title: "record",
      target: category.name,
      detail: selectedProject?.name,
      impact: "categoryImpact",
      execute: async () => {
        await deleteBudgetCategory(category.id);
        await refreshProjectData(category.project_id);
      },
    });
  }

  async function handleCreateBudgetAllocation() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }
    if (!budgetAllocationCategoryId) {
      error = (locale) => validation(locale, "selectBudgetCategory");
      return;
    }
    if (!budgetAllocationDonorName.trim()) {
      error = (locale) => validation(locale, "donorNameRequired");
      return;
    }

    await runDraftSave("budget", async () => {
      await createBudgetAllocation({
        project_id: selectedProjectId,
        category_id: budgetAllocationCategoryId,
        donor_name: budgetAllocationDonorName,
        amount_minor:
          readBudgetAmount(budgetAllocationAmount, budgetCurrency) ?? 0,
        notes: budgetAllocationNotes || null,
      });
      budgetAllocationDonorName = "";
      budgetAllocationAmount = null;
      budgetAllocationNotes = "";
      budgetAllocationCategoryId = projectBudgetSummary?.categories[0]?.id ?? "";
      await refreshProjectData(selectedProjectId);
    });
  }

  function handleDeleteBudgetAllocation(
    event: MouseEvent,
    allocation: BudgetAllocationSummary,
  ) {
    if (allocation.project_id !== selectedProjectId) {
      return;
    }

    requestDeletion(event, {
      title: "record",
      target: allocation.donor_name,
      detail: allocation.category_name,
      execute: async () => {
        await deleteBudgetAllocation(allocation.id);
        await refreshProjectData(allocation.project_id);
      },
    });
  }

  async function handleCreateBudgetExpenseEntry() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }
    if (!budgetExpenseCategoryId) {
      error = (locale) => validation(locale, "selectBudgetCategory");
      return;
    }
    if (!budgetExpenseDescription.trim()) {
      error = (locale) => validation(locale, "expenseDescriptionRequired");
      return;
    }
    if (!budgetExpenseSpentOn.trim()) {
      error = (locale) => validation(locale, "expenseDateRequired");
      return;
    }

    await runDraftSave("budget", async () => {
      await createBudgetExpenseEntry({
        project_id: selectedProjectId,
        category_id: budgetExpenseCategoryId,
        donor_name: budgetExpenseDonorName || null,
        description: budgetExpenseDescription,
        amount_minor:
          readBudgetAmount(budgetExpenseAmount, budgetCurrency) ?? 0,
        spent_on: budgetExpenseSpentOn,
        notes: budgetExpenseNotes || null,
      });
      resetBudgetExpenseDraft();
      budgetExpenseCategoryId = projectBudgetSummary?.categories[0]?.id ?? "";
      await refreshProjectData(selectedProjectId);
    });
  }

  function handleDeleteBudgetExpenseEntry(
    event: MouseEvent,
    expense: BudgetExpenseEntrySummary,
  ) {
    if (expense.project_id !== selectedProjectId) {
      return;
    }

    requestDeletion(event, {
      title: "record",
      target: expense.description,
      detail: expense.category_name,
      execute: async () => {
        await deleteBudgetExpenseEntry(expense.id);
        await refreshProjectData(expense.project_id);
      },
    });
  }

  function toggleWorkCalendarWeekday(weekday: number) {
    projectWorkCalendarWeekdays = projectWorkCalendarWeekdays.includes(weekday)
      ? projectWorkCalendarWeekdays.filter((value) => value !== weekday)
      : [...projectWorkCalendarWeekdays, weekday].sort(
          (left, right) => left - right,
        );
  }

  async function handleSaveProjectWorkCalendar() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }
    if (!projectWorkCalendarName.trim()) {
      error = (locale) => validation(locale, "workCalendarNameRequired");
      return;
    }
    if (projectWorkCalendarWeekdays.length === 0) {
      error = (locale) => validation(locale, "workingWeekdayRequired");
      return;
    }
    const { dates, invalidEntries } = parseHolidayDateList(
      projectWorkCalendarHolidayText,
    );
    if (invalidEntries.length > 0) {
      const entries = invalidEntries.join(", ");
      error = (locale) =>
        validation(locale, "invalidHolidayDates", { entries });
      return;
    }

    await runDraftSave("calendar", async () => {
      const schedule = await upsertProjectWorkCalendar({
        project_id: selectedProjectId,
        name: projectWorkCalendarName,
        working_weekdays: projectWorkCalendarWeekdays,
        holiday_dates: dates,
        default_daily_capacity_minutes:
          readOptionalInteger(projectWorkCalendarCapacityMinutes, 0) ?? 0,
      });
      applySavedSchedule(schedule);
      resetCalendarDraft(schedule);
      await refreshProjectData(selectedProjectId);
    });
  }

  async function handleSaveProjectCapacityProfile(memberId: string) {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }

    const rawMinutes = projectCapacityMinutesByMember[memberId] ?? "";
    if (!rawMinutes) {
      error = (locale) => validation(locale, "capacityOverrideMinutesRequired");
      return;
    }

    await runDraftSave("calendar", async () => {
      const schedule = await upsertProjectCapacityProfile({
        project_id: selectedProjectId,
        member_id: memberId,
        daily_capacity_minutes: readOptionalInteger(rawMinutes, 0) ?? 0,
        notes: projectCapacityNotesByMember[memberId]?.trim() || null,
      });
      applySavedSchedule(schedule);
      const { minutes, notes } = capacityDraftValues(schedule);
      projectCapacityMinutesByMember[memberId] = minutes[memberId] ?? "";
      projectCapacityNotesByMember[memberId] = notes[memberId] ?? "";
      await refreshProjectData(selectedProjectId);
    });
  }

  function handleDeleteProjectCapacityOverride(
    event: MouseEvent,
    member: TeamMemberSummary,
  ) {
    const projectId = selectedProjectId;
    if (!projectId || !projectCapacityProfileFor(member.id)) {
      return;
    }

    requestDeletion(event, {
      title: "capacity",
      target: member.name,
      detail: selectedProject?.name,
      execute: async () => {
        await deleteProjectCapacityProfile({
          project_id: projectId,
          member_id: member.id,
        });
        await refreshProjectData(projectId);
      },
    });
  }

  async function handleCreateRecurringRule() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }
    if (!recurrenceTitle.trim()) {
      error = (locale) => validation(locale, "recurringTaskTitleRequired");
      return;
    }

    await runDraftSave("recurrence", async () => {
      await createRecurringTaskRule({
        project_id: selectedProjectId,
        title: recurrenceTitle,
        description: recurrenceDescription || null,
        status: recurrenceStatus,
        priority: recurrencePriority,
        assignee_id: recurrenceAssigneeId || null,
        estimated_minutes: readOptionalInteger(recurrenceEstimatedMinutes),
        frequency: recurrenceFrequency,
        interval_count: readOptionalInteger(recurrenceIntervalCount, 1) ?? 1,
        next_run_date: recurrenceNextRunDate,
        start_date_offset_days:
          readOptionalInteger(recurrenceStartOffsetDays) ?? 0,
        due_date_offset_days: readOptionalInteger(recurrenceDueOffsetDays),
      });
      resetRecurrenceDraft();
      await refreshProjectData(selectedProjectId);
    });
  }

  function handleDeleteRecurringRule(
    event: MouseEvent,
    rule: RecurringTaskRuleSummary,
  ) {
    if (rule.project_id !== selectedProjectId) {
      return;
    }

    requestDeletion(event, {
      title: "record",
      target: rule.title,
      detail: selectedProject?.name,
      impact: "recurrenceImpact",
      execute: async () => {
        await deleteRecurringTaskRule(rule.id);
        await refreshProjectData(rule.project_id);
      },
    });
  }

  async function handleArchiveProject(projectId: string) {
    await run(async () => {
      await archiveProject(projectId);
      await refreshWorkspaceData();
    });
  }

  function handleDeleteProject(event: MouseEvent, project: ProjectSummary) {
    requestDeletion(event, {
      title: "project",
      target: project.name,
      impact: "projectImpact",
      discardsProjectDrafts:
        project.id === selectedProjectId && activeProjectHasDrafts(),
      execute: async () => {
        await deleteProject(project.id);
        await refreshWorkspaceData();
      },
    });
  }

  async function changeProjectCompletion(completed: boolean) {
    const projectId = selectedProjectId;
    await runContextTransition(async () => {
      progressReceipt = null;
      const saved = await setProjectCompleted(projectId, completed);
      // Apply the committed status even when a subsequent report read fails.
      projects = projects.map((project) => project.id === saved.id ? saved : project);
      await readAfterSetup("refreshFailed", projectId);
      if (projectId === selectedProjectId)
        progressReceipt = {
          kind: completed ? "projectDone" : "projectReopened",
          name: saved.name,
        };
    });
    if (setupRefresh) await focusStep("setup-retry");
  }

  async function changeMilestoneCompletion(milestone: MilestoneSummary) {
    if (blockTaskChanges || milestone.project_id !== selectedProjectId) return;
    const completed = milestone.status !== "done";
    const trigger = document.activeElement;
    await runContextTransition(async () => {
      progressReceipt = null;
      const saved = await setMilestoneCompleted(milestone.project_id, milestone.id, completed);
      milestones = milestones.map((item) => item.id === saved.id ? saved : item);
      await readAfterSetup("refreshFailed", milestone.project_id);
      if (selectedProjectId === milestone.project_id)
        progressReceipt = {
          kind: completed ? "milestoneDone" : "milestoneReopened",
          name: saved.title,
        };
    });
    if (setupRefresh) await focusStep("setup-retry");
    else if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  async function saveTaskEdit(request: TaskUpdateRequest) {
    if (
      blockTaskChanges ||
      !editingTask ||
      request.id !== editingTask.task.id ||
      request.project_id !== selectedProjectId
    )
      throw new Error("project_transition");
    // Keep the editor open for rejected writes, but close it after a successful
    // update. Retrying a failed read must never submit the edit a second time.
    const editor = editingTask;
    const saved = await updateTask(request);
    if (editingTask !== editor) return;
    // Keep every copy that can populate an edit or board move current even
    // when an unrelated report read fails. The refresh rebuilds tree order.
    tasks = tasks.map((task) => task.id === saved.id ? saved : task);
    taskTreeRows = taskTreeRows.map((row) =>
      row.id === saved.id ? { ...row, ...saved } : row,
    );
    selectedTaskId = saved.id;
    setupReceipt = null;
    progressReceipt = null;
    await runContextTransition(() => readAfterSetup("refreshFailed", saved.project_id));
    if (editingTask !== editor) return;
    editingTask = null;
    progressReceipt = { kind: "taskSaved", name: saved.title };
    await tick();
    if (setupRefresh) return focusStep("setup-retry");
    const button = Array.from(document.querySelectorAll<HTMLElement>("[data-edit-task]"))
      .find((element) => element.dataset.editTask === saved.id);
    if (button) button.focus();
    else await focusStep("task-board");
  }

  async function handleSelectProject(projectId: string, isCurrent = () => true) {
    if (
      projectId !== selectedProjectId &&
      !(await confirmDiscardDrafts("project"))
    ) return;
    await runContextTransition(async () => {
      if (isCurrent()) await refreshProjectData(projectId);
    });
  }

  async function handleCreateTask() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "createOrSelectProject");
      return;
    }

    if (!taskTitle.trim()) {
      return rejectField("task-title", (locale) =>
        validation(locale, "taskTitleRequired"),
      );
    }
    if (invalidDateField("task-start", taskStartDate)) {
      return rejectField("task-start", localizedError("invalid_date"));
    }
    const issue = invalidDateField("task-due", taskDueDate)
      ? "invalid_date"
      : dateIssue(taskStartDate, taskDueDate);
    if (issue) return rejectField("task-due", localizedError(issue));
    let estimatedMinutes: number | null;
    try {
      estimatedMinutes = readOptionalInteger(taskEstimatedMinutes, 0);
    } catch (cause) {
      return rejectField("task-estimate", localizedError(cause));
    }

    await submitSetup(
      "task-title",
      async () => {
        const task = await createTask({
          project_id: selectedProjectId,
          parent_id: taskParentId || null,
          title: taskTitle,
          description: taskDescription || null,
          status: taskStatus,
          priority: taskPriority,
          assignee_id: taskAssigneeId || null,
          start_date: taskStartDate || null,
          due_date: taskDueDate || null,
          estimated_minutes: estimatedMinutes,
        });
        resetTaskDraft();
        selectedTaskId = task.id;
        try {
          await refreshProjectData(selectedProjectId);
          await refreshStatus();
          setupRefresh = null;
        } catch {
          setupRefresh = {
            message: "refreshFailed",
            projectId: selectedProjectId,
          };
        }
        if (task.project_id === selectedProjectId) {
          setupReceipt = { kind: "taskCreated", name: task.title };
        }
      },
      () => "task-title",
    );
  }

  async function handleTaskMove(taskId: string, direction: TaskMoveDirection) {
    const patches = planTaskMove(tasks, taskId, direction);
    await applyTaskMovePatches(patches);
  }

  function handleDeleteTask(event: MouseEvent, task: TaskSummary) {
    if (task.project_id !== selectedProjectId) {
      return;
    }

    requestDeletion(event, {
      title: "task",
      target: task.title,
      detail: selectedProject?.name,
      impact: "taskImpact",
      execute: async () => {
        await deleteTask(task.id);
        setupReceipt = null;
        await refreshProjectData(task.project_id);
        await refreshStatus();
      },
    });
  }

  async function handleCreateDependency() {
    if (!dependencyPredecessorId || !dependencySuccessorId) {
      error = (locale) => validation(locale, "chooseBothDependencyTasks");
      return;
    }

    await runDraftSave("dependency", async () => {
      await createTaskDependency({
        predecessor_id: dependencyPredecessorId,
        successor_id: dependencySuccessorId,
        dependency_type: dependencyType,
        lag_minutes: readOptionalInteger(dependencyLagMinutes) ?? 0,
      });
      resetDependencyDraft();
      if (selectedProjectId) {
        await refreshProjectData(selectedProjectId);
      }
    });
  }

  function handleDeleteDependency(
    event: MouseEvent,
    dependency: TaskDependencySummary,
  ) {
    const projectId = selectedProjectId;
    if (!projectId) {
      return;
    }

    requestDeletion(event, {
      title: "record",
      target: `${dependency.predecessor_title} → ${dependency.successor_title}`,
      detail: selectedProject?.name,
      execute: async () => {
        await deleteTaskDependency(dependency.id);
        if (selectedDependencyId === dependency.id) {
          selectedDependencyId = "";
        }
        await refreshProjectData(projectId);
      },
    });
  }

  async function applyTaskMovePatches(
    patches: Array<{ id: string; status: string; position: number }>,
  ) {
    if (blockTaskChanges || !selectedProjectId || patches.length === 0) {
      return;
    }

    await run(async () => {
      for (const patch of patches) {
        const task = taskLookup.get(patch.id);

        if (!task) {
          continue;
        }

        await updateTask({
          id: task.id,
          project_id: task.project_id,
          parent_id: task.parent_id,
          title: task.title,
          description: task.description,
          status: patch.status,
          priority: task.priority,
          position: patch.position,
          assignee_id: task.assignee_id,
          start_date: task.start_date,
          due_date: task.due_date,
          estimated_minutes: task.estimated_minutes,
        });
      }

      await refreshProjectData(selectedProjectId);
      await refreshStatus();
    });
  }

  async function applySearch(projectId: string, query: string) {
    // Reset and project changes must also cancel results already in flight.
    const generation = ++searchGeneration;
    searchFailed = false;
    try {
      const ids = await searchTaskIds(projectId, query);
      if (generation !== searchGeneration) return;
      searchIds = new Set(ids);
      activeSearchQuery = query;
    } catch {
      if (generation !== searchGeneration) return;
      // Preserve the draft for retry without showing stale matches.
      activeSearchQuery = "";
      searchIds = new Set();
      searchFailed = true;
    }
  }

  async function handleSearch() {
    const query = searchQuery.trim();
    if (selectedProjectId && query && !loading) {
      await run(() => applySearch(selectedProjectId, query));
    }
  }

  function clearSearch() {
    searchGeneration++;
    searchFailed = false;
    activeSearchQuery = "";
    searchQuery = "";
    searchIds = new Set();
  }

  function resetTaskFilters() {
    clearSearch();
    statusFilter = "all";
    assigneeFilter = "all";
  }

  function showProjectWork(id: string) {
    if (id === "task-board") {
      resetTaskFilters();
      statusFilter = "unfinished";
      taskViewMode = "list";
    }
    void focusStep(id);
  }

  async function handleCreateTeamMember() {
    if (!teamMemberName.trim()) {
      error = (locale) => validation(locale, "teamMemberNameRequired");
      return;
    }

    await runDraftSave("team", async () => {
      await createTeamMember({
        name: teamMemberName,
        email: teamMemberEmail || null,
        role: teamMemberRole,
        avatar_color: teamMemberColor || null,
      });
      resetTeamMemberDraft();
      await refreshWorkspaceData();
    });
  }

  function handleDeleteTeamMember(event: MouseEvent, member: TeamMemberSummary) {
    requestDeletion(event, {
      title: "record",
      target: member.name,
      detail: member.email ?? undefined,
      execute: async () => {
        await deleteTeamMember(member.id);
        await refreshWorkspaceData();
      },
    });
  }

  async function handleCreateLabel() {
    if (!labelName.trim()) {
      error = (locale) => validation(locale, "labelNameRequired");
      return;
    }

    await runDraftSave("label", async () => {
      await createLabel({
        name: labelName,
        color: labelColor,
        project_id: selectedProjectId || null,
      });
      labelName = "";
      labelColor = "#7ecfbe";
      await refreshWorkspaceData();
    });
  }

  function handleDeleteLabel(event: MouseEvent, label: LabelSummary) {
    requestDeletion(event, {
      title: "record",
      target: label.name,
      detail: label.project_id ? selectedProject?.name : undefined,
      execute: async () => {
        await deleteLabel(label.id);
        await refreshWorkspaceData();
      },
    });
  }

  function invalidDateField(id: SetupField, value: string) {
    const input = document.getElementById(id) as HTMLInputElement | null;
    return input?.validity.badInput || !!dateIssue(value, "");
  }

  async function handleCreateMilestone() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProjectForMilestone");
      return;
    }

    if (!milestoneTitle.trim()) {
      error = (locale) => validation(locale, "milestoneTitleRequired");
      return;
    }

    if (invalidDateField("milestone-due", milestoneDueDate))
      return rejectField("milestone-due", localizedError("invalid_date"));
    await runDraftSave("milestone", async () => {
      await createMilestone({
        project_id: selectedProjectId,
        title: milestoneTitle,
        due_date: milestoneDueDate || null,
        status: milestoneStatus,
      });
      milestoneTitle = "";
      milestoneDueDate = "";
      milestoneStatus = "pending";
      await refreshWorkspaceData();
    });
  }

  function handleDeleteMilestone(event: MouseEvent, milestone: MilestoneSummary) {
    requestDeletion(event, {
      title: "record",
      target: milestone.title,
      detail: selectedProject?.name,
      execute: async () => {
        await deleteMilestone(milestone.id);
        await refreshWorkspaceData();
      },
    });
  }

  async function handleCreateAttachment() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProjectForAttachment");
      return;
    }

    if (!attachmentSourcePath.trim()) {
      error = (locale) => validation(locale, "attachmentSourcePathRequired");
      return;
    }

    await runDraftSave("attachment", async () => {
      await createAttachment({
        project_id: selectedProjectId,
        task_id: attachmentTaskId || null,
        source_path: attachmentSourcePath.trim(),
        file_name: attachmentFileName.trim() || null,
      });
      attachmentSourcePath = "";
      attachmentFileName = "";
      attachmentTaskId = "";
      await refreshProjectData(selectedProjectId);
    });
  }

  function handleDeleteAttachment(
    event: MouseEvent,
    attachment: AttachmentSummary,
  ) {
    if (attachment.project_id !== selectedProjectId) {
      return;
    }

    requestDeletion(event, {
      title: "attachment",
      target: attachment.file_name,
      detail: attachment.task_title ?? selectedProject?.name,
      impact: "attachmentImpact",
      execute: async () => {
        await deleteAttachment(attachment.id);
        await refreshProjectData(attachment.project_id);
      },
    });
  }

  async function handleUpdateAttachmentScope(attachment: AttachmentSummary) {
    await run(async () => {
      await updateAttachment({
        id: attachment.id,
        project_id: attachment.project_id,
        task_id: attachmentScopeSelections[attachment.id] || null,
      });
      await refreshProjectData(attachment.project_id);
    });
  }

  async function handleOpenAttachment(attachmentId: string) {
    await run(async () => {
      await openAttachment(attachmentId);
    });
  }

  async function handleRevealAttachment(attachmentId: string) {
    await run(async () => {
      await revealAttachment(attachmentId);
    });
  }

  async function handleToggleAttachmentPreview(attachmentId: string) {
    if (expandedAttachmentPreviewId === attachmentId) {
      expandedAttachmentPreviewId = "";
      return;
    }

    expandedAttachmentPreviewId = attachmentId;
    if (attachmentPreviewById[attachmentId]) {
      return;
    }

    error = "";
    attachmentPreviewLoadingId = attachmentId;
    const generation = attachmentPreviewGeneration;

    try {
      const preview = await previewAttachment(attachmentId);
      if (generation === attachmentPreviewGeneration) {
        attachmentPreviewById = {
          ...attachmentPreviewById,
          [attachmentId]: preview,
        };
      }
    } catch (cause) {
      if (
        generation === attachmentPreviewGeneration &&
        expandedAttachmentPreviewId === attachmentId
      ) {
        expandedAttachmentPreviewId = "";
        error = localizedError(cause);
      }
    } finally {
      if (
        generation === attachmentPreviewGeneration &&
        attachmentPreviewLoadingId === attachmentId
      ) {
        attachmentPreviewLoadingId = "";
      }
    }
  }

  async function handleBrowseAttachmentSource() {
    await browseForProject(async (isCurrentProject) => {
      const path = await pickOpenPath({
        title: t("dialog.attachmentOpen"),
        defaultPath:
          attachmentSourcePath || status?.workspace_path || undefined,
      });

      if (path && isCurrentProject()) {
        attachmentSourcePath = path;
      }
    });
  }

  function displayWorkspaceTimer(next: TimerStateSummary | null) {
    if (next?.task_id !== workspaceTimer?.task_id || next?.started_at !== workspaceTimer?.started_at) {
      timerDescription = "";
      if (next) timerReceipt = null;
    }
    workspaceTimer = next;
  }

  async function handleStartTimer() {
    if (loading || projectCompleted || setupRefresh || workspaceTimer) return;
    const task = selectedTask;
    if (!task) {
      error = (locale) => validation(locale, "selectTaskForTimer");
      return;
    }

    const generation = workspaceGeneration;
    const isCurrent = () => generation === workspaceGeneration;
    await run(async () => {
      const next = await startTimer({
        task_id: task.id,
        member_id: teamMembers.some(({ id }) => id === task.assignee_id)
          ? task.assignee_id
          : null,
      });
      if (!isCurrent()) return;
      timerRevision++;
      displayWorkspaceTimer(next);
      await focusStep("task-timer");
    }, isCurrent);
  }

  async function handleTimerState(action: "pause" | "resume") {
    if (loading || workspaceTimer?.state !== (action === "pause" ? "running" : "paused")) return;
    const generation = workspaceGeneration;
    const isCurrent = () => generation === workspaceGeneration;
    await run(async () => {
      const next = await (action === "pause" ? pauseTimer() : resumeTimer());
      if (!isCurrent()) return;
      timerRevision++;
      displayWorkspaceTimer(next);
    }, isCurrent);
  }

  async function handleStopTimer() {
    const timer = workspaceTimer;
    if (loading || !timer) return;
    const generation = workspaceGeneration;
    const isCurrent = () => generation === workspaceGeneration;
    await run(async () => {
      const entry = await stopTimer({ description: timerDescription || null });
      if (!isCurrent()) return;

      timerRevision++;
      displayWorkspaceTimer(null);
      timerReceipt = {
        projectId: timer.project_id,
        projectName: projects.find(({ id }) => id === timer.project_id)?.name,
        taskTitle: entry.task_title,
        elapsedSeconds: Math.floor(entry.duration_ms / 1000),
        reportRefreshFailed: false,
      };

      const ownerIsSelected = timer.project_id === selectedProjectId;
      if (ownerIsSelected) {
        recentTimeEntries = [entry, ...recentTimeEntries].sort((a, b) => b.started_at - a.started_at);
        if (projectDashboardSummary) {
          projectDashboardSummary = {
            ...projectDashboardSummary,
            tracked_duration_ms: projectDashboardSummary.tracked_duration_ms + entry.duration_ms,
          };
        }
      }

      await focusStep("timer-stop-receipt");
      if (!ownerIsSelected || !isCurrent()) return;

      const locale = currentLocale;
      try {
        const nextReport = await projectReportSnapshot(timer.project_id, locale);
        // Keep the updated metrics even if the user changed languages mid-read.
        // sharePreview will request a translation for the new language.
        if (isCurrent() && timer.project_id === selectedProjectId) {
          projectReportSummary = nextReport;
          reportLocale = locale;
        }
      } catch {
        if (isCurrent() && timerReceipt) {
          timerReceipt = { ...timerReceipt, reportRefreshFailed: true };
        }
      }
    }, isCurrent);
  }

  async function handleSaveLocale() {
    const generation = workspaceGeneration;
    const value = currentLocale;
    await run(
      async () => {
        await upsertAppSetting({ key: "locale", value });
        if (workspaceGeneration === generation)
          updateLocalSetting("locale", value);
      },
      () => workspaceGeneration === generation,
    );
  }

  async function handleConfigureWorkspaceLock() {
    if (appLockEnabled && !appLockPin.trim()) {
      error = (locale) => validation(locale, "workspacePinRequired");
      return;
    }
    if (appLockStatus.enabled && !currentAppLockPin.trim()) {
      error = (locale) => validation(locale, "currentWorkspacePinRequired");
      return;
    }

    await run(async () => {
      const pin = appLockEnabled ? appLockPin.trim() : null;
      const currentPin = appLockStatus.enabled
        ? currentAppLockPin.trim()
        : null;
      appLockStatus = await configureAppLock({
        enabled: appLockEnabled,
        pin,
        current_pin: currentPin,
      });
      appLockPin = "";
      currentAppLockPin = "";
      await refreshWorkspaceData();
    });
  }

  async function handleUnlockWorkspace() {
    if (!unlockPin.trim()) {
      return rejectField("unlock-pin", (locale) =>
        validation(locale, "workspacePinRequired"),
      );
    }

    await submitSetup(
      "unlock-pin",
      async () => {
        const pin = unlockPin.trim();
        unlockPin = "";
        appLockStatus = await unlockAppLock({ pin });
        await readAfterSetup("workspaceLoadFailed");
      },
      workspaceNextStep,
    );
  }

  async function handleLockWorkspace() {
    if (!(await confirmDiscardDrafts("workspace"))) return;
    await runContextTransition(async () => {
      appLockStatus = await lockAppLock();
      resetWorkspaceData();
      await refreshWorkspaceData();
    });
  }

  async function handleCheckForUpdates() {
    const previousAvailableUpdate = availableUpdate;
    updaterPhase = "checking";
    updaterChecked = false;

    await run(async () => {
      availableUpdate = await checkForUpdate();
      updaterChecked = true;
      updaterPhase = availableUpdate ? "install_ready" : "idle";
      await refreshUpdaterStatus();
    });

    if (error) {
      availableUpdate = previousAvailableUpdate;
      updaterChecked = previousAvailableUpdate !== null;
      updaterPhase = previousAvailableUpdate ? "install_ready" : "idle";
    }
  }

  async function handleInstallUpdate() {
    const updateToInstall = availableUpdate;
    if (!updateToInstall) {
      return;
    }

    updaterPhase = "installing";
    await run(async () => {
      await installUpdate(updateToInstall.version);
      updaterPhase = "installed";
    });

    if (error) {
      updaterPhase = "install_ready";
    }
  }

  async function handleRestartForUpdate() {
    await run(async () => {
      await restartForUpdate();
    });
  }

  function clearOutputFeedback(...kinds: OutputKind[]) {
    const remaining = { ...outputFeedback };
    for (const kind of kinds) delete remaining[kind];
    outputFeedback = remaining;
  }

  // Only suggested paths rotate. The receipt shows the actual saved destination.
  async function saveOutput(
    kind: OutputKind,
    path: string,
    save: () => Promise<ExportArtifact | void>,
    isCurrentRequest = () => true,
  ) {
    if (loading || !status?.is_open || appLockStatus.locked) return;
    const workspace = workspaceGeneration;
    const project = projectGeneration;
    const projectScoped = kind === "pdf" || kind === "csv" || kind === "bundle";
    const isCurrent = () =>
      workspace === workspaceGeneration &&
      (!projectScoped || project === projectGeneration) &&
      isCurrentRequest();
    clearOutputFeedback(kind);
    await run(async () => {
      try {
        const artifact = await save();
        if (!isCurrent()) return;
        savedOutputPaths[kind] = path;
        outputStamps[kind] = nextOutputStamp();
        if (kind !== "backup" && kind !== "handoff") {
          outputFeedback = {
            ...outputFeedback,
            [kind]: { path: artifact?.path || path },
          };
        }
      } catch (cause) {
        if (isCurrent()) {
          outputFeedback = {
            ...outputFeedback,
            [kind]: { path, failure: localizedError(cause) },
          };
        }
      }
    }, isCurrent);
  }

  async function handleExportPdf() {
    if (!selectedProjectId) {
      error = (locale) => translate(locale, "exports.pdfProjectRequired");
      return;
    }

    if (!pdfOutputPath.trim()) {
      error = (locale) => translate(locale, "exports.pdfPathRequired");
      return;
    }

    const output_path = pdfOutputPath.trim();
    const project_id = selectedProjectId;
    await saveOutput("pdf", output_path, () =>
      exportProjectPdf({ project_id, output_path }),
    );
  }

  async function handleBrowsePdfOutputPath() {
    await browseForProject(async (isCurrentProject) => {
      const path = await pickSavePath({
        title: t("dialog.pdfSave"),
        defaultPath: pdfOutputPath || suggestedPdfOutputPath || undefined,
        filters: dialogFilters("pdf", currentLocale),
      });

      if (path && isCurrentProject()) {
        pdfOutputPath = path;
      }
    });
  }

  async function handleExportReportCsv() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProjectForReportCsv");
      return;
    }

    if (!reportCsvOutputPath.trim()) {
      error = (locale) => validation(locale, "reportCsvPathRequired");
      return;
    }

    const output_path = reportCsvOutputPath.trim();
    const project_id = selectedProjectId;
    await saveOutput("csv", output_path, () =>
      exportProjectReportCsv({ project_id, output_path }),
    );
  }

  async function handleBrowseReportCsvOutputPath() {
    await browseForProject(async (isCurrentProject) => {
      const path = await pickSavePath({
        title: t("dialog.reportCsvSave"),
        defaultPath:
          reportCsvOutputPath || suggestedReportCsvOutputPath || undefined,
        filters: dialogFilters("csv", currentLocale),
      });

      if (path && isCurrentProject()) {
        reportCsvOutputPath = path;
      }
    });
  }

  function updateLocalSetting(key: string, value: string) {
    appSettings = [
      ...appSettings.filter((entry) => entry.key !== key),
      { key, value },
    ];
    reminderNow = Date.now();
  }

  async function changeBackupInterval(select: HTMLSelectElement) {
    const generation = workspaceGeneration;
    const value = select.value;
    select.value = reminder.interval;
    await run(
      async () => {
        await upsertAppSetting({ key: BACKUP_INTERVAL, value });
        if (workspaceGeneration === generation)
          updateLocalSetting(BACKUP_INTERVAL, value);
      },
      () => workspaceGeneration === generation,
    );
  }

  async function handleBackupWorkspace() {
    clearBackupReceipt();
    if (!backupOutputPath.trim()) {
      error = (locale) => validation(locale, "backupPathRequired");
      return;
    }

    const generation = backupReceiptGeneration;
    const workspace = workspaceGeneration;
    const isCurrent = () => generation === backupReceiptGeneration;
    const outputPath = backupOutputPath.trim();
    await saveOutput("backup", outputPath, async () => {
      const artifact = await backupWorkspace({ output_path: outputPath });
      if (workspace === workspaceGeneration && artifact.recorded_at != null) {
        updateLocalSetting(LAST_BACKUP, String(artifact.recorded_at));
      }
      if (isCurrent()) {
        backupReceiptPath = outputPath;
        backupReceiptBytes = artifact.bytes_written;
        backupRecordingFailed = artifact.recorded_at === null;
      }
    }, isCurrent);
  }

  async function handleExportSupportBundle() {
    const validationError = validateSupportBundleOutputPath(
      supportBundleOutputPath,
    );
    if (validationError) {
      error = (locale) => validation(locale, validationError);
      return;
    }

    const output_path = supportBundleOutputPath.trim();
    await saveOutput("support", output_path, () => exportSupportBundle({ output_path }));
  }

  async function handleRunWorkspaceIntegrityAudit() {
    await run(async () => {
      workspaceIntegrityReport = await workspaceIntegrityAudit();
    });
  }

  function handleRepairOrphanAttachmentBlobs(event: MouseEvent) {
    if (!canRepairOrphanAttachmentBlobs(workspaceIntegrityReport)) {
      error = (locale) => validation(locale, "integrityRepairUnavailable");
      return;
    }

    requestDeletion(event, {
      title: "orphanFiles",
      target: status?.workspace_name ?? undefined,
      impact: "orphanFilesImpact",
      execute: async () => {
        lastWorkspaceIntegrityRepair = await repairWorkspaceIntegrity({
          action: "prune_orphan_attachment_blobs",
        });
        workspaceIntegrityReport = await workspaceIntegrityAudit();
      },
    });
  }

  async function handleBrowseBackupOutputPath() {
    await browse(async (isCurrentWorkspace) => {
      const path = await pickSavePath({
        title: t("dialog.backupSave"),
        defaultPath: backupOutputPath || suggestedBackupOutputPath || undefined,
        filters: dialogFilters("workspace", currentLocale),
      });

      if (path && isCurrentWorkspace()) {
        if (path !== backupOutputPath) clearBackupReceipt();
        backupOutputPath = path;
      }
    });
  }

  async function handleBrowseSupportBundleOutputPath() {
    await browse(async (isCurrentWorkspace) => {
      const path = await pickSavePath({
        title: t("dialog.supportBundleSave"),
        defaultPath:
          supportBundleOutputPath ||
          suggestedSupportBundleOutputPath ||
          undefined,
        filters: dialogFilters("support", currentLocale),
      });

      if (path && isCurrentWorkspace()) {
        supportBundleOutputPath = path;
      }
    });
  }

  async function handleExportBundle() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "selectProjectForBundle");
      return;
    }

    if (!bundleOutputPath.trim()) {
      error = (locale) => validation(locale, "bundleOutputPathRequired");
      return;
    }

    const output_path = bundleOutputPath.trim();
    const project_id = selectedProjectId;
    await saveOutput("bundle", output_path, () =>
      exportProjectBundle({ project_id, output_path }),
    );
  }

  async function handleBrowseBundleOutputPath() {
    await browseForProject(async (isCurrentProject) => {
      const path = await pickSavePath({
        title: t("dialog.bundleExport"),
        defaultPath: bundleOutputPath || suggestedBundleOutputPath || undefined,
        filters: dialogFilters("bundle", currentLocale),
      });

      if (path && isCurrentProject()) {
        bundleOutputPath = path;
      }
    });
  }

  async function handleExportImportReviewHandoff() {
    if (!importReviewHandoffArtifact) {
      error = (locale) => validation(locale, "importReviewRequired");
      return;
    }

    if (!importReviewHandoffOutputPath.trim()) {
      error = (locale) => validation(locale, "importHandoffPathRequired");
      return;
    }

    const generation = importReviewGeneration;
    const feedbackKey = importReviewHandoffExportFeedbackKey;
    const isCurrent = () =>
      generation === importReviewGeneration &&
      feedbackKey === importReviewHandoffExportFeedbackKey;
    const artifact = importReviewHandoffArtifact;
    lastImportReviewHandoffExport = null;
    await saveOutput("handoff", importReviewHandoffOutputPath.trim(), async () => {
      const result = await exportImportReviewHandoff({
        output_path: importReviewHandoffOutputPath.trim(),
        artifact,
      });
      if (isCurrent()) {
        lastImportReviewHandoffExport = result;
      }
    }, isCurrent);
  }

  async function handleBrowseImportReviewHandoffOutputPath() {
    const generation = importReviewGeneration;
    const isCurrent = () => generation === importReviewGeneration;
    await browse(async () => {
      const path = await pickSavePath({
        title: t("dialog.importReviewHandoffSave"),
        defaultPath:
          importReviewHandoffOutputPath ||
          suggestedImportReviewHandoffOutputPath ||
          undefined,
        filters: dialogFilters("review", currentLocale),
      });

      if (path && isCurrent()) {
        importReviewHandoffOutputPath = path;
      }
    }, isCurrent);
  }

  async function handleCopyImportReviewHandoffSummary() {
    if (!importReviewHandoffSummaryText.trim()) {
      error = (locale) => validation(locale, "importHandoffSummaryEmpty");
      return;
    }

    const generation = importReviewGeneration;
    const summary = importReviewHandoffSummaryText;
    const isCurrent = () =>
      generation === importReviewGeneration &&
      summary === importReviewHandoffSummaryText;
    await browse(async () => {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new InputError((locale) =>
          validation(locale, "clipboardUnavailable"),
        );
      }

      await navigator.clipboard.writeText(summary);
      if (isCurrent()) {
        importReviewHandoffSummaryCopied = true;
      }
    }, isCurrent);
  }

  async function handleImportBundle() {
    if (loading || importRefreshFailed) return;
    if (!bundleInputPath.trim()) {
      error = (locale) => validation(locale, "bundleInputPathRequired");
      return;
    }

    clearImportReport();
    const generation = importReviewGeneration;
    const isCurrent = () => generation === importReviewGeneration;
    const inputPath = bundleInputPath.trim();
    await run(async () => {
      const result = await importProjectBundle({
        input_path: inputPath,
        resolutions: [],
      });
      if (isCurrent()) {
        importedBundlePath = inputPath;
        lastImportResult = result;
      }
      await refreshAfterImport(isCurrent);
    }, isCurrent);
  }

  async function handleApplyImportResolutions() {
    if (loading) return;
    if (!bundleInputPath.trim()) {
      error = (locale) => validation(locale, "bundleInputPathRequired");
      return;
    }
    if (!lastImportResult || lastImportResult.conflicts.length === 0) {
      error = (locale) => validation(locale, "importConflictsRequired");
      return;
    }
    if (pendingImportResolutions.length !== lastImportResult.conflicts.length) {
      error = (locale) => validation(locale, "selectEachConflictResolution");
      return;
    }

    const selections = importResolutionSelections;
    const generation = ++importReviewGeneration;
    resetImportConflictPreviewState();
    const isCurrent = () => generation === importReviewGeneration;
    await run(async () => {
      const result = await importProjectBundle({
        input_path: bundleInputPath.trim(),
        resolutions: pendingImportResolutions,
      });
      if (isCurrent()) {
        lastImportResult = result;
        importConflictVisibilityMode = "unresolved";
        resetImportFocusFilters();
        importResolutionSelections = retainMatchingResolutionSelections(
          result.conflicts,
          selections,
        );
      }
      await refreshAfterImport(isCurrent);
    }, isCurrent);
  }

  async function refreshAfterImport(isCurrent: () => boolean) {
    try {
      await refreshWorkspaceData();
      if (isCurrent()) importRefreshFailed = false;
    } catch (cause) {
      if (!isCurrent()) return;
      if (lastImportResult?.conflicts.length === 0) {
        // The bundle has already been applied. Retrying only reloads the workspace.
        importRefreshFailed = true;
      } else {
        throw cause;
      }
    }
  }

  async function retryImportRefresh() {
    if (loading || !importRefreshFailed) return;
    const generation = importReviewGeneration;
    const isCurrent = () => generation === importReviewGeneration;
    await run(() => refreshAfterImport(isCurrent), isCurrent);
    if (!isCurrent()) return;
    await focusStep(
      importRefreshFailed
        ? "retry-import-refresh"
        : canOpenImportedProject
          ? "open-imported-project"
          : "apply-project-import",
    );
  }

  async function handleOpenImportedProject() {
    if (!completedImport || !canOpenImportedProject) return;
    const projectId = completedImport.project_id;
    const generation = importReviewGeneration;
    const isCurrent = () =>
      generation === importReviewGeneration &&
      projects.some(({ id }) => id === projectId);
    await handleSelectProject(projectId, isCurrent);
    if (isCurrent() && projectId === selectedProjectId) await focusStep("project-roster");
  }

  function handleSelectImportResolution(
    conflict: ConflictSummary,
    strategy: ImportConflictResolutionStrategy,
  ) {
    const conflictKey = conflictResolutionKey(conflict);
    const nextSelections = {
      ...importResolutionSelections,
      [conflictKey]: strategy,
    };
    const fallbackFocusSelectors = buildImportConflictFallbackFocusActions(
      importConflictGroups,
      conflictKey,
      nextSelections,
    ).map(importConflictFallbackActionSelector);

    importResolutionSelections = nextSelections;

    scheduleImportReviewFocus([
      ...(importConflictVisibilityMode === "unresolved"
        ? []
        : [importConflictStrategyButtonSelector(conflictKey, strategy)]),
      ...fallbackFocusSelectors,
      importReviewModeButtonSelector(
        importConflictVisibilityMode === "unresolved"
          ? "selected"
          : importConflictVisibilityMode,
      ),
      "#import-review-reset-selections",
      importReviewModeButtonSelector("all"),
    ]);
  }

  function handleApplyResolutionGroup(
    group: ImportConflictGroup,
    strategy: ImportConflictResolutionStrategy,
  ) {
    const nextSelections = applyResolutionToReason(
      focusScopedReasonConflicts(group.reason),
      importResolutionSelections,
      group.reason,
      strategy,
    );
    const fallbackFocusSelectors = buildImportConflictFallbackFocusActions(
      importConflictGroups,
      group.conflicts[0] ? conflictResolutionKey(group.conflicts[0]) : null,
      nextSelections,
    ).map(importConflictFallbackActionSelector);

    importResolutionSelections = nextSelections;

    if (importConflictVisibilityMode === "unresolved") {
      scheduleImportReviewFocus([
        ...fallbackFocusSelectors,
        importReviewModeButtonSelector("selected"),
        "#import-review-reset-selections",
        importReviewModeButtonSelector("all"),
      ]);
    }
  }

  function handleClearImportResolution(conflict: ConflictSummary) {
    const conflictKey = conflictResolutionKey(conflict);
    const nextSelections = clearResolutionForConflict(
      conflict,
      importResolutionSelections,
    );
    const fallbackFocusSelectors = buildImportConflictFallbackFocusActions(
      importConflictGroups,
      conflictKey,
      nextSelections,
    ).map(importConflictFallbackActionSelector);

    importResolutionSelections = nextSelections;

    scheduleImportReviewFocus([
      ...(importConflictVisibilityMode === "selected"
        ? []
        : [importConflictPrimaryActionSelector(conflictKey)]),
      ...fallbackFocusSelectors,
      importReviewModeButtonSelector(
        importConflictVisibilityMode === "selected"
          ? "unresolved"
          : importConflictVisibilityMode,
      ),
      "#import-review-reset-selections",
      importReviewModeButtonSelector("all"),
    ]);
  }

  function handleClearResolutionGroup(group: ImportConflictGroup) {
    const nextSelections = clearResolutionForReason(
      focusScopedReasonConflicts(group.reason),
      importResolutionSelections,
      group.reason,
    );
    const fallbackFocusSelectors = buildImportConflictFallbackFocusActions(
      importConflictGroups,
      group.conflicts[0] ? conflictResolutionKey(group.conflicts[0]) : null,
      nextSelections,
    ).map(importConflictFallbackActionSelector);

    importResolutionSelections = nextSelections;

    if (importConflictVisibilityMode === "selected") {
      scheduleImportReviewFocus([
        ...fallbackFocusSelectors,
        importReviewModeButtonSelector("unresolved"),
        "#import-review-reset-selections",
        importReviewModeButtonSelector("all"),
      ]);
    }
  }

  function handleResetImportSelections() {
    const fallbackFocusSelectors = buildImportConflictGroups(
      lastImportResult?.conflicts ?? [],
      {},
      importConflictVisibilityMode,
      currentImportConflictFocusFilters(),
    ).flatMap((group) =>
      group.conflicts.map((conflict) =>
        importConflictPrimaryActionSelector(conflictResolutionKey(conflict)),
      ),
    );

    importResolutionSelections = {};

    scheduleImportReviewFocus([
      ...fallbackFocusSelectors,
      importReviewModeButtonSelector("unresolved"),
      importReviewModeButtonSelector(importConflictVisibilityMode),
      importReviewModeButtonSelector("all"),
    ]);
  }

  function resetImportFocusFilters() {
    importConflictEntityTypeFilter = "all";
    importConflictAttachmentCapabilityFilter = "all";
  }

  function handleResetImportFocusFilters() {
    const fallbackFocusSelectors = buildImportConflictFallbackFocusActions(
      buildImportConflictGroups(
        lastImportResult?.conflicts ?? [],
        importResolutionSelections,
        importConflictVisibilityMode,
      ),
      null,
      importResolutionSelections,
    ).map(importConflictFallbackActionSelector);

    resetImportFocusFilters();
    scheduleImportReviewFocus([
      "#import-review-focus-entity",
      ...fallbackFocusSelectors,
      importReviewModeButtonSelector(importConflictVisibilityMode),
      importReviewModeButtonSelector("all"),
    ]);
  }

  function handleSetImportConflictVisibilityMode(
    mode: ImportConflictVisibilityMode,
  ) {
    importConflictVisibilityMode = mode;
    scheduleImportReviewFocus([importReviewModeButtonSelector(mode)]);
  }

  function canFocusImportConflict(conflict: ConflictSummary) {
    return Boolean(
      conflict.project_id &&
      projects.some((project) => project.id === conflict.project_id),
    );
  }

  async function handleFocusImportConflict(conflict: ConflictSummary) {
    if (!conflict.project_id || !canFocusImportConflict(conflict)) {
      return;
    }

    if (
      conflict.project_id !== selectedProjectId &&
      !(await confirmDiscardDrafts("project"))
    ) return;
    const generation = importReviewGeneration;
    await runContextTransition(async () => {
      await refreshProjectData(conflict.project_id!);
      if (
        generation === importReviewGeneration &&
        selectedProjectId === conflict.project_id &&
        conflict.related_task_id
      ) {
        selectedTaskId = conflict.related_task_id;
        taskViewMode = "list";
        resetTaskFilters();
      }
    });
  }

  function canOpenLocalImportConflictAttachment(conflict: ConflictSummary) {
    return conflictHasLocalAttachment(conflict);
  }

  async function handleOpenLocalImportConflictAttachment(
    conflict: ConflictSummary,
  ) {
    if (!canOpenLocalImportConflictAttachment(conflict)) {
      return;
    }

    await handleOpenAttachment(conflict.entity_id);
  }

  async function handleRevealLocalImportConflictAttachment(
    conflict: ConflictSummary,
  ) {
    if (!canOpenLocalImportConflictAttachment(conflict)) {
      return;
    }

    await handleRevealAttachment(conflict.entity_id);
  }

  async function handleOpenIncomingImportConflictAttachment(
    conflict: ConflictSummary,
  ) {
    if (!conflictHasIncomingAttachment(conflict)) {
      return;
    }

    await run(async () => {
      await openImportConflictAttachment(conflict.entity_id);
    });
  }

  async function handleRevealIncomingImportConflictAttachment(
    conflict: ConflictSummary,
  ) {
    if (!conflictHasIncomingAttachment(conflict)) {
      return;
    }

    await run(async () => {
      await revealImportConflictAttachment(conflict.entity_id);
    });
  }

  async function loadLocalImportConflictPreview(conflict: ConflictSummary) {
    if (conflictLocalPreviewById[conflict.entity_id]) {
      return conflictLocalPreviewById[conflict.entity_id];
    }

    error = "";
    conflictLocalPreviewLoadingId = conflict.entity_id;
    const generation = importReviewGeneration;

    try {
      const preview = await previewAttachment(conflict.entity_id);
      if (generation === importReviewGeneration) {
        conflictLocalPreviewById = {
          ...conflictLocalPreviewById,
          [conflict.entity_id]: preview,
        };
      }
    } finally {
      if (
        generation === importReviewGeneration &&
        conflictLocalPreviewLoadingId === conflict.entity_id
      ) {
        conflictLocalPreviewLoadingId = "";
      }
    }
  }

  async function loadIncomingImportConflictPreview(conflict: ConflictSummary) {
    if (conflictIncomingPreviewById[conflict.entity_id]) {
      return conflictIncomingPreviewById[conflict.entity_id];
    }

    error = "";
    conflictIncomingPreviewLoadingId = conflict.entity_id;
    const generation = importReviewGeneration;

    try {
      const preview = await previewImportConflictAttachment(conflict.entity_id);
      if (generation === importReviewGeneration) {
        conflictIncomingPreviewById = {
          ...conflictIncomingPreviewById,
          [conflict.entity_id]: preview,
        };
      }
    } finally {
      if (
        generation === importReviewGeneration &&
        conflictIncomingPreviewLoadingId === conflict.entity_id
      ) {
        conflictIncomingPreviewLoadingId = "";
      }
    }
  }

  async function handleToggleImportConflictLocalPreview(
    conflict: ConflictSummary,
  ) {
    if (!conflictHasLocalAttachment(conflict)) {
      return;
    }

    if (expandedConflictLocalPreviewId === conflict.entity_id) {
      expandedConflictLocalPreviewId = "";
      return;
    }

    expandedConflictLocalPreviewId = conflict.entity_id;
    const generation = importReviewGeneration;

    try {
      await loadLocalImportConflictPreview(conflict);
    } catch (cause) {
      if (
        generation === importReviewGeneration &&
        expandedConflictLocalPreviewId === conflict.entity_id
      ) {
        expandedConflictLocalPreviewId = "";
        error = localizedError(cause);
      }
    }
  }

  async function handleToggleImportConflictIncomingPreview(
    conflict: ConflictSummary,
  ) {
    if (!conflictHasIncomingAttachment(conflict)) {
      return;
    }

    if (expandedConflictIncomingPreviewId === conflict.entity_id) {
      expandedConflictIncomingPreviewId = "";
      return;
    }

    expandedConflictIncomingPreviewId = conflict.entity_id;
    const generation = importReviewGeneration;

    try {
      await loadIncomingImportConflictPreview(conflict);
    } catch (cause) {
      if (
        generation === importReviewGeneration &&
        expandedConflictIncomingPreviewId === conflict.entity_id
      ) {
        expandedConflictIncomingPreviewId = "";
        error = localizedError(cause);
      }
    }
  }

  async function handleToggleImportConflictAttachmentCompare(
    conflict: ConflictSummary,
  ) {
    if (
      !conflictHasLocalAttachment(conflict) ||
      !conflictHasIncomingAttachment(conflict)
    ) {
      return;
    }

    const alreadyExpanded =
      expandedConflictLocalPreviewId === conflict.entity_id &&
      expandedConflictIncomingPreviewId === conflict.entity_id;
    if (alreadyExpanded) {
      expandedConflictLocalPreviewId = "";
      expandedConflictIncomingPreviewId = "";
      return;
    }

    expandedConflictLocalPreviewId = conflict.entity_id;
    expandedConflictIncomingPreviewId = conflict.entity_id;
    const generation = importReviewGeneration;

    try {
      await Promise.all([
        loadLocalImportConflictPreview(conflict),
        loadIncomingImportConflictPreview(conflict),
      ]);
    } catch (cause) {
      if (
        generation === importReviewGeneration &&
        isComparingImportConflictAttachments(conflict)
      ) {
        expandedConflictLocalPreviewId = "";
        expandedConflictIncomingPreviewId = "";
        error = localizedError(cause);
      }
    }
  }

  function isComparingImportConflictAttachments(conflict: ConflictSummary) {
    return (
      expandedConflictLocalPreviewId === conflict.entity_id &&
      expandedConflictIncomingPreviewId === conflict.entity_id
    );
  }

  function importConflictAttachmentSummaryKey(
    conflict: ConflictSummary,
  ): Parameters<typeof translate>[1] | null {
    switch (summarizeAttachmentConflict(conflict)) {
      case "same_content":
        return "transfer.attachmentSameContent";
      case "rename_only":
        return "transfer.attachmentRenameOnly";
      case "scope_only":
        return "transfer.attachmentScopeOnly";
      case "metadata_changed":
        return "transfer.attachmentMetadataChanged";
      case "content_changed":
        return "transfer.attachmentContentChanged";
      default:
        return null;
    }
  }

  function importConflictAttachmentSummaryText(conflict: ConflictSummary) {
    const key = importConflictAttachmentSummaryKey(conflict);
    return key ? t(key) : "";
  }

  function hasImportConflictDetails(conflict: ConflictSummary) {
    return (
      conflict.field_diffs.length > 0 ||
      canFocusImportConflict(conflict) ||
      conflictHasLocalAttachment(conflict) ||
      conflictHasIncomingAttachment(conflict)
    );
  }

  function clearImportReport() {
    importReviewGeneration++;
    importReviewFocusRequestId++;
    lastImportResult = null;
    importRefreshFailed = false;
    importResolutionSelections = {};
    importConflictVisibilityMode = "unresolved";
    importReviewHandoffOutputPath = "";
    suggestedImportReviewHandoffOutputPath = "";
    delete savedOutputPaths.handoff;
    outputStamps.handoff = nextOutputStamp();
    clearOutputFeedback("handoff");
    importReviewHandoffSummaryCopied = false;
    importReviewHandoffCopyFeedbackKey = "";
    lastImportReviewHandoffExport = null;
    importReviewHandoffExportFeedbackKey = "";
    resetImportFocusFilters();
    resetImportConflictPreviewState();
  }

  function setBundleInputPath(path: string) {
    if (path !== bundleInputPath) {
      bundleInputPath = path;
      clearImportReport();
    }
  }

  async function handleBrowseBundleInputPath() {
    const generation = importReviewGeneration;
    const isCurrent = () => generation === importReviewGeneration;
    await browse(async () => {
      const path = await pickOpenPath({
        title: t("dialog.bundleImport"),
        defaultPath: bundleInputPath || status?.workspace_path || undefined,
        filters: dialogFilters("bundle", currentLocale),
      });

      if (path && isCurrent()) {
        setBundleInputPath(path);
      }
    }, isCurrent);
  }

  function startGanttDrag(
    taskId: string,
    mode: GanttDragMode,
    event: PointerEvent,
  ) {
    if (loading) {
      return;
    }

    selectedTaskId = taskId;
    if (blockTaskChanges || ganttModel.isCompressed) return;
    ganttDragState = {
      taskId,
      mode,
      originX: event.clientX,
      unitWidth: ganttModel.unitWidth,
      zoom: ganttZoom,
    };
    ganttDragUnits = 0;
  }

  function startBoardPointerDrag(taskId: string, event: PointerEvent) {
    if (!boardPointerDragEnabled || loading) {
      return;
    }

    event.preventDefault();
    selectedTaskId = taskId;
    boardDragState = { taskId, target: null };
    updateBoardPointerTarget(event);
  }

  function updateBoardPointerTarget(event: PointerEvent) {
    if (!boardDragState) {
      return;
    }

    const element = document.elementFromPoint(event.clientX, event.clientY);

    if (!(element instanceof HTMLElement)) {
      boardDragState = { ...boardDragState, target: null };
      return;
    }

    const taskElement = element.closest<HTMLElement>("[data-board-task-id]");
    if (taskElement?.dataset.boardTaskId) {
      const rect = taskElement.getBoundingClientRect();
      boardDragState = {
        ...boardDragState,
        target: {
          kind: "task",
          taskId: taskElement.dataset.boardTaskId,
          placement:
            event.clientY < rect.top + rect.height / 2 ? "before" : "after",
        },
      };
      return;
    }

    const laneElement = element.closest<HTMLElement>("[data-board-status]");
    if (laneElement?.dataset.boardStatus) {
      boardDragState = {
        ...boardDragState,
        target: {
          kind: "lane",
          status: laneElement.dataset.boardStatus,
        },
      };
      return;
    }

    boardDragState = { ...boardDragState, target: null };
  }

  async function finalizeGanttDrag() {
    if (!ganttDragState || !selectedProjectId) {
      ganttDragState = null;
      ganttDragUnits = 0;
      return;
    }

    const { taskId, mode, zoom } = ganttDragState;
    const deltaUnits = ganttDragUnits;
    ganttDragState = null;
    ganttDragUnits = 0;

    if (deltaUnits === 0) {
      return;
    }

    const task = taskLookup.get(taskId);
    if (!task) {
      return;
    }

    const updatedTask = applyTaskDateDelta(task, mode, deltaUnits, zoom);
    if (updatedTask === task || blockTaskChanges) return;
    await run(async () => {
      await updateTask({
        id: updatedTask.id,
        project_id: updatedTask.project_id,
        parent_id: updatedTask.parent_id,
        title: updatedTask.title,
        description: updatedTask.description,
        status: updatedTask.status,
        priority: updatedTask.priority,
        position: updatedTask.position,
        assignee_id: updatedTask.assignee_id,
        start_date: updatedTask.start_date,
        due_date: updatedTask.due_date,
        estimated_minutes: updatedTask.estimated_minutes,
      });
      await refreshProjectData(selectedProjectId);
    });
  }

  async function finalizeBoardPointerDrag() {
    if (!boardDragState || !selectedProjectId) {
      boardDragState = null;
      return;
    }

    const { taskId, target } = boardDragState;
    boardDragState = null;

    if (!target) {
      return;
    }

    await applyTaskMovePatches(planTaskPointerDrop(tasks, taskId, target));
  }

  function zoomToFitGantt() {
    ganttZoom = chooseZoomToFit(filteredTasks, visibleMilestones);
  }

  async function jumpToScheduledMonth(month: string) {
    calendarMonthAnchor = month;
    await tick();
    calendarMonthHeading?.focus();
  }

  function assigneeLabel(locale: SupportedLocale, assigneeId: string | null) {
    const text = bindCatalog(TASKS, locale);
    if (!assigneeId) return text("unassigned");
    return (
      teamMembers.find((member) => member.id === assigneeId)?.name ??
      text("unknownAssignee")
    );
  }

  function taskMoveDestination(
    locale: SupportedLocale,
    status: string,
    direction: "left" | "right",
  ) {
    const destination = adjacentStatus(status, direction);
    return destination && getTaskStatusLabel(destination, locale);
  }

  function canMoveTask(task: TaskSummary, direction: TaskMoveDirection) {
    return planTaskMove(tasks, task.id, direction).length > 0;
  }

  function handleSelectDependency(dependencyId: string) {
    if (selectedDependencyId === dependencyId) {
      selectedDependencyId = "";
      return;
    }

    const dependency = taskDependencies.find(
      (candidate) => candidate.id === dependencyId,
    );

    if (!dependency) {
      return;
    }

    selectedDependencyId = dependencyId;
    selectedTaskId = dependency.successor_id;
    dependencyPredecessorId = dependency.predecessor_id;
    dependencySuccessorId = dependency.successor_id;
    dependencyType = dependency.dependency_type;
    dependencyLagMinutes = String(dependency.lag_minutes);
  }

  function dependencyCueText(
    dependency: (typeof ganttModel.dependencies)[number],
  ) {
    return dependency.lagMinutes === 0
      ? dependency.dependencyTypeCode
      : `${dependency.dependencyTypeCode} ${dependency.lagLabel}`;
  }

  function dependencyCueWidth(
    dependency: (typeof ganttModel.dependencies)[number],
  ) {
    return dependencyCueText(dependency).length * 7 + 18;
  }

  function dependencyCuePosition(
    dependency: (typeof ganttModel.dependencies)[number],
  ) {
    return {
      x: dependency.startX + (dependency.endX - dependency.startX) / 2,
      y: dependency.startY + (dependency.endY - dependency.startY) / 2,
    };
  }

  function dependencyAccessibleLabel(
    locale: SupportedLocale,
    dependency: (typeof ganttModel.dependencies)[number],
  ) {
    return bindCatalog(TASKS, locale)("selectDependency", {
      predecessor: dependency.predecessorTitle,
      successor: dependency.successorTitle,
      type: dependency.dependencyTypeLabel,
      lag: dependency.lagLabel,
    });
  }

  function cancelPointerInteractions() {
    ganttDragState = null;
    ganttDragUnits = 0;
    boardDragState = null;
  }

  function templateName(locale: SupportedLocale, templateId: string | null) {
    if (!templateId) {
      return translate(locale, "template.custom");
    }

    const template = projectTemplates.find(
      (candidate) => candidate.id === templateId,
    );
    return localizeTemplateName(
      locale,
      templateId,
      template?.name ?? templateId,
    );
  }

  function templateDescription(
    locale: SupportedLocale,
    template: ProjectTemplateSummary,
  ) {
    return localizeTemplateDescription(
      locale,
      template.id,
      template.description,
    );
  }

  function templateSectorLabel(
    locale: SupportedLocale,
    template: ProjectTemplateSummary,
  ) {
    return localizeTemplateSector(locale, template.id, template.sector);
  }

  function buildPdfOutputPath(workspacePath: string, projectName: string) {
    const slug = slugifyProjectFileSegment(projectName);
    return `${workspacePath}.${slug || "project"}-pdf-pack.pdf`;
  }

  function buildReportCsvOutputPath(
    workspacePath: string,
    projectName: string,
  ) {
    const slug = slugifyProjectFileSegment(projectName);
    return `${workspacePath}.${slug || "project"}-report.csv`;
  }

  function buildBackupOutputPath(workspacePath: string) {
    return `${workspacePath}.backup.sqlite`;
  }

  function buildBundleOutputPath(workspacePath: string, projectName: string) {
    const slug = slugifyProjectFileSegment(projectName);
    return `${workspacePath}.${slug || "project"}.900proj`;
  }

  function buildImportReviewHandoffSummary(
    locale: SupportedLocale,
    artifact: ImportReviewHandoffArtifact,
  ) {
    const formatCount = withLocale(formatNumber, locale);
    const lines = [
      `${translate(locale, "transfer.project")}: ${artifact.project_name} (${artifact.project_id})`,
      `${translate(locale, "transfer.appliedEntities")}: ${formatCount(
        artifact.summary.applied_entity_count,
      )}`,
      `${translate(locale, "transfer.skippedEntities")}: ${formatCount(
        artifact.summary.skipped_entity_count,
      )}`,
      `${translate(locale, "transfer.importedHistory")}: ${formatCount(
        artifact.summary.imported_change_log_count,
      )}`,
      `${translate(locale, "transfer.resolvedEntities")}: ${formatCount(
        artifact.summary.resolved_entity_count,
      )}`,
      `${translate(locale, "transfer.conflictCount")}: ${formatCount(
        artifact.summary.total_conflict_count,
      )}`,
      `${translate(locale, "transfer.handoffSelectedResolutions")}: ${formatCount(
        artifact.summary.selected_resolution_count,
      )}`,
      `${translate(locale, "transfer.handoffRemainingConflicts")}: ${formatCount(
        artifact.summary.unresolved_conflict_count,
      )}`,
    ];

    lines.push("", `${translate(locale, "transfer.selectionAuditTitle")}:`);
    if (artifact.summary.strategy_summary.length === 0) {
      lines.push(`- ${translate(locale, "common.none")}`);
    } else {
      for (const summary of artifact.summary.strategy_summary) {
        lines.push(
          `- ${formatCount(summary.count)} ${formatImportResolutionStrategyLabel(
            locale,
            summary.strategy,
          )}`,
        );
      }
    }

    lines.push("", `${translate(locale, "transfer.handoffResolutionList")}:`);
    if (artifact.resolutions.length === 0) {
      lines.push(`- ${translate(locale, "common.none")}`);
    } else {
      for (const resolution of artifact.resolutions) {
        lines.push(
          `- ${formatImportReviewConflictLabel(locale, resolution)} (${translateImportConflictEntityType(
            locale,
            resolution.entity_type,
          )} · ${resolution.entity_id}) - ${translateImportConflictReason(
            locale,
            resolution.reason,
          )} - ${formatImportResolutionStrategyLabel(
            locale,
            resolution.strategy,
          )} - ${translate(locale, "transfer.localVersion")} ${resolution.local_version ?? translate(locale, "common.none")} / ${translate(locale, "transfer.incomingVersion")} ${resolution.incoming_version}`,
        );
      }
    }

    return lines
      .filter((line, index, all) => {
        if (line !== "") {
          return true;
        }
        return all[index - 1] !== "";
      })
      .join("\n");
  }

  function formatImportReviewConflictLabel(
    locale: SupportedLocale,
    conflict: Pick<
      ImportReviewHandoffArtifact["resolutions"][number],
      "display_name" | "entity_type" | "entity_id"
    >,
  ) {
    return (
      conflict.display_name ??
      `${translateImportConflictEntityType(
        locale,
        conflict.entity_type,
      )} ${conflict.entity_id}`
    );
  }

  function projectCapacityProfileFor(memberId: string) {
    return (
      currentProjectSchedule?.capacity_profiles.find(
        (profile) => profile.member_id === memberId,
      ) ?? null
    );
  }

  function setProjectCapacityMinutes(memberId: string, value: string) {
    projectCapacityMinutesByMember = {
      ...projectCapacityMinutesByMember,
      [memberId]: value,
    };
  }

  function setProjectCapacityNotes(memberId: string, value: string) {
    projectCapacityNotesByMember = {
      ...projectCapacityNotesByMember,
      [memberId]: value,
    };
  }

  function attachmentScopeLabel(
    locale: SupportedLocale,
    attachment: AttachmentSummary,
  ) {
    if (attachment.task_title) {
      return attachment.task_title;
    }

    return attachmentNeedsTaskReassignment(attachment)
      ? translate(locale, "attachments.deletedTask")
      : translate(locale, "attachments.projectLevel");
  }

  function attachmentScopeSelectionValue(attachmentId: string) {
    return attachmentScopeSelections[attachmentId] ?? "";
  }

  function handleAttachmentScopeSelectionChange(
    attachmentId: string,
    taskId: string,
  ) {
    attachmentScopeSelections = {
      ...attachmentScopeSelections,
      [attachmentId]: taskId,
    };
  }

  function formatImportConflictVersions(
    locale: SupportedLocale,
    conflict: ImportProjectBundleResult["conflicts"][number],
  ) {
    const localOperation = translateImportConflictOperation(
      locale,
      conflict.local_operation,
    );
    const incomingOperation = translateImportConflictOperation(
      locale,
      conflict.incoming_operation,
    );
    return `${translate(locale, "transfer.localVersion")} ${localOperation} ${conflict.local_version == null ? translate(locale, "common.none") : formatNumber(conflict.local_version, locale)} / ${translate(locale, "transfer.incomingVersion")} ${incomingOperation} ${formatNumber(conflict.incoming_version, locale)}`;
  }

  function formatImportConflictFieldLabel(
    locale: SupportedLocale,
    diff: ConflictSummary["field_diffs"][number],
  ) {
    return translateImportConflictFieldLabel(locale, diff.field, diff.label);
  }

  function formatImportResolutionStrategyLabel(
    locale: SupportedLocale,
    strategy: ImportConflictResolutionStrategy,
  ) {
    switch (strategy) {
      case "keep_local":
        return translate(locale, "transfer.keepLocal");
      case "keep_local_file":
        return translate(locale, "transfer.keepLocalFile");
      case "use_incoming_file":
        return translate(locale, "transfer.useIncomingFile");
      case "use_incoming":
      default:
        return translate(locale, "transfer.useIncoming");
    }
  }

  function importConflictEntityTypeFilterLabel(
    locale: SupportedLocale,
    value: string,
  ) {
    if (value === "all") {
      return translate(locale, "transfer.entityFilterAll");
    }

    return translateImportConflictEntityType(locale, value);
  }

  function importConflictAttachmentCapabilityFilterLabel(
    locale: SupportedLocale,
    value: ImportConflictAttachmentCapabilityFilter,
  ) {
    switch (value) {
      case "attachments_only":
        return translate(locale, "transfer.attachmentFilterAny");
      case "local_attachment_actions":
        return translate(locale, "transfer.attachmentFilterLocal");
      case "incoming_attachment_actions":
        return translate(locale, "transfer.attachmentFilterIncoming");
      case "compare_available":
        return translate(locale, "transfer.attachmentFilterCompare");
      case "hybrid_file_actions":
        return translate(locale, "transfer.attachmentFilterHybrid");
      case "all":
      default:
        return translate(locale, "transfer.attachmentFilterAll");
    }
  }

  function currentImportConflictFocusFilters() {
    return {
      entityType: importConflictEntityTypeFilter,
      attachmentCapability: importConflictAttachmentCapabilityFilter,
    };
  }

  function focusScopedReasonConflicts(reason: string) {
    return filterImportConflictsByFocus(
      (lastImportResult?.conflicts ?? []).filter(
        (conflict) => conflict.reason === reason,
      ),
      currentImportConflictFocusFilters(),
    );
  }

  function focusScopedResolvedGroupCount(group: ImportConflictGroup) {
    return countResolvedConflicts(
      focusScopedReasonConflicts(group.reason),
      importResolutionSelections,
    );
  }

  function focusScopedUnresolvedGroupCount(group: ImportConflictGroup) {
    return (
      focusScopedReasonConflicts(group.reason).length -
      focusScopedResolvedGroupCount(group)
    );
  }

  function formatBytes(locale: SupportedLocale, value: number) {
    const scale = value < 1024 ? 1 : value < 1024 ** 2 ? 1024 : 1024 ** 2;
    const digits = scale === 1 ? 0 : 1;
    return new Intl.NumberFormat(regionalLocale(locale), {
      style: "unit",
      unit: scale === 1 ? "byte" : scale === 1024 ? "kilobyte" : "megabyte",
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value / scale);
  }

  function attachmentPreviewReasonLabel(
    locale: SupportedLocale,
    preview: AttachmentPreview,
  ) {
    const messageKey = attachmentPreviewMessageKey(preview);
    return messageKey ? translate(locale, messageKey) : "";
  }

  onMount(() => {
    const refreshReminder = () => (reminderNow = Date.now());
    const reminderClock = window.setInterval(refreshReminder, 60_000);
    window.addEventListener("focus", refreshReminder);
    const handlePointerMove = (event: PointerEvent) => {
      if (!ganttDragState) {
        updateBoardPointerTarget(event);
      } else {
        ganttDragUnits = Math.round(
          (event.clientX - ganttDragState.originX) / ganttDragState.unitWidth,
        );
      }
    };

    const handlePointerUp = () => {
      void finalizeGanttDrag();
      void finalizeBoardPointerDrag();
    };

    const handlePointerCancel = () => {
      cancelPointerInteractions();
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    void run(async () => {
      try {
        await refreshWorkspaceData();
      } catch (cause) {
        if (!status?.is_open) throw cause;
        setupRefresh = { message: "workspaceLoadFailed", projectId: "" };
      }
    });

    return () => {
      finishDraftConfirmation(false);
      window.clearInterval(reminderClock);
      window.removeEventListener("focus", refreshReminder);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  });
</script>

<svelte:head>
  <title>900Project</title>
  <meta name="description" content={t("sidebar.lede")} />
</svelte:head>

{#if editingTask}
  <TaskEditor
    task={editingTask.task}
    trigger={editingTask.trigger}
    {tasks}
    {teamMembers}
    {currentLocale}
    onSave={saveTaskEdit}
    onCancel={() => (editingTask = null)}
  />
{/if}

{#snippet editButton(task: TaskSummary)}
  {#if !projectCompleted}
    <button
      disabled={loading || !!setupRefresh}
      data-edit-task={task.id}
      on:click={(event) => {
        editingTask = { task, trigger: event.currentTarget };
      }}
    >{completion("editTask")}</button>
  {/if}
{/snippet}

{#if draftConfirmation}
  {@const copy = DRAFT_SAFETY_COPY[currentLocale]}
  <ConfirmAction
    title={copy.title}
    description={draftConfirmation.scope === "project" ? copy.projectDescription : copy.workspaceDescription}
    cancelLabel={copy.cancel}
    confirmLabel={copy.discard}
    onCancel={() => finishDraftConfirmation(false)}
    onConfirm={() => finishDraftConfirmation(true)}
    destructive
  />
{/if}

{#if pendingDeletion}
  <ConfirmAction
    title={deletionText(pendingDeletion.title)}
    description={pendingDeletion.impact
      ? deletionText(pendingDeletion.impact)
      : deletionText("irreversible")}
    warning={[
      pendingDeletion.impact ? deletionText("irreversible") : "",
      pendingDeletion.discardsProjectDrafts ? DRAFT_SAFETY_COPY[currentLocale].projectDescription : "",
    ].filter(Boolean).join(" ")}
    target={pendingDeletion.target}
    detail={pendingDeletion.detail}
    trigger={pendingDeletion.trigger}
    cancelLabel={deletionText("cancel")}
    confirmLabel={deletionConfirmLabels[pendingDeletion.title]}
    destructive
    onCancel={cancelDeletion}
    onConfirm={confirmDeletion}
  />
{/if}

{#snippet updates()}
  <UpdaterPanel
    {availableUpdate}
    {currentLocale}
    {loading}
    {updaterChecked}
    {updaterPhase}
    {updaterStatusSummary}
    on:check={handleCheckForUpdates}
    on:install={handleInstallUpdate}
    on:restart={handleRestartForUpdate}
  />
{/snippet}

{#snippet fieldError(field: SetupField)}
  {#if setupIssue?.field === field}
    <div class="danger field-error">
      <p role="alert" id={field + "-error"}>
        {setupIssue.message(currentLocale)}
      </p>
    </div>
  {/if}
{/snippet}

<div
  class="shell"
  class:starting={!status?.is_open}
  dir={localeDirection(currentLocale)}
  on:input={clearEditedIssue}
>
  <aside class="sidebar">
    <div>
      <div class="section-header brand-header">
        <p class="eyebrow" dir="ltr">900 Labs</p>
        <small
          class="status-pill release-badge"
          aria-label={sharedText("version", { version })}
        >
          v{version}
        </small>
      </div>
      <h1>900Project</h1>
      <p class="lede">{status?.is_open ? t("sidebar.lede") : setup("intro")}</p>
    </div>

    {#if !workspaceReady || appLockStatus.locked}
      <label>
        {t("settings.language")}
        <select id="interface-language" bind:value={currentLocale}>
          {#each LOCALE_OPTIONS as option}
            <option value={option.value}>{option.label}</option>
          {/each}
        </select>
      </label>
    {/if}

    {#if !appLockStatus.locked}
      {#key workspaceGeneration}
        <BackupRecovery
          bind:this={recoveryPanel}
          {currentLocale}
          {loading}
          onBusy={setRecoveryBusy}
          confirmOpen={() => confirmDiscardDrafts("workspace")}
          onOpen={openRestoredWorkspace}
        />
      {/key}
    {/if}

    <details class="file-panels" bind:open={filesExpanded}>
      <summary id="workspace-files" hidden={!status?.is_open}
        >{setup("workspaceFiles")}</summary
      >
      <div class="workspace-files">
        <section class="panel setup-form">
          <h2>{t("workspace.create")}</h2>
          <label>
            {t("workspace.sqlitePath")}
            <div class="path-picker">
              <input
                dir="ltr"
                {...fieldState("create-path", setupIssue)}
                bind:value={createPath}
                aria-required="true"
                on:keydown={(event) => {
                  if (event.key === "Enter" && !event.isComposing)
                    void handleCreateWorkspace();
                }}
                on:input={() => {
                  createPassphrase = "";
                  if (setupIssue?.field === "create-passphrase")
                    setupIssue = null;
                }}
                disabled={loading}
                placeholder="900Project.sqlite"
              />
              <button
                class="secondary-button"
                aria-busy={choosingCreatePath}
                disabled={loading || choosingCreatePath}
                on:click={handleBrowseCreateWorkspace}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          {@render fieldError("create-path")}
          <p class="panel-note">{t("workspace.fileDialogHint")}</p>
          <label class="checkbox">
            <input
              bind:checked={createEncrypted}
              type="checkbox"
              disabled={loading}
              on:change={(event) => {
                if (!event.currentTarget.checked) createPassphrase = "";
                if (setupIssue?.field === "create-passphrase")
                  setupIssue = null;
              }}
            />
            {t("workspace.encrypt")}
          </label>
          {#if createEncrypted}
            <p class="panel-note">
              {translate(currentLocale, "workspace.encryptionScope")}
            </p>
            <label>
              {t("workspace.passphrase")}
              <input
                {...fieldState("create-passphrase", setupIssue)}
                bind:value={createPassphrase}
                type="password"
                aria-required="true"
                on:keydown={(event) => {
                  if (event.key === "Enter" && !event.isComposing)
                    void handleCreateWorkspace();
                }}
                disabled={loading}
              />
            </label>
            {@render fieldError("create-passphrase")}
            <small>{setup("passphraseHint")}</small>
          {/if}
          <button disabled={loading} on:click={handleCreateWorkspace}
            >{t("common.create")}</button
          >
        </section>

        <section class="panel setup-form">
          <h2>{t("workspace.open")}</h2>
          <label>
            {t("workspace.sqlitePath")}
            <div class="path-picker">
              <input
                dir="ltr"
                {...fieldState("open-path", setupIssue)}
                bind:value={openPath}
                aria-required="true"
                on:keydown={(event) => {
                  if (event.key === "Enter" && !event.isComposing)
                    void handleOpenWorkspace();
                }}
                on:input={() => {
                  openPassphrase = "";
                  if (setupIssue?.field === "open-passphrase")
                    setupIssue = null;
                }}
                disabled={loading}
                placeholder="900Project.sqlite"
              />
              <button
                class="secondary-button"
                aria-busy={choosingOpenPath}
                disabled={loading || choosingOpenPath}
                on:click={handleBrowseOpenWorkspace}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          {@render fieldError("open-path")}
          <p class="panel-note">{t("workspace.fileDialogHint")}</p>
          <label class="checkbox">
            <input
              bind:checked={openEncrypted}
              type="checkbox"
              disabled={loading}
              on:change={(event) => {
                if (!event.currentTarget.checked) openPassphrase = "";
                if (setupIssue?.field === "open-passphrase") setupIssue = null;
              }}
            />
            {t("workspace.isEncrypted")}
          </label>
          {#if openEncrypted}
            <p class="panel-note">
              {translate(currentLocale, "workspace.encryptionScope")}
            </p>
            <p class="panel-note" role="note">
              {t("workspace.upgradeWarning")}
            </p>
            <label>
              {t("workspace.passphrase")}
              <input
                {...fieldState("open-passphrase", setupIssue)}
                bind:value={openPassphrase}
                type="password"
                aria-required="true"
                on:keydown={(event) => {
                  if (event.key === "Enter" && !event.isComposing)
                    void handleOpenWorkspace();
                }}
                disabled={loading}
              />
            </label>
            {@render fieldError("open-passphrase")}
            <small>{setup("passphraseHint")}</small>
          {/if}
          <button disabled={loading} on:click={handleOpenWorkspace}
            >{t("common.open")}</button
          >
        </section>
      </div>
    </details>

    {#if error}
      <section class="panel danger">
        <h2>{t("error.title")}</h2>
        <p role="alert">
          {typeof error === "function" ? error(currentLocale) : error}
        </p>
      </section>
    {/if}
  </aside>

  <main class="content" inert={workspaceTransitionPending}>
    {#if !status?.is_open}
      <section class="start-guide">
        <h2>{setup("welcome")}</h2>
        <ol>
          <li>
            <strong>{setup("workspaceStep")}</strong>
            <p>{setup("keepTogether")}</p>
          </li>
          <li>
            <strong>{setup("projectStep")}</strong>
            <p>{setup("projectHint")}</p>
          </li>
          <li>
            <strong>{setup("taskStep")}</strong>
            <p>{setup("taskHint")}</p>
          </li>
        </ol>
        <details class="form-options">
          <summary>{t("updater.title")}</summary>
          {@render updates()}
        </details>
      </section>
    {:else if workspaceReady && !appLockStatus.locked}
      <nav
        class="workspace-actions"
        id="workspace-actions"
        tabindex="-1"
        aria-label={setup("jump")}
      >
        {#if selectedProject}
          {#if !projectCompleted}
            <button on:click={() => focusStep("task-title")}
              >{setup("newTask")}</button
            >
          {/if}
          <button
            class="secondary-button"
            on:click={() => focusStep("task-board")}
            >{setup("taskBoard")}</button
          >
        {/if}
        {#if workspaceTimer}
          <button class="secondary-button" on:click={() => focusStep("task-timer")}>
            {taskText("timer")}
          </button>
        {/if}
        <button
          class="secondary-button"
          on:click={() => focusStep("project-name")}
          >{setup("newProject")}</button
        >
        <button
          class="secondary-button"
          on:click={() => focusStep("import-project")}
          >{setup("importProject")}</button
        >
        <select
          aria-label={setup("tools")}
          on:change={(event) => {
            const destination = event.currentTarget.value;
            event.currentTarget.selectedIndex = 0;
            if (destination) void focusStep(destination);
          }}
        >
          <option value="">{setup("tools")}</option>
          {#if selectedProject}
            <option value="project-roster"
              >{projectText("projectRoster")}</option
            >
            {#if !workspaceTimer}
              <option value="task-timer">{taskText("timer")}</option>
            {/if}
            <option value="project-recurrence">{planText("recurringTasks")}</option>
            <option value="project-budget-tools">{planText("budgets")}</option>
            <option value="project-calendar">{planText("workCalendar")}</option>
            <option value="project-reports">{reportText("title")}</option>
            <option value="project-pdf">{t("exports.pdfTitle")}</option>
            <option value="project-attachments">{t("attachments.title")}</option
            >
            <option value="project-milestones"
              >{projectText("milestones")}</option
            >
          {/if}
          <option value="workspace-team">{projectText("teamMembers")}</option>
          <option value="workspace-transfer">{t("transfer.title")}</option>
          <option value="workspace-settings">{t("settings.title")}</option>
          <option value="workspace-files">{setup("workspaceFiles")}</option>
        </select>
      </nav>
      <section class="file-location">
        <div>
          <p class="eyebrow">{setup("savedAt")}</p>
          <bdi dir="ltr">{status.workspace_path}</bdi>
        </div>
        <button
          class="secondary-button"
          on:click={showWorkspaceFile}
          disabled={loading}>{setup("showFile")}</button
        >
        {#if locationError}<p class="field-error" role="alert">
            {locationError(currentLocale)}
          </p>{/if}
      </section>
    {:else}
      <WorkspaceHero {status} {appLockStatus} {currentLocale} />
    {/if}

    {#if setupRefresh}
      <section class="panel setup-retry">
        <p role="alert" id="setup-refresh-error">
          {setup(setupRefresh.message)}
        </p>
        <button
          id="setup-retry"
          aria-describedby="setup-refresh-error"
          disabled={loading}
          on:click={retrySetupRead}>{projectText("refresh")}</button
        >
      </section>
    {/if}

    {#if status?.is_open && !appLockStatus.locked && overview && overview.total_projects > 0 && reminder.due}
      <section class="backup-reminder">
        <div>
          <strong>{reminderText.due}</strong>
          <p>{lastBackupText}</p>
        </div>
        <button
          class="secondary-button"
          disabled={loading}
          on:click={() => backupInput.focus()}>{reminderText.choose}</button
        >
      </section>
    {/if}

    {#if appLockStatus.locked}
      <section class="workspace-panel">
        <article class="panel lock-panel setup-form">
          <p class="eyebrow">{t("common.locked")}</p>
          <h2>{t("lock.title")}</h2>
          <p class="panel-note">{t("lock.body")}</p>
          <label>
            {t("lock.pin")}
            <input
              {...fieldState("unlock-pin", setupIssue)}
              bind:value={unlockPin}
              type="password"
              on:keydown={(event) => {
                if (event.key === "Enter" && !event.isComposing)
                  void handleUnlockWorkspace();
              }}
            />
          </label>
          {@render fieldError("unlock-pin")}
          <small>{setup("passphraseHint")}</small>
          <div class="row-actions">
            <button
              disabled={loading || !status?.is_open}
              on:click={handleUnlockWorkspace}
            >
              {t("lock.unlock")}
            </button>
          </div>
        </article>

        {@render updates()}
      </section>
    {:else if status?.is_open && workspaceReady}
      {#if workspaceTimer}
        <ActiveTimer
          timer={workspaceTimer}
          projectName={workspaceTimer.project_id !== selectedProjectId
            ? projects.find(({ id }) => id === workspaceTimer?.project_id)?.name
            : undefined}
          bind:note={timerDescription}
          {currentLocale}
          busy={loading}
          onPause={() => handleTimerState("pause")}
          onResume={() => handleTimerState("resume")}
          onStop={handleStopTimer}
        />
      {:else if timerReceipt}
        <section class="panel" role="status" id="timer-stop-receipt" tabindex="-1" data-timer-receipt>
          <strong>{timerText("saved")}</strong>
          <p>
            <bdi>{timerReceipt.taskTitle}</bdi> ·
            {#if timerReceipt.projectName}
              <bdi>{timerReceipt.projectName}</bdi> ·
            {/if}
            <bdi dir="ltr">{formatTimerClock(timerReceipt.elapsedSeconds, currentLocale)}</bdi>
          </p>
          {#if timerReceipt.reportRefreshFailed}
            <p class="panel-note">{timerText("reportRefreshFailed")}</p>
          {/if}
        </section>
      {/if}
      <section
        class="workspace-panel start-work"
        class:first-project={!selectedProject}
      >
        {#if selectedProject}
          <article class="panel data-panel">
            <div class="section-header">
              <div>
                <p class="eyebrow">{t("overview.projects")}</p>
                <h2 class="jump-target" id="project-roster" tabindex="-1">
                  {projectText("projectRoster")}
                </h2>
              </div>
              {#if selectedProject.description}
                <div class="project-meta">
                  <small><bdi>{selectedProject.description}</bdi></small>
                </div>
              {/if}
            </div>

            <div class="project-tabs">
              {#each projects as project}
                <button
                  class:selected={project.id === selectedProjectId}
                  aria-pressed={project.id === selectedProjectId}
                  disabled={loading}
                  on:click={() => handleSelectProject(project.id)}
                >
                  {project.name}
                </button>
              {/each}
            </div>

            {#key selectedProject.id}
              <ProjectCompletion
                project={selectedProject}
                {currentLocale}
                taskTotal={tasks.length}
                milestoneTotal={visibleMilestones.length}
                unfinished={tasks.filter((task) => task.status !== "done").length}
                pending={visibleMilestones.filter((item) => item.status !== "done").length}
                timerTitle={workspaceTimer?.project_id === selectedProjectId
                  ? workspaceTimer.task_title
                  : undefined}
                recurring={recurringTaskRules.some((rule) => rule.active)}
                busy={loading || !!setupRefresh}
                onChange={changeProjectCompletion}
                onJump={showProjectWork}
              />
            {/key}
            <div class="task-list">
              {#each projects as project}
                <div class="task-row">
                  <div>
                    <strong><bdi>{project.name}</bdi></strong>
                    <p>
                      <bdi
                        >{enumLabel(
                          currentLocale,
                          "projectStatus",
                          project.status,
                        )}</bdi
                      >
                      ·
                      <bdi
                        >{templateName(currentLocale, project.template_id)}</bdi
                      >
                      ·
                      {project.id === selectedProjectId
                        ? projectText("tasksLoaded", {
                            count: formatLocalizedNumber(tasks.length),
                          })
                        : projectText("selectToLoad")}
                    </p>
                    <p>
                      {projectText("updatedAt", {
                        date: formatLocalizedDateTime(project.updated_at),
                      })}
                    </p>
                  </div>
                  <div class="row-actions">
                    {#if project.status !== "completed"}
                      <button class="secondary-button" disabled={loading} on:click={() => handleArchiveProject(project.id)}
                        >{projectText("archive")}</button
                      >
                    {/if}
                    <button class="secondary-button" disabled={loading} on:click={() => runContextTransition(() => refreshWorkspaceData())}
                      >{projectText("refresh")}</button
                    >
                    <button
                      class="secondary-button"
                      disabled={loading}
                      on:click={(event) => handleDeleteProject(event, project)}
                      >{projectText("delete")}</button
                    >
                  </div>
                </div>
              {/each}
            </div>
          </article>
        {/if}

        <div class="stack creation-stack">
          {#if selectedProject && !projectCompleted}
            <article
              class="panel setup-form task-creator"
              inert={savingDraft === "task"}
            >
              <h2>{taskText("createTask")}</h2>
              {#if setupReceipt}
                <p class="setup-receipt" role="status" id="setup-result">
                  {setup(setupReceipt.kind)} · <bdi>{setupReceipt.name}</bdi>
                </p>
              {/if}
              {#if !tasks.length}<p class="panel-note">
                  {setup("taskHint")}
                </p>{/if}
              <label>
                {taskText("title")}
                <input
                  dir="auto"
                  {...fieldState("task-title", setupIssue, !!setupReceipt)}
                  aria-required="true"
                  on:keydown={(event) => {
                    if (event.key === "Enter" && !event.isComposing)
                      void handleCreateTask();
                  }}
                  bind:value={taskTitle}
                  placeholder={taskText("taskTitleExample")}
                />
              </label>
              {@render fieldError("task-title")}
              <details class="form-options">
                <summary>{setup("moreOptions")}</summary>
                <label>
                  {taskText("description")}
                  <textarea dir="auto" bind:value={taskDescription}></textarea>
                </label>
                <div class="two-up">
                  <label>
                    {taskText("status")}
                    <select bind:value={taskStatus}>
                      {#each taskStatusOptions as option}
                        <option value={option.value}>{option.label}</option>
                      {/each}
                    </select>
                  </label>
                  <label>
                    {taskText("priority")}
                    <select bind:value={taskPriority}>
                      <option value="low"
                        >{enumLabel(currentLocale, "priority", "low")}</option
                      >
                      <option value="medium"
                        >{enumLabel(
                          currentLocale,
                          "priority",
                          "medium",
                        )}</option
                      >
                      <option value="high"
                        >{enumLabel(currentLocale, "priority", "high")}</option
                      >
                    </select>
                  </label>
                </div>
                <div class="two-up">
                  <label>
                    {taskText("parentTask")}
                    <select bind:value={taskParentId}>
                      <option value="">{taskText("none")}</option>
                      {#each tasks as task}
                        <option value={task.id}>{task.title}</option>
                      {/each}
                    </select>
                  </label>
                  <label>
                    {taskText("assignee")}
                    <select bind:value={taskAssigneeId}>
                      <option value="">{taskText("unassigned")}</option>
                      {#each teamMembers as member}
                        <option value={member.id}>{member.name}</option>
                      {/each}
                    </select>
                  </label>
                </div>
                <div class="two-up">
                  <label>
                    {taskText("startDate")}
                    <input {...fieldState("task-start", setupIssue)} bind:value={taskStartDate} type="date" />
                  </label>
                  <label>
                    {taskText("dueDate")}
                    <input {...fieldState("task-due", setupIssue)} bind:value={taskDueDate} type="date" />
                  </label>
                  <label>
                    {taskText("estimatedMinutes")}
                    <input
                      {...fieldState("task-estimate", setupIssue)}
                      bind:value={taskEstimatedMinutes}
                      inputmode="numeric"
                    />
                  </label>
                </div>
                {@render fieldError("task-start")}
                {@render fieldError("task-due")}
                {@render fieldError("task-estimate")}
              </details>
              <button
                disabled={loading || !selectedProjectId}
                on:click={handleCreateTask}>{taskText("addTask")}</button
              >
            </article>
          {/if}
          <article class="panel setup-form project-creator">
            {#if !selectedProject}<p class="eyebrow">
                {setup("workspaceReady")}
              </p>{/if}
            <h2>{projectText("createProject")}</h2>
            {#if !selectedProject}<p class="panel-note">
                {setup("projectHint")}
              </p>{/if}
            <label>
              {projectText("projectName")}
              <input
                dir="auto"
                {...fieldState("project-name", setupIssue)}
                aria-required="true"
                on:keydown={(event) => {
                  if (event.key === "Enter" && !event.isComposing)
                    void handleCreateProject();
                }}
                bind:value={projectName}
                placeholder={projectText("projectExample")}
              />
            </label>
            {@render fieldError("project-name")}
            <label>
              {projectText("template")}
              <select bind:value={selectedTemplateId}>
                {#if !defaultTemplate(projectTemplates)}
                  <option value="">{t("template.custom")}</option>
                {/if}
                {#each projectTemplates as template}
                  <option value={template.id}>
                    {localizeTemplateName(
                      currentLocale,
                      template.id,
                      template.name,
                    )}
                  </option>
                {/each}
              </select>
            </label>
            <div class="template-preview" aria-live="polite">
              {#if !previewTemplate || (previewTemplate.id === "blank" && !previewTemplate.starter_task_count && !previewTemplate.starter_milestone_count)}
                <p>{setup("blankPreview")}</p>
              {:else}
                <strong>{setup("templatePreview")}</strong>
                <p>
                  {templateDescription(currentLocale, previewTemplate) ?? ""}
                </p>
              {/if}
              {#if previewTemplate?.starter_task_count != null && previewTemplate.starter_milestone_count != null && previewTemplate.starter_label_count != null}
                <ul>
                  <li>
                    {setup("taskCount")}
                    <strong
                      >{formatLocalizedNumber(
                        previewTemplate.starter_task_count,
                      )}</strong
                    >
                  </li>
                  <li>
                    {setup("milestoneCount")}
                    <strong
                      >{formatLocalizedNumber(
                        previewTemplate.starter_milestone_count,
                      )}</strong
                    >
                  </li>
                  <li>
                    {setup("labelCount")}
                    <strong
                      >{formatLocalizedNumber(
                        previewTemplate.starter_label_count,
                      )}</strong
                    >
                  </li>
                </ul>
              {/if}
            </div>
            <details class="form-options">
              <summary>{setup("moreOptions")}</summary>
              <label>
                {projectText("description")}
                <textarea dir="auto" bind:value={projectDescription}></textarea>
              </label>
              <div class="two-up">
                <label>
                  {projectText("budgetAmount")}
                  <input
                    dir="ltr"
                    inputmode="decimal"
                    {...fieldState("project-budget", setupIssue)}
                    value={moneyFieldValue(
                      projectBudgetAmount,
                      projectBudgetCurrency,
                      currentLocale,
                    )}
                    on:input={(event) =>
                      (projectBudgetAmount = {
                        text: event.currentTarget.value,
                        locale: currentLocale,
                      })}
                  />
                  <small
                    >{moneyInputHint(
                      projectBudgetCurrency,
                      currentLocale,
                    )}</small
                  >
                </label>
                <label>
                  {projectText("currency")}
                  <input dir="ltr" bind:value={projectBudgetCurrency} />
                </label>
              </div>
              {@render fieldError("project-budget")}
            </details>
            <button
              disabled={loading || !workspaceReady}
              on:click={handleCreateProject}>{projectText("addProject")}</button
            >
          </article>

          {#if selectedProject}
            <article class="panel">
              <div class="section-header">
                <p class="eyebrow">{projectText("projectDashboard")}</p>
                <span class="status-pill">{enumLabel(currentLocale, "projectStatus", selectedProject.status)}</span>
              </div>
              <div class="metric-grid">
                <div class="metric-tile">
                  <span>{projectText("template")}</span>
                  <strong
                    >{selectedProject
                      ? templateName(currentLocale, selectedProject.template_id)
                      : t("template.noneSelected")}</strong
                  >
                </div>
                <div class="metric-tile">
                  <span>{projectText("totalTasks")}</span>
                  <strong
                    >{formatLocalizedNumber(
                      projectDashboardSummary?.total_tasks ?? 0,
                    )}</strong
                  >
                </div>
                <div class="metric-tile">
                  <span>{projectText("doneTasks")}</span>
                  <strong
                    >{formatLocalizedNumber(
                      projectDashboardSummary?.completed_tasks ?? 0,
                    )}</strong
                  >
                </div>
                <div class="metric-tile">
                  <span>{projectText("inProgressTasks")}</span>
                  <strong
                    >{formatLocalizedNumber(
                      projectDashboardSummary?.in_progress_tasks ?? 0,
                    )}</strong
                  >
                </div>
                <div class="metric-tile">
                  <span>{projectText("overdueTasks")}</span>
                  <strong
                    >{formatLocalizedNumber(
                      projectDashboardSummary?.overdue_tasks ?? 0,
                    )}</strong
                  >
                </div>
                <div class="metric-tile">
                  <span>{projectText("trackedTime")}</span>
                  <strong
                    >{formatDuration(
                      projectDashboardSummary?.tracked_duration_ms ?? 0,
                      currentLocale,
                    )}</strong
                  >
                </div>
              </div>
              <div class="detail-grid">
                <div>
                  <span>{projectText("milestones")}</span>
                  <strong
                    >{formatLocalizedNumber(
                      projectDashboardSummary?.milestone_count ??
                        visibleMilestones.length,
                    )}</strong
                  >
                </div>
                <div>
                  <span>{projectText("budget")}</span>
                  <strong>
                    {selectedProject?.budget_amount != null
                      ? formatBudgetMinor(
                          selectedProject.budget_amount,
                          selectedProject.budget_currency,
                        )
                      : projectText("budgetNotSet")}
                  </strong>
                </div>
              </div>
            </article>
          {/if}
        </div>
      </section>

      <OverviewCards {status} {overview} {currentLocale} />
      {#if selectedProject}
      <section class="workspace-panel">
        <article
          id="task-board"
          tabindex="-1"
          class="panel data-panel"
          class:planning-view={taskViewMode === "gantt" ||
            taskViewMode === "calendar"}
        >
          <div class="section-header">
            <div>
              <p class="eyebrow">{taskText("tasks")}</p>
              <h2>
                {selectedProject
                  ? taskText("workflow", { project: selectedProject.name })
                  : taskText("taskWorkspace")}
              </h2>
            </div>
            <div class="segmented">
              <button
                class:selected={taskViewMode === "kanban"}
                on:click={() => (taskViewMode = "kanban")}
              >
                {taskText("kanban")}
              </button>
              <button
                class:selected={taskViewMode === "list"}
                on:click={() => (taskViewMode = "list")}
              >
                {taskText("list")}
              </button>
              <button
                class:selected={taskViewMode === "gantt"}
                on:click={() => (taskViewMode = "gantt")}
              >
                {taskText("gantt")}
              </button>
              <button
                class:selected={taskViewMode === "calendar"}
                on:click={() => (taskViewMode = "calendar")}
              >
                {taskText("calendar")}
              </button>
            </div>
          </div>

          <TaskFilterBar
            {currentLocale}
            statusOptions={taskStatusOptions}
            {teamMembers}
            bind:query={searchQuery}
            bind:status={statusFilter}
            bind:assignee={assigneeFilter}
            activeQuery={activeSearchQuery}
            searchCount={searchIds.size}
            matchingCount={matchingTaskCount}
            total={tasks.length}
            busy={loading || !selectedProjectId}
            failed={searchFailed}
            onSearch={handleSearch}
            onClearSearch={clearSearch}
            onReset={resetTaskFilters}
          />

          {#if taskViewMode === "gantt"}
            <div class="zoom-toolbar">
              <p class="eyebrow">{taskText("zoom")}</p>
              <div class="row-actions">
                <div class="segmented">
                  {#each GANTT_ZOOM_LEVELS as level}
                    <button
                      aria-pressed={ganttZoom === level}
                      class:selected={ganttZoom === level}
                      on:click={() => (ganttZoom = level)}
                    >
                      {taskText(
                        level === "day"
                          ? "zoomDay"
                          : level === "week"
                            ? "zoomWeek"
                            : "zoomMonth",
                      )}
                    </button>
                  {/each}
                </div>
                <button
                  class="secondary-button"
                  disabled={ganttModel.rows.length === 0 && ganttModel.milestones.length === 0}
                  on:click={zoomToFitGantt}
                  >{taskText("fit")}</button
                >
              </div>
            </div>
          {/if}

          {#if !selectedProjectId}
            <p class="empty">{taskText("projectForTasks")}</p>
          {:else if taskViewMode === "gantt"}
            <div class="gantt-frame">
              <div class="gantt-summary">
                <strong>{taskText("scheduledTasks", {
                  count: formatLocalizedNumber(ganttModel.rows.length),
                })}</strong>
                {#if ganttModel.unscheduledCount > 0}
                  <small>{taskText("unscheduledTasks", {
                    count: formatLocalizedNumber(ganttModel.unscheduledCount),
                  })}</small>
                {:else if matchingTaskCount > 0}
                  <small>{taskText("allScheduled")}</small>
                {/if}
              </div>
              {#if ganttModel.rows.length === 0 && ganttModel.milestones.length === 0}
                <p class="empty">
                  {tasks.length && !matchingTaskCount ? taskText("noMatchingTasks") : taskText("ganttEmpty")}
                </p>
              {:else}
                {#if ganttModel.isCompressed && ganttModel.rows.length > 0 && !projectCompleted}
                  <p class="panel-note">{scheduling("compressedTimeline")}</p>
                {:else if ganttModel.rows.length > 0 && !projectCompleted}
                  <p class="panel-note">{taskText("ganttHint")}</p>
                {/if}

                <div class="gantt-shell">
                  <div
                    class="gantt-rows"
                    style:--header-height={`${ganttModel.headerHeight}px`}
                    style:--milestone-height={`${ganttModel.milestoneHeight}px`}
                    style:--row-height={`${ganttModel.rowHeight}px`}
                  >
                    <div class="gantt-row-label header">{taskText("task")}</div>
                    {#if ganttModel.milestones.length > 0}
                      <div class="gantt-row-label milestones">
                        {taskText("milestones")}
                      </div>
                    {/if}
                    {#each ganttModel.rows as row}
                      <button
                        class="gantt-row-label"
                        class:critical={row.isCritical}
                        class:selected={selectedTaskId === row.id}
                        title={`${row.title} · ${row.startLabel} – ${row.endLabel}`}
                        aria-label={`${row.title} · ${getTaskStatusLabel(row.status, currentLocale)} · ${row.startLabel} – ${row.endLabel}`}
                        on:click={() => (selectedTaskId = row.id)}
                      >
                        <span><bdi>{row.title}</bdi></span>
                        <small
                          >{getTaskStatusLabel(
                            row.status,
                            currentLocale,
                          )}</small
                        >
                      </button>
                    {/each}
                  </div>

                  <!-- SVG date coordinates and horizontal drag deltas run from earlier to later. -->
                  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard scrolling of the timeline.) -->
                  <div
                    class="gantt-canvas"
                    dir="ltr"
                    role="region"
                    aria-label={taskText("projectTimeline")}
                    tabindex="0"
                  >
                    <svg
                      height={ganttModel.height}
                      viewBox={`0 0 ${ganttModel.width} ${ganttModel.height}`}
                      width={ganttModel.width}
                    >
                      {#each ganttModel.headers as header}
                        <rect
                          fill="rgba(18, 42, 53, 0.92)"
                          height={ganttModel.headerHeight}
                          stroke="rgba(125, 161, 170, 0.18)"
                          width={header.width}
                          x={header.x}
                          y="0"
                        />
                        <text
                          class="gantt-header-label"
                          x={header.x + header.width / 2}
                          text-anchor="middle"
                          y={header.lines.length > 1 ? 20 : 30}
                          aria-label={header.label}
                        >
                          {#each header.lines as line, index}
                            <tspan
                              x={header.x + header.width / 2}
                              dy={index === 0 ? 0 : 20}>{line}</tspan
                            >
                          {/each}
                        </text>
                        <line
                          stroke="rgba(125, 161, 170, 0.1)"
                          x1={header.x}
                          x2={header.x}
                          y1={ganttModel.headerHeight}
                          y2={ganttModel.height}
                        />
                      {/each}

                      {#if ganttModel.milestones.length > 0}
                        <rect
                          fill="rgba(10, 26, 34, 0.88)"
                          height={ganttModel.milestoneHeight}
                          width={ganttModel.width}
                          x="0"
                          y={ganttModel.headerHeight}
                        />
                        {#each ganttModel.milestones as milestone (milestone.id)}
                          <g>
                            <title>{milestone.title} · {milestone.dateLabel}</title>
                            <polygon
                              fill="#f4c76c"
                              points={`${milestone.x},${milestone.y - 8} ${milestone.x + 8},${milestone.y} ${milestone.x},${milestone.y + 8} ${milestone.x - 8},${milestone.y}`}
                            />
                            <text
                              class="gantt-milestone-label"
                              x={milestone.x + 12}
                              y={milestone.y + 4}
                            >
                              {milestone.title}
                            </text>
                          </g>
                        {/each}
                      {/if}

                      {#each ganttModel.dependencies as dependency}
                        {@const dependencyPosition =
                          dependencyCuePosition(dependency)}
                        <g>
                          <title>
                            {taskText("dependencyTooltip", {
                              predecessor: dependency.predecessorTitle,
                              successor: dependency.successorTitle,
                              type: dependency.dependencyTypeLabel,
                              lag: dependency.lagLabel,
                            })}
                          </title>
                          <path
                            aria-label={dependencyAccessibleLabel(
                              currentLocale,
                              dependency,
                            )}
                            class="gantt-dependency-hitbox"
                            d={dependency.path}
                            on:click={() =>
                              handleSelectDependency(dependency.id)}
                            on:keydown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                handleSelectDependency(dependency.id);
                              }
                            }}
                            on:mouseenter={() =>
                              (hoveredDependencyId = dependency.id)}
                            on:mouseleave={() => {
                              if (hoveredDependencyId === dependency.id) {
                                hoveredDependencyId = "";
                              }
                            }}
                            role="button"
                            tabindex="0"
                          />
                          <path
                            class="gantt-dependency"
                            class:critical={dependency.isCritical}
                            class:selected={selectedDependencyId ===
                              dependency.id}
                            class:hovered={hoveredDependencyId ===
                              dependency.id}
                            d={dependency.path}
                            marker-end="url(#ganttArrow)"
                            stroke-dasharray={dependency.strokeDasharray ??
                              undefined}
                          />
                          {#if dependencyPosition && (selectedDependencyId === dependency.id || hoveredDependencyId === dependency.id || dependency.dependencyType !== "finish_to_start" || dependency.lagMinutes !== 0)}
                            <g class="gantt-dependency-badge">
                              <rect
                                class="gantt-dependency-badge-fill"
                                fill={selectedDependencyId === dependency.id
                                  ? "rgba(126, 207, 190, 0.94)"
                                  : "rgba(244, 247, 247, 0.92)"}
                                height="20"
                                rx="10"
                                width={dependencyCueWidth(dependency)}
                                x={dependencyPosition.x -
                                  dependencyCueWidth(dependency) / 2}
                                y={dependencyPosition.y - 13}
                              />
                              <text
                                class="gantt-dependency-badge-text"
                                text-anchor="middle"
                                x={dependencyPosition.x}
                                y={dependencyPosition.y + 1}
                              >
                                {dependencyCueText(dependency)}
                              </text>
                            </g>
                          {/if}
                        </g>
                      {/each}

                      {#each ganttModel.rows as row, index}
                        <rect
                          fill={index % 2 === 0
                            ? "rgba(10, 26, 34, 0.82)"
                            : "rgba(7, 20, 27, 0.82)"}
                          height={ganttModel.rowHeight}
                          width={ganttModel.width}
                          x="0"
                          y={ganttModel.headerHeight +
                            ganttModel.milestoneHeight +
                            index * ganttModel.rowHeight}
                        />
                        <!-- svelte-ignore a11y_no_static_element_interactions -->
                        <rect
                          fill={row.isCritical
                            ? "url(#ganttCriticalGradient)"
                            : "url(#ganttBarGradient)"}
                          height="28"
                          rx="14"
                          ry="14"
                          stroke={selectedTaskId === row.id
                            ? "rgba(255, 255, 255, 0.8)"
                            : "transparent"}
                          stroke-width="2"
                          width={row.width}
                          x={row.x}
                          y={row.y}
                          on:pointerdown={(event) =>
                            startGanttDrag(row.id, "move", event)}
                        >
                          <title
                            >{row.title} · {row.startLabel} – {row.endLabel}</title
                          >
                        </rect>
                        {#if !ganttModel.isCompressed && !projectCompleted}
                          <!-- svelte-ignore a11y_no_static_element_interactions -->
                          <rect
                            class="gantt-handle"
                            height="20"
                            rx="4"
                            ry="4"
                            width="8"
                            x={row.x - 4}
                            y={row.y + 4}
                            on:pointerdown={(event) =>
                              startGanttDrag(row.id, "resize-start", event)}
                          />
                          <!-- svelte-ignore a11y_no_static_element_interactions -->
                          <rect
                            class="gantt-handle"
                            height="20"
                            rx="4"
                            ry="4"
                            width="8"
                            x={row.x + row.width - 4}
                            y={row.y + 4}
                            on:pointerdown={(event) =>
                              startGanttDrag(row.id, "resize-end", event)}
                          />
                        {/if}
                        <!-- Short bars keep their date range in the tooltip and accessible task label. -->
                        {#if row.width >= 196}
                          <text
                            class="gantt-bar-label"
                            x={row.x + 12}
                            y={row.y + 18}
                          >
                            {row.startLabel} – {row.endLabel}
                          </text>
                        {/if}
                      {/each}

                      <defs>
                        <linearGradient
                          id="ganttBarGradient"
                          x1="0%"
                          x2="100%"
                          y1="0%"
                          y2="0%"
                        >
                          <stop offset="0%" stop-color="#2aa7b5" />
                          <stop offset="100%" stop-color="#7ecfbe" />
                        </linearGradient>
                        <linearGradient
                          id="ganttCriticalGradient"
                          x1="0%"
                          x2="100%"
                          y1="0%"
                          y2="0%"
                        >
                          <stop offset="0%" stop-color="#f4c76c" />
                          <stop offset="100%" stop-color="#f07b62" />
                        </linearGradient>
                        <marker
                          id="ganttArrow"
                          fill="#87b4bc"
                          markerHeight="8"
                          markerWidth="8"
                          orient="auto-start-reverse"
                          refX="7"
                          refY="4"
                        >
                          <path d="M 0 0 L 8 4 L 0 8 z" />
                        </marker>
                      </defs>
                    </svg>
                  </div>
                </div>
              {/if}
            </div>
          {:else if taskViewMode === "calendar"}
            {@const previousScheduledMonth = calendarModel.previousScheduledMonth}
            {@const nextScheduledMonth = calendarModel.nextScheduledMonth}
            {#snippet calendarEventContent(event: CalendarEventSummary)}
              <strong><bdi>{event.title}</bdi></strong>
              <small>
                {calendarEventLabel(event.source_type)}
                {#if event.assignee_name}· <bdi>{event.assignee_name}</bdi>{/if}
              </small>
            {/snippet}
            <div class="calendar-frame">
              <div class="calendar-header">
                <h3 id="calendar-month" tabindex="-1" aria-live="polite" bind:this={calendarMonthHeading}>
                  {calendarModel.monthLabel}
                </h3>
              </div>
              <div class="row-actions">
                <button
                  class="secondary-button"
                  disabled={calendarModel.anchorMonth === "0001-01"}
                  on:click={() => (calendarMonthAnchor = shiftCalendarMonth(calendarMonthAnchor, -1))}
                >
                  {taskText("previous")}
                </button>
                <button
                  class="secondary-button"
                  on:click={() => {
                    reminderNow = Date.now();
                    calendarMonthAnchor = currentCalendarMonthAnchor();
                  }}
                >
                  {taskText("today")}
                </button>
                <button
                  class="secondary-button"
                  disabled={calendarModel.anchorMonth === "9999-12"}
                  on:click={() => (calendarMonthAnchor = shiftCalendarMonth(calendarMonthAnchor, 1))}
                >
                  {taskText("next")}
                </button>
              </div>
              {#if !calendarModel.hasEventsInMonth}
                <p class="panel-note">
                  {previousScheduledMonth || nextScheduledMonth
                    ? scheduling("emptyMonth")
                    : taskText("calendarEmpty")}
                </p>
              {/if}
              {#if previousScheduledMonth || nextScheduledMonth}
                <div class="row-actions">
                  {#if previousScheduledMonth}
                    <button class="secondary-button" on:click={() => jumpToScheduledMonth(previousScheduledMonth)}>
                      {scheduling("previousScheduledMonth")}
                    </button>
                  {/if}
                  {#if nextScheduledMonth}
                    <button class="secondary-button" on:click={() => jumpToScheduledMonth(nextScheduledMonth)}>
                      {scheduling("nextScheduledMonth")}
                    </button>
                  {/if}
                </div>
              {/if}
              <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard scrolling of the calendar.) -->
              <div class="calendar-scroll" role="region" aria-labelledby="calendar-month" tabindex="0">
                <div class="calendar-weekdays">
                  {#each calendarWeekdayLabels as label}
                    <div>{label}</div>
                  {/each}
                </div>
                <div class="calendar-grid">
                  {#each calendarModel.weeks as week}
                    {#each week as day}
                      <article
                        class="calendar-day"
                        class:outside-month={!day.inMonth}
                        class:non-working={!day.isWorkingDay}
                        class:holiday={day.isHoliday}
                        class:today={day.isToday}
                      >
                        <div class="calendar-day-header">
                          <strong>{formatLocalizedNumber(day.dayNumber)}</strong
                          >
                          {#if day.isToday}
                            <span class="task-chip">{taskText("today")}</span>
                          {:else if day.isHoliday}
                            <span class="task-chip">{taskText("holiday")}</span>
                          {/if}
                        </div>
                        <div class="calendar-events">
                          {#each day.events as event (event.id)}
                            {#if event.source_type === "milestone"}
                              <div class="calendar-event milestone">
                                {@render calendarEventContent(event)}
                              </div>
                            {:else}
                              <button
                                class="calendar-event"
                                class:start={event.source_type === "task_start"}
                                class:due={event.source_type === "task_due"}
                                on:click={() => (selectedTaskId = event.source_id)}
                              >
                                {@render calendarEventContent(event)}
                              </button>
                            {/if}
                          {/each}
                        </div>
                      </article>
                    {/each}
                  {/each}
                </div>
              </div>
            </div>
          {:else if tasks.length === 0}
            <p class="empty">{projectCompleted ? completion("reopenHint") : taskText("firstTask")}</p>
          {:else if matchingTaskCount === 0}
            <p class="empty">{taskText("noMatchingTasks")}</p>
          {:else if taskViewMode === "list"}
            <div class="task-scroll">
              <div class="task-list">
                {#each visibleTaskTreeRows as row}
                  {@const task = taskLookup.get(row.id)}
                  <article
                    class="task-row task-tree-row"
                    class:selected={selectedTaskId === row.id}
                  >
                    <div
                      class="task-primary"
                      style={`padding-inline-start: ${0.9 + row.depth * 1.25}rem`}
                    >
                      <strong><bdi>{row.title}</bdi></strong>
                      <div class="task-meta">
                        {#if task && !matchesTaskFilters(task, taskFilters)}
                          <span class="task-chip">{bindCatalog(FILTERS, currentLocale)("parentContext")}</span>
                        {/if}
                        <span class="task-chip"
                          >{getTaskStatusLabel(row.status, currentLocale)}</span
                        >
                        <span
                          >{enumLabel(
                            currentLocale,
                            "priority",
                            row.priority,
                          )}</span
                        >
                        <span
                          >{assigneeLabel(currentLocale, row.assignee_id)}</span
                        >
                        <span>{formatDueDate(row.due_date, currentLocale)}</span
                        >
                      </div>
                    </div>
                    {#if task}
                      {@const previousStatus = taskMoveDestination(
                        currentLocale,
                        task.status,
                        "left",
                      )}
                      {@const nextStatus = taskMoveDestination(
                        currentLocale,
                        task.status,
                        "right",
                      )}
                      <div class="row-actions">
                        <button on:click={() => (selectedTaskId = task.id)}
                          >{taskText("select")}</button
                        >
                        {@render editButton(task)}
                        <button
                          disabled={blockTaskChanges || !previousStatus}
                          aria-label={previousStatus
                            ? taskText("moveTaskToStatus", {
                                task: task.title,
                                status: previousStatus,
                              })
                            : undefined}
                          on:click={() => handleTaskMove(task.id, "left")}
                        >
                          {previousStatus
                            ? taskText("moveToStatus", {
                                status: previousStatus,
                              })
                            : taskText("previousStatus")}
                        </button>
                        <button
                          disabled={blockTaskChanges || !nextStatus}
                          aria-label={nextStatus
                            ? taskText("moveTaskToStatus", {
                                task: task.title,
                                status: nextStatus,
                              })
                            : undefined}
                          on:click={() => handleTaskMove(task.id, "right")}
                        >
                          {nextStatus
                            ? taskText("moveToStatus", { status: nextStatus })
                            : taskText("nextStatus")}
                        </button>
                        <button disabled={blockTaskChanges} on:click={(event) => handleDeleteTask(event, task)}
                          >{taskText("delete")}</button
                        >
                      </div>
                    {/if}
                  </article>
                {/each}
              </div>
            </div>
          {:else}
            <div class="task-scroll">
              <p class="kanban-hint">
                {#if projectCompleted}
                  {completion("reopenHint")}
                {:else if boardPointerDragEnabled}
                  {taskText("dragEnabled")}
                {:else}
                  {taskText("dragDisabled")}
                {/if}
              </p>
              <div class="kanban-board">
                {#each boardColumns as column}
                  <section
                    class="kanban-column"
                    class:drag-target-lane={boardDragState?.target?.kind ===
                      "lane" && boardDragState.target.status === column.status}
                    data-board-status={column.status}
                  >
                    <header class="kanban-column-header">
                      <div>
                        <p class="eyebrow">{column.label}</p>
                        <h3>
                          {taskCount(currentLocale, column.tasks.length)}
                        </h3>
                      </div>
                    </header>

                    {#if column.tasks.length === 0}
                      <p class="empty compact-empty">{taskText("emptyLane")}</p>
                    {:else}
                      <div class="kanban-cards">
                        {#each column.tasks as task}
                          {@const previousStatus = taskMoveDestination(
                            currentLocale,
                            task.status,
                            "left",
                          )}
                          {@const nextStatus = taskMoveDestination(
                            currentLocale,
                            task.status,
                            "right",
                          )}
                          <article
                            class="kanban-card"
                            class:selected={selectedTaskId === task.id}
                            class:drag-source={boardDragState?.taskId ===
                              task.id}
                            class:drop-before={boardDragState?.target?.kind ===
                              "task" &&
                              boardDragState.target.taskId === task.id &&
                              boardDragState.target.placement === "before"}
                            class:drop-after={boardDragState?.target?.kind ===
                              "task" &&
                              boardDragState.target.taskId === task.id &&
                              boardDragState.target.placement === "after"}
                            data-board-task-id={task.id}
                          >
                            <div class="card-top">
                              <div>
                                <strong><bdi>{task.title}</bdi></strong>
                                <p>
                                  {task.description ??
                                    taskText("emptyCardDescription")}
                                </p>
                              </div>
                              <div class="card-top-actions">
                                <button
                                  class="secondary-button"
                                  on:click={() => (selectedTaskId = task.id)}
                                >
                                  {taskText("select")}
                                </button>
                                <button
                                  class="secondary-button drag-handle"
                                  disabled={!boardPointerDragEnabled}
                                  on:pointerdown={(event) =>
                                    startBoardPointerDrag(task.id, event)}
                                >
                                  {taskText("drag")}
                                </button>
                              </div>
                            </div>
                            <div class="task-meta">
                              <span class="task-chip"
                                >{enumLabel(
                                  currentLocale,
                                  "priority",
                                  task.priority,
                                )}</span
                              >
                              <span
                                >{assigneeLabel(
                                  currentLocale,
                                  task.assignee_id,
                                )}</span
                              >
                              <span
                                >{formatDueDate(
                                  task.due_date,
                                  currentLocale,
                                )}</span
                              >
                            </div>
                            <div class="row-actions board-actions">
                              {@render editButton(task)}
                              <button
                                disabled={blockTaskChanges || !canMoveTask(task, "up")}
                                aria-label={taskText("moveUp", {
                                  task: task.title,
                                })}
                                on:click={() => handleTaskMove(task.id, "up")}
                              >
                                {taskText("up")}
                              </button>
                              <button
                                disabled={blockTaskChanges || !canMoveTask(task, "down")}
                                aria-label={taskText("moveDown", {
                                  task: task.title,
                                })}
                                on:click={() => handleTaskMove(task.id, "down")}
                              >
                                {taskText("down")}
                              </button>
                              <button
                                disabled={blockTaskChanges || !previousStatus}
                                aria-label={previousStatus
                                  ? taskText("moveTaskToStatus", {
                                      task: task.title,
                                      status: previousStatus,
                                    })
                                  : undefined}
                                on:click={() => handleTaskMove(task.id, "left")}
                              >
                                {previousStatus
                                  ? taskText("moveToStatus", {
                                      status: previousStatus,
                                    })
                                  : taskText("previousStatus")}
                              </button>
                              <button
                                disabled={blockTaskChanges || !nextStatus}
                                aria-label={nextStatus
                                  ? taskText("moveTaskToStatus", {
                                      task: task.title,
                                      status: nextStatus,
                                    })
                                  : undefined}
                                on:click={() =>
                                  handleTaskMove(task.id, "right")}
                              >
                                {nextStatus
                                  ? taskText("moveToStatus", {
                                      status: nextStatus,
                                    })
                                  : taskText("nextStatus")}
                              </button>
                            </div>
                          </article>
                        {/each}
                      </div>
                    {/if}
                  </section>
                {/each}
              </div>
            </div>
          {/if}
        </article>

        <div class="stack">
          <article class="panel">
            {#if workspaceTimer}
              <h2 class="eyebrow">{timerText("taskDetails")}</h2>
            {:else}
              <h2 class="eyebrow jump-target" id="task-timer" tabindex="-1">{taskText("timer")}</h2>
            {/if}
            {#if selectedTask}
              <h3><bdi>{selectedTask.title}</bdi></h3>
              {#if taskViewMode === "calendar" || taskViewMode === "gantt"}
                {@render editButton(selectedTask)}
              {/if}
              <p class="panel-note">
                {selectedTask.description ?? taskText("noTaskDescription")}
              </p>
              <div class="detail-grid">
                <div>
                  <span>{taskText("status")}</span>
                  <strong
                    >{getTaskStatusLabel(
                      selectedTask.status,
                      currentLocale,
                    )}</strong
                  >
                </div>
                <div>
                  <span>{taskText("priority")}</span>
                  <strong
                    >{enumLabel(
                      currentLocale,
                      "priority",
                      selectedTask.priority,
                    )}</strong
                  >
                </div>
                <div>
                  <span>{taskText("assignee")}</span>
                  <strong
                    >{assigneeLabel(
                      currentLocale,
                      selectedTask.assignee_id,
                    )}</strong
                  >
                </div>
                <div>
                  <span>{taskText("estimate")}</span>
                  <strong>
                    {selectedTask.estimated_minutes !== null
                      ? formatUnit(
                          selectedTask.estimated_minutes,
                          "minute",
                          currentLocale,
                        )
                      : taskText("notEstimated")}
                  </strong>
                </div>
              </div>
            {/if}
            {#if selectedTask && !workspaceTimer}
              <div class="row-actions">
                <button
                  disabled={blockTaskChanges}
                  on:click={handleStartTimer}>{taskText("startTimer")}</button
                >
              </div>
            {:else if !selectedTask}
              <p class="empty">{taskText("selectTaskHint")}</p>
            {/if}
          </article>

          <article class="panel" inert={savingDraft === "dependency"}>
            <p class="eyebrow">
              {taskViewMode === "gantt"
                ? taskText("dependencies")
                : taskText("recentTimeEntries")}
            </p>
            {#if taskViewMode === "gantt"}
              <div class="two-up">
                <label>
                  {taskText("predecessor")}
                  <select bind:value={dependencyPredecessorId}>
                    <option value="">{taskText("selectTask")}</option>
                    {#each dependencyFormTasks as task}
                      <option value={task.id}>{task.title}</option>
                    {/each}
                  </select>
                </label>
                <label>
                  {taskText("successor")}
                  <select bind:value={dependencySuccessorId}>
                    <option value="">{taskText("selectTask")}</option>
                    {#each dependencyFormTasks as task}
                      <option value={task.id}>{task.title}</option>
                    {/each}
                  </select>
                </label>
              </div>
              <label>
                {taskText("type")}
                <select bind:value={dependencyType}>
                  <option value="finish_to_start"
                    >{formatDependencyType(
                      "finish_to_start",
                      currentLocale,
                    )}</option
                  >
                  <option value="start_to_start"
                    >{formatDependencyType(
                      "start_to_start",
                      currentLocale,
                    )}</option
                  >
                  <option value="finish_to_finish"
                    >{formatDependencyType(
                      "finish_to_finish",
                      currentLocale,
                    )}</option
                  >
                  <option value="start_to_finish"
                    >{formatDependencyType(
                      "start_to_finish",
                      currentLocale,
                    )}</option
                  >
                </select>
              </label>
              <label>
                {taskText("lagMinutes")}
                <input bind:value={dependencyLagMinutes} inputmode="numeric" />
              </label>
              <button
                disabled={loading || !selectedProjectId}
                on:click={handleCreateDependency}
              >
                {taskText("addDependency")}
              </button>
              {#if selectedDependency}
                {@const selectedVisibleDependency =
                  ganttModel.dependencies.find(
                    (dependency) => dependency.id === selectedDependency.id,
                  )}
                <div class="selection-audit">
                  <strong
                    ><bdi>{selectedDependency.predecessor_title}</bdi>
                    {taskText("dependencyArrow")}
                    <bdi>{selectedDependency.successor_title}</bdi></strong
                  >
                  <p>
                    {selectedVisibleDependency?.dependencyTypeLabel ??
                      formatDependencyType(
                        selectedDependency.dependency_type,
                        currentLocale,
                      )} ·
                    {selectedVisibleDependency?.lagLabel ??
                      formatLagLabel(
                        selectedDependency.lag_minutes,
                        currentLocale,
                      )}
                    {#if selectedVisibleDependency?.isCritical}
                      · {taskText("criticalPath")}
                    {/if}
                  </p>
                </div>
              {/if}
              {#if taskDependencies.length === 0}
                <p class="empty">
                  {taskText("noDependencies")}
                </p>
              {:else}
                <div class="task-list compact">
                  {#each taskDependencies as dependency}
                    <div
                      class="task-row"
                      class:selected={selectedDependencyId === dependency.id}
                    >
                      <div>
                        <strong
                          ><bdi>{dependency.predecessor_title}</bdi>
                          {taskText("dependencyArrow")}
                          <bdi>{dependency.successor_title}</bdi></strong
                        >
                        <p>
                          {formatDependencyType(
                            dependency.dependency_type,
                            currentLocale,
                          )} ·
                          {formatLagLabel(
                            dependency.lag_minutes,
                            currentLocale,
                          )}
                        </p>
                      </div>
                      <div class="row-actions">
                        <button
                          class="secondary-button"
                          on:click={() => handleSelectDependency(dependency.id)}
                        >
                          {selectedDependencyId === dependency.id
                            ? taskText("selected")
                            : taskText("select")}
                        </button>
                        <button
                          disabled={loading}
                          on:click={(event) => handleDeleteDependency(event, dependency)}
                          >{taskText("delete")}</button
                        >
                      </div>
                    </div>
                  {/each}
                </div>
              {/if}
            {:else if recentTimeEntries.length === 0}
              <p class="empty">
                {taskText("noTimeEntries")}
              </p>
            {:else}
              <div class="task-list compact">
                {#each recentTimeEntries as entry}
                  <div class="task-row">
                    <div>
                      <strong>{entry.task_title}</strong>
                      <p>
                        {formatDuration(entry.duration_ms, currentLocale)} · {entry.member_name ??
                          taskText("unassigned")}
                      </p>
                      <p>{formatLocalizedDateTime(entry.started_at)}</p>
                    </div>
                    <small>{entry.description ?? taskText("noTimeNote")}</small>
                  </div>
                {/each}
              </div>
            {/if}
          </article>
        </div>
      </section>

      <section class="workspace-panel">
        <article class="panel" inert={savingDraft === "budget"}>
          <h2 class="eyebrow jump-target" id="project-budget-tools" tabindex="-1">{planText("budgets")}</h2>
          {#if !selectedProject}
            <p class="empty">
              {planText("selectBudgetProject")}
            </p>
          {:else}
            <div class="two-up">
              <label>
                {planText("totalBudget")}
                <input
                  dir="ltr"
                  inputmode="decimal"
                  value={moneyFieldValue(
                    projectBudgetEditAmount,
                    projectBudgetEditCurrency,
                    currentLocale,
                    selectedProject.budget_amount,
                  )}
                  on:input={(event) =>
                    (projectBudgetEditAmount = {
                      text: event.currentTarget.value,
                      locale: currentLocale,
                      currency:
                        selectedProject.budget_amount != null ||
                        hasBudgetEntries
                          ? projectBudgetEditCurrency
                          : undefined,
                    })}
                />
                <small
                  >{moneyInputHint(
                    projectBudgetEditCurrency,
                    currentLocale,
                  )}</small
                >
              </label>
              <label>
                {planText("currency")}
                <input
                  dir="ltr"
                  bind:value={projectBudgetEditCurrency}
                  on:input={() => (currencyConfirmed = false)}
                />
              </label>
            </div>
            {#if confirmCurrencyChange}
              <label class="checkbox">
                <input type="checkbox" bind:checked={currencyConfirmed} />
                {CURRENCY_CONFIRMATION[currentLocale]}
              </label>
            {/if}
            <button
              disabled={loading || projectCompleted ||
                (confirmCurrencyChange && !currencyConfirmed)}
              on:click={handleSaveProjectBudget}
              >{planText("saveProjectBudget")}</button
            >
            <div class="metric-grid">
              <div class="metric-tile">
                <span>{planText("planned")}</span>
                <strong>
                  {projectBudgetSummary?.budget_amount != null
                    ? formatBudgetMinor(
                        projectBudgetSummary.budget_amount,
                        selectedProject.budget_currency,
                      )
                    : planText("notSet")}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{planText("categorized")}</span>
                <strong>
                  {formatBudgetMinor(
                    projectBudgetSummary?.category_total_minor ?? 0,
                    projectBudgetSummary?.budget_currency ??
                      selectedProject.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{planText("donorFunded")}</span>
                <strong>
                  {formatBudgetMinor(
                    projectBudgetSummary?.allocation_total_minor ?? 0,
                    projectBudgetSummary?.budget_currency ??
                      selectedProject.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{planText("actualSpent")}</span>
                <strong>
                  {formatBudgetMinor(
                    projectBudgetSummary?.actual_total_minor ?? 0,
                    projectBudgetSummary?.budget_currency ??
                      selectedProject.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{planText("budgetUnassigned")}</span>
                <strong>
                  {projectBudgetSummary?.unassigned_minor != null
                    ? formatBudgetMinor(
                        projectBudgetSummary?.unassigned_minor ?? 0,
                        projectBudgetSummary?.budget_currency ??
                          selectedProject.budget_currency,
                      )
                    : planText("notSet")}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{planText("budgetVariance")}</span>
                <strong>
                  {projectBudgetSummary?.budget_variance_minor != null
                    ? formatBudgetMinor(
                        projectBudgetSummary.budget_variance_minor,
                        projectBudgetSummary?.budget_currency ??
                          selectedProject.budget_currency,
                      )
                    : planText("notSet")}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{planText("fundingVariance")}</span>
                <strong>
                  {formatBudgetMinor(
                    projectBudgetSummary?.funding_variance_minor ?? 0,
                    projectBudgetSummary?.budget_currency ??
                      selectedProject.budget_currency,
                  )}
                </strong>
              </div>
            </div>
            <div class="two-up">
              <label>
                {planText("categoryName")}
                <input
                  dir="auto"
                  bind:value={budgetCategoryName}
                  placeholder={planText("categoryNameExample")}
                />
              </label>
              <label>
                {planText("categoryAmount")}
                <input
                  dir="ltr"
                  inputmode="decimal"
                  value={moneyFieldValue(
                    budgetCategoryAmount,
                    budgetCurrency,
                    currentLocale,
                  )}
                  on:input={(event) =>
                    (budgetCategoryAmount = {
                      text: event.currentTarget.value,
                      locale: currentLocale,
                      currency: budgetCurrency,
                    })}
                />
                <small>{moneyInputHint(budgetCurrency, currentLocale)}</small>
              </label>
            </div>
            <label>
              {planText("categoryNotes")}
              <input
                dir="auto"
                bind:value={budgetCategoryNotes}
                placeholder={planText("categoryNotesExample")}
              />
            </label>
            <button
              disabled={loading || !selectedProjectId}
              on:click={handleCreateBudgetCategory}
            >
              {planText("addCategory")}
            </button>
            {#if !projectBudgetSummary || projectBudgetSummary.categories.length === 0}
              <p class="empty">
                {planText("noCategories")}
              </p>
            {:else}
              <div class="task-list compact">
                {#each projectBudgetSummary.categories as category}
                  <div class="task-row">
                    <div>
                      <strong><bdi>{category.name}</bdi></strong>
                      <p>
                        {planText("categoryTotals", {
                          planned: formatBudgetMinor(
                            category.amount_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                          funded: formatBudgetMinor(
                            category.allocated_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                          spent: formatBudgetMinor(
                            category.actual_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                          variance: formatBudgetMinor(
                            category.variance_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                        })}
                      </p>
                      <p>
                        {planText("categoryExpenses", {
                          entries: formatLocalizedNumber(
                            category.expense_count,
                          ),
                          unfunded: formatBudgetMinor(
                            category.remaining_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                        })}
                      </p>
                      <p>{category.notes ?? planText("noCategoryNotes")}</p>
                    </div>
                    <button
                      disabled={loading}
                      on:click={(event) => handleDeleteBudgetCategory(event, category)}
                      >{planText("delete")}</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
            <div class="two-up">
              <label>
                {planText("donor")}
                <input
                  dir="auto"
                  bind:value={budgetAllocationDonorName}
                  placeholder={planText("donorExample")}
                />
              </label>
              <label>
                {planText("category")}
                <select bind:value={budgetAllocationCategoryId}>
                  <option value="">{planText("selectCategory")}</option>
                  {#each projectBudgetSummary?.categories ?? [] as category}
                    <option value={category.id}>{category.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                {planText("donorAmount")}
                <input
                  dir="ltr"
                  inputmode="decimal"
                  value={moneyFieldValue(
                    budgetAllocationAmount,
                    budgetCurrency,
                    currentLocale,
                  )}
                  on:input={(event) =>
                    (budgetAllocationAmount = {
                      text: event.currentTarget.value,
                      locale: currentLocale,
                      currency: budgetCurrency,
                    })}
                />
                <small>{moneyInputHint(budgetCurrency, currentLocale)}</small>
              </label>
              <label>
                {planText("allocationNotes")}
                <input
                  dir="auto"
                  bind:value={budgetAllocationNotes}
                  placeholder={planText("allocationNotesExample")}
                />
              </label>
            </div>
            <button
              disabled={loading ||
                !selectedProjectId ||
                !budgetAllocationCategoryId}
              on:click={handleCreateBudgetAllocation}
            >
              {planText("addDonorAllocation")}
            </button>
            {#if donorBudgetSummaries.length > 0}
              <div class="task-list compact">
                {#each donorBudgetSummaries as donor}
                  <div class="task-row">
                    <div>
                      <strong><bdi>{donor.donor_name}</bdi></strong>
                      <p>
                        {planText("donorTotals", {
                          committed: formatBudgetMinor(
                            donor.amount_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                          spent: formatBudgetMinor(
                            donor.actual_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                          remaining: formatBudgetMinor(
                            donor.variance_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                        })}
                      </p>
                      <p>
                        {planText("donorEntries", {
                          allocations: formatLocalizedNumber(
                            donor.allocation_count,
                          ),
                          entries: formatLocalizedNumber(donor.expense_count),
                        })}
                      </p>
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
            {#if projectBudgetSummary?.allocations.length}
              <div class="task-list compact">
                {#each projectBudgetSummary.allocations as allocation}
                  <div class="task-row">
                    <div>
                      <strong>
                        <bdi>{allocation.donor_name}</bdi>
                        {planText("allocationDirection")}
                        <bdi>{allocation.category_name}</bdi>
                      </strong>
                      <p>
                        {planText("committedAmount", {
                          amount: formatBudgetMinor(
                            allocation.amount_minor,
                            projectBudgetSummary?.budget_currency ??
                              selectedProject.budget_currency,
                          ),
                        })}
                      </p>
                      <p>{allocation.notes ?? planText("noAllocationNotes")}</p>
                    </div>
                    <button
                      disabled={loading}
                      on:click={(event) => handleDeleteBudgetAllocation(event, allocation)}
                      >{planText("delete")}</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
            <div class="two-up">
              <label>
                {planText("expenseDescription")}
                <input
                  dir="auto"
                  bind:value={budgetExpenseDescription}
                  placeholder={planText("expenseDescriptionExample")}
                />
              </label>
              <label>
                {planText("category")}
                <select bind:value={budgetExpenseCategoryId}>
                  <option value="">{planText("selectCategory")}</option>
                  {#each projectBudgetSummary?.categories ?? [] as category}
                    <option value={category.id}>{category.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                {planText("expenseAmount")}
                <input
                  dir="ltr"
                  inputmode="decimal"
                  value={moneyFieldValue(
                    budgetExpenseAmount,
                    budgetCurrency,
                    currentLocale,
                  )}
                  on:input={(event) =>
                    (budgetExpenseAmount = {
                      text: event.currentTarget.value,
                      locale: currentLocale,
                      currency: budgetCurrency,
                    })}
                />
                <small>{moneyInputHint(budgetCurrency, currentLocale)}</small>
              </label>
              <label>
                {planText("expenseDate")}
                <input
                  bind:value={budgetExpenseSpentOn}
                  placeholder="2026-07-03"
                  type="date"
                />
              </label>
            </div>
            <div class="two-up">
              <label>
                {planText("expenseDonorOptional")}
                <input
                  dir="auto"
                  bind:value={budgetExpenseDonorName}
                  placeholder={planText("donorExample")}
                />
              </label>
              <label>
                {planText("expenseNotes")}
                <input
                  dir="auto"
                  bind:value={budgetExpenseNotes}
                  placeholder={planText("expenseNotesExample")}
                />
              </label>
            </div>
            <button
              disabled={loading ||
                !selectedProjectId ||
                !budgetExpenseCategoryId}
              on:click={handleCreateBudgetExpenseEntry}
            >
              {planText("addExpenseEntry")}
            </button>
            {#if !projectBudgetSummary?.expenses.length}
              <p class="empty">
                {planText("noExpenses")}
              </p>
            {:else}
              <div class="task-list compact">
                {#each projectBudgetSummary.expenses as expense}
                  <div class="task-row">
                    <div>
                      <strong><bdi>{expense.description}</bdi></strong>
                      <p>
                        <bdi>{formatLocalizedDate(expense.spent_on)}</bdi> ·
                        <bdi>{expense.category_name}</bdi> ·
                        <bdi
                          >{expense.donor_name ??
                            planText("expenseWithoutDonor")}</bdi
                        >
                      </p>
                      <p>
                        {formatBudgetMinor(
                          expense.amount_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )}
                      </p>
                      <p>{expense.notes ?? planText("noExpenseNotes")}</p>
                    </div>
                    <button
                      disabled={loading}
                      on:click={(event) => handleDeleteBudgetExpenseEntry(event, expense)}
                      >{planText("delete")}</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
          {/if}
        </article>

        <article class="panel" inert={savingDraft === "calendar"}>
          <h2 class="eyebrow jump-target" id="project-calendar" tabindex="-1">{planText("workCalendar")}</h2>
          {#if !selectedProjectId || !currentProjectSchedule}
            <p class="empty">
              {planText("selectScheduleProject")}
            </p>
          {:else}
            <div class="metric-grid">
              <div class="metric-tile">
                <span>{planText("capacityBasis")}</span>
                <strong
                  >{formatDailyCapacity(
                    currentProjectSchedule.work_calendar
                      .default_daily_capacity_minutes,
                    currentLocale,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>{planText("workingDaysInWindow")}</span>
                <strong
                  >{formatLocalizedNumber(
                    currentProjectSchedule.working_day_count,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>{planText("holidaysInWindow")}</span>
                <strong
                  >{formatLocalizedNumber(
                    currentProjectSchedule.window_holiday_dates.length,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>{planText("weekdayRule")}</span>
                <strong
                  >{formatWorkingWeekdayLabels(
                    currentProjectSchedule.work_calendar.working_weekdays,
                    currentLocale,
                  )}</strong
                >
              </div>
            </div>
            <label>
              {planText("calendarName")}
              <input
                dir="auto"
                value={projectWorkCalendarName}
                on:input={(event) =>
                  (calendarNameEdit = event.currentTarget.value)}
                placeholder={planText("calendarNameExample")}
              />
            </label>
            <div class="weekday-toggle-grid">
              {#each calendarWeekdayLabels as label, weekday}
                <button
                  aria-pressed={projectWorkCalendarWeekdays.includes(weekday)}
                  class:selected={projectWorkCalendarWeekdays.includes(weekday)}
                  class="secondary-button weekday-toggle"
                  disabled={loading}
                  on:click={() => toggleWorkCalendarWeekday(weekday)}
                  type="button"
                >
                  {label}
                </button>
              {/each}
            </div>
            <div class="two-up">
              <label>
                {planText("defaultDailyCapacityMinutes")}
                <input
                  bind:value={projectWorkCalendarCapacityMinutes}
                  inputmode="numeric"
                  placeholder={formatLocalizedNumber(480)}
                />
              </label>
              <label>
                {planText("utilizationWindow")}
                <input
                  disabled
                  value={planText("utilizationDateRange", {
                    start: formatLocalizedDate(
                      currentProjectSchedule.utilization_window_start,
                    ),
                    end: formatLocalizedDate(
                      currentProjectSchedule.utilization_window_end,
                    ),
                  })}
                />
              </label>
            </div>
            <label>
              {planText("holidayDates")}
              <textarea
                dir="ltr"
                bind:value={projectWorkCalendarHolidayText}
                placeholder="2026-07-10&#10;2026-07-28"
              ></textarea>
            </label>
            <button disabled={loading} on:click={handleSaveProjectWorkCalendar}
              >{planText("saveWorkCalendar")}</button
            >
            <p class="panel-note">
              {planText("calendarNote")}
            </p>

            <div class="task-list compact">
              {#if teamMembers.length === 0}
                <p class="empty">
                  {planText("capacityRequiresTeam")}
                </p>
              {:else}
                {#each teamMembers as member}
                  <div class="task-row stack">
                    <div>
                      <strong><bdi>{member.name}</bdi></strong>
                      <p>
                        {projectCapacityProfileFor(member.id)
                          ? planText("customCapacityActive")
                          : planText("usingDefaultCapacity", {
                              capacity: formatDailyCapacity(
                                currentProjectSchedule.work_calendar
                                  .default_daily_capacity_minutes,
                                currentLocale,
                              ),
                            })}
                      </p>
                    </div>
                    <div class="two-up">
                      <label>
                        {planText("capacityMinutes")}
                        <input
                          inputmode="numeric"
                          placeholder={String(
                            currentProjectSchedule.work_calendar
                              .default_daily_capacity_minutes,
                          )}
                          value={projectCapacityMinutesByMember[member.id] ??
                            ""}
                          on:input={(event) =>
                            setProjectCapacityMinutes(
                              member.id,
                              event.currentTarget.value,
                            )}
                        />
                      </label>
                      <label>
                        {planText("notes")}
                        <input
                          dir="auto"
                          placeholder={planText("capacityNotesExample")}
                          value={projectCapacityNotesByMember[member.id] ?? ""}
                          on:input={(event) =>
                            setProjectCapacityNotes(
                              member.id,
                              event.currentTarget.value,
                            )}
                        />
                      </label>
                    </div>
                    <div class="row-actions">
                      <button
                        disabled={loading}
                        on:click={() =>
                          handleSaveProjectCapacityProfile(member.id)}
                      >
                        {planText("saveCapacityOverride")}
                      </button>
                      <button
                        class="secondary-button"
                        disabled={loading ||
                          !projectCapacityProfileFor(member.id)}
                        on:click={(event) => handleDeleteProjectCapacityOverride(event, member)}
                      >
                        {planText("removeCapacityOverride")}
                      </button>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
          {/if}
        </article>

        <article class="panel" inert={savingDraft === "recurrence"}>
          <h2 class="eyebrow jump-target" id="project-recurrence" tabindex="-1">{planText("recurringTasks")}</h2>
          {#if !selectedProjectId}
            <p class="empty">
              {planText("selectRecurrenceProject")}
            </p>
          {:else}
            {#if projectCompleted}
              <p class="panel-note">{completion("pauseRules")}</p>
            {:else}
            <label>
              {planText("title")}
              <input
                dir="auto"
                bind:value={recurrenceTitle}
                placeholder={planText("recurringTitleExample")}
              />
            </label>
            <label>
              {planText("description")}
              <textarea
                dir="auto"
                bind:value={recurrenceDescription}
                placeholder={planText("recurringDescriptionExample")}
              ></textarea>
            </label>
            <div class="two-up">
              <label>
                {planText("frequency")}
                <select bind:value={recurrenceFrequency}>
                  <option value="daily">{planText("daily")}</option>
                  <option value="weekly">{planText("weekly")}</option>
                  <option value="monthly">{planText("monthly")}</option>
                </select>
              </label>
              <label>
                {planText("interval")}
                <input
                  bind:value={recurrenceIntervalCount}
                  inputmode="numeric"
                />
              </label>
            </div>
            <div class="two-up">
              <label>
                {planText("nextRunDate")}
                <input bind:value={recurrenceNextRunDate} type="date" />
              </label>
              <label>
                {planText("assignee")}
                <select bind:value={recurrenceAssigneeId}>
                  <option value="">{assigneeLabel(currentLocale, null)}</option>
                  {#each teamMembers as member}
                    <option value={member.id}>{member.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                {planText("status")}
                <select bind:value={recurrenceStatus}>
                  {#each taskStatusOptions as option}
                    <option value={option.value}>{option.label}</option>
                  {/each}
                </select>
              </label>
              <label>
                {planText("priority")}
                <select bind:value={recurrencePriority}>
                  <option value="low"
                    >{enumLabel(currentLocale, "priority", "low")}</option
                  >
                  <option value="medium"
                    >{enumLabel(currentLocale, "priority", "medium")}</option
                  >
                  <option value="high"
                    >{enumLabel(currentLocale, "priority", "high")}</option
                  >
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                {planText("startOffsetDays")}
                <input
                  bind:value={recurrenceStartOffsetDays}
                  inputmode="numeric"
                />
              </label>
              <label>
                {planText("dueOffsetDays")}
                <input
                  bind:value={recurrenceDueOffsetDays}
                  inputmode="numeric"
                  placeholder={planText("optional")}
                />
              </label>
            </div>
            <label>
              {planText("estimatedMinutes")}
              <input
                bind:value={recurrenceEstimatedMinutes}
                inputmode="numeric"
                placeholder={formatLocalizedNumber(90)}
              />
            </label>
            <button
              disabled={loading || !selectedProjectId}
              on:click={handleCreateRecurringRule}
            >
              {planText("addRecurringRule")}
            </button>
            <p class="panel-note">
              {planText("recurrenceNote")}
            </p>
            {/if}
            {#if recurringTaskRules.length === 0}
              <p class="empty">
                {planText("noRecurringRules")}
              </p>
            {:else}
              <div class="task-list compact">
                {#each recurringTaskRules as rule}
                  <div class="task-row">
                    <div>
                      <strong><bdi>{rule.title}</bdi></strong>
                      <p>{describeRecurringRule(rule, currentLocale)}</p>
                      <p>
                        {planText("recurrenceDates", {
                          next: formatLocalizedDate(rule.next_run_date),
                          last: formatLocalizedDate(rule.last_run_date),
                        })}
                      </p>
                    </div>
                    <button disabled={loading} on:click={(event) => handleDeleteRecurringRule(event, rule)}
                      >{planText("delete")}</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
          {/if}
        </article>
      </section>

      <section class="workspace-panel">
        <article class="panel">
          <h2 class="eyebrow jump-target" id="project-reports" tabindex="-1">{reportText("title")}</h2>
          {#if !selectedProjectId || !projectReportSummary}
            <p class="empty">
              {reportText("selectProject")}
            </p>
          {:else}
            <div class="metric-grid">
              <div class="metric-tile">
                <span>{reportText("peakVelocity")}</span>
                <strong>
                  {reportText("tasksPerWeek", {
                    tasks: taskCount(
                      currentLocale,
                      peakVelocity(projectReportSummary.velocity),
                    ),
                  })}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{reportText("upcomingDatedItems")}</span>
                <strong
                  >{formatLocalizedNumber(upcomingReportEvents.length)}</strong
                >
              </div>
              <div class="metric-tile">
                <span>{reportText("fundedBudget")}</span>
                <strong>
                  {formatBudgetMinor(
                    projectReportSummary.funded_minor,
                    projectReportSummary.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{reportText("actualSpent")}</span>
                <strong>
                  {formatBudgetMinor(
                    projectReportSummary.actual_minor,
                    projectReportSummary.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{reportText("budgetVariance")}</span>
                <strong>
                  {projectReportSummary.budget_variance_minor != null
                    ? formatBudgetMinor(
                        projectReportSummary.budget_variance_minor,
                        projectReportSummary.budget_currency,
                      )
                    : reportText("notSet")}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{reportText("fundingVariance")}</span>
                <strong>
                  {formatBudgetMinor(
                    projectReportSummary.funding_variance_minor,
                    projectReportSummary.budget_currency,
                  )}
                </strong>
              </div>
            </div>
            <p class="panel-note">
              {reportText("calculationBasis", {
                days: formatLocalizedNumber(
                  projectReportSummary.schedule.working_day_count,
                ),
                weekdays: formatWorkingWeekdayLabels(
                  projectReportSummary.schedule.work_calendar.working_weekdays,
                  currentLocale,
                ),
                capacity: formatDailyCapacity(
                  projectReportSummary.schedule.work_calendar
                    .default_daily_capacity_minutes,
                  currentLocale,
                ),
                expenses: formatLocalizedNumber(
                  projectReportSummary.budget.expenses.length,
                ),
                linked: formatBudgetMinor(
                  projectReportSummary.budget.donor_linked_actual_total_minor,
                  projectReportSummary.budget_currency,
                ),
                unlinked: formatBudgetMinor(
                  projectReportSummary.budget.unlinked_actual_total_minor,
                  projectReportSummary.budget_currency,
                ),
              })}
            </p>

            <div class="report-grid">
              <article class="report-card">
                <div class="report-card-header">
                  <strong>{reportText("burndown")}</strong>
                  <small>
                    {reportText("burndownRemaining", {
                      count: formatLocalizedNumber(latestBurndownRemaining),
                    })}
                  </small>
                </div>
                {#if burndownPath}
                  <svg
                    aria-label={reportText("burndownChart")}
                    role="img"
                    class="report-chart"
                    viewBox="0 0 220 72"
                  >
                    <path d={burndownPath} />
                  </svg>
                {:else}
                  <p class="empty">
                    {reportText("burndownEmpty")}
                  </p>
                {/if}
              </article>

              <article class="report-card">
                <div class="report-card-header">
                  <strong>{reportText("burnup")}</strong>
                  <small>
                    {reportText("burnupCompleted", {
                      completed: formatLocalizedNumber(latestBurnupCompleted),
                      total: formatLocalizedNumber(latestBurnupScope),
                    })}
                  </small>
                </div>
                {#if burnupCompletedPath && burnupScopePath}
                  <svg
                    aria-label={reportText("burnupChart")}
                    role="img"
                    class="report-chart"
                    viewBox="0 0 220 72"
                  >
                    <path class="secondary" d={burnupScopePath} />
                    <path d={burnupCompletedPath} />
                  </svg>
                {:else}
                  <p class="empty">
                    {reportText("burnupEmpty")}
                  </p>
                {/if}
              </article>
            </div>

            <div class="two-up report-columns">
              <div class="task-list compact">
                {#each projectReportSummary.velocity as bucket}
                  <div class="task-row">
                    <div>
                      <strong>
                        {reportText("dateRange", {
                          start: formatLocalizedDate(bucket.week_start),
                          end: formatLocalizedDate(bucket.week_end),
                        })}
                      </strong>
                      <p>
                        {reportText("velocityDetails", {
                          tasks: taskCount(
                            currentLocale,
                            bucket.completed_task_count,
                          ),
                          minutes: formatLocalizedNumber(
                            bucket.completed_estimated_minutes,
                          ),
                        })}
                      </p>
                    </div>
                  </div>
                {/each}
              </div>

              <div class="task-list compact">
                {#if projectReportSummary.utilization.length === 0}
                  <p class="empty">
                    {reportText("utilizationEmpty")}
                  </p>
                {:else}
                  {#each projectReportSummary.utilization as summary}
                    <div class="task-row">
                      <div class="utilization-block">
                        <strong>
                          <bdi
                            >{summary.member_id === null
                              ? assigneeLabel(currentLocale, null)
                              : summary.member_name}</bdi
                          >
                        </strong>
                        <p>
                          {reportText("utilizationMinutes", {
                            tracked: formatLocalizedNumber(
                              summary.tracked_minutes,
                            ),
                            available: formatLocalizedNumber(
                              summary.available_minutes,
                            ),
                          })}
                        </p>
                        <div class="utilization-bar">
                          <span
                            style={`width: ${Math.min(100, summary.utilization_ratio * 100)}%`}
                          ></span>
                        </div>
                      </div>
                      <strong
                        >{formatUtilizationPercent(
                          summary.utilization_ratio,
                          currentLocale,
                        )}</strong
                      >
                    </div>
                  {/each}
                {/if}
              </div>
            </div>
          {/if}
        </article>

        <article class="panel">
          <p class="eyebrow">{reportText("calendarShare")}</p>
          {#if !selectedProjectId || !projectReportSummary}
            <p class="empty">
              {reportText("calendarShareEmpty")}
            </p>
          {:else}
            <label>
              {t("exports.reportCsvPath")}
              <div class="path-picker">
                <input
                  dir="ltr"
                  bind:value={reportCsvOutputPath}
                  placeholder={reportText("reportCsvPlaceholder")}
                />
                <button
                  class="secondary-button"
                  disabled={loading || !selectedProjectId}
                  on:click={handleBrowseReportCsvOutputPath}
                >
                  {t("common.browse")}
                </button>
              </div>
            </label>
            <button
              disabled={loading || !selectedProjectId}
              on:click={handleExportReportCsv}
            >
              {t("exports.reportCsvButton")}
            </button>
            <OutputReceipt
              locale={currentLocale}
              feedback={outputFeedback.csv ?? null}
            />
            <p class="panel-note">{t("exports.reportNote")}</p>
            <div class="task-list compact">
              {#if upcomingReportEvents.length === 0}
                <p class="empty">
                  {reportText("upcomingEmpty")}
                </p>
              {:else}
                {#each upcomingReportEvents as event}
                  <div class="task-row">
                    <div>
                      <strong><bdi>{event.title}</bdi></strong>
                      <p>
                        {formatLocalizedDate(event.date)} · {calendarEventLabel(
                          event.source_type,
                        )}
                      </p>
                      <p>
                        <bdi
                          >{event.assignee_name ??
                            reportText("noAssignee")}</bdi
                        >
                        ·
                        {event.source_type === "milestone"
                          ? enumLabel(
                              currentLocale,
                              "milestoneStatus",
                              event.status,
                            )
                          : getTaskStatusLabel(event.status, currentLocale)}
                      </p>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
            <ShareSummary
              locale={currentLocale}
              projectId={selectedProjectId}
              preview={sharePreview}
              disabled={loading}
            />
          {/if}
        </article>
      </section>

      {/if}

      <section class="workspace-panel">
        {@render updates()}

        <article class="panel">
          <h2 class="eyebrow jump-target" id="workspace-settings" tabindex="-1">{t("settings.title")}</h2>
          <div class="two-up">
            {#if status?.is_open}
              <label>
                {t("settings.language")}
                <select id="interface-language" bind:value={currentLocale}>
                  {#each LOCALE_OPTIONS as option}
                    <option value={option.value}>{option.label}</option>
                  {/each}
                </select>
              </label>
            {/if}
            <label class="checkbox">
              <input bind:checked={appLockEnabled} type="checkbox" />
              {t("settings.workspaceLock")}
            </label>
          </div>
          {#if status?.is_open}
            <p class="panel-note">{t("settings.languageHelp")}</p>
            <button
              disabled={loading || !status?.is_open}
              on:click={handleSaveLocale}>{t("common.save")}</button
            >
          {/if}
          <p class="panel-note">{t("settings.workspaceLockHelp")}</p>
          {#if appLockStatus.enabled}
            <p class="panel-note">{t("lock.enabled")}</p>
            <label>
              {t("lock.currentPin")}
              <input bind:value={currentAppLockPin} type="password" />
            </label>
          {/if}
          <label>
            {appLockStatus.enabled ? t("lock.newPin") : t("lock.pin")}
            <input bind:value={appLockPin} type="password" />
          </label>
          <div class="row-actions">
            <button
              disabled={loading || !status?.is_open}
              on:click={handleConfigureWorkspaceLock}
            >
              {appLockEnabled ? t("lock.enable") : t("lock.disable")}
            </button>
            <button
              class="secondary-button"
              disabled={loading || !status?.is_open || !appLockStatus.enabled}
              on:click={handleLockWorkspace}
            >
              {t("lock.lockNow")}
            </button>
          </div>
          <div class="task-list compact">
            {#each appSettings.filter((entry) => entry.key !== LAST_BACKUP && entry.key !== BACKUP_INTERVAL) as setting}
              <div class="task-row">
                <div>
                  {#if setting.key === "locale"}
                    <strong>{reportText("savedLanguage")}</strong>
                    <p>
                      <bdi
                        >{LOCALE_OPTIONS.find(
                          (option) => option.value === setting.value,
                        )?.label ?? setting.value}</bdi
                      >
                    </p>
                  {:else}
                    <strong><bdi>{setting.key}</bdi></strong>
                    <p><bdi>{setting.value}</bdi></p>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        </article>

        <article class="panel">
          <h2 class="eyebrow jump-target" id="project-pdf" tabindex="-1">{t("exports.pdfTitle")}</h2>
          <label>
            {t("exports.outputPath")}
            <div class="path-picker">
              <input
                dir="ltr"
                bind:value={pdfOutputPath}
                placeholder={t("exports.pdfPlaceholder")}
              />
              <button
                class="secondary-button"
                disabled={loading || !selectedProjectId}
                on:click={handleBrowsePdfOutputPath}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          <button
            disabled={loading || !selectedProjectId}
            on:click={handleExportPdf}
          >
            {t("exports.pdfButton")}
          </button>
          <OutputReceipt
            locale={currentLocale}
            feedback={outputFeedback.pdf ?? null}
          />
          <p class="panel-note">{t("exports.pdfNote")}</p>
        </article>

        <article class="panel">
          <h2 class="eyebrow jump-target" id="workspace-transfer" tabindex="-1">{t("transfer.title")}</h2>
          {#if status?.is_open}
            <label>
              {reminderText.title}
              <select
                value={reminder.interval}
                disabled={loading}
                on:change={(event) => changeBackupInterval(event.currentTarget)}
              >
                {#each REMINDER_OPTIONS as option}
                  <option value={option}>{reminderText.options[option]}</option>
                {/each}
              </select>
            </label>
            <small>{lastBackupText}</small>
          {/if}
          <p class="panel-note">{t("transfer.plaintextExport")}</p>
          <p class="panel-note">{t("attachments.externalNote")}</p>
          <label>
            {t("transfer.backupPath")}
            <div class="path-picker">
              <input
                bind:this={backupInput}
                dir="ltr"
                bind:value={backupOutputPath}
                on:input={clearBackupReceipt}
                placeholder={reportText("backupPlaceholder")}
              />
              <button
                class="secondary-button"
                disabled={loading || !status?.is_open}
                on:click={handleBrowseBackupOutputPath}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          <button
            disabled={loading || !status?.is_open}
            on:click={handleBackupWorkspace}
          >
            {t("transfer.backupButton")}
          </button>
          <OutputReceipt
            locale={currentLocale}
            feedback={outputFeedback.backup ?? null}
          />
          {#if backupReceiptBytes !== null}
            <p class="panel-note" role="status">
              {reportText("backupReceipt", {
                bytes: formatLocalizedNumber(backupReceiptBytes),
              })}
              <bdi dir="ltr">{backupReceiptPath}</bdi>
              {t("transfer.backupReceiptNote")}
              {#if backupRecordingFailed}{reminderText.unrecorded}{/if}
            </p>
            <button
              class="secondary-button"
              disabled={loading}
              on:click={() =>
                recoveryPanel.showBackup(
                  backupReceiptPath,
                  !!status?.encrypted,
                )}>{reminderText.verify}</button
            >
          {/if}
          <label>
            {t("transfer.supportBundlePath")}
            <div class="path-picker">
              <input
                dir="ltr"
                bind:value={supportBundleOutputPath}
                placeholder={reportText("supportBundlePlaceholder")}
              />
              <button
                class="secondary-button"
                disabled={loading || !status?.is_open}
                on:click={handleBrowseSupportBundleOutputPath}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          <button
            disabled={loading || !status?.is_open}
            on:click={handleExportSupportBundle}
          >
            {t("transfer.supportBundleButton")}
          </button>
          <OutputReceipt
            locale={currentLocale}
            feedback={outputFeedback.support ?? null}
          />
          <button
            class="secondary-button"
            disabled={loading || !status?.is_open}
            on:click={handleRunWorkspaceIntegrityAudit}
          >
            {reportText("audit")}
          </button>
          {#if canRepairOrphanAttachmentBlobs(workspaceIntegrityReport)}
            <button
              class="secondary-button"
              disabled={loading || !status?.is_open}
              on:click={handleRepairOrphanAttachmentBlobs}
            >
              {reportText("pruneOrphanAttachmentBlobs")}
            </button>
          {/if}
          {#if workspaceIntegrityReport}
            <div class="metric-grid">
              <div class="metric-tile">
                <span>{reportText("integrityStatus")}</span>
                <strong>
                  {reportText(
                    workspaceIntegrityReport.healthy
                      ? "integrityHealthy"
                      : "integrityIssues",
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>{reportText("blockingFindings")}</span>
                <strong
                  >{formatLocalizedNumber(
                    workspaceIntegrityReport.blocking_finding_count,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>{reportText("repairableFindings")}</span>
                <strong
                  >{formatLocalizedNumber(
                    workspaceIntegrityReport.repairable_finding_count,
                  )}</strong
                >
              </div>
            </div>
            <p class="panel-note">
              {reportText("auditNote", {
                date: formatLocalizedDateTime(
                  workspaceIntegrityReport.generated_at,
                ),
              })}
            </p>
            {#if lastWorkspaceIntegrityRepair}
              {@const actionKey = integrityRepairActionKey(
                lastWorkspaceIntegrityRepair.action,
              )}
              <p class="panel-note">
                {reportText("repairReceipt", {
                  action: actionKey
                    ? reportText(actionKey)
                    : lastWorkspaceIntegrityRepair.action,
                  count: formatLocalizedNumber(
                    lastWorkspaceIntegrityRepair.repaired_count,
                  ),
                })}
              </p>
            {/if}
            <div class="task-list compact">
              {#if workspaceIntegrityReport.findings.length === 0}
                <p class="empty">{reportText("noFindings")}</p>
              {:else}
                {#each workspaceIntegrityReport.findings as finding}
                  {@const copy = integrityFindingCopy(finding.code)}
                  {@const actionKey = integrityRepairActionKey(
                    finding.repair_action,
                  )}
                  <div class="task-row">
                    <div>
                      {#if copy}
                        <strong>{reportText(copy[0])}</strong>
                        <p>{reportText(copy[1])}</p>
                      {:else}
                        <strong><bdi>{finding.code}</bdi></strong>
                        <details>
                          <summary>{reportText("integrityDiagnostic")}</summary>
                          <p><bdi>{finding.message}</bdi></p>
                        </details>
                      {/if}
                      <p>
                        {finding.level === "error"
                          ? reportText("integrityError")
                          : finding.level === "warning"
                            ? reportText("integrityWarning")
                            : finding.level} ·
                        {reportText(
                          finding.blocking
                            ? "integrityBlocking"
                            : "integrityAdvisory",
                        )} ·
                        {actionKey
                          ? reportText(actionKey)
                          : finding.repair_action}
                      </p>
                      <p>
                        {reportText("references", {
                          count: formatLocalizedNumber(finding.evidence.length),
                        })}
                      </p>
                      {#each summarizeIntegrityEvidence(finding) as evidence}
                        {@const subjectKey = integrityEvidenceSubjectKey(
                          evidence.subject_type,
                        )}
                        {@const detail = integrityEvidenceCopy(
                          finding.code,
                          evidence.detail,
                        )}
                        <p>
                          {subjectKey
                            ? reportText(subjectKey)
                            : evidence.subject_type}
                          <bdi>{evidence.subject_id}</bdi>
                        </p>
                        {#if detail.key}
                          <p>{reportText(detail.key, detail.values)}</p>
                        {/if}
                        {#if detail.diagnostic}
                          <details>
                            <summary
                              >{reportText("integrityDiagnostic")}</summary
                            >
                            <p><bdi>{detail.diagnostic}</bdi></p>
                          </details>
                        {/if}
                      {/each}
                      {#if finding.evidence.length > 3}
                        <p>
                          {reportText("moreReferences", {
                            count: formatLocalizedNumber(
                              finding.evidence.length - 3,
                            ),
                          })}
                        </p>
                      {/if}
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
          {/if}
          <label>
            {t("transfer.bundleExportPath")}
            <div class="path-picker">
              <input
                dir="ltr"
                bind:value={bundleOutputPath}
                placeholder={reportText("bundlePlaceholder")}
              />
              <button
                class="secondary-button"
                disabled={loading || !selectedProjectId}
                on:click={handleBrowseBundleOutputPath}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          <button
            disabled={loading || !selectedProjectId}
            on:click={handleExportBundle}
          >
            {t("transfer.bundleExportButton")}
          </button>
          <OutputReceipt
            locale={currentLocale}
            feedback={outputFeedback.bundle ?? null}
          />
          <label>
            {t("transfer.bundleImportPath")}
            <div class="path-picker">
              <input
                dir="ltr"
                id="import-project"
                value={bundleInputPath}
                on:input={(event) =>
                  setBundleInputPath(event.currentTarget.value)}
                placeholder={reportText("bundlePlaceholder")}
              />
              <button
                class="secondary-button"
                disabled={loading || !status?.is_open}
                on:click={handleBrowseBundleInputPath}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          <button
            id="apply-project-import"
            disabled={loading || !status?.is_open || importRefreshFailed}
            on:click={handleImportBundle}
          >
            {t("transfer.bundleImportButton")}
          </button>
          <p class={completedImport ? "panel-note" : "visually-hidden"} role="status">
            {#if completedImport}
              {sharingText("projectImported")} <bdi>{completedImport.project_name}</bdi>
            {/if}
          </p>
          {#if importRefreshFailed}
            <p class="panel-note" role="alert">{sharingText("importRefreshFailed")}</p>
            <button
              id="retry-import-refresh"
              type="button"
              class="secondary-button"
              disabled={loading}
              on:click={retryImportRefresh}
            >
              {sharingText("refreshWorkspace")}
            </button>
          {:else if canOpenImportedProject}
            <button
              id="open-imported-project"
              type="button"
              class="secondary-button"
              disabled={loading}
              on:click={handleOpenImportedProject}
            >
              {sharingText("openImportedProject")}
            </button>
          {/if}
          <p class="panel-note">{t("transfer.supportBundleNote")}</p>
          <p class="panel-note">{t("transfer.note")}</p>
          <p class="panel-note">{t("attachments.bundleNote")}</p>
        </article>

        <article class="panel" inert={savingDraft === "attachment"}>
          <h2 class="eyebrow jump-target" id="project-attachments" tabindex="-1">{t("attachments.title")}</h2>
          <p class="panel-note">{t("attachments.externalNote")}</p>
          {#if status?.encrypted}
            <p class="panel-note">
              {translate(currentLocale, "workspace.encryptionScope")}
            </p>
          {/if}
          <label>
            {t("attachments.sourcePath")}
            <div class="path-picker">
              <input
                dir="ltr"
                bind:value={attachmentSourcePath}
                placeholder={reportText("attachmentPathPlaceholder")}
              />
              <button
                class="secondary-button"
                disabled={loading || !selectedProjectId}
                on:click={handleBrowseAttachmentSource}
              >
                {t("common.browse")}
              </button>
            </div>
          </label>
          <label>
            {t("attachments.fileName")}
            <input
              dir="auto"
              bind:value={attachmentFileName}
              placeholder={reportText("attachmentNamePlaceholder")}
            />
          </label>
          <label>
            {t("attachments.linkTask")}
            <select bind:value={attachmentTaskId}>
              <option value="">{t("attachments.projectLevel")}</option>
              {#each tasks as task}
                <option value={task.id}>{task.title}</option>
              {/each}
            </select>
          </label>
          <button
            disabled={loading || !selectedProjectId}
            on:click={handleCreateAttachment}
          >
            {t("attachments.add")}
          </button>
          <div class="task-list compact">
            {#if attachments.length === 0}
              <p class="empty">{t("attachments.empty")}</p>
            {:else}
              {#each attachments as attachment}
                <div class="attachment-item">
                  <div class="task-row">
                    <div>
                      <strong><bdi>{attachment.file_name}</bdi></strong>
                      <p>
                        {attachmentScopeLabel(currentLocale, attachment)} · {formatBytes(
                          currentLocale,
                          attachment.byte_size,
                        )}
                      </p>
                      <p>
                        {attachment.media_type ?? "application/octet-stream"} · {attachment.sha256.slice(
                          0,
                          12,
                        )}
                      </p>
                      <p>
                        {t("attachments.storagePath")}
                        <bdi dir="ltr">{attachment.storage_path}</bdi>
                      </p>
                      {#if attachmentNeedsTaskReassignment(attachment)}
                        <p class="panel-note warning-note">
                          {t("attachments.reassignHint")}
                        </p>
                        <label>
                          {t("attachments.reassignTask")}
                          <select
                            value={attachmentScopeSelectionValue(attachment.id)}
                            on:change={(event) =>
                              handleAttachmentScopeSelectionChange(
                                attachment.id,
                                (event.currentTarget as HTMLSelectElement)
                                  .value,
                              )}
                          >
                            <option value=""
                              >{t("attachments.projectLevel")}</option
                            >
                            {#each tasks as task}
                              <option value={task.id}>{task.title}</option>
                            {/each}
                          </select>
                        </label>
                      {/if}
                    </div>
                    <div class="row-actions">
                      {#if attachmentNeedsTaskReassignment(attachment)}
                        <button
                          class="secondary-button"
                          disabled={loading}
                          on:click={() =>
                            handleUpdateAttachmentScope(attachment)}
                        >
                          {t("common.save")}
                        </button>
                      {/if}
                      <button
                        class="secondary-button"
                        disabled={loading ||
                          attachmentPreviewLoadingId === attachment.id}
                        on:click={() =>
                          void handleToggleAttachmentPreview(attachment.id)}
                      >
                        {t("attachments.preview")}
                      </button>
                      <button
                        class="secondary-button"
                        disabled={loading}
                        on:click={() => handleOpenAttachment(attachment.id)}
                      >
                        {t("attachments.open")}
                      </button>
                      <button
                        class="secondary-button"
                        disabled={loading}
                        on:click={() => handleRevealAttachment(attachment.id)}
                      >
                        {t("attachments.showInFolder")}
                      </button>
                      <button
                        class="secondary-button"
                        disabled={loading}
                        on:click={(event) => handleDeleteAttachment(event, attachment)}
                      >
                        {reportText("deleteAttachment")}
                      </button>
                    </div>
                  </div>
                  {#if expandedAttachmentPreviewId === attachment.id}
                    <div class="attachment-preview">
                      {#if attachmentPreviewLoadingId === attachment.id}
                        <p class="panel-note">{t("common.loading")}</p>
                      {:else if attachmentPreviewById[attachment.id]}
                        <div class="attachment-preview-header">
                          <div>
                            <strong
                              >{attachmentPreviewById[attachment.id]
                                .display_name}</strong
                            >
                            <p>
                              {formatBytes(
                                currentLocale,
                                attachmentPreviewById[attachment.id].byte_size,
                              )} ·
                              {attachmentPreviewById[attachment.id]
                                .media_type ?? "application/octet-stream"}
                            </p>
                          </div>
                        </div>
                        {#if attachmentPreviewReasonLabel(currentLocale, attachmentPreviewById[attachment.id])}
                          <p
                            class="panel-note"
                            class:warning-note={attachmentPreviewById[
                              attachment.id
                            ].reason === "binary_text"}
                          >
                            {attachmentPreviewReasonLabel(
                              currentLocale,
                              attachmentPreviewById[attachment.id],
                            )}
                          </p>
                        {/if}
                        {#if attachmentHasInlinePreview(attachmentPreviewById[attachment.id])}
                          {#if attachmentPreviewById[attachment.id].kind === "image" && attachmentPreviewById[attachment.id].data_url}
                            <img
                              class="attachment-preview-image"
                              alt={attachmentPreviewById[attachment.id]
                                .display_name}
                              src={attachmentPreviewById[attachment.id]
                                .data_url}
                            />
                          {:else if attachmentPreviewById[attachment.id].kind === "pdf" && attachmentPreviewById[attachment.id].data_url}
                            <PdfPreviewFrame
                              marker="attachment"
                              src={attachmentPreviewById[attachment.id]
                                .data_url}
                              title={attachmentPreviewById[attachment.id]
                                .display_name}
                            />
                          {:else if attachmentPreviewById[attachment.id].kind === "text" && attachmentPreviewById[attachment.id].text_content !== null}
                            <pre class="attachment-preview-text">
{attachmentPreviewById[attachment.id].text_content}</pre>
                            {#if attachmentPreviewById[attachment.id].truncated}
                              <p class="panel-note">
                                {t("attachments.previewTruncated")}
                              </p>
                            {/if}
                          {/if}
                        {/if}
                      {/if}
                    </div>
                  {/if}
                </div>
              {/each}
            {/if}
          </div>
        </article>

        <article class="panel">
          <p class="eyebrow">{t("templates.title")}</p>
          <div class="task-list compact">
            {#each projectTemplates as template}
              <div class="task-row">
                <div>
                  <strong
                    >{localizeTemplateName(
                      currentLocale,
                      template.id,
                      template.name,
                    )}</strong
                  >
                  <p>
                    {templateSectorLabel(currentLocale, template) ??
                      reportText("generalSector")} ·
                    {templateDescription(currentLocale, template) ??
                      reportText("noTemplateDescription")}
                  </p>
                </div>
              </div>
            {/each}
          </div>
        </article>
      </section>

      <section class="workspace-panel">
        <article class="panel">
          <p class="eyebrow">{t("transfer.importReportTitle")}</p>
          {#if lastImportResult}
            <div class="detail-grid">
              <div>
                <span>{t("transfer.project")}</span>
                <strong>{lastImportResult.project_name}</strong>
              </div>
              <div>
                <span>{t("transfer.appliedEntities")}</span>
                <strong
                  >{formatLocalizedNumber(
                    lastImportResult.applied_entity_count,
                  )}</strong
                >
              </div>
              <div>
                <span>{t("transfer.skippedEntities")}</span>
                <strong
                  >{formatLocalizedNumber(
                    lastImportResult.skipped_entity_count,
                  )}</strong
                >
              </div>
              <div>
                <span>{t("transfer.importedHistory")}</span>
                <strong
                  >{formatLocalizedNumber(
                    lastImportResult.imported_change_log_count,
                  )}</strong
                >
              </div>
              <div>
                <span>{t("transfer.resolvedEntities")}</span>
                <strong
                  >{formatLocalizedNumber(
                    lastImportResult.resolved_entity_count,
                  )}</strong
                >
              </div>
              <div>
                <span>{t("transfer.conflictCount")}</span>
                <strong
                  >{formatLocalizedNumber(
                    lastImportResult.conflicts.length,
                  )}</strong
                >
              </div>
            </div>
            {#if importReviewHandoffArtifact}
              <section class="selection-audit">
                <div class="report-card-header">
                  <div>
                    <strong>{t("transfer.handoffTitle")}</strong>
                    <p class="panel-note">
                      {t("transfer.handoffGuidance")}
                    </p>
                  </div>
                  <div class="row-actions">
                    <button
                      class="secondary-button"
                      type="button"
                      disabled={!importReviewHandoffSummaryText.trim()}
                      on:click={handleCopyImportReviewHandoffSummary}
                    >
                      {t("transfer.copyHandoffSummary")}
                    </button>
                    <button
                      type="button"
                      disabled={!importReviewHandoffOutputPath.trim() ||
                        loading}
                      on:click={handleExportImportReviewHandoff}
                    >
                      {t("transfer.exportHandoffJson")}
                    </button>
                    <OutputReceipt
                      locale={currentLocale}
                      feedback={outputFeedback.handoff ?? null}
                    />
                  </div>
                </div>
                <div class="path-picker">
                  <label>
                    {t("transfer.handoffOutputPath")}
                    <input
                      dir="ltr"
                      bind:value={importReviewHandoffOutputPath}
                      placeholder={suggestedImportReviewHandoffOutputPath}
                    />
                  </label>
                  <button
                    class="secondary-button"
                    type="button"
                    on:click={handleBrowseImportReviewHandoffOutputPath}
                  >
                    {t("common.browse")}
                  </button>
                </div>
                {#if importReviewHandoffSummaryCopied}
                  <p class="panel-note">
                    {t("transfer.handoffSummaryCopied")}
                  </p>
                {/if}
                {#if lastImportReviewHandoffExport}
                  <p class="panel-note">
                    <bdi dir="ltr">{lastImportReviewHandoffExport.path}</bdi> · {formatBytes(
                      currentLocale,
                      lastImportReviewHandoffExport.bytes_written,
                    )}
                  </p>
                {/if}
                <label>
                  {t("transfer.handoffSummaryLabel")}
                  <textarea
                    readonly
                    rows={importReviewHandoffSummaryRows}
                    aria-label={t("transfer.handoffSummaryLabel")}
                    bind:value={importReviewHandoffSummaryText}
                  ></textarea>
                </label>
              </section>
            {/if}
            {#if lastImportResult.conflicts.length === 0}
              <p class="panel-note">{t("transfer.importNoConflicts")}</p>
            {:else}
              <p class="panel-note warning-note">
                {t("transfer.importBlocked")}
              </p>
              <p class="panel-note">{t("transfer.importGuidance")}</p>
              <div class="resolution-toolbar">
                <div>
                  <strong>
                    {sharedText("selected", {
                      count: formatLocalizedNumber(resolvedImportConflictCount),
                      total: formatLocalizedNumber(
                        lastImportResult.conflicts.length,
                      ),
                    })}
                  </strong>
                  <p class="panel-note">
                    {#if resolvedImportConflictCount === lastImportResult.conflicts.length}
                      {t("transfer.resolutionReady")}
                    {:else}
                      {t("transfer.resolutionPending")}
                    {/if}
                  </p>
                </div>
                <div class="row-actions">
                  <div
                    class="segmented"
                    role="group"
                    aria-label={t("transfer.reviewModeLabel")}
                  >
                    <button
                      id={IMPORT_REVIEW_MODE_BUTTON_IDS.unresolved}
                      class:selected={importConflictVisibilityMode ===
                        "unresolved"}
                      type="button"
                      aria-pressed={importConflictVisibilityMode ===
                        "unresolved"}
                      on:click={() =>
                        handleSetImportConflictVisibilityMode("unresolved")}
                    >
                      {t("transfer.reviewUnresolvedOnly")}
                    </button>
                    <button
                      id={IMPORT_REVIEW_MODE_BUTTON_IDS.selected}
                      class:selected={importConflictVisibilityMode ===
                        "selected"}
                      type="button"
                      aria-pressed={importConflictVisibilityMode === "selected"}
                      on:click={() =>
                        handleSetImportConflictVisibilityMode("selected")}
                    >
                      {t("transfer.reviewSelectedOnly")}
                    </button>
                    <button
                      id={IMPORT_REVIEW_MODE_BUTTON_IDS.all}
                      class:selected={importConflictVisibilityMode === "all"}
                      type="button"
                      aria-pressed={importConflictVisibilityMode === "all"}
                      on:click={() =>
                        handleSetImportConflictVisibilityMode("all")}
                    >
                      {t("transfer.reviewAllConflicts")}
                    </button>
                  </div>
                  <button
                    id="import-review-reset-selections"
                    class="secondary-button"
                    type="button"
                    disabled={resolvedImportConflictCount === 0 || loading}
                    on:click={handleResetImportSelections}
                  >
                    {t("transfer.resetSelections")}
                  </button>
                  <button
                    class="secondary-button"
                    type="button"
                    on:click={clearImportReport}
                  >
                    {t("common.clear")}
                  </button>
                  <button
                    type="button"
                    disabled={pendingImportResolutions.length !==
                      lastImportResult.conflicts.length || loading}
                    on:click={handleApplyImportResolutions}
                  >
                    {t("transfer.applyResolutions")}
                  </button>
                </div>
              </div>
              <p class="visually-hidden" aria-live="polite">
                {importReviewStatusMessage}
              </p>
              {#if selectedImportResolutionStrategies.length > 0}
                <section class="selection-audit">
                  <div>
                    <strong>{t("transfer.selectionAuditTitle")}</strong>
                    <p class="panel-note">
                      {t("transfer.selectionAuditGuidance")}
                    </p>
                  </div>
                  <div class="selection-audit-chips">
                    {#each selectedImportResolutionStrategies as summary (summary.strategy)}
                      <span class="task-chip">
                        {formatLocalizedNumber(summary.count)}
                        {formatImportResolutionStrategyLabel(
                          currentLocale,
                          summary.strategy,
                        )}
                      </span>
                    {/each}
                  </div>
                </section>
              {/if}
              <section class="selection-audit">
                <div class="report-card-header">
                  <div>
                    <strong>{t("transfer.focusFiltersTitle")}</strong>
                    <p class="panel-note">
                      {t("transfer.focusFiltersGuidance")}
                    </p>
                  </div>
                  <div class="row-actions">
                    <span class="task-chip">
                      {formatLocalizedNumber(visibleImportConflictCount)} / {formatLocalizedNumber(
                        queuedImportConflictCount,
                      )}
                    </span>
                    <button
                      class="secondary-button"
                      type="button"
                      disabled={!hasImportConflictFocusFilters}
                      on:click={handleResetImportFocusFilters}
                    >
                      {t("transfer.resetFocusFilters")}
                    </button>
                  </div>
                </div>
                <div class="two-up">
                  <label>
                    {t("transfer.entityFilterLabel")}
                    <select
                      id="import-review-focus-entity"
                      bind:value={importConflictEntityTypeFilter}
                    >
                      {#each importConflictEntityTypeOptions as option (option.value)}
                        <option value={option.value}>
                          {importConflictEntityTypeFilterLabel(
                            currentLocale,
                            option.value,
                          )} ({formatLocalizedNumber(option.count)})
                        </option>
                      {/each}
                    </select>
                  </label>
                  <label>
                    {t("transfer.attachmentFilterLabel")}
                    <select
                      bind:value={importConflictAttachmentCapabilityFilter}
                    >
                      {#each importConflictAttachmentCapabilityOptions as option (option.value)}
                        <option value={option.value}>
                          {importConflictAttachmentCapabilityFilterLabel(
                            currentLocale,
                            option.value,
                          )} ({formatLocalizedNumber(option.count)})
                        </option>
                      {/each}
                    </select>
                  </label>
                </div>
              </section>
              {#if queuedImportConflictCount > 0 && visibleImportConflictCount === 0}
                <section class="conflict-group">
                  <p class="panel-note">
                    {t("transfer.focusFilterEmpty")}
                  </p>
                  <div class="row-actions">
                    <button
                      class="secondary-button"
                      type="button"
                      on:click={handleResetImportFocusFilters}
                    >
                      {t("transfer.resetFocusFilters")}
                    </button>
                    <button
                      class="secondary-button"
                      type="button"
                      on:click={() =>
                        handleSetImportConflictVisibilityMode("all")}
                    >
                      {t("transfer.reviewAllConflicts")}
                    </button>
                  </div>
                </section>
              {:else if importConflictVisibilityMode !== "all" && visibleImportConflictCount === 0}
                <section class="conflict-group">
                  <p class="panel-note">
                    {#if importConflictVisibilityMode === "unresolved"}
                      {t("transfer.unresolvedReviewComplete")}
                    {:else}
                      {t("transfer.selectedReviewEmpty")}
                    {/if}
                  </p>
                  <div class="row-actions">
                    {#if importConflictVisibilityMode === "unresolved"}
                      <button
                        class="secondary-button"
                        type="button"
                        on:click={() =>
                          handleSetImportConflictVisibilityMode("selected")}
                      >
                        {t("transfer.reviewSelectedOnly")}
                      </button>
                      <button
                        class="secondary-button"
                        type="button"
                        disabled={resolvedImportConflictCount === 0 || loading}
                        on:click={handleResetImportSelections}
                      >
                        {t("transfer.resetSelections")}
                      </button>
                    {:else}
                      <button
                        class="secondary-button"
                        type="button"
                        on:click={() =>
                          handleSetImportConflictVisibilityMode("unresolved")}
                      >
                        {t("transfer.reviewUnresolvedOnly")}
                      </button>
                    {/if}
                    <button
                      class="secondary-button"
                      type="button"
                      on:click={() =>
                        handleSetImportConflictVisibilityMode("all")}
                    >
                      {t("transfer.reviewAllConflicts")}
                    </button>
                  </div>
                </section>
              {:else}
                <div class="conflict-groups">
                  {#each importConflictGroups as group}
                    <section
                      class="conflict-group"
                      aria-labelledby={importConflictReasonHeadingId(
                        group.reason,
                      )}
                    >
                      <div class="report-card-header">
                        <div>
                          <h3 id={importConflictReasonHeadingId(group.reason)}>
                            {translateImportConflictReason(
                              currentLocale,
                              group.reason,
                            )}
                          </h3>
                          <p class="panel-note">
                            {translateImportConflictGuidance(
                              currentLocale,
                              group.reason,
                            )}
                          </p>
                          <p class="panel-note">
                            {sharedText("unresolved", {
                              count: formatLocalizedNumber(
                                hasImportConflictFocusFilters
                                  ? focusScopedUnresolvedGroupCount(group)
                                  : group.unresolvedCount,
                              ),
                            })}
                            {#if (hasImportConflictFocusFilters ? focusScopedResolvedGroupCount(group) : group.resolvedCount) > 0}
                              · {sharedText("inGroup", {
                                count: formatLocalizedNumber(
                                  hasImportConflictFocusFilters
                                    ? focusScopedResolvedGroupCount(group)
                                    : group.resolvedCount,
                                ),
                              })}
                            {/if}
                          </p>
                          {#if group.hybridAttachmentCount > 0 && importConflictVisibilityMode !== "selected"}
                            <p class="panel-note">
                              {t("transfer.bulkHybridAttachmentHint")}
                            </p>
                          {/if}
                        </div>
                        <div
                          class="conflict-group-actions"
                          role="group"
                          aria-label={`${translateImportConflictReason(
                            currentLocale,
                            group.reason,
                          )} ${t("transfer.groupActionsLabel")}`}
                        >
                          <span class="task-chip">
                            {#if importConflictVisibilityMode === "all"}
                              {formatLocalizedNumber(group.count)}
                            {:else}
                              {formatLocalizedNumber(group.count)} / {formatLocalizedNumber(
                                group.totalCount,
                              )}
                            {/if}
                          </span>
                          <button
                            class="secondary-button"
                            type="button"
                            disabled={(hasImportConflictFocusFilters
                              ? focusScopedResolvedGroupCount(group)
                              : group.resolvedCount) === 0 || loading}
                            on:click={() => handleClearResolutionGroup(group)}
                          >
                            {t("transfer.clearGroupSelections")}
                          </button>
                          {#if importConflictVisibilityMode !== "selected"}
                            <button
                              class="secondary-button"
                              type="button"
                              on:click={() =>
                                handleApplyResolutionGroup(group, "keep_local")}
                            >
                              {t("transfer.keepLocal")}
                            </button>
                            {#if group.hybridAttachmentCount > 0}
                              <button
                                class="secondary-button"
                                type="button"
                                on:click={() =>
                                  handleApplyResolutionGroup(
                                    group,
                                    "keep_local_file",
                                  )}
                              >
                                {t("transfer.keepLocalFile")}
                              </button>
                              <button
                                class="secondary-button"
                                type="button"
                                on:click={() =>
                                  handleApplyResolutionGroup(
                                    group,
                                    "use_incoming_file",
                                  )}
                              >
                                {t("transfer.useIncomingFile")}
                              </button>
                            {/if}
                            <button
                              class="secondary-button"
                              type="button"
                              on:click={() =>
                                handleApplyResolutionGroup(
                                  group,
                                  "use_incoming",
                                )}
                            >
                              {t("transfer.useIncoming")}
                            </button>
                          {/if}
                        </div>
                      </div>
                      <div class="task-list compact">
                        {#each group.conflicts as conflict}
                          {@const selectedStrategy =
                            importResolutionSelections[
                              conflictResolutionKey(conflict)
                            ]}
                          {@const conflictKey = conflictResolutionKey(conflict)}
                          <article class="conflict-item">
                            <div class="task-row">
                              <div class="task-primary">
                                <strong>
                                  {importConflictDisplayName(
                                    currentLocale,
                                    conflict,
                                  )}
                                </strong>
                                <p class="task-meta">
                                  {translateImportConflictEntityType(
                                    currentLocale,
                                    conflict.entity_type,
                                  )} · {conflict.entity_id}
                                </p>
                                <p>
                                  {formatImportConflictVersions(
                                    currentLocale,
                                    conflict,
                                  )}
                                </p>
                                {#if selectedStrategy}
                                  <p class="task-meta">
                                    <span class="task-chip">
                                      {formatImportResolutionStrategyLabel(
                                        currentLocale,
                                        selectedStrategy,
                                      )}
                                    </span>
                                  </p>
                                {/if}
                              </div>
                              <div
                                class="segmented conflict-actions"
                                role="group"
                                aria-label={`${importConflictAccessibleLabel(
                                  currentLocale,
                                  conflict,
                                )} ${t("transfer.conflictActionsLabel")}`}
                              >
                                <button
                                  data-import-conflict-primary={conflictKey}
                                  data-import-conflict-action={`${conflictKey}:keep_local`}
                                  class:selected={selectedStrategy ===
                                    "keep_local"}
                                  aria-pressed={selectedStrategy ===
                                    "keep_local"}
                                  type="button"
                                  aria-label={`${t("transfer.keepLocal")}: ${importConflictAccessibleLabel(
                                    currentLocale,
                                    conflict,
                                  )}`}
                                  on:click={() =>
                                    handleSelectImportResolution(
                                      conflict,
                                      "keep_local",
                                    )}
                                >
                                  {t("transfer.keepLocal")}
                                </button>
                                {#if attachmentConflictSupportsHybridResolution(conflict)}
                                  <button
                                    data-import-conflict-action={`${conflictKey}:keep_local_file`}
                                    class:selected={selectedStrategy ===
                                      "keep_local_file"}
                                    aria-pressed={selectedStrategy ===
                                      "keep_local_file"}
                                    type="button"
                                    aria-label={`${t("transfer.keepLocalFile")}: ${importConflictAccessibleLabel(
                                      currentLocale,
                                      conflict,
                                    )}`}
                                    on:click={() =>
                                      handleSelectImportResolution(
                                        conflict,
                                        "keep_local_file",
                                      )}
                                  >
                                    {t("transfer.keepLocalFile")}
                                  </button>
                                  <button
                                    data-import-conflict-action={`${conflictKey}:use_incoming_file`}
                                    class:selected={selectedStrategy ===
                                      "use_incoming_file"}
                                    aria-pressed={selectedStrategy ===
                                      "use_incoming_file"}
                                    type="button"
                                    aria-label={`${t("transfer.useIncomingFile")}: ${importConflictAccessibleLabel(
                                      currentLocale,
                                      conflict,
                                    )}`}
                                    on:click={() =>
                                      handleSelectImportResolution(
                                        conflict,
                                        "use_incoming_file",
                                      )}
                                  >
                                    {t("transfer.useIncomingFile")}
                                  </button>
                                {/if}
                                <button
                                  data-import-conflict-action={`${conflictKey}:use_incoming`}
                                  class:selected={selectedStrategy ===
                                    "use_incoming"}
                                  aria-pressed={selectedStrategy ===
                                    "use_incoming"}
                                  type="button"
                                  aria-label={`${t("transfer.useIncoming")}: ${importConflictAccessibleLabel(
                                    currentLocale,
                                    conflict,
                                  )}`}
                                  on:click={() =>
                                    handleSelectImportResolution(
                                      conflict,
                                      "use_incoming",
                                    )}
                                >
                                  {t("transfer.useIncoming")}
                                </button>
                                {#if selectedStrategy}
                                  <button
                                    data-import-conflict-clear={conflictKey}
                                    class="secondary-button"
                                    type="button"
                                    disabled={loading}
                                    aria-label={`${t("transfer.clearSelection")}: ${importConflictAccessibleLabel(
                                      currentLocale,
                                      conflict,
                                    )}`}
                                    on:click={() =>
                                      handleClearImportResolution(conflict)}
                                  >
                                    {t("transfer.clearSelection")}
                                  </button>
                                {/if}
                              </div>
                            </div>
                            {#if hasImportConflictDetails(conflict)}
                              <details
                                class="conflict-details"
                                id={importConflictDetailsId(conflict)}
                              >
                                <summary
                                  aria-label={`${t("transfer.viewDetails")}: ${importConflictAccessibleLabel(
                                    currentLocale,
                                    conflict,
                                  )}`}
                                >
                                  {t("transfer.viewDetails")}
                                </summary>
                                {#if conflict.field_diffs.length === 0}
                                  <p class="panel-note">
                                    {t("transfer.detailsEmpty")}
                                  </p>
                                {:else}
                                  <div class="conflict-diff-list">
                                    {#each conflict.field_diffs as diff}
                                      <div class="conflict-diff-row">
                                        <strong class="conflict-diff-field">
                                          {formatImportConflictFieldLabel(
                                            currentLocale,
                                            diff,
                                          )}
                                        </strong>
                                        <div class="conflict-diff-side">
                                          <span>{t("transfer.localValue")}</span
                                          >
                                          <p>
                                            {formatImportConflictFieldValue(
                                              currentLocale,
                                              diff.field,
                                              conflict.entity_type,
                                              diff.local_value,
                                              conflict.local_operation,
                                            )}
                                          </p>
                                        </div>
                                        <div class="conflict-diff-side">
                                          <span
                                            >{t("transfer.incomingValue")}</span
                                          >
                                          <p>
                                            {formatImportConflictFieldValue(
                                              currentLocale,
                                              diff.field,
                                              conflict.entity_type,
                                              diff.incoming_value,
                                              conflict.incoming_operation,
                                            )}
                                          </p>
                                        </div>
                                      </div>
                                    {/each}
                                  </div>
                                {/if}
                                {#if canFocusImportConflict(conflict) || conflictHasLocalAttachment(conflict) || conflictHasIncomingAttachment(conflict)}
                                  <div
                                    class="conflict-details-actions"
                                    role="group"
                                    aria-label={`${importConflictAccessibleLabel(
                                      currentLocale,
                                      conflict,
                                    )} ${t("transfer.detailsActionsLabel")}`}
                                  >
                                    {#if canFocusImportConflict(conflict)}
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        disabled={loading}
                                        aria-label={`${t("transfer.focusRecord")}: ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleFocusImportConflict(
                                            conflict,
                                          )}
                                      >
                                        {t("transfer.focusRecord")}
                                      </button>
                                    {/if}
                                    {#if conflictHasLocalAttachment(conflict) && conflictHasIncomingAttachment(conflict)}
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        aria-controls={importConflictComparePreviewId(
                                          conflict,
                                        )}
                                        aria-expanded={isComparingImportConflictAttachments(
                                          conflict,
                                        )}
                                        disabled={loading ||
                                          conflictLocalPreviewLoadingId ===
                                            conflict.entity_id ||
                                          conflictIncomingPreviewLoadingId ===
                                            conflict.entity_id}
                                        aria-label={`${t("transfer.compareVersions")}: ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleToggleImportConflictAttachmentCompare(
                                            conflict,
                                          )}
                                      >
                                        {t("transfer.compareVersions")}
                                      </button>
                                    {/if}
                                    {#if conflictHasLocalAttachment(conflict)}
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        aria-controls={importConflictLocalPreviewId(
                                          conflict,
                                        )}
                                        aria-expanded={expandedConflictLocalPreviewId ===
                                          conflict.entity_id ||
                                          isComparingImportConflictAttachments(
                                            conflict,
                                          )}
                                        disabled={loading ||
                                          conflictLocalPreviewLoadingId ===
                                            conflict.entity_id}
                                        aria-label={`${t("attachments.preview")} (${t(
                                          "transfer.localVersion",
                                        )}): ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleToggleImportConflictLocalPreview(
                                            conflict,
                                          )}
                                      >
                                        {t("attachments.preview")} ({t(
                                          "transfer.localVersion",
                                        )})
                                      </button>
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        disabled={loading}
                                        aria-label={`${t("attachments.open")} (${t(
                                          "transfer.localVersion",
                                        )}): ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleOpenLocalImportConflictAttachment(
                                            conflict,
                                          )}
                                      >
                                        {t("attachments.open")} ({t(
                                          "transfer.localVersion",
                                        )})
                                      </button>
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        disabled={loading}
                                        aria-label={`${t("attachments.showInFolder")} (${t(
                                          "transfer.localVersion",
                                        )}): ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleRevealLocalImportConflictAttachment(
                                            conflict,
                                          )}
                                      >
                                        {t("attachments.showInFolder")} ({t(
                                          "transfer.localVersion",
                                        )})
                                      </button>
                                    {/if}
                                    {#if conflictHasIncomingAttachment(conflict)}
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        aria-controls={importConflictIncomingPreviewId(
                                          conflict,
                                        )}
                                        aria-expanded={expandedConflictIncomingPreviewId ===
                                          conflict.entity_id ||
                                          isComparingImportConflictAttachments(
                                            conflict,
                                          )}
                                        disabled={loading ||
                                          conflictIncomingPreviewLoadingId ===
                                            conflict.entity_id}
                                        aria-label={`${t("attachments.preview")} (${t(
                                          "transfer.incomingVersion",
                                        )}): ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleToggleImportConflictIncomingPreview(
                                            conflict,
                                          )}
                                      >
                                        {t("attachments.preview")} ({t(
                                          "transfer.incomingVersion",
                                        )})
                                      </button>
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        disabled={loading}
                                        aria-label={`${t("attachments.open")} (${t(
                                          "transfer.incomingVersion",
                                        )}): ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleOpenIncomingImportConflictAttachment(
                                            conflict,
                                          )}
                                      >
                                        {t("attachments.open")} ({t(
                                          "transfer.incomingVersion",
                                        )})
                                      </button>
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        disabled={loading}
                                        aria-label={`${t("attachments.showSourceBundle")} (${t(
                                          "transfer.incomingVersion",
                                        )}): ${importConflictAccessibleLabel(
                                          currentLocale,
                                          conflict,
                                        )}`}
                                        on:click={() =>
                                          void handleRevealIncomingImportConflictAttachment(
                                            conflict,
                                          )}
                                      >
                                        {t("attachments.showSourceBundle")} ({t(
                                          "transfer.incomingVersion",
                                        )})
                                      </button>
                                    {/if}
                                  </div>
                                {/if}
                                {#if isComparingImportConflictAttachments(conflict)}
                                  <div
                                    class="attachment-compare"
                                    id={importConflictComparePreviewId(
                                      conflict,
                                    )}
                                  >
                                    {#if importConflictAttachmentSummaryKey(conflict)}
                                      <p
                                        class="panel-note"
                                        class:warning-note={summarizeAttachmentConflict(
                                          conflict,
                                        ) === "content_changed"}
                                      >
                                        {importConflictAttachmentSummaryText(
                                          conflict,
                                        )}
                                      </p>
                                    {/if}
                                    {#if conflict.field_diffs.length > 0}
                                      <div class="attachment-compare-fields">
                                        {#each conflict.field_diffs as diff}
                                          <span class="task-chip">
                                            {formatImportConflictFieldLabel(
                                              currentLocale,
                                              diff,
                                            )}
                                          </span>
                                        {/each}
                                      </div>
                                    {/if}
                                    <div class="attachment-compare-grid">
                                      <div
                                        class="attachment-preview conflict-preview"
                                        id={importConflictLocalPreviewId(
                                          conflict,
                                        )}
                                      >
                                        {#if conflictLocalPreviewLoadingId === conflict.entity_id}
                                          <p class="panel-note">
                                            {t("common.loading")}
                                          </p>
                                        {:else if conflictLocalPreviewById[conflict.entity_id]}
                                          <div
                                            class="attachment-preview-header"
                                          >
                                            <div>
                                              <strong
                                                >{conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ].display_name}</strong
                                              >
                                              <p>
                                                {t("transfer.localVersion")} ·
                                                {formatBytes(
                                                  currentLocale,
                                                  conflictLocalPreviewById[
                                                    conflict.entity_id
                                                  ].byte_size,
                                                )} ·
                                                {conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ].media_type ??
                                                  "application/octet-stream"}
                                              </p>
                                            </div>
                                          </div>
                                          {#if attachmentPreviewReasonLabel(currentLocale, conflictLocalPreviewById[conflict.entity_id])}
                                            <p
                                              class="panel-note"
                                              class:warning-note={conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].reason === "binary_text"}
                                            >
                                              {attachmentPreviewReasonLabel(
                                                currentLocale,
                                                conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ],
                                              )}
                                            </p>
                                          {/if}
                                          {#if attachmentHasInlinePreview(conflictLocalPreviewById[conflict.entity_id])}
                                            {#if conflictLocalPreviewById[conflict.entity_id].kind === "image" && conflictLocalPreviewById[conflict.entity_id].data_url}
                                              <img
                                                class="attachment-preview-image"
                                                alt={conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ].display_name}
                                                src={conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ].data_url}
                                              />
                                            {:else if conflictLocalPreviewById[conflict.entity_id].kind === "pdf" && conflictLocalPreviewById[conflict.entity_id].data_url}
                                              <PdfPreviewFrame
                                                marker="conflict-local-grouped"
                                                src={conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ].data_url}
                                                title={conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ].display_name}
                                              />
                                            {:else if conflictLocalPreviewById[conflict.entity_id].kind === "text" && conflictLocalPreviewById[conflict.entity_id].text_content !== null}
                                              <pre
                                                class="attachment-preview-text">
{conflictLocalPreviewById[conflict.entity_id].text_content}</pre>
                                              {#if conflictLocalPreviewById[conflict.entity_id].truncated}
                                                <p class="panel-note">
                                                  {t(
                                                    "attachments.previewTruncated",
                                                  )}
                                                </p>
                                              {/if}
                                            {/if}
                                          {/if}
                                        {/if}
                                      </div>
                                      <div
                                        class="attachment-preview conflict-preview"
                                        id={importConflictIncomingPreviewId(
                                          conflict,
                                        )}
                                      >
                                        {#if conflictIncomingPreviewLoadingId === conflict.entity_id}
                                          <p class="panel-note">
                                            {t("common.loading")}
                                          </p>
                                        {:else if conflictIncomingPreviewById[conflict.entity_id]}
                                          <div
                                            class="attachment-preview-header"
                                          >
                                            <div>
                                              <strong
                                                >{conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ].display_name}</strong
                                              >
                                              <p>
                                                {t("transfer.incomingVersion")} ·
                                                {formatBytes(
                                                  currentLocale,
                                                  conflictIncomingPreviewById[
                                                    conflict.entity_id
                                                  ].byte_size,
                                                )} ·
                                                {conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ].media_type ??
                                                  "application/octet-stream"}
                                              </p>
                                            </div>
                                          </div>
                                          {#if attachmentPreviewReasonLabel(currentLocale, conflictIncomingPreviewById[conflict.entity_id])}
                                            <p
                                              class="panel-note"
                                              class:warning-note={conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].reason === "binary_text"}
                                            >
                                              {attachmentPreviewReasonLabel(
                                                currentLocale,
                                                conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ],
                                              )}
                                            </p>
                                          {/if}
                                          {#if attachmentHasInlinePreview(conflictIncomingPreviewById[conflict.entity_id])}
                                            {#if conflictIncomingPreviewById[conflict.entity_id].kind === "image" && conflictIncomingPreviewById[conflict.entity_id].data_url}
                                              <img
                                                class="attachment-preview-image"
                                                alt={conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ].display_name}
                                                src={conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ].data_url}
                                              />
                                            {:else if conflictIncomingPreviewById[conflict.entity_id].kind === "pdf" && conflictIncomingPreviewById[conflict.entity_id].data_url}
                                              <PdfPreviewFrame
                                                marker="conflict-incoming-grouped"
                                                src={conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ].data_url}
                                                title={conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ].display_name}
                                              />
                                            {:else if conflictIncomingPreviewById[conflict.entity_id].kind === "text" && conflictIncomingPreviewById[conflict.entity_id].text_content !== null}
                                              <pre
                                                class="attachment-preview-text">
{conflictIncomingPreviewById[conflict.entity_id].text_content}</pre>
                                              {#if conflictIncomingPreviewById[conflict.entity_id].truncated}
                                                <p class="panel-note">
                                                  {t(
                                                    "attachments.previewTruncated",
                                                  )}
                                                </p>
                                              {/if}
                                            {/if}
                                          {/if}
                                        {/if}
                                      </div>
                                    </div>
                                  </div>
                                {:else}
                                  {#if expandedConflictLocalPreviewId === conflict.entity_id}
                                    <div
                                      class="attachment-preview conflict-preview"
                                      id={importConflictLocalPreviewId(
                                        conflict,
                                      )}
                                    >
                                      {#if conflictLocalPreviewLoadingId === conflict.entity_id}
                                        <p class="panel-note">
                                          {t("common.loading")}
                                        </p>
                                      {:else if conflictLocalPreviewById[conflict.entity_id]}
                                        <div class="attachment-preview-header">
                                          <div>
                                            <strong
                                              >{conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].display_name}</strong
                                            >
                                            <p>
                                              {t("transfer.localVersion")} ·
                                              {formatBytes(
                                                currentLocale,
                                                conflictLocalPreviewById[
                                                  conflict.entity_id
                                                ].byte_size,
                                              )} ·
                                              {conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].media_type ??
                                                "application/octet-stream"}
                                            </p>
                                          </div>
                                        </div>
                                        {#if attachmentPreviewReasonLabel(currentLocale, conflictLocalPreviewById[conflict.entity_id])}
                                          <p
                                            class="panel-note"
                                            class:warning-note={conflictLocalPreviewById[
                                              conflict.entity_id
                                            ].reason === "binary_text"}
                                          >
                                            {attachmentPreviewReasonLabel(
                                              currentLocale,
                                              conflictLocalPreviewById[
                                                conflict.entity_id
                                              ],
                                            )}
                                          </p>
                                        {/if}
                                        {#if attachmentHasInlinePreview(conflictLocalPreviewById[conflict.entity_id])}
                                          {#if conflictLocalPreviewById[conflict.entity_id].kind === "image" && conflictLocalPreviewById[conflict.entity_id].data_url}
                                            <img
                                              class="attachment-preview-image"
                                              alt={conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].display_name}
                                              src={conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].data_url}
                                            />
                                          {:else if conflictLocalPreviewById[conflict.entity_id].kind === "pdf" && conflictLocalPreviewById[conflict.entity_id].data_url}
                                            <PdfPreviewFrame
                                              marker="conflict-local-flat"
                                              src={conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].data_url}
                                              title={conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].display_name}
                                            />
                                          {:else if conflictLocalPreviewById[conflict.entity_id].kind === "text" && conflictLocalPreviewById[conflict.entity_id].text_content !== null}
                                            <pre
                                              class="attachment-preview-text">
{conflictLocalPreviewById[conflict.entity_id].text_content}</pre>
                                            {#if conflictLocalPreviewById[conflict.entity_id].truncated}
                                              <p class="panel-note">
                                                {t(
                                                  "attachments.previewTruncated",
                                                )}
                                              </p>
                                            {/if}
                                          {/if}
                                        {/if}
                                      {/if}
                                    </div>
                                  {/if}
                                  {#if expandedConflictIncomingPreviewId === conflict.entity_id}
                                    <div
                                      class="attachment-preview conflict-preview"
                                      id={importConflictIncomingPreviewId(
                                        conflict,
                                      )}
                                    >
                                      {#if conflictIncomingPreviewLoadingId === conflict.entity_id}
                                        <p class="panel-note">
                                          {t("common.loading")}
                                        </p>
                                      {:else if conflictIncomingPreviewById[conflict.entity_id]}
                                        <div class="attachment-preview-header">
                                          <div>
                                            <strong
                                              >{conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].display_name}</strong
                                            >
                                            <p>
                                              {t("transfer.incomingVersion")} ·
                                              {formatBytes(
                                                currentLocale,
                                                conflictIncomingPreviewById[
                                                  conflict.entity_id
                                                ].byte_size,
                                              )} ·
                                              {conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].media_type ??
                                                "application/octet-stream"}
                                            </p>
                                          </div>
                                        </div>
                                        {#if attachmentPreviewReasonLabel(currentLocale, conflictIncomingPreviewById[conflict.entity_id])}
                                          <p
                                            class="panel-note"
                                            class:warning-note={conflictIncomingPreviewById[
                                              conflict.entity_id
                                            ].reason === "binary_text"}
                                          >
                                            {attachmentPreviewReasonLabel(
                                              currentLocale,
                                              conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ],
                                            )}
                                          </p>
                                        {/if}
                                        {#if attachmentHasInlinePreview(conflictIncomingPreviewById[conflict.entity_id])}
                                          {#if conflictIncomingPreviewById[conflict.entity_id].kind === "image" && conflictIncomingPreviewById[conflict.entity_id].data_url}
                                            <img
                                              class="attachment-preview-image"
                                              alt={conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].display_name}
                                              src={conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].data_url}
                                            />
                                          {:else if conflictIncomingPreviewById[conflict.entity_id].kind === "pdf" && conflictIncomingPreviewById[conflict.entity_id].data_url}
                                            <PdfPreviewFrame
                                              marker="conflict-incoming-flat"
                                              src={conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].data_url}
                                              title={conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].display_name}
                                            />
                                          {:else if conflictIncomingPreviewById[conflict.entity_id].kind === "text" && conflictIncomingPreviewById[conflict.entity_id].text_content !== null}
                                            <pre
                                              class="attachment-preview-text">
{conflictIncomingPreviewById[conflict.entity_id].text_content}</pre>
                                            {#if conflictIncomingPreviewById[conflict.entity_id].truncated}
                                              <p class="panel-note">
                                                {t(
                                                  "attachments.previewTruncated",
                                                )}
                                              </p>
                                            {/if}
                                          {/if}
                                        {/if}
                                      {/if}
                                    </div>
                                  {/if}
                                {/if}
                              </details>
                            {/if}
                          </article>
                        {/each}
                      </div>
                    </section>
                  {/each}
                </div>
              {/if}
            {/if}
          {:else}
            <p class="empty">{t("transfer.importEmpty")}</p>
          {/if}
        </article>
      </section>

      <section class="workspace-panel">
        <article class="panel" inert={savingDraft === "team"}>
          <h2 class="eyebrow jump-target" id="workspace-team" tabindex="-1">{projectText("teamMembers")}</h2>
          <div class="two-up">
            <label>
              {projectText("name")}
              <input dir="auto" bind:value={teamMemberName} />
            </label>
            <label>
              {projectText("email")}
              <input bind:value={teamMemberEmail} />
            </label>
          </div>
          <div class="two-up">
            <label>
              {projectText("role")}
              <select bind:value={teamMemberRole}>
                <option value="member"
                  >{enumLabel(currentLocale, "role", "member")}</option
                >
                <option value="manager"
                  >{enumLabel(currentLocale, "role", "manager")}</option
                >
                <option value="viewer"
                  >{enumLabel(currentLocale, "role", "viewer")}</option
                >
                <option value="admin"
                  >{enumLabel(currentLocale, "role", "admin")}</option
                >
              </select>
            </label>
            <label>
              {projectText("color")}
              <input bind:value={teamMemberColor} type="color" />
            </label>
          </div>
          <button disabled={loading} on:click={handleCreateTeamMember}
            >{projectText("addMember")}</button
          >
          <div class="task-list compact">
            {#each teamMembers as member}
              <div class="task-row">
                <div>
                  <strong><bdi>{member.name}</bdi></strong>
                  <p>
                    {enumLabel(currentLocale, "role", member.role)} ·
                    <bdi>{member.email ?? projectText("noEmail")}</bdi>
                  </p>
                </div>
                <button disabled={loading} on:click={(event) => handleDeleteTeamMember(event, member)}
                  >{projectText("delete")}</button
                >
              </div>
            {/each}
          </div>
        </article>

        <article class="panel" inert={savingDraft === "label"}>
          <p class="eyebrow">{projectText("labels")}</p>
          <div class="two-up">
            <label>
              {projectText("name")}
              <input dir="auto" bind:value={labelName} />
            </label>
            <label>
              {projectText("color")}
              <input bind:value={labelColor} type="color" />
            </label>
          </div>
          <button disabled={loading} on:click={handleCreateLabel}
            >{projectText("addLabel")}</button
          >
          <div class="task-list compact">
            {#each visibleLabels as label}
              <div class="task-row">
                <div>
                  <strong><bdi>{label.name}</bdi></strong>
                  <p>
                    <bdi>{label.color}</bdi>
                    · {projectText(
                      label.project_id ? "projectScope" : "workspaceScope",
                    )}
                  </p>
                </div>
                <button disabled={loading} on:click={(event) => handleDeleteLabel(event, label)}
                  >{projectText("delete")}</button
                >
              </div>
            {/each}
          </div>
        </article>

        <article class="panel" inert={savingDraft === "milestone"}>
          <h2 class="eyebrow jump-target" id="project-milestones" tabindex="-1">{projectText("milestones")}</h2>
          {#if projectCompleted}
            <p class="panel-note">{completion("reopenHint")}</p>
          {:else}
          <label>
            {projectText("title")}
            <input dir="auto" bind:value={milestoneTitle} />
          </label>
          <div class="two-up">
            <label>
              {projectText("dueDate")}
              <input {...fieldState("milestone-due", setupIssue)} bind:value={milestoneDueDate} type="date" />
            </label>
            <label>
              {projectText("status")}
              <select bind:value={milestoneStatus}>
                <option value="pending"
                  >{enumLabel(
                    currentLocale,
                    "milestoneStatus",
                    "pending",
                  )}</option
                >
                <option value="done"
                  >{enumLabel(currentLocale, "milestoneStatus", "done")}</option
                >
              </select>
            </label>
          </div>
          {@render fieldError("milestone-due")}
          <button
            disabled={loading || !selectedProjectId}
            on:click={handleCreateMilestone}
          >
            {projectText("addMilestone")}
          </button>
          {/if}
          <div class="task-list compact">
            {#each visibleMilestones as milestone (milestone.id)}
              <div class="task-row">
                <div>
                  <strong><bdi>{milestone.title}</bdi></strong>
                  <p>
                    {enumLabel(
                      currentLocale,
                      "milestoneStatus",
                      milestone.status,
                    )} · {formatDueDate(milestone.due_date, currentLocale)}
                  </p>
                </div>
                {#if !projectCompleted}
                  <div class="row-actions">
                    <button
                      disabled={loading || !!setupRefresh}
                      on:click={() => changeMilestoneCompletion(milestone)}
                    >{completion(milestone.status === "done" ? "reopenMilestone" : "completeMilestone")}</button>
                    <button class="secondary-button" disabled={loading} on:click={(event) => handleDeleteMilestone(event, milestone)}
                      >{projectText("delete")}</button
                    >
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </article>
      </section>
    {/if}
  </main>
  <div class="visually-hidden" role="status" aria-atomic="true">
    {#if progressReceipt}
      {completion(progressReceipt.kind)} · <bdi>{progressReceipt.name}</bdi>
    {/if}
  </div>
</div>
