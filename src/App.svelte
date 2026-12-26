<script lang="ts">
  import { onMount, tick } from "svelte";
  import { version } from "../package.json";

  import UpdaterPanel from "./lib/UpdaterPanel.svelte";
  import OverviewCards from "./lib/OverviewCards.svelte";
  import PdfPreviewFrame from "./lib/PdfPreviewFrame.svelte";
  import WorkspaceHero from "./lib/WorkspaceHero.svelte";
  import BackupRecovery from "./lib/BackupRecovery.svelte";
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
    revealAttachment,
    revealImportConflictAttachment,
    restartForUpdate,
    resumeTimer,
    searchTasks,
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
  let searchResults: TaskSummary[] = [];
  let teamMembers: TeamMemberSummary[] = [];
  let labels: LabelSummary[] = [];
  let milestones: MilestoneSummary[] = [];
  let projectDashboardSummary: ProjectDashboard | null = null;
  let projectReportSummary: ProjectReportSnapshot | null = null;
  let reportLocale: SupportedLocale = "en";
  let projectBudgetSummary: ProjectBudgetSnapshot | null = null;
  let recurringTaskRules: RecurringTaskRuleSummary[] = [];
  let workspaceTimer: TimerStateSummary | null = null;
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
  // Async results can outlive the workspace, attachment list, or review that requested them.
  let workspaceGeneration = 0;
  let attachmentPreviewGeneration = 0;
  let importReviewGeneration = 0;
  let updaterStatusSummary: UpdaterStatusSummary | null = null;
  let availableUpdate: AvailableUpdateSummary | null = null;
  let updaterPhase: UpdaterPhase = "idle";
  let updaterChecked = false;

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
  let budgetExpenseSpentOn = currentLocalIsoDate();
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
  let recurrenceNextRunDate = currentLocalIsoDate();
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
  let backupReceiptGeneration = 0;
  let backupRecordingFailed = false;
  let backupInput: HTMLInputElement;
  let recoveryPanel: BackupRecovery;
  let reminderNow = Date.now();
  $: reminder = backupReminder(appSettings, reminderNow);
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
  let importReviewHandoffOutputPath = "";
  let lastImportResult: ImportProjectBundleResult | null = null;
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
  $: sharedText = bindCatalog(SHARED, currentLocale);
  $: projectText = bindCatalog(PROJECTS, currentLocale);
  $: taskText = bindCatalog(TASKS, currentLocale);
  $: planText = bindCatalog(PLANNING, currentLocale);
  $: reportText = bindCatalog(REPORTS, currentLocale);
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
  let appLockEnabled = false;
  let appLockPin = "";
  let currentAppLockPin = "";
  let unlockPin = "";
  let ganttDragState: {
    taskId: string;
    mode: GanttDragMode;
    originX: number;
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
  function currentCalendarWorkCalendar() {
    return currentProjectSchedule ? currentProjectSchedule.work_calendar : null;
  }
  let calendarModel = buildCalendarMonth(
    [],
    [],
    [],
    taskFilters,
    calendarMonthAnchor,
    currentCalendarWorkCalendar(),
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
    dependencySuccessorId = selectedTaskId;
  }
  $: taskFilters = {
    assigneeId: assigneeFilter,
    status: statusFilter,
    searchIds: activeSearchQuery
      ? new Set(searchResults.map((task) => task.id))
      : null,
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
              ganttZoom,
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
    currentCalendarWorkCalendar(),
    currentLocale,
  );
  $: calendarWeekdayLabels = buildCalendarWeekdayLabels(currentLocale);
  $: if (
    currentProjectSchedule &&
    currentProjectSchedule.project_id === selectedProjectId
  ) {
    const calendar = currentProjectSchedule.work_calendar;
    calendarNameEdit = calendar.is_default ? null : calendar.name;
    projectWorkCalendarCapacityMinutes = String(
      currentProjectSchedule.work_calendar.default_daily_capacity_minutes,
    );
    projectWorkCalendarHolidayText = serializeHolidayDates(
      currentProjectSchedule.work_calendar.holiday_dates,
    );
    projectWorkCalendarWeekdays = [
      ...currentProjectSchedule.work_calendar.working_weekdays,
    ];

    const nextCapacityMinutes: Record<string, string> = {};
    const nextCapacityNotes: Record<string, string> = {};
    for (const profile of currentProjectSchedule.capacity_profiles) {
      nextCapacityMinutes[profile.member_id] = String(
        profile.daily_capacity_minutes,
      );
      nextCapacityNotes[profile.member_id] = profile.notes ?? "";
    }
    projectCapacityMinutesByMember = nextCapacityMinutes;
    projectCapacityNotesByMember = nextCapacityNotes;
  }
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
    currentLocalIsoDate(),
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
    }
  }
  $: if (!selectedTemplateId && projectTemplates.length > 0) {
    selectedTemplateId = projectTemplates[0].id;
  }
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
    const nextPdfOutputPath = buildPdfOutputPath(
      status.workspace_path,
      selectedProject.name,
    );
    const nextReportCsvOutputPath = buildReportCsvOutputPath(
      status.workspace_path,
      selectedProject.name,
    );
    const nextBundleOutputPath = buildBundleOutputPath(
      status.workspace_path,
      selectedProject.name,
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
    const nextBackupOutputPath = buildBackupOutputPath(status.workspace_path);
    const nextSupportBundleOutputPath = buildSupportBundleOutputPath(
      status.workspace_path,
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
    const nextImportReviewHandoffOutputPath =
      buildImportReviewHandoffOutputPath(
        status.workspace_path,
        lastImportResult.project_name,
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

  async function runWorkspaceTransition(action: () => Promise<void>) {
    clearBackupReceipt();
    await run(async () => {
      workspaceTransitionPending = true;
      try {
        await action();
      } finally {
        workspaceTransitionPending = false;
      }
    });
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
    backupRecordingFailed = false;
  }

  function resetWorkspaceData() {
    clearBackupReceipt();
    workspaceGeneration++;
    localeLoaded = false;
    createPassphrase = "";
    openPassphrase = "";
    appLockPin = "";
    currentAppLockPin = "";
    unlockPin = "";
    clearImportReport();
    bundleInputPath = "";
    bundleOutputPath = "";
    suggestedBundleOutputPath = "";
    pdfOutputPath = "";
    suggestedPdfOutputPath = "";
    reportCsvOutputPath = "";
    suggestedReportCsvOutputPath = "";
    backupOutputPath = "";
    suggestedBackupOutputPath = "";
    supportBundleOutputPath = "";
    suggestedSupportBundleOutputPath = "";
    overview = null;
    workspaceIntegrityReport = null;
    lastWorkspaceIntegrityRepair = null;
    projects = [];
    projectTemplates = [];
    selectedTemplateId = "";
    appSettings = [];
    resetAttachmentPreviewState();
    attachments = [];
    attachmentTaskId = "";
    attachmentSourcePath = "";
    attachmentFileName = "";
    attachmentScopeSelections = {};
    tasks = [];
    taskDependencies = [];
    taskTreeRows = [];
    clearSearch();
    teamMembers = [];
    labels = [];
    milestones = [];
    recentTimeEntries = [];
    projectDashboardSummary = null;
    projectReportSummary = null;
    projectBudgetSummary = null;
    recurringTaskRules = [];
    workspaceTimer = null;
    selectedProjectId = "";
    selectedTaskId = "";
    projectBudgetEditProjectId = "";
    projectBudgetAmount = null;
    cancelPointerInteractions();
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

  async function refreshWorkspaceData() {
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
    appLockEnabled = nextAppLockStatus.enabled;
    await refreshUpdaterStatus();
    if (
      generation !== workspaceGeneration ||
      !status?.is_open ||
      appLockStatus.locked
    ) {
      return;
    }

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
    appSettings = nextAppSettings;
    reminderNow = Date.now();
    if (!localeLoaded) {
      currentLocale = normalizeLocale(
        appSettings.find((setting) => setting.key === "locale")?.value ??
          currentLocale,
      );
      localeLoaded = true;
    }
    workspaceTimer = nextTimer;
    teamMembers = nextTeamMembers;
    labels = nextLabels;
    milestones = nextMilestones;

    if (
      selectedProjectId &&
      projects.some((project) => project.id === selectedProjectId)
    ) {
      await refreshProjectData(selectedProjectId);
    } else if (projects[0]) {
      selectedProjectId = projects[0].id;
      await refreshProjectData(selectedProjectId);
    } else {
      selectedProjectId = "";
      selectedTaskId = "";
      resetAttachmentPreviewState();
      tasks = [];
      taskDependencies = [];
      taskTreeRows = [];
      searchResults = [];
      recentTimeEntries = [];
      attachments = [];
      projectDashboardSummary = null;
      projectReportSummary = null;
      projectBudgetSummary = null;
      recurringTaskRules = [];
    }
  }

  async function refreshProjectData(projectId: string) {
    if (selectedProjectId !== projectId) {
      attachments = [];
      resetAttachmentPreviewState();
    }
    selectedProjectId = projectId;
    const generation = workspaceGeneration;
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
    if (generation !== workspaceGeneration || selectedProjectId !== projectId) {
      return;
    }

    tasks = nextTasks;
    taskDependencies = nextDependencies;
    taskTreeRows = nextTree;
    milestones = nextMilestones;
    projectDashboardSummary = nextDashboard;
    reportLocale = previewLocale;
    projectReportSummary = nextReport;
    projectBudgetSummary = nextBudget;
    recurringTaskRules = nextRecurringRules;
    recentTimeEntries = nextTimeEntries;
    workspaceTimer = nextTimer;
    attachments = nextAttachments;
    resetAttachmentPreviewState();

    if (activeSearchQuery) {
      const query = activeSearchQuery;
      const results = await searchTasks({
        query,
        project_id: projectId,
      });
      if (
        generation !== workspaceGeneration ||
        selectedProjectId !== projectId
      ) {
        return;
      }
      if (query === activeSearchQuery) {
        searchResults = results;
      }
    } else {
      searchResults = [];
    }

    if (!tasks.some((task) => task.id === selectedTaskId)) {
      selectedTaskId = "";
    }
  }

  async function handleCreateWorkspace() {
    await runWorkspaceTransition(async () => {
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
      openPath = request.workspace_path;
      openEncrypted = request.encrypted;
      await refreshWorkspaceData();
    });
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
    openPath = path;
    openEncrypted = encrypted;
    await refreshWorkspaceData();
  }

  async function handleOpenWorkspace() {
    await runWorkspaceTransition(() =>
      openSelectedWorkspace(openPath, openEncrypted, openPassphrase),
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
  }

  async function handleBrowseCreateWorkspace() {
    await browse(async (isCurrentWorkspace) => {
      const path = await pickSavePath({
        title: t("dialog.workspaceCreate"),
        defaultPath: createPath || "900project.sqlite",
        filters: dialogFilters("workspace", currentLocale),
      });

      if (path && path !== createPath && isCurrentWorkspace()) {
        createPath = path;
        createPassphrase = "";
      }
    });
  }

  async function handleBrowseOpenWorkspace() {
    if (choosingOpenPath) return;
    choosingOpenPath = true;
    try {
      await browse(async (isCurrentWorkspace) => {
        const path = await pickOpenPath({
          title: t("dialog.workspaceOpen"),
          defaultPath:
            openPath || createPath || status?.workspace_path || undefined,
          filters: dialogFilters("workspace", currentLocale),
        });

        if (path && path !== openPath && isCurrentWorkspace()) {
          openPath = path;
          openPassphrase = "";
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
    if (!projectName.trim()) {
      error = (locale) => validation(locale, "projectNameRequired");
      return;
    }

    await run(async () => {
      const budgetAmount = readBudgetAmount(
        projectBudgetAmount,
        projectBudgetCurrency,
      );
      const project = await createProject(
        {
          name: projectName,
          description: projectDescription || null,
          template_id: selectedTemplateId || null,
          budget_amount: budgetAmount,
          budget_currency:
            budgetAmount === null ? null : projectBudgetCurrency.trim() || null,
        },
        currentLocale,
      );
      projectName = "";
      projectDescription = "";
      projectBudgetAmount = null;
      selectedProjectId = project.id;
      await refreshWorkspaceData();
    });
  }

  async function handleSaveProjectBudget() {
    if (!selectedProject) {
      error = (locale) => validation(locale, "selectProject");
      return;
    }

    await run(async () => {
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

    await run(async () => {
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

  async function handleDeleteBudgetCategory(categoryId: string) {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      await deleteBudgetCategory(categoryId);
      await refreshProjectData(selectedProjectId);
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

    await run(async () => {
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
      await refreshProjectData(selectedProjectId);
    });
  }

  async function handleDeleteBudgetAllocation(allocationId: string) {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      await deleteBudgetAllocation(allocationId);
      await refreshProjectData(selectedProjectId);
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

    await run(async () => {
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
      budgetExpenseDonorName = "";
      budgetExpenseDescription = "";
      budgetExpenseAmount = null;
      budgetExpenseSpentOn = currentLocalIsoDate();
      budgetExpenseNotes = "";
      await refreshProjectData(selectedProjectId);
    });
  }

  async function handleDeleteBudgetExpenseEntry(expenseId: string) {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      await deleteBudgetExpenseEntry(expenseId);
      await refreshProjectData(selectedProjectId);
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

    await run(async () => {
      await upsertProjectWorkCalendar({
        project_id: selectedProjectId,
        name: projectWorkCalendarName,
        working_weekdays: projectWorkCalendarWeekdays,
        holiday_dates: dates,
        default_daily_capacity_minutes:
          readOptionalInteger(projectWorkCalendarCapacityMinutes, 0) ?? 0,
      });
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

    await run(async () => {
      await upsertProjectCapacityProfile({
        project_id: selectedProjectId,
        member_id: memberId,
        daily_capacity_minutes: readOptionalInteger(rawMinutes, 0) ?? 0,
        notes: projectCapacityNotesByMember[memberId]?.trim() || null,
      });
      await refreshProjectData(selectedProjectId);
    });
  }

  async function handleDeleteProjectCapacityOverride(memberId: string) {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      await deleteProjectCapacityProfile({
        project_id: selectedProjectId,
        member_id: memberId,
      });
      await refreshProjectData(selectedProjectId);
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

    await run(async () => {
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
      recurrenceTitle = "";
      recurrenceDescription = "";
      recurrenceAssigneeId = "";
      recurrenceEstimatedMinutes = "";
      recurrenceIntervalCount = "1";
      recurrenceNextRunDate = currentLocalIsoDate();
      recurrenceStartOffsetDays = "0";
      recurrenceDueOffsetDays = "";
      await refreshProjectData(selectedProjectId);
    });
  }

  async function handleDeleteRecurringRule(ruleId: string) {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      await deleteRecurringTaskRule(ruleId);
      await refreshProjectData(selectedProjectId);
    });
  }

  async function handleArchiveProject(projectId: string) {
    await run(async () => {
      await archiveProject(projectId);
      await refreshWorkspaceData();
    });
  }

  async function handleDeleteProject(projectId: string) {
    await run(async () => {
      await deleteProject(projectId);
      await refreshWorkspaceData();
    });
  }

  async function handleUpdateProject(project: ProjectSummary) {
    await run(async () => {
      await updateProject({
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        budget_amount: project.budget_amount,
        budget_currency: project.budget_currency,
      });
      await refreshWorkspaceData();
    });
  }

  async function handleSelectProject(projectId: string) {
    await run(async () => {
      await refreshProjectData(projectId);
    });
  }

  async function handleCreateTask() {
    if (!selectedProjectId) {
      error = (locale) => validation(locale, "createOrSelectProject");
      return;
    }

    if (!taskTitle.trim()) {
      error = (locale) => validation(locale, "taskTitleRequired");
      return;
    }

    await run(async () => {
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
        estimated_minutes: readOptionalInteger(taskEstimatedMinutes),
      });
      taskTitle = "";
      taskDescription = "";
      taskStartDate = "";
      taskDueDate = "";
      taskEstimatedMinutes = "";
      taskParentId = "";
      selectedTaskId = task.id;
      await refreshProjectData(selectedProjectId);
      await refreshStatus();
    });
  }

  async function handleTaskMove(taskId: string, direction: TaskMoveDirection) {
    const patches = planTaskMove(tasks, taskId, direction);
    await applyTaskMovePatches(patches);
  }

  async function handleDeleteTask(taskId: string) {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      await deleteTask(taskId);
      await refreshProjectData(selectedProjectId);
      await refreshStatus();
    });
  }

  async function handleCreateDependency() {
    if (!dependencyPredecessorId || !dependencySuccessorId) {
      error = (locale) => validation(locale, "chooseBothDependencyTasks");
      return;
    }

    await run(async () => {
      await createTaskDependency({
        predecessor_id: dependencyPredecessorId,
        successor_id: dependencySuccessorId,
        dependency_type: dependencyType,
        lag_minutes: readOptionalInteger(dependencyLagMinutes) ?? 0,
      });
      dependencyType = "finish_to_start";
      dependencyLagMinutes = "0";
      if (selectedProjectId) {
        await refreshProjectData(selectedProjectId);
      }
    });
  }

  async function handleDeleteDependency(dependencyId: string) {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      await deleteTaskDependency(dependencyId);
      if (selectedDependencyId === dependencyId) {
        selectedDependencyId = "";
      }
      await refreshProjectData(selectedProjectId);
    });
  }

  async function applyTaskMovePatches(
    patches: Array<{ id: string; status: string; position: number }>,
  ) {
    if (!selectedProjectId || patches.length === 0) {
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

  async function handleSearch() {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      activeSearchQuery = searchQuery.trim();
      searchResults = activeSearchQuery
        ? await searchTasks({
            query: activeSearchQuery,
            project_id: selectedProjectId,
          })
        : [];
    });
  }

  function clearSearch() {
    activeSearchQuery = "";
    searchQuery = "";
    searchResults = [];
  }

  async function handleCreateTeamMember() {
    if (!teamMemberName.trim()) {
      error = (locale) => validation(locale, "teamMemberNameRequired");
      return;
    }

    await run(async () => {
      await createTeamMember({
        name: teamMemberName,
        email: teamMemberEmail || null,
        role: teamMemberRole,
        avatar_color: teamMemberColor || null,
      });
      teamMemberName = "";
      teamMemberEmail = "";
      await refreshWorkspaceData();
    });
  }

  async function handleDeleteTeamMember(memberId: string) {
    await run(async () => {
      await deleteTeamMember(memberId);
      await refreshWorkspaceData();
    });
  }

  async function handleCreateLabel() {
    if (!labelName.trim()) {
      error = (locale) => validation(locale, "labelNameRequired");
      return;
    }

    await run(async () => {
      await createLabel({
        name: labelName,
        color: labelColor,
        project_id: selectedProjectId || null,
      });
      labelName = "";
      await refreshWorkspaceData();
    });
  }

  async function handleDeleteLabel(labelId: string) {
    await run(async () => {
      await deleteLabel(labelId);
      await refreshWorkspaceData();
    });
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

    await run(async () => {
      await createMilestone({
        project_id: selectedProjectId,
        title: milestoneTitle,
        due_date: milestoneDueDate || null,
        status: milestoneStatus,
      });
      milestoneTitle = "";
      milestoneDueDate = "";
      await refreshWorkspaceData();
    });
  }

  async function handleDeleteMilestone(milestoneId: string) {
    await run(async () => {
      await deleteMilestone(milestoneId);
      await refreshWorkspaceData();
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

    await run(async () => {
      await createAttachment({
        project_id: selectedProjectId,
        task_id: attachmentTaskId || null,
        source_path: attachmentSourcePath.trim(),
        file_name: attachmentFileName.trim() || null,
      });
      attachmentSourcePath = "";
      attachmentFileName = "";
      await refreshProjectData(selectedProjectId);
    });
  }

  async function handleDeleteAttachment(attachmentId: string) {
    await run(async () => {
      await deleteAttachment(attachmentId);
      if (selectedProjectId) {
        await refreshProjectData(selectedProjectId);
      }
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
    await browse(async (isCurrentWorkspace) => {
      const projectId = selectedProjectId;
      const path = await pickOpenPath({
        title: t("dialog.attachmentOpen"),
        defaultPath:
          attachmentSourcePath || status?.workspace_path || undefined,
      });

      if (path && isCurrentWorkspace() && projectId === selectedProjectId) {
        attachmentSourcePath = path;
      }
    });
  }

  async function handleStartTimer() {
    if (!selectedTask) {
      error = (locale) => validation(locale, "selectTaskForTimer");
      return;
    }

    await run(async () => {
      workspaceTimer = await startTimer({
        task_id: selectedTask.id,
        member_id: selectedTask.assignee_id,
      });
      if (selectedProjectId) {
        await refreshProjectData(selectedProjectId);
      }
    });
  }

  async function handlePauseTimer() {
    await run(async () => {
      workspaceTimer = await pauseTimer();
    });
  }

  async function handleResumeTimer() {
    await run(async () => {
      workspaceTimer = await resumeTimer();
    });
  }

  async function handleStopTimer() {
    await run(async () => {
      await stopTimer({ description: timerDescription || null });
      timerDescription = "";
      workspaceTimer = await timerState();
      if (selectedProjectId) {
        await refreshProjectData(selectedProjectId);
      }
    });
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
      error = (locale) => validation(locale, "workspacePinRequired");
      return;
    }

    await runWorkspaceTransition(async () => {
      const pin = unlockPin.trim();
      unlockPin = "";
      appLockStatus = await unlockAppLock({ pin });
      await refreshWorkspaceData();
    });
  }

  async function handleLockWorkspace() {
    await runWorkspaceTransition(async () => {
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

  async function handleExportPdf() {
    if (!selectedProjectId) {
      error = (locale) => translate(locale, "exports.pdfProjectRequired");
      return;
    }

    if (!pdfOutputPath.trim()) {
      error = (locale) => translate(locale, "exports.pdfPathRequired");
      return;
    }

    await run(async () => {
      await exportProjectPdf({
        project_id: selectedProjectId,
        output_path: pdfOutputPath.trim(),
      });
    });
  }

  async function handleBrowsePdfOutputPath() {
    await browse(async (isCurrentWorkspace) => {
      const path = await pickSavePath({
        title: t("dialog.pdfSave"),
        defaultPath: pdfOutputPath || suggestedPdfOutputPath || undefined,
        filters: dialogFilters("pdf", currentLocale),
      });

      if (path && isCurrentWorkspace()) {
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

    await run(async () => {
      await exportProjectReportCsv({
        project_id: selectedProjectId,
        output_path: reportCsvOutputPath.trim(),
      });
    });
  }

  async function handleBrowseReportCsvOutputPath() {
    await browse(async (isCurrentWorkspace) => {
      const path = await pickSavePath({
        title: t("dialog.reportCsvSave"),
        defaultPath:
          reportCsvOutputPath || suggestedReportCsvOutputPath || undefined,
        filters: dialogFilters("csv", currentLocale),
      });

      if (path && isCurrentWorkspace()) {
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
    await run(async () => {
      const artifact = await backupWorkspace({ output_path: outputPath });
      if (workspace === workspaceGeneration && artifact.recorded_at != null) {
        updateLocalSetting(LAST_BACKUP, String(artifact.recorded_at));
      }
      if (isCurrent()) {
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

    await run(async () => {
      await exportSupportBundle({
        output_path: supportBundleOutputPath.trim(),
      });
    });
  }

  async function handleRunWorkspaceIntegrityAudit() {
    await run(async () => {
      workspaceIntegrityReport = await workspaceIntegrityAudit();
    });
  }

  async function handleRepairOrphanAttachmentBlobs() {
    if (!canRepairOrphanAttachmentBlobs(workspaceIntegrityReport)) {
      error = (locale) => validation(locale, "integrityRepairUnavailable");
      return;
    }

    await run(async () => {
      lastWorkspaceIntegrityRepair = await repairWorkspaceIntegrity({
        action: "prune_orphan_attachment_blobs",
      });
      workspaceIntegrityReport = await workspaceIntegrityAudit();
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

    await run(async () => {
      await exportProjectBundle({
        project_id: selectedProjectId,
        output_path: bundleOutputPath.trim(),
      });
    });
  }

  async function handleBrowseBundleOutputPath() {
    await browse(async (isCurrentWorkspace) => {
      const path = await pickSavePath({
        title: t("dialog.bundleExport"),
        defaultPath: bundleOutputPath || suggestedBundleOutputPath || undefined,
        filters: dialogFilters("bundle", currentLocale),
      });

      if (path && isCurrentWorkspace()) {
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
    await run(async () => {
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
    if (!bundleInputPath.trim()) {
      error = (locale) => validation(locale, "bundleInputPathRequired");
      return;
    }

    clearImportReport();
    const generation = importReviewGeneration;
    const isCurrent = () => generation === importReviewGeneration;
    await run(async () => {
      const result = await importProjectBundle({
        input_path: bundleInputPath.trim(),
        resolutions: [],
      });
      if (isCurrent()) {
        lastImportResult = result;
      }
      await refreshWorkspaceData();
    }, isCurrent);
  }

  async function handleApplyImportResolutions() {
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
      await refreshWorkspaceData();
    }, isCurrent);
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

    const generation = importReviewGeneration;
    await run(async () => {
      await refreshProjectData(conflict.project_id!);
      if (
        generation === importReviewGeneration &&
        selectedProjectId === conflict.project_id &&
        conflict.related_task_id
      ) {
        selectedTaskId = conflict.related_task_id;
        taskViewMode = "list";
        searchQuery = "";
        activeSearchQuery = "";
        searchResults = [];
        statusFilter = "all";
        assigneeFilter = "all";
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
    importResolutionSelections = {};
    importConflictVisibilityMode = "unresolved";
    importReviewHandoffOutputPath = "";
    suggestedImportReviewHandoffOutputPath = "";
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
    ganttDragState = { taskId, mode, originX: event.clientX };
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

    const { taskId, mode } = ganttDragState;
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

    const updatedTask = applyTaskDateDelta(task, mode, deltaUnits, ganttZoom);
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
    ganttZoom = chooseZoomToFit(filteredTasks);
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

  function currentLocalIsoDate() {
    const now = new Date();
    const offsetMs = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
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
          (event.clientX - ganttDragState.originX) / ganttModel.unitWidth,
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
    void run(refreshWorkspaceData);

    return () => {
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

<div class="shell" dir={localeDirection(currentLocale)}>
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
      <p class="lede">{t("sidebar.lede")}</p>
    </div>

    {#if !status?.is_open || appLockStatus.locked}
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
          onOpen={openRestoredWorkspace}
        />
      {/key}
    {/if}

    <section class="panel">
      <h2>{t("workspace.create")}</h2>
      <label>
        {t("workspace.sqlitePath")}
        <div class="path-picker">
          <input
            dir="ltr"
            bind:value={createPath}
            on:input={() => (createPassphrase = "")}
            disabled={loading}
            placeholder="900Project.sqlite"
          />
          <button
            class="secondary-button"
            disabled={loading}
            on:click={handleBrowseCreateWorkspace}
          >
            {t("common.browse")}
          </button>
        </div>
      </label>
      <p class="panel-note">{t("workspace.fileDialogHint")}</p>
      <label class="checkbox">
        <input
          bind:checked={createEncrypted}
          type="checkbox"
          disabled={loading}
          on:change={(event) => {
            if (!event.currentTarget.checked) createPassphrase = "";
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
            bind:value={createPassphrase}
            type="password"
            disabled={loading}
          />
        </label>
      {/if}
      <button disabled={loading} on:click={handleCreateWorkspace}
        >{t("common.create")}</button
      >
    </section>

    <section class="panel">
      <h2>{t("workspace.open")}</h2>
      <label>
        {t("workspace.sqlitePath")}
        <div class="path-picker">
          <input
            dir="ltr"
            bind:value={openPath}
            on:input={() => (openPassphrase = "")}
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
      <p class="panel-note">{t("workspace.fileDialogHint")}</p>
      <label class="checkbox">
        <input
          bind:checked={openEncrypted}
          type="checkbox"
          disabled={loading}
          on:change={(event) => {
            if (!event.currentTarget.checked) openPassphrase = "";
          }}
        />
        {t("workspace.isEncrypted")}
      </label>
      {#if openEncrypted}
        <p class="panel-note">
          {translate(currentLocale, "workspace.encryptionScope")}
        </p>
        <p class="panel-note" role="note">{t("workspace.upgradeWarning")}</p>
        <label>
          {t("workspace.passphrase")}
          <input
            bind:value={openPassphrase}
            type="password"
            disabled={loading}
          />
        </label>
      {/if}
      <button disabled={loading} on:click={handleOpenWorkspace}
        >{t("common.open")}</button
      >
    </section>

    {#if error}
      <section class="panel danger">
        <h2>{t("error.title")}</h2>
        <p role="alert">
          {typeof error === "function" ? error(currentLocale) : error}
        </p>
      </section>
    {/if}
  </aside>

  <main class="content">
    <WorkspaceHero {status} {appLockStatus} {currentLocale} />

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

    <OverviewCards {status} {overview} {currentLocale} />

    {#if appLockStatus.locked}
      <section class="workspace-panel">
        <article class="panel lock-panel">
          <p class="eyebrow">{t("common.locked")}</p>
          <h2>{t("lock.title")}</h2>
          <p class="panel-note">{t("lock.body")}</p>
          <label>
            {t("lock.pin")}
            <input bind:value={unlockPin} type="password" />
          </label>
          <div class="row-actions">
            <button
              disabled={loading || !status?.is_open}
              on:click={handleUnlockWorkspace}
            >
              {t("lock.unlock")}
            </button>
          </div>
        </article>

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
      </section>
    {:else}
      <section class="workspace-panel">
        <article class="panel data-panel">
          <div class="section-header">
            <div>
              <p class="eyebrow">{t("overview.projects")}</p>
              <h2>{projectText("projectRoster")}</h2>
            </div>
            <div class="project-meta">
              <strong
                >{selectedProject?.name ??
                  projectText("noProjectSelected")}</strong
              >
              <small
                >{selectedProject?.description ??
                  projectText("selectProject")}</small
              >
            </div>
          </div>

          <div class="project-tabs">
            {#each projects as project}
              <button
                class:selected={project.id === selectedProjectId}
                on:click={() => handleSelectProject(project.id)}
              >
                {project.name}
              </button>
            {/each}
          </div>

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
                    <bdi>{templateName(currentLocale, project.template_id)}</bdi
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
                  <button on:click={() => handleArchiveProject(project.id)}
                    >{projectText("archive")}</button
                  >
                  <button on:click={() => handleUpdateProject(project)}
                    >{projectText("refresh")}</button
                  >
                  <button on:click={() => handleDeleteProject(project.id)}
                    >{projectText("delete")}</button
                  >
                </div>
              </div>
            {/each}
          </div>
        </article>

        <div class="stack">
          <article class="panel">
            <p class="eyebrow">{projectText("createProject")}</p>
            <label>
              {projectText("projectName")}
              <input
                dir="auto"
                bind:value={projectName}
                placeholder={projectText("projectExample")}
              />
            </label>
            <label>
              {projectText("description")}
              <textarea dir="auto" bind:value={projectDescription}></textarea>
            </label>
            <label>
              {projectText("template")}
              <select bind:value={selectedTemplateId}>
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
            <div class="two-up">
              <label>
                {projectText("budgetAmount")}
                <input
                  dir="ltr"
                  inputmode="decimal"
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
                  >{moneyInputHint(projectBudgetCurrency, currentLocale)}</small
                >
              </label>
              <label>
                {projectText("currency")}
                <input dir="ltr" bind:value={projectBudgetCurrency} />
              </label>
            </div>
            <button disabled={loading} on:click={handleCreateProject}
              >{projectText("addProject")}</button
            >
          </article>

          <article class="panel">
            <p class="eyebrow">{projectText("projectDashboard")}</p>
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
        </div>
      </section>

      <section class="workspace-panel">
        <article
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

          <div class="toolbar-grid">
            <label class="toolbar-search">
              {taskText("searchTasks")}
              <input
                bind:value={searchQuery}
                dir="auto"
                placeholder={taskText("searchExample")}
              />
            </label>
            <div class="toolbar-actions">
              <button
                disabled={loading || !selectedProjectId}
                on:click={handleSearch}>{taskText("search")}</button
              >
              <button
                class="secondary-button"
                disabled={!activeSearchQuery}
                on:click={clearSearch}
              >
                {taskText("clear")}
              </button>
            </div>
            <label>
              {taskText("statusFilter")}
              <select bind:value={statusFilter}>
                <option value="all">{taskText("allStatuses")}</option>
                {#each taskStatusOptions as option}
                  <option value={option.value}>{option.label}</option>
                {/each}
              </select>
            </label>
            <label>
              {taskText("assigneeFilter")}
              <select bind:value={assigneeFilter}>
                <option value="all">{taskText("anyone")}</option>
                <option value="unassigned">{taskText("unassigned")}</option>
                {#each teamMembers as member}
                  <option value={member.id}>{member.name}</option>
                {/each}
              </select>
            </label>
          </div>

          <p class="panel-note">
            {#if activeSearchQuery}
              {taskText("searchResults", {
                query: activeSearchQuery,
                count: taskCount(currentLocale, searchResults.length),
              })}
            {:else}
              {taskText("sharedFilters")}
            {/if}
          </p>

          {#if taskViewMode === "gantt"}
            <div class="zoom-toolbar">
              <p class="eyebrow">{taskText("zoom")}</p>
              <div class="row-actions">
                <div class="segmented">
                  {#each GANTT_ZOOM_LEVELS as level}
                    <button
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
                <button class="secondary-button" on:click={zoomToFitGantt}
                  >{taskText("fit")}</button
                >
              </div>
            </div>
          {:else if taskViewMode === "calendar"}
            <div class="zoom-toolbar">
              <p class="eyebrow">{taskText("month")}</p>
              <div class="row-actions">
                <button
                  class="secondary-button"
                  on:click={() =>
                    (calendarMonthAnchor = shiftCalendarMonth(
                      calendarMonthAnchor,
                      -1,
                    ))}
                >
                  {taskText("previous")}
                </button>
                <button
                  class="secondary-button"
                  on:click={() =>
                    (calendarMonthAnchor = currentCalendarMonthAnchor())}
                >
                  {taskText("today")}
                </button>
                <button
                  class="secondary-button"
                  on:click={() =>
                    (calendarMonthAnchor = shiftCalendarMonth(
                      calendarMonthAnchor,
                      1,
                    ))}
                >
                  {taskText("next")}
                </button>
              </div>
            </div>
          {/if}

          {#if !selectedProjectId}
            <p class="empty">{taskText("projectForTasks")}</p>
          {:else if tasks.length === 0}
            <p class="empty">{taskText("firstTask")}</p>
          {:else if matchingTaskCount === 0}
            <p class="empty">
              {taskText("noMatchingTasks")}
            </p>
          {:else if taskViewMode === "gantt"}
            {#if ganttModel.rows.length === 0 && ganttModel.milestones.length === 0}
              <p class="empty">
                {taskText("ganttEmpty")}
              </p>
            {:else}
              <div class="gantt-frame">
                <div class="gantt-summary">
                  <strong
                    >{taskText("scheduledTasks", {
                      count: formatLocalizedNumber(ganttModel.rows.length),
                    })}</strong
                  >
                  <small>
                    {ganttModel.unscheduledCount > 0
                      ? taskText("unscheduledTasks", {
                          count: formatLocalizedNumber(
                            ganttModel.unscheduledCount,
                          ),
                        })
                      : taskText("allScheduled")}
                  </small>
                </div>
                <p class="panel-note">
                  {taskText("ganttHint")}
                </p>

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
                  <div class="gantt-canvas" dir="ltr">
                    <svg
                      aria-label={taskText("projectTimeline")}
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
                        {#each ganttModel.milestones as milestone}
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
              </div>
            {/if}
          {:else if taskViewMode === "calendar"}
            {#if !calendarModel.weeks.some( (week) => week.some((day) => day.events.length > 0), )}
              <p class="empty">
                {taskText("calendarEmpty")}
              </p>
            {:else}
              <div class="calendar-frame">
                <div class="calendar-header">
                  <strong>{calendarModel.monthLabel}</strong>
                  <small
                    >{taskText("calendarFilteredTasks", {
                      count: formatLocalizedNumber(matchingTaskCount),
                    })}</small
                  >
                </div>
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
                          {#each day.events as event}
                            <button
                              class="calendar-event"
                              class:milestone={event.source_type ===
                                "milestone"}
                              class:start={event.source_type === "task_start"}
                              class:due={event.source_type === "task_due"}
                              on:click={() =>
                                event.source_type !== "milestone" &&
                                (selectedTaskId = event.source_id)}
                            >
                              <strong><bdi>{event.title}</bdi></strong>
                              <small>
                                {calendarEventLabel(event.source_type)}
                                {#if event.assignee_name}
                                  · {event.assignee_name}
                                {/if}
                              </small>
                            </button>
                          {/each}
                        </div>
                      </article>
                    {/each}
                  {/each}
                </div>
              </div>
            {/if}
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
                        <button
                          disabled={!previousStatus}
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
                          disabled={!nextStatus}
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
                        <button on:click={() => handleDeleteTask(task.id)}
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
                {#if boardPointerDragEnabled}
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
                              <button
                                disabled={!canMoveTask(task, "up")}
                                aria-label={taskText("moveUp", {
                                  task: task.title,
                                })}
                                on:click={() => handleTaskMove(task.id, "up")}
                              >
                                {taskText("up")}
                              </button>
                              <button
                                disabled={!canMoveTask(task, "down")}
                                aria-label={taskText("moveDown", {
                                  task: task.title,
                                })}
                                on:click={() => handleTaskMove(task.id, "down")}
                              >
                                {taskText("down")}
                              </button>
                              <button
                                disabled={!previousStatus}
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
                                disabled={!nextStatus}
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
            <p class="eyebrow">{taskText("createTask")}</p>
            <label>
              {taskText("title")}
              <input
                dir="auto"
                bind:value={taskTitle}
                placeholder={taskText("taskTitleExample")}
              />
            </label>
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
                <input bind:value={taskStartDate} type="date" />
              </label>
              <label>
                {taskText("dueDate")}
                <input bind:value={taskDueDate} type="date" />
              </label>
              <label>
                {taskText("estimatedMinutes")}
                <input bind:value={taskEstimatedMinutes} inputmode="numeric" />
              </label>
            </div>
            <button
              disabled={loading || !selectedProjectId}
              on:click={handleCreateTask}>{taskText("addTask")}</button
            >
          </article>

          <article class="panel">
            <p class="eyebrow">{taskText("timer")}</p>
            {#if workspaceTimer}
              <div
                class="timer-banner"
                class:paused={workspaceTimer.state === "paused"}
              >
                <strong>{workspaceTimer.task_title}</strong>
                <small>
                  {workspaceTimer.state === "paused"
                    ? taskText("paused")
                    : taskText("running")} ·
                  {formatDuration(workspaceTimer.accumulated_ms, currentLocale)}
                </small>
              </div>
            {/if}
            {#if selectedTask}
              <h3><bdi>{selectedTask.title}</bdi></h3>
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
              <label>
                {taskText("timeEntryNote")}
                <input
                  dir="auto"
                  bind:value={timerDescription}
                  placeholder={taskText("timerNoteExample")}
                />
              </label>
              <div class="row-actions">
                <button
                  disabled={loading || !!workspaceTimer}
                  on:click={handleStartTimer}>{taskText("startTimer")}</button
                >
                <button
                  disabled={loading || workspaceTimer?.state !== "running"}
                  on:click={handlePauseTimer}
                >
                  {taskText("pauseTimer")}
                </button>
                <button
                  disabled={loading || workspaceTimer?.state !== "paused"}
                  on:click={handleResumeTimer}
                >
                  {taskText("resumeTimer")}
                </button>
                <button
                  disabled={loading || !workspaceTimer}
                  on:click={handleStopTimer}>{taskText("stopTimer")}</button
                >
              </div>
            {:else}
              <p class="empty">{taskText("selectTaskHint")}</p>
            {/if}
          </article>

          <article class="panel">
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
                          on:click={() => handleDeleteDependency(dependency.id)}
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
        <article class="panel">
          <p class="eyebrow">{planText("budgets")}</p>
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
              disabled={loading ||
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
                      on:click={() => handleDeleteBudgetCategory(category.id)}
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
                      on:click={() =>
                        handleDeleteBudgetAllocation(allocation.id)}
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
                      on:click={() =>
                        handleDeleteBudgetExpenseEntry(expense.id)}
                      >{planText("delete")}</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
          {/if}
        </article>

        <article class="panel">
          <p class="eyebrow">{planText("workCalendar")}</p>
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
                        on:click={() =>
                          handleDeleteProjectCapacityOverride(member.id)}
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

        <article class="panel">
          <p class="eyebrow">{planText("recurringTasks")}</p>
          {#if !selectedProjectId}
            <p class="empty">
              {planText("selectRecurrenceProject")}
            </p>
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
                    <button on:click={() => handleDeleteRecurringRule(rule.id)}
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
          <p class="eyebrow">{reportText("title")}</p>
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
            <label>
              {reportText("sharePreview")}
              {#await sharePreview}
                <textarea readonly placeholder={t("common.loading")}></textarea>
              {:then text}
                <textarea
                  readonly
                  dir={localeDirection(currentLocale)}
                  value={text}
                ></textarea>
              {:catch cause}
                <textarea readonly disabled></textarea>
                <span role="alert">{displayError(cause, currentLocale)}</span>
              {/await}
            </label>
          {/if}
        </article>
      </section>

      <section class="workspace-panel">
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

        <article class="panel">
          <p class="eyebrow">{t("settings.title")}</p>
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
          <p class="eyebrow">{t("exports.pdfTitle")}</p>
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
          <p class="panel-note">{t("exports.pdfNote")}</p>
        </article>

        <article class="panel">
          <p class="eyebrow">{t("transfer.title")}</p>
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
          {#if backupReceiptBytes !== null}
            <p class="panel-note" role="status">
              {reportText("backupReceipt", {
                bytes: formatLocalizedNumber(backupReceiptBytes),
              })}
              {t("transfer.backupReceiptNote")}
              {#if backupRecordingFailed}{reminderText.unrecorded}{/if}
            </p>
            <button
              class="secondary-button"
              disabled={loading}
              on:click={() =>
                recoveryPanel.showBackup(
                  backupOutputPath.trim(),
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
          <label>
            {t("transfer.bundleImportPath")}
            <div class="path-picker">
              <input
                dir="ltr"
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
            disabled={loading || !status?.is_open}
            on:click={handleImportBundle}
          >
            {t("transfer.bundleImportButton")}
          </button>
          <p class="panel-note">{t("transfer.supportBundleNote")}</p>
          <p class="panel-note">{t("transfer.note")}</p>
          <p class="panel-note">{t("attachments.bundleNote")}</p>
        </article>

        <article class="panel">
          <p class="eyebrow">{t("attachments.title")}</p>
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
                        on:click={() => handleDeleteAttachment(attachment.id)}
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
        <article class="panel">
          <p class="eyebrow">{projectText("teamMembers")}</p>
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
                <button on:click={() => handleDeleteTeamMember(member.id)}
                  >{projectText("delete")}</button
                >
              </div>
            {/each}
          </div>
        </article>

        <article class="panel">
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
                <button on:click={() => handleDeleteLabel(label.id)}
                  >{projectText("delete")}</button
                >
              </div>
            {/each}
          </div>
        </article>

        <article class="panel">
          <p class="eyebrow">{projectText("milestones")}</p>
          <label>
            {projectText("title")}
            <input dir="auto" bind:value={milestoneTitle} />
          </label>
          <div class="two-up">
            <label>
              {projectText("dueDate")}
              <input bind:value={milestoneDueDate} type="date" />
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
          <button
            disabled={loading || !selectedProjectId}
            on:click={handleCreateMilestone}
          >
            {projectText("addMilestone")}
          </button>
          <div class="task-list compact">
            {#each visibleMilestones as milestone}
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
                <button on:click={() => handleDeleteMilestone(milestone.id)}
                  >{projectText("delete")}</button
                >
              </div>
            {/each}
          </div>
        </article>
      </section>
    {/if}
  </main>
</div>
