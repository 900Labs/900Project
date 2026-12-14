<script lang="ts">
  import { onMount, tick } from "svelte";
  import { version } from "../package.json";

  import UpdaterPanel from "./lib/UpdaterPanel.svelte";
  import OverviewCards from "./lib/OverviewCards.svelte";
  import PdfPreviewFrame from "./lib/PdfPreviewFrame.svelte";
  import WorkspaceHero from "./lib/WorkspaceHero.svelte";
  import BackupRecovery from "./lib/BackupRecovery.svelte";
  import { BACKUP_INTERVAL, LAST_BACKUP, REMINDER_OPTIONS, backupReminder } from "./lib/backup-reminders";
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
  import { formatErrorCause } from "./lib/errors";
  import {
    BUNDLE_DIALOG_FILTERS,
    IMPORT_REVIEW_HANDOFF_DIALOG_FILTERS,
    PDF_DIALOG_FILTERS,
    REPORT_CSV_DIALOG_FILTERS,
    SUPPORT_BUNDLE_DIALOG_FILTERS,
    WORKSPACE_DIALOG_FILTERS,
    pickOpenPath,
    pickSavePath,
  } from "./lib/file-dialog";
  import {
    formatDate,
    formatDateTime,
    formatNumber,
    parseIntegerInput,
  } from "./lib/format";
  import {
    applyTaskDateDelta,
    buildGanttModel,
    chooseZoomToFit,
    GANTT_ZOOM_LEVELS,
    type GanttDragMode,
    type GanttZoom,
  } from "./lib/gantt";
  import {
    applySuggestedPath,
    buildImportReviewHandoffOutputPath,
    buildSupportBundleOutputPath,
    canRepairOrphanAttachmentBlobs,
    formatIntegrityFindingCode,
    formatIntegrityRepairAction,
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
    formatCapacityMinutes,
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
  let projectBudgetSummary: ProjectBudgetSnapshot | null = null;
  let recurringTaskRules: RecurringTaskRuleSummary[] = [];
  let workspaceTimer: TimerStateSummary | null = null;
  let recentTimeEntries: TimeEntrySummary[] = [];
  let error = "";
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
  let openEncrypted = false;
  let openPassphrase = "";

  let projectName = "";
  let projectDescription = "";
  let projectBudgetAmount = "";
  let projectBudgetCurrency = "KES";
  let projectBudgetEditProjectId = "";
  let projectBudgetEditAmount = "";
  let projectBudgetEditCurrency = "KES";
  let selectedTemplateId = "";
  let budgetCategoryName = "";
  let budgetCategoryAmount = "";
  let budgetCategoryNotes = "";
  let budgetAllocationCategoryId = "";
  let budgetAllocationDonorName = "";
  let budgetAllocationAmount = "";
  let budgetAllocationNotes = "";
  let budgetExpenseCategoryId = "";
  let budgetExpenseDonorName = "";
  let budgetExpenseDescription = "";
  let budgetExpenseAmount = "";
  let budgetExpenseSpentOn = currentLocalIsoDate();
  let budgetExpenseNotes = "";
  let projectWorkCalendarName = "";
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
    projectWorkCalendarName = currentProjectSchedule.work_calendar.name;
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
  $: importReviewStatusMessage = buildImportReviewStatusMessage(
    currentLocale,
    lastImportResult,
    resolvedImportConflictCount,
    visibleImportConflictCount,
    queuedImportConflictCount,
    importConflictVisibilityMode,
    hasImportConflictFocusFilters(),
  );
  $: importReviewHandoffArtifact = lastImportResult
    ? buildImportReviewHandoffArtifact({
        result: lastImportResult,
        selections: importResolutionSelections,
      })
    : null;
  $: importReviewHandoffSummaryText = importReviewHandoffArtifact
    ? buildImportReviewHandoffSummary(importReviewHandoffArtifact)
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
    projectBudgetEditAmount =
      selectedProject.budget_amount !== null
        ? String(selectedProject.budget_amount)
        : "";
    projectBudgetEditCurrency = selectedProject.budget_currency ?? "KES";
  }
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
        error = formatErrorCause(cause);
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
        error = formatErrorCause(cause);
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
    cancelPointerInteractions();
  }

  function importConflictDisplayName(conflict: ConflictSummary) {
    return (
      conflict.display_name ??
      translateImportConflictEntityType(currentLocale, conflict.entity_type)
    );
  }

  function importConflictAccessibleLabel(conflict: ConflictSummary) {
    return `${importConflictDisplayName(conflict)} (${translateImportConflictEntityType(
      currentLocale,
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
      `${formatNumber(resolvedCount, locale)} / ${formatNumber(
        importResult.conflicts.length,
        locale,
      )} ${translate(locale, "transfer.resolutionProgress")}.`,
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
        fragments.push(`0 ${translate(locale, "transfer.visibleConflicts")}.`);
      }
    } else {
      fragments.push(
        `${formatNumber(visibleCount, locale)} ${translate(
          locale,
          "transfer.visibleConflicts",
        )}.`,
      );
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
    currentLocale = normalizeLocale(
      appSettings.find((setting) => setting.key === "locale")?.value ??
        currentLocale,
    );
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
      projectReportSnapshot(projectId),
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
        filters: WORKSPACE_DIALOG_FILTERS,
      });

      if (path && path !== createPath && isCurrentWorkspace()) {
        createPath = path;
        createPassphrase = "";
      }
    });
  }

  async function handleBrowseOpenWorkspace() {
    await browse(async (isCurrentWorkspace) => {
      const path = await pickOpenPath({
        title: t("dialog.workspaceOpen"),
        defaultPath:
          openPath || createPath || status?.workspace_path || undefined,
        filters: WORKSPACE_DIALOG_FILTERS,
      });

      if (path && path !== openPath && isCurrentWorkspace()) {
        openPath = path;
        openPassphrase = "";
      }
    });
  }

  function readOptionalInteger(value: string, minimum?: 0 | 1) {
    if (value === "") {
      return null;
    }

    const number = parseIntegerInput(value);
    if (number === null || (minimum !== undefined && number < minimum)) {
      const message = t(
        minimum === 0
          ? "error.invalidNonnegativeInteger"
          : minimum === 1
            ? "error.invalidPositiveInteger"
            : "error.invalidInteger",
      );
      throw new Error(message);
    }
    return number;
  }

  async function handleCreateProject() {
    if (!projectName.trim()) {
      error = "Project name is required.";
      return;
    }

    await run(async () => {
      const budgetAmount = readOptionalInteger(projectBudgetAmount);
      const project = await createProject({
        name: projectName,
        description: projectDescription || null,
        template_id: selectedTemplateId || null,
        budget_amount: budgetAmount,
        budget_currency: budgetAmount === null ? null : projectBudgetCurrency,
      });
      projectName = "";
      projectDescription = "";
      projectBudgetAmount = "";
      selectedProjectId = project.id;
      await refreshWorkspaceData();
    });
  }

  async function handleSaveProjectBudget() {
    if (!selectedProject) {
      error = "Select a project first.";
      return;
    }

    await run(async () => {
      const budgetAmount = readOptionalInteger(projectBudgetEditAmount);
      await updateProject({
        id: selectedProject.id,
        name: selectedProject.name,
        description: selectedProject.description,
        status: selectedProject.status,
        budget_amount: budgetAmount,
        budget_currency:
          budgetAmount === null ? null : projectBudgetEditCurrency,
      });
      projects = await listProjects();
      await refreshProjectData(selectedProject.id);
    });
  }

  async function handleCreateBudgetCategory() {
    if (!selectedProjectId) {
      error = "Select a project first.";
      return;
    }
    if (!budgetCategoryName.trim()) {
      error = "Budget category name is required.";
      return;
    }

    await run(async () => {
      await createBudgetCategory({
        project_id: selectedProjectId,
        name: budgetCategoryName,
        amount_minor: readOptionalInteger(budgetCategoryAmount, 0) ?? 0,
        notes: budgetCategoryNotes || null,
      });
      budgetCategoryName = "";
      budgetCategoryAmount = "";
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
      error = "Select a project first.";
      return;
    }
    if (!budgetAllocationCategoryId) {
      error = "Choose a budget category first.";
      return;
    }
    if (!budgetAllocationDonorName.trim()) {
      error = "Donor name is required.";
      return;
    }

    await run(async () => {
      await createBudgetAllocation({
        project_id: selectedProjectId,
        category_id: budgetAllocationCategoryId,
        donor_name: budgetAllocationDonorName,
        amount_minor: readOptionalInteger(budgetAllocationAmount, 0) ?? 0,
        notes: budgetAllocationNotes || null,
      });
      budgetAllocationDonorName = "";
      budgetAllocationAmount = "";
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
      error = "Select a project first.";
      return;
    }
    if (!budgetExpenseCategoryId) {
      error = "Choose a budget category first.";
      return;
    }
    if (!budgetExpenseDescription.trim()) {
      error = "Expense description is required.";
      return;
    }
    if (!budgetExpenseSpentOn.trim()) {
      error = "Expense date is required.";
      return;
    }

    await run(async () => {
      await createBudgetExpenseEntry({
        project_id: selectedProjectId,
        category_id: budgetExpenseCategoryId,
        donor_name: budgetExpenseDonorName || null,
        description: budgetExpenseDescription,
        amount_minor: readOptionalInteger(budgetExpenseAmount, 0) ?? 0,
        spent_on: budgetExpenseSpentOn,
        notes: budgetExpenseNotes || null,
      });
      budgetExpenseDonorName = "";
      budgetExpenseDescription = "";
      budgetExpenseAmount = "";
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
      error = "Select a project first.";
      return;
    }
    if (!projectWorkCalendarName.trim()) {
      error = "Work calendar name is required.";
      return;
    }
    if (projectWorkCalendarWeekdays.length === 0) {
      error = "Select at least one working weekday.";
      return;
    }
    const { dates, invalidEntries } = parseHolidayDateList(
      projectWorkCalendarHolidayText,
    );
    if (invalidEntries.length > 0) {
      error = `Holiday dates must use YYYY-MM-DD. Invalid: ${invalidEntries.join(", ")}`;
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
      error = "Select a project first.";
      return;
    }

    const rawMinutes = projectCapacityMinutesByMember[memberId] ?? "";
    if (!rawMinutes) {
      error = "Capacity override minutes are required to save an override.";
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
      error = "Select a project first.";
      return;
    }
    if (!recurrenceTitle.trim()) {
      error = "Recurring task title is required.";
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
      error = "Create or select a project first.";
      return;
    }

    if (!taskTitle.trim()) {
      error = "Task title is required.";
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
      error = "Choose both dependency tasks.";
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
      error = "Team member name is required.";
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
      error = "Label name is required.";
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
      error = "Select a project before creating a milestone.";
      return;
    }

    if (!milestoneTitle.trim()) {
      error = "Milestone title is required.";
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
      error = "Select a project before adding an attachment.";
      return;
    }

    if (!attachmentSourcePath.trim()) {
      error = "Attachment source path is required.";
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
        error = formatErrorCause(cause);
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

      if (
        path &&
        isCurrentWorkspace() &&
        projectId === selectedProjectId
      ) {
        attachmentSourcePath = path;
      }
    });
  }

  async function handleStartTimer() {
    if (!selectedTask) {
      error = "Select a task before starting a timer.";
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
    await run(async () => {
      await upsertAppSetting({ key: "locale", value: currentLocale });
      await refreshWorkspaceData();
    });
  }

  async function handleConfigureWorkspaceLock() {
    if (appLockEnabled && !appLockPin.trim()) {
      error = "Workspace PIN is required.";
      return;
    }
    if (appLockStatus.enabled && !currentAppLockPin.trim()) {
      error = "Current workspace PIN is required.";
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
      error = "Workspace PIN is required.";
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
      error = t("exports.pdfProjectRequired");
      return;
    }

    if (!pdfOutputPath.trim()) {
      error = t("exports.pdfPathRequired");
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
        filters: PDF_DIALOG_FILTERS,
      });

      if (path && isCurrentWorkspace()) {
        pdfOutputPath = path;
      }
    });
  }

  async function handleExportReportCsv() {
    if (!selectedProjectId) {
      error = "Select a project before exporting a report CSV.";
      return;
    }

    if (!reportCsvOutputPath.trim()) {
      error = "Report CSV output path is required.";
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
        filters: REPORT_CSV_DIALOG_FILTERS,
      });

      if (path && isCurrentWorkspace()) {
        reportCsvOutputPath = path;
      }
    });
  }

  function updateBackupSetting(key: string, value: string) {
    appSettings = [...appSettings.filter((entry) => entry.key !== key), { key, value }];
    reminderNow = Date.now();
  }

  async function changeBackupInterval(select: HTMLSelectElement) {
    const generation = workspaceGeneration;
    const value = select.value;
    select.value = reminder.interval;
    await run(async () => {
      await upsertAppSetting({ key: BACKUP_INTERVAL, value });
      if (workspaceGeneration === generation) updateBackupSetting(BACKUP_INTERVAL, value);
    }, () => workspaceGeneration === generation);
  }

  async function handleBackupWorkspace() {
    clearBackupReceipt();
    if (!backupOutputPath.trim()) {
      error = "Backup output path is required.";
      return;
    }

    const generation = backupReceiptGeneration;
    const workspace = workspaceGeneration;
    const isCurrent = () => generation === backupReceiptGeneration;
    const outputPath = backupOutputPath.trim();
    await run(async () => {
      const artifact = await backupWorkspace({ output_path: outputPath });
      if (workspace === workspaceGeneration && artifact.recorded_at != null) {
        updateBackupSetting(LAST_BACKUP, String(artifact.recorded_at));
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
      error = validationError;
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
      error = "No deterministic integrity repair is available.";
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
        filters: WORKSPACE_DIALOG_FILTERS,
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
        filters: SUPPORT_BUNDLE_DIALOG_FILTERS,
      });

      if (path && isCurrentWorkspace()) {
        supportBundleOutputPath = path;
      }
    });
  }

  async function handleExportBundle() {
    if (!selectedProjectId) {
      error = "Select a project before exporting a bundle.";
      return;
    }

    if (!bundleOutputPath.trim()) {
      error = "Bundle output path is required.";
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
        filters: BUNDLE_DIALOG_FILTERS,
      });

      if (path && isCurrentWorkspace()) {
        bundleOutputPath = path;
      }
    });
  }

  async function handleExportImportReviewHandoff() {
    if (!importReviewHandoffArtifact) {
      error = "Import review data is required before exporting a handoff.";
      return;
    }

    if (!importReviewHandoffOutputPath.trim()) {
      error = "Import review handoff output path is required.";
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
        filters: IMPORT_REVIEW_HANDOFF_DIALOG_FILTERS,
      });

      if (path && isCurrent()) {
        importReviewHandoffOutputPath = path;
      }
    }, isCurrent);
  }

  async function handleCopyImportReviewHandoffSummary() {
    if (!importReviewHandoffSummaryText.trim()) {
      error = "Import review handoff summary is empty.";
      return;
    }

    const generation = importReviewGeneration;
    const summary = importReviewHandoffSummaryText;
    const isCurrent = () =>
      generation === importReviewGeneration &&
      summary === importReviewHandoffSummaryText;
    await browse(async () => {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error(
          "Clipboard access is unavailable. Copy the handoff summary manually from the review panel.",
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
      error = "Bundle input path is required.";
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
      error = "Bundle input path is required.";
      return;
    }
    if (!lastImportResult || lastImportResult.conflicts.length === 0) {
      error = "Import conflicts are required before applying resolutions.";
      return;
    }
    if (pendingImportResolutions.length !== lastImportResult.conflicts.length) {
      error =
        "Select one resolution for each conflict before retrying the import.";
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
        error = formatErrorCause(cause);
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
        error = formatErrorCause(cause);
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
        error = formatErrorCause(cause);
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
        filters: BUNDLE_DIALOG_FILTERS,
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

  function projectTaskSummary(projectId: string) {
    if (projectId === selectedProjectId) {
      return `${tasks.length} loaded`;
    }

    return "Select to load";
  }

  function assigneeLabel(assigneeId: string | null) {
    if (!assigneeId) {
      return "Unassigned";
    }

    return (
      teamMembers.find((member) => member.id === assigneeId)?.name ?? "Unknown"
    );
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

  function formatDependencyTypeLabel(type: string) {
    switch (type) {
      case "start_to_start":
        return "Start to start";
      case "finish_to_finish":
        return "Finish to finish";
      case "start_to_finish":
        return "Start to finish";
      default:
        return "Finish to start";
    }
  }

  function formatDependencyLagLabel(lagMinutes: number) {
    if (lagMinutes === 0) {
      return "No lag";
    }

    const absoluteMinutes = Math.abs(lagMinutes);
    const wholeDays = absoluteMinutes / 1440;
    const wholeHours = absoluteMinutes / 60;
    const value =
      Number.isInteger(wholeDays) && wholeDays >= 1
        ? `${wholeDays}d`
        : Number.isInteger(wholeHours) && wholeHours >= 1
          ? `${wholeHours}h`
          : `${absoluteMinutes}m`;

    return lagMinutes > 0 ? `Lag ${value}` : `Lead ${value}`;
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
    dependency: (typeof ganttModel.dependencies)[number],
  ) {
    return `Select dependency ${dependency.predecessorTitle} to ${dependency.successorTitle}, ${dependency.dependencyTypeLabel}, ${dependency.lagLabel}`;
  }

  function cancelPointerInteractions() {
    ganttDragState = null;
    ganttDragUnits = 0;
    boardDragState = null;
  }

  function templateName(templateId: string | null) {
    if (!templateId) {
      return t("template.custom");
    }

    const template = projectTemplates.find(
      (candidate) => candidate.id === templateId,
    );
    return localizeTemplateName(
      currentLocale,
      templateId,
      template?.name ?? templateId,
    );
  }

  function templateDescription(template: ProjectTemplateSummary) {
    return localizeTemplateDescription(
      currentLocale,
      template.id,
      template.description,
    );
  }

  function templateSectorLabel(template: ProjectTemplateSummary) {
    return localizeTemplateSector(currentLocale, template.id, template.sector);
  }

  function buildPdfOutputPath(workspacePath: string, projectName: string) {
    const slug = projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return `${workspacePath}.${slug || "project"}-pdf-pack.pdf`;
  }

  function buildReportCsvOutputPath(
    workspacePath: string,
    projectName: string,
  ) {
    const slug = projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return `${workspacePath}.${slug || "project"}-report.csv`;
  }

  function buildBackupOutputPath(workspacePath: string) {
    return `${workspacePath}.backup.sqlite`;
  }

  function buildBundleOutputPath(workspacePath: string, projectName: string) {
    const slug = projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return `${workspacePath}.${slug || "project"}.900proj`;
  }

  function currentLocalIsoDate() {
    const now = new Date();
    const offsetMs = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
  }

  function buildImportReviewHandoffSummary(
    artifact: ImportReviewHandoffArtifact,
  ) {
    const lines = [
      `${t("transfer.project")}: ${artifact.project_name} (${artifact.project_id})`,
      `${t("transfer.appliedEntities")}: ${formatLocalizedNumber(
        artifact.summary.applied_entity_count,
      )}`,
      `${t("transfer.skippedEntities")}: ${formatLocalizedNumber(
        artifact.summary.skipped_entity_count,
      )}`,
      `${t("transfer.importedHistory")}: ${formatLocalizedNumber(
        artifact.summary.imported_change_log_count,
      )}`,
      `${t("transfer.resolvedEntities")}: ${formatLocalizedNumber(
        artifact.summary.resolved_entity_count,
      )}`,
      `${t("transfer.conflictCount")}: ${formatLocalizedNumber(
        artifact.summary.total_conflict_count,
      )}`,
      `${t("transfer.handoffSelectedResolutions")}: ${formatLocalizedNumber(
        artifact.summary.selected_resolution_count,
      )}`,
      `${t("transfer.handoffRemainingConflicts")}: ${formatLocalizedNumber(
        artifact.summary.unresolved_conflict_count,
      )}`,
    ];

    lines.push("", `${t("transfer.selectionAuditTitle")}:`);
    if (artifact.summary.strategy_summary.length === 0) {
      lines.push(`- ${t("common.none")}`);
    } else {
      for (const summary of artifact.summary.strategy_summary) {
        lines.push(
          `- ${formatLocalizedNumber(summary.count)} ${formatImportResolutionStrategyLabel(
            summary.strategy,
          )}`,
        );
      }
    }

    lines.push("", `${t("transfer.handoffResolutionList")}:`);
    if (artifact.resolutions.length === 0) {
      lines.push(`- ${t("common.none")}`);
    } else {
      for (const resolution of artifact.resolutions) {
        lines.push(
          `- ${formatImportReviewConflictLabel(resolution)} (${translateImportConflictEntityType(
            currentLocale,
            resolution.entity_type,
          )} · ${resolution.entity_id}) - ${translateImportConflictReason(
            currentLocale,
            resolution.reason,
          )} - ${formatImportResolutionStrategyLabel(
            resolution.strategy,
          )} - ${t("transfer.localVersion")} ${resolution.local_version ?? t("common.none")} / ${t("transfer.incomingVersion")} ${resolution.incoming_version}`,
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
    conflict: Pick<
      ImportReviewHandoffArtifact["resolutions"][number],
      "display_name" | "entity_type" | "entity_id"
    >,
  ) {
    return (
      conflict.display_name ??
      `${translateImportConflictEntityType(
        currentLocale,
        conflict.entity_type,
      )} ${conflict.entity_id}`
    );
  }

  function t(key: Parameters<typeof translate>[1]) {
    return translate(currentLocale, key);
  }

  function formatLocalizedNumber(value: number) {
    return formatNumber(value, currentLocale);
  }

  function formatBudgetMinor(
    value: number,
    currency: string | null | undefined,
  ) {
    return currency
      ? `${formatLocalizedNumber(value)} ${currency}`
      : formatLocalizedNumber(value);
  }

  function formatLocalizedDateTime(value: number | null) {
    return formatDateTime(value, currentLocale);
  }

  function formatLocalizedDate(value: string | null) {
    return formatDate(value, currentLocale);
  }

  function calendarEventLabel(sourceType: string) {
    return translateCalendarEventLabel(currentLocale, sourceType);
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

  function attachmentScopeLabel(attachment: AttachmentSummary) {
    if (attachment.task_title) {
      return attachment.task_title;
    }

    return attachmentNeedsTaskReassignment(attachment)
      ? t("attachments.deletedTask")
      : t("attachments.projectLevel");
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
    conflict: ImportProjectBundleResult["conflicts"][number],
  ) {
    const localOperation = translateImportConflictOperation(
      currentLocale,
      conflict.local_operation,
    );
    const incomingOperation = translateImportConflictOperation(
      currentLocale,
      conflict.incoming_operation,
    );
    return `${t("transfer.localVersion")} ${localOperation} ${conflict.local_version ?? t("common.none")} / ${t("transfer.incomingVersion")} ${incomingOperation} ${conflict.incoming_version}`;
  }

  function formatImportConflictFieldValue(
    value: string | null,
    operation: string | null,
  ) {
    if (operation === "delete") {
      return t("transfer.deletedState");
    }

    return value && value.trim().length > 0 ? value : t("common.none");
  }

  function formatImportConflictFieldLabel(
    diff: ConflictSummary["field_diffs"][number],
  ) {
    return translateImportConflictFieldLabel(
      currentLocale,
      diff.field,
      diff.label,
    );
  }

  function formatImportResolutionStrategyLabel(
    strategy: ImportConflictResolutionStrategy,
  ) {
    switch (strategy) {
      case "keep_local":
        return t("transfer.keepLocal");
      case "keep_local_file":
        return t("transfer.keepLocalFile");
      case "use_incoming_file":
        return t("transfer.useIncomingFile");
      case "use_incoming":
      default:
        return t("transfer.useIncoming");
    }
  }

  function importConflictEntityTypeFilterLabel(value: string) {
    if (value === "all") {
      return t("transfer.entityFilterAll");
    }

    return translateImportConflictEntityType(currentLocale, value);
  }

  function importConflictAttachmentCapabilityFilterLabel(
    value: ImportConflictAttachmentCapabilityFilter,
  ) {
    switch (value) {
      case "attachments_only":
        return t("transfer.attachmentFilterAny");
      case "local_attachment_actions":
        return t("transfer.attachmentFilterLocal");
      case "incoming_attachment_actions":
        return t("transfer.attachmentFilterIncoming");
      case "compare_available":
        return t("transfer.attachmentFilterCompare");
      case "hybrid_file_actions":
        return t("transfer.attachmentFilterHybrid");
      case "all":
      default:
        return t("transfer.attachmentFilterAll");
    }
  }

  function hasImportConflictFocusFilters() {
    return (
      importConflictEntityTypeFilter !== "all" ||
      importConflictAttachmentCapabilityFilter !== "all"
    );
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

  function formatBytes(value: number) {
    if (value < 1024) {
      return `${formatLocalizedNumber(value)} B`;
    }

    if (value < 1024 * 1024) {
      return `${(value / 1024).toFixed(1)} KB`;
    }

    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }

  function attachmentPreviewReasonLabel(preview: AttachmentPreview) {
    const messageKey = attachmentPreviewMessageKey(preview);
    return messageKey ? t(messageKey) : "";
  }

  function formatDuration(durationMs: number) {
    const totalMinutes = Math.max(0, Math.floor(durationMs / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours === 0) {
      return `${minutes} min`;
    }
    return `${hours}h ${minutes}m`;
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
  <meta
    name="description"
    content="Offline-first project management for developing economies."
  />
</svelte:head>

<div class="shell" dir={localeDirection(currentLocale)}>
  <aside class="sidebar">
    <div>
      <div class="section-header brand-header">
        <p class="eyebrow">900 Labs</p>
        <small
          class="status-pill release-badge"
          aria-label={`Release version v${version}`}
        >
          v{version}
        </small>
      </div>
      <h1>900Project</h1>
      <p class="lede">{t("sidebar.lede")}</p>
    </div>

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
            bind:value={createPath}
            on:input={() => (createPassphrase = "")}
            disabled={loading}
            placeholder="/path/to/workspace/900project.sqlite"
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
          <input bind:value={createPassphrase} type="password" disabled={loading} />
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
            bind:value={openPath}
            on:input={() => (openPassphrase = "")}
            disabled={loading}
            placeholder="/path/to/workspace/900project.sqlite"
          />
          <button
            class="secondary-button"
            disabled={loading}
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
        {t("workspace.encrypt")}
      </label>
      {#if openEncrypted}
        <p class="panel-note">
          {translate(currentLocale, "workspace.encryptionScope")}
        </p>
        <p class="panel-note" role="note">{t("workspace.upgradeWarning")}</p>
        <label>
          {t("workspace.passphrase")}
          <input bind:value={openPassphrase} type="password" disabled={loading} />
        </label>
      {/if}
      <button disabled={loading} on:click={handleOpenWorkspace}
        >{t("common.open")}</button
      >
    </section>

    {#if error}
      <section class="panel danger">
        <h2>{t("error.title")}</h2>
        <p>{error}</p>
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
          on:click={() => backupInput.focus()}
        >{reminderText.choose}</button>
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
              <p class="eyebrow">Projects</p>
              <h2>Project roster</h2>
            </div>
            <div class="project-meta">
              <strong>{selectedProject?.name ?? "No project selected"}</strong>
              <small
                >{selectedProject?.description ??
                  "Select a project to load its workflow."}</small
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
                  <strong>{project.name}</strong>
                  <p>
                    {project.status} · {templateName(project.template_id)} · {projectTaskSummary(
                      project.id,
                    )}
                  </p>
                  <p>Updated {formatLocalizedDateTime(project.updated_at)}</p>
                </div>
                <div class="row-actions">
                  <button on:click={() => handleArchiveProject(project.id)}
                    >Archive</button
                  >
                  <button on:click={() => handleUpdateProject(project)}
                    >Refresh</button
                  >
                  <button on:click={() => handleDeleteProject(project.id)}
                    >Delete</button
                  >
                </div>
              </div>
            {/each}
          </div>
        </article>

        <div class="stack">
          <article class="panel">
            <p class="eyebrow">Create project</p>
            <label>
              Project name
              <input
                bind:value={projectName}
                placeholder="Community health rollout"
              />
            </label>
            <label>
              Description
              <textarea bind:value={projectDescription}></textarea>
            </label>
            <label>
              Template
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
                Budget amount
                <input bind:value={projectBudgetAmount} inputmode="numeric" />
              </label>
              <label>
                Currency
                <input bind:value={projectBudgetCurrency} />
              </label>
            </div>
            <button disabled={loading} on:click={handleCreateProject}
              >Add project</button
            >
          </article>

          <article class="panel">
            <p class="eyebrow">Project dashboard</p>
            <div class="metric-grid">
              <div class="metric-tile">
                <span>Template</span>
                <strong
                  >{selectedProject
                    ? templateName(selectedProject.template_id)
                    : t("template.noneSelected")}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Total tasks</span>
                <strong
                  >{formatLocalizedNumber(
                    projectDashboardSummary?.total_tasks ?? 0,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Done</span>
                <strong
                  >{formatLocalizedNumber(
                    projectDashboardSummary?.completed_tasks ?? 0,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>In progress</span>
                <strong
                  >{formatLocalizedNumber(
                    projectDashboardSummary?.in_progress_tasks ?? 0,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Overdue</span>
                <strong
                  >{formatLocalizedNumber(
                    projectDashboardSummary?.overdue_tasks ?? 0,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Tracked time</span>
                <strong
                  >{formatDuration(
                    projectDashboardSummary?.tracked_duration_ms ?? 0,
                  )}</strong
                >
              </div>
            </div>
            <div class="detail-grid">
              <div>
                <span>Milestones</span>
                <strong
                  >{formatLocalizedNumber(
                    projectDashboardSummary?.milestone_count ??
                      visibleMilestones.length,
                  )}</strong
                >
              </div>
              <div>
                <span>Budget</span>
                <strong>
                  {selectedProject?.budget_amount !== null &&
                  selectedProject?.budget_currency
                    ? `${formatLocalizedNumber(selectedProject.budget_amount)} ${selectedProject.budget_currency}`
                    : "Not set"}
                </strong>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section class="workspace-panel">
        <article class="panel data-panel">
          <div class="section-header">
            <div>
              <p class="eyebrow">Tasks</p>
              <h2>
                {selectedProject
                  ? `${selectedProject.name} workflow`
                  : "Task workspace"}
              </h2>
            </div>
            <div class="segmented">
              <button
                class:selected={taskViewMode === "kanban"}
                on:click={() => (taskViewMode = "kanban")}
              >
                Kanban
              </button>
              <button
                class:selected={taskViewMode === "list"}
                on:click={() => (taskViewMode = "list")}
              >
                List
              </button>
              <button
                class:selected={taskViewMode === "gantt"}
                on:click={() => (taskViewMode = "gantt")}
              >
                Gantt
              </button>
              <button
                class:selected={taskViewMode === "calendar"}
                on:click={() => (taskViewMode = "calendar")}
              >
                Calendar
              </button>
            </div>
          </div>

          <div class="toolbar-grid">
            <label class="toolbar-search">
              Search tasks
              <input
                bind:value={searchQuery}
                placeholder="kickoff donor review"
              />
            </label>
            <div class="toolbar-actions">
              <button
                disabled={loading || !selectedProjectId}
                on:click={handleSearch}>Search</button
              >
              <button
                class="secondary-button"
                disabled={!activeSearchQuery}
                on:click={clearSearch}
              >
                Clear
              </button>
            </div>
            <label>
              Status filter
              <select bind:value={statusFilter}>
                <option value="all">All statuses</option>
                {#each taskStatusOptions as option}
                  <option value={option.value}>{option.label}</option>
                {/each}
              </select>
            </label>
            <label>
              Assignee filter
              <select bind:value={assigneeFilter}>
                <option value="all">Anyone</option>
                <option value="unassigned">Unassigned</option>
                {#each teamMembers as member}
                  <option value={member.id}>{member.name}</option>
                {/each}
              </select>
            </label>
          </div>

          <p class="panel-note">
            {#if activeSearchQuery}
              Search for "{activeSearchQuery}" matched {formatLocalizedNumber(
                searchResults.length,
              )} tasks in this project.
            {:else}
              Shared filters drive the list, Kanban, Gantt, and calendar views
              across the same task model.
            {/if}
          </p>

          {#if taskViewMode === "gantt"}
            <div class="zoom-toolbar">
              <p class="eyebrow">Zoom</p>
              <div class="row-actions">
                <div class="segmented">
                  {#each GANTT_ZOOM_LEVELS as level}
                    <button
                      class:selected={ganttZoom === level}
                      on:click={() => (ganttZoom = level)}
                    >
                      {level}
                    </button>
                  {/each}
                </div>
                <button class="secondary-button" on:click={zoomToFitGantt}
                  >Fit</button
                >
              </div>
            </div>
          {:else if taskViewMode === "calendar"}
            <div class="zoom-toolbar">
              <p class="eyebrow">Month</p>
              <div class="row-actions">
                <button
                  class="secondary-button"
                  on:click={() =>
                    (calendarMonthAnchor = shiftCalendarMonth(
                      calendarMonthAnchor,
                      -1,
                    ))}
                >
                  Prev
                </button>
                <button
                  class="secondary-button"
                  on:click={() =>
                    (calendarMonthAnchor = currentCalendarMonthAnchor())}
                >
                  Today
                </button>
                <button
                  class="secondary-button"
                  on:click={() =>
                    (calendarMonthAnchor = shiftCalendarMonth(
                      calendarMonthAnchor,
                      1,
                    ))}
                >
                  Next
                </button>
              </div>
            </div>
          {/if}

          {#if !selectedProjectId}
            <p class="empty">Create or select a project to load its tasks.</p>
          {:else if tasks.length === 0}
            <p class="empty">Create the first task for this project.</p>
          {:else if matchingTaskCount === 0}
            <p class="empty">
              No tasks match the current search and filter combination.
            </p>
          {:else if taskViewMode === "gantt"}
            {#if ganttModel.rows.length === 0 && ganttModel.milestones.length === 0}
              <p class="empty">
                Add start dates, due dates, or milestone dates to render the
                timeline.
              </p>
            {:else}
              <div class="gantt-frame">
                <div class="gantt-summary">
                  <strong
                    >{formatLocalizedNumber(ganttModel.rows.length)} scheduled tasks</strong
                  >
                  <small>
                    {ganttModel.unscheduledCount > 0
                      ? `${formatLocalizedNumber(ganttModel.unscheduledCount)} visible tasks still need dates.`
                      : "Every visible task is scheduled."}
                  </small>
                </div>
                <p class="panel-note">
                  Drag the bar body to move dates, or drag either handle to
                  resize. Dependencies and critical-path tasks render directly
                  in the same timeline.
                </p>

                <div class="gantt-shell">
                  <div class="gantt-rows">
                    <div class="gantt-row-label header">Task</div>
                    {#if ganttModel.milestones.length > 0}
                      <div class="gantt-row-label milestones">Milestones</div>
                    {/if}
                    {#each ganttModel.rows as row}
                      <button
                        class="gantt-row-label"
                        class:critical={row.isCritical}
                        class:selected={selectedTaskId === row.id}
                        on:click={() => (selectedTaskId = row.id)}
                      >
                        <span>{row.title}</span>
                        <small
                          >{getTaskStatusLabel(
                            row.status,
                            currentLocale,
                          )}</small
                        >
                      </button>
                    {/each}
                  </div>

                  <div class="gantt-canvas">
                    <svg
                      aria-label="Project timeline"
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
                          x={header.x + 10}
                          y="30">{header.label}</text
                        >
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
                            {dependency.predecessorTitle} to {dependency.successorTitle}
                            · {dependency.dependencyTypeLabel} · {dependency.lagLabel}
                          </title>
                          <path
                            aria-label={dependencyAccessibleLabel(dependency)}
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
                        />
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
                        <text
                          class="gantt-bar-label"
                          x={row.x + 12}
                          y={row.y + 18}
                        >
                          {row.startLabel} to {row.endLabel}
                        </text>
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
                Add task start dates, due dates, or milestone dates to populate
                the calendar.
              </p>
            {:else}
              <div class="calendar-frame">
                <div class="calendar-header">
                  <strong>{calendarModel.monthLabel}</strong>
                  <small
                    >{formatLocalizedNumber(matchingTaskCount)} filtered tasks visible
                    in this month view.</small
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
                          <strong>{day.dayNumber}</strong>
                          {#if day.isToday}
                            <span class="task-chip">Today</span>
                          {:else if day.isHoliday}
                            <span class="task-chip">Holiday</span>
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
                              <strong>{event.title}</strong>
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
                      style={`padding-left: ${0.9 + row.depth * 1.25}rem`}
                    >
                      <strong>{row.title}</strong>
                      <div class="task-meta">
                        <span class="task-chip"
                          >{getTaskStatusLabel(row.status, currentLocale)}</span
                        >
                        <span>{row.priority}</span>
                        <span>{assigneeLabel(row.assignee_id)}</span>
                        <span
                          >{row.due_date
                            ? `Due ${row.due_date}`
                            : "No due date"}</span
                        >
                      </div>
                    </div>
                    {#if task}
                      <div class="row-actions">
                        <button on:click={() => (selectedTaskId = task.id)}
                          >Select</button
                        >
                        <button
                          disabled={!canMoveTask(task, "left")}
                          on:click={() => handleTaskMove(task.id, "left")}
                        >
                          Back
                        </button>
                        <button
                          disabled={!canMoveTask(task, "right")}
                          on:click={() => handleTaskMove(task.id, "right")}
                        >
                          Forward
                        </button>
                        <button on:click={() => handleDeleteTask(task.id)}
                          >Delete</button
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
                  Drag from a card handle to drop before, after, or at the end
                  of a lane. The move buttons remain the keyboard-first
                  fallback.
                {:else}
                  Clear search and board filters to enable pointer drag.
                  Persisted board order stays guarded against partial visible
                  subsets.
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
                          {formatLocalizedNumber(column.tasks.length)} tasks
                        </h3>
                      </div>
                    </header>

                    {#if column.tasks.length === 0}
                      <p class="empty compact-empty">No tasks in this lane.</p>
                    {:else}
                      <div class="kanban-cards">
                        {#each column.tasks as task}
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
                                <strong>{task.title}</strong>
                                <p>
                                  {task.description ?? "No description yet."}
                                </p>
                              </div>
                              <div class="card-top-actions">
                                <button
                                  class="secondary-button"
                                  on:click={() => (selectedTaskId = task.id)}
                                >
                                  Select
                                </button>
                                <button
                                  class="secondary-button drag-handle"
                                  disabled={!boardPointerDragEnabled}
                                  on:pointerdown={(event) =>
                                    startBoardPointerDrag(task.id, event)}
                                >
                                  Drag
                                </button>
                              </div>
                            </div>
                            <div class="task-meta">
                              <span class="task-chip">{task.priority}</span>
                              <span>{assigneeLabel(task.assignee_id)}</span>
                              <span
                                >{task.due_date
                                  ? `Due ${task.due_date}`
                                  : "No due date"}</span
                              >
                            </div>
                            <div class="row-actions board-actions">
                              <button
                                disabled={!canMoveTask(task, "up")}
                                on:click={() => handleTaskMove(task.id, "up")}
                              >
                                Up
                              </button>
                              <button
                                disabled={!canMoveTask(task, "down")}
                                on:click={() => handleTaskMove(task.id, "down")}
                              >
                                Down
                              </button>
                              <button
                                disabled={!canMoveTask(task, "left")}
                                on:click={() => handleTaskMove(task.id, "left")}
                              >
                                Left
                              </button>
                              <button
                                disabled={!canMoveTask(task, "right")}
                                on:click={() =>
                                  handleTaskMove(task.id, "right")}
                              >
                                Right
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
            <p class="eyebrow">Create task</p>
            <label>
              Title
              <input
                bind:value={taskTitle}
                placeholder="Draft donor reporting backlog"
              />
            </label>
            <label>
              Description
              <textarea bind:value={taskDescription}></textarea>
            </label>
            <div class="two-up">
              <label>
                Status
                <select bind:value={taskStatus}>
                  {#each taskStatusOptions as option}
                    <option value={option.value}>{option.label}</option>
                  {/each}
                </select>
              </label>
              <label>
                Priority
                <select bind:value={taskPriority}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                Parent task
                <select bind:value={taskParentId}>
                  <option value="">None</option>
                  {#each tasks as task}
                    <option value={task.id}>{task.title}</option>
                  {/each}
                </select>
              </label>
              <label>
                Assignee
                <select bind:value={taskAssigneeId}>
                  <option value="">Unassigned</option>
                  {#each teamMembers as member}
                    <option value={member.id}>{member.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                Start date
                <input bind:value={taskStartDate} type="date" />
              </label>
              <label>
                Due date
                <input bind:value={taskDueDate} type="date" />
              </label>
              <label>
                Estimated minutes
                <input bind:value={taskEstimatedMinutes} inputmode="numeric" />
              </label>
            </div>
            <button
              disabled={loading || !selectedProjectId}
              on:click={handleCreateTask}>Add task</button
            >
          </article>

          <article class="panel">
            <p class="eyebrow">Timer</p>
            {#if workspaceTimer}
              <div
                class="timer-banner"
                class:paused={workspaceTimer.state === "paused"}
              >
                <strong>{workspaceTimer.task_title}</strong>
                <small>
                  {workspaceTimer.state === "paused" ? "Paused" : "Running"} ·
                  {formatDuration(workspaceTimer.accumulated_ms)}
                </small>
              </div>
            {/if}
            {#if selectedTask}
              <h3>{selectedTask.title}</h3>
              <p class="panel-note">
                {selectedTask.description ?? "No description provided yet."}
              </p>
              <div class="detail-grid">
                <div>
                  <span>Status</span>
                  <strong
                    >{getTaskStatusLabel(
                      selectedTask.status,
                      currentLocale,
                    )}</strong
                  >
                </div>
                <div>
                  <span>Priority</span>
                  <strong>{selectedTask.priority}</strong>
                </div>
                <div>
                  <span>Assignee</span>
                  <strong>{assigneeLabel(selectedTask.assignee_id)}</strong>
                </div>
                <div>
                  <span>Estimate</span>
                  <strong>
                    {selectedTask.estimated_minutes !== null
                      ? `${formatLocalizedNumber(selectedTask.estimated_minutes)} min`
                      : "Not estimated"}
                  </strong>
                </div>
              </div>
              <label>
                Time entry note
                <input
                  bind:value={timerDescription}
                  placeholder="Pairing, field visit, donor prep"
                />
              </label>
              <div class="row-actions">
                <button
                  disabled={loading || !!workspaceTimer}
                  on:click={handleStartTimer}>Start</button
                >
                <button
                  disabled={loading || workspaceTimer?.state !== "running"}
                  on:click={handlePauseTimer}
                >
                  Pause
                </button>
                <button
                  disabled={loading || workspaceTimer?.state !== "paused"}
                  on:click={handleResumeTimer}
                >
                  Resume
                </button>
                <button
                  disabled={loading || !workspaceTimer}
                  on:click={handleStopTimer}>Stop</button
                >
              </div>
            {:else}
              <p class="empty">Select a task from the list or the board.</p>
            {/if}
          </article>

          <article class="panel">
            <p class="eyebrow">
              {taskViewMode === "gantt"
                ? "Dependencies"
                : "Recent time entries"}
            </p>
            {#if taskViewMode === "gantt"}
              <div class="two-up">
                <label>
                  Predecessor
                  <select bind:value={dependencyPredecessorId}>
                    <option value="">Select task</option>
                    {#each dependencyFormTasks as task}
                      <option value={task.id}>{task.title}</option>
                    {/each}
                  </select>
                </label>
                <label>
                  Successor
                  <select bind:value={dependencySuccessorId}>
                    <option value="">Select task</option>
                    {#each dependencyFormTasks as task}
                      <option value={task.id}>{task.title}</option>
                    {/each}
                  </select>
                </label>
              </div>
              <label>
                Type
                <select bind:value={dependencyType}>
                  <option value="finish_to_start">Finish to start</option>
                  <option value="start_to_start">Start to start</option>
                  <option value="finish_to_finish">Finish to finish</option>
                  <option value="start_to_finish">Start to finish</option>
                </select>
              </label>
              <label>
                Lag minutes
                <input bind:value={dependencyLagMinutes} inputmode="numeric" />
              </label>
              <button
                disabled={loading || !selectedProjectId}
                on:click={handleCreateDependency}
              >
                Add dependency
              </button>
              {#if selectedDependency}
                {@const selectedVisibleDependency =
                  ganttModel.dependencies.find(
                    (dependency) => dependency.id === selectedDependency.id,
                  )}
                <div class="selection-audit">
                  <strong
                    >{selectedDependency.predecessor_title} -> {selectedDependency.successor_title}</strong
                  >
                  <p>
                    {selectedVisibleDependency?.dependencyTypeLabel ??
                      formatDependencyTypeLabel(
                        selectedDependency.dependency_type,
                      )} ·
                    {selectedVisibleDependency?.lagLabel ??
                      formatDependencyLagLabel(selectedDependency.lag_minutes)}
                    {#if selectedVisibleDependency?.isCritical}
                      · Critical path
                    {/if}
                  </p>
                </div>
              {/if}
              {#if taskDependencies.length === 0}
                <p class="empty">
                  Dependencies appear here after the first linked task pair.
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
                          >{dependency.predecessor_title} -> {dependency.successor_title}</strong
                        >
                        <p>
                          {formatDependencyTypeLabel(
                            dependency.dependency_type,
                          )} ·
                          {formatDependencyLagLabel(dependency.lag_minutes)}
                        </p>
                      </div>
                      <div class="row-actions">
                        <button
                          class="secondary-button"
                          on:click={() => handleSelectDependency(dependency.id)}
                        >
                          {selectedDependencyId === dependency.id
                            ? "Selected"
                            : "Select"}
                        </button>
                        <button
                          on:click={() => handleDeleteDependency(dependency.id)}
                          >Delete</button
                        >
                      </div>
                    </div>
                  {/each}
                </div>
              {/if}
            {:else if recentTimeEntries.length === 0}
              <p class="empty">
                Tracked time appears here after the first completed timer.
              </p>
            {:else}
              <div class="task-list compact">
                {#each recentTimeEntries as entry}
                  <div class="task-row">
                    <div>
                      <strong>{entry.task_title}</strong>
                      <p>
                        {formatDuration(entry.duration_ms)} · {entry.member_name ??
                          "Unassigned"}
                      </p>
                      <p>{formatLocalizedDateTime(entry.started_at)}</p>
                    </div>
                    <small>{entry.description ?? "No note"}</small>
                  </div>
                {/each}
              </div>
            {/if}
          </article>
        </div>
      </section>

      <section class="workspace-panel">
        <article class="panel">
          <p class="eyebrow">Budgets</p>
          {#if !selectedProject}
            <p class="empty">
              Select a project to manage its budget categories and donor
              allocations.
            </p>
          {:else}
            <div class="two-up">
              <label>
                Total budget
                <input
                  bind:value={projectBudgetEditAmount}
                  inputmode="numeric"
                />
              </label>
              <label>
                Currency
                <input bind:value={projectBudgetEditCurrency} />
              </label>
            </div>
            <button disabled={loading} on:click={handleSaveProjectBudget}
              >Save project budget</button
            >
            <div class="metric-grid">
              <div class="metric-tile">
                <span>Planned</span>
                <strong>
                  {projectBudgetSummary?.budget_amount != null &&
                  selectedProject.budget_currency
                    ? formatBudgetMinor(
                        projectBudgetSummary.budget_amount,
                        selectedProject.budget_currency,
                      )
                    : "Not set"}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Categorized</span>
                <strong>
                  {formatBudgetMinor(
                    projectBudgetSummary?.category_total_minor ?? 0,
                    projectBudgetSummary?.budget_currency ??
                      selectedProject.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Donor funded</span>
                <strong>
                  {formatBudgetMinor(
                    projectBudgetSummary?.allocation_total_minor ?? 0,
                    projectBudgetSummary?.budget_currency ??
                      selectedProject.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Actual spent</span>
                <strong>
                  {formatBudgetMinor(
                    projectBudgetSummary?.actual_total_minor ?? 0,
                    projectBudgetSummary?.budget_currency ??
                      selectedProject.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Unassigned</span>
                <strong>
                  {projectBudgetSummary?.unassigned_minor != null
                    ? formatBudgetMinor(
                        projectBudgetSummary?.unassigned_minor ?? 0,
                        projectBudgetSummary?.budget_currency ??
                          selectedProject.budget_currency,
                      )
                    : "Not set"}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Budget variance</span>
                <strong>
                  {projectBudgetSummary?.budget_variance_minor != null
                    ? formatBudgetMinor(
                        projectBudgetSummary.budget_variance_minor,
                        projectBudgetSummary?.budget_currency ??
                          selectedProject.budget_currency,
                      )
                    : "Not set"}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Funding variance</span>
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
                Category name
                <input
                  bind:value={budgetCategoryName}
                  placeholder="Field delivery"
                />
              </label>
              <label>
                Category amount
                <input
                  bind:value={budgetCategoryAmount}
                  inputmode="numeric"
                  placeholder="25000"
                />
              </label>
            </div>
            <label>
              Category notes
              <input
                bind:value={budgetCategoryNotes}
                placeholder="Vehicles, fuel, and local logistics"
              />
            </label>
            <button
              disabled={loading || !selectedProjectId}
              on:click={handleCreateBudgetCategory}
            >
              Add category
            </button>
            {#if !projectBudgetSummary || projectBudgetSummary.categories.length === 0}
              <p class="empty">
                Budget categories appear here after the first planned line item.
              </p>
            {:else}
              <div class="task-list compact">
                {#each projectBudgetSummary.categories as category}
                  <div class="task-row">
                    <div>
                      <strong>{category.name}</strong>
                      <p>
                        {formatBudgetMinor(
                          category.amount_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} planned ·
                        {formatBudgetMinor(
                          category.allocated_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} funded ·
                        {formatBudgetMinor(
                          category.actual_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} spent ·
                        {formatBudgetMinor(
                          category.variance_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} variance
                      </p>
                      <p>
                        {formatLocalizedNumber(category.expense_count)} expense entries
                        · {formatBudgetMinor(
                          category.remaining_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} still unfunded within plan
                      </p>
                      <p>{category.notes ?? "No category notes"}</p>
                    </div>
                    <button
                      on:click={() => handleDeleteBudgetCategory(category.id)}
                      >Delete</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
            <div class="two-up">
              <label>
                Donor
                <input
                  bind:value={budgetAllocationDonorName}
                  placeholder="Acme Foundation"
                />
              </label>
              <label>
                Category
                <select bind:value={budgetAllocationCategoryId}>
                  <option value="">Select category</option>
                  {#each projectBudgetSummary?.categories ?? [] as category}
                    <option value={category.id}>{category.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                Donor amount
                <input
                  bind:value={budgetAllocationAmount}
                  inputmode="numeric"
                  placeholder="10000"
                />
              </label>
              <label>
                Allocation notes
                <input
                  bind:value={budgetAllocationNotes}
                  placeholder="Restricted to reporting and audits"
                />
              </label>
            </div>
            <button
              disabled={loading ||
                !selectedProjectId ||
                !budgetAllocationCategoryId}
              on:click={handleCreateBudgetAllocation}
            >
              Add donor allocation
            </button>
            {#if donorBudgetSummaries.length > 0}
              <div class="task-list compact">
                {#each donorBudgetSummaries as donor}
                  <div class="task-row">
                    <div>
                      <strong>{donor.donor_name}</strong>
                      <p>
                        {formatBudgetMinor(
                          donor.amount_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} committed · {formatBudgetMinor(
                          donor.actual_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} spent · {formatBudgetMinor(
                          donor.variance_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} open
                      </p>
                      <p>
                        {formatLocalizedNumber(donor.allocation_count)} allocations
                        · {formatLocalizedNumber(donor.expense_count)} expense entries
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
                      <strong
                        >{allocation.donor_name} -> {allocation.category_name}</strong
                      >
                      <p>
                        {formatBudgetMinor(
                          allocation.amount_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )} committed
                      </p>
                      <p>{allocation.notes ?? "No allocation notes"}</p>
                    </div>
                    <button
                      on:click={() =>
                        handleDeleteBudgetAllocation(allocation.id)}
                      >Delete</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
            <div class="two-up">
              <label>
                Expense description
                <input
                  bind:value={budgetExpenseDescription}
                  placeholder="Fuel for site visits"
                />
              </label>
              <label>
                Category
                <select bind:value={budgetExpenseCategoryId}>
                  <option value="">Select category</option>
                  {#each projectBudgetSummary?.categories ?? [] as category}
                    <option value={category.id}>{category.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                Expense amount
                <input
                  bind:value={budgetExpenseAmount}
                  inputmode="numeric"
                  placeholder="8500"
                />
              </label>
              <label>
                Spent on
                <input
                  bind:value={budgetExpenseSpentOn}
                  placeholder="2026-07-03"
                  type="date"
                />
              </label>
            </div>
            <div class="two-up">
              <label>
                Donor link (optional)
                <input
                  bind:value={budgetExpenseDonorName}
                  placeholder="Acme Foundation"
                />
              </label>
              <label>
                Expense notes
                <input
                  bind:value={budgetExpenseNotes}
                  placeholder="Approved by field coordinator"
                />
              </label>
            </div>
            <button
              disabled={loading ||
                !selectedProjectId ||
                !budgetExpenseCategoryId}
              on:click={handleCreateBudgetExpenseEntry}
            >
              Add expense entry
            </button>
            {#if !projectBudgetSummary?.expenses.length}
              <p class="empty">
                Expense entries appear here after the first logged actual.
              </p>
            {:else}
              <div class="task-list compact">
                {#each projectBudgetSummary.expenses as expense}
                  <div class="task-row">
                    <div>
                      <strong>{expense.description}</strong>
                      <p>
                        {formatLocalizedDate(expense.spent_on)} · {expense.category_name}
                        · {expense.donor_name ?? "Unlinked actual"}
                      </p>
                      <p>
                        {formatBudgetMinor(
                          expense.amount_minor,
                          projectBudgetSummary?.budget_currency ??
                            selectedProject.budget_currency,
                        )}
                      </p>
                      <p>{expense.notes ?? "No expense notes"}</p>
                    </div>
                    <button
                      on:click={() =>
                        handleDeleteBudgetExpenseEntry(expense.id)}
                      >Delete</button
                    >
                  </div>
                {/each}
              </div>
            {/if}
          {/if}
        </article>

        <article class="panel">
          <p class="eyebrow">Work calendar</p>
          {#if !selectedProjectId || !currentProjectSchedule}
            <p class="empty">
              Select a project to model working days, holidays, and capacity
              overrides.
            </p>
          {:else}
            <div class="metric-grid">
              <div class="metric-tile">
                <span>Capacity basis</span>
                <strong
                  >{formatCapacityMinutes(
                    currentProjectSchedule.work_calendar
                      .default_daily_capacity_minutes,
                  )}/day</strong
                >
              </div>
              <div class="metric-tile">
                <span>Working days in window</span>
                <strong
                  >{formatLocalizedNumber(
                    currentProjectSchedule.working_day_count,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Window holidays</span>
                <strong
                  >{formatLocalizedNumber(
                    currentProjectSchedule.window_holiday_dates.length,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Weekday rule</span>
                <strong
                  >{formatWorkingWeekdayLabels(
                    currentProjectSchedule.work_calendar.working_weekdays,
                  )}</strong
                >
              </div>
            </div>
            <label>
              Calendar name
              <input
                bind:value={projectWorkCalendarName}
                placeholder="Field delivery calendar"
              />
            </label>
            <div class="weekday-toggle-grid">
              {#each calendarWeekdayLabels as label, weekday}
                <button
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
                Default daily capacity (minutes)
                <input
                  bind:value={projectWorkCalendarCapacityMinutes}
                  inputmode="numeric"
                  placeholder="480"
                />
              </label>
              <label>
                Utilization window
                <input
                  disabled
                  value={`${currentProjectSchedule.utilization_window_start} -> ${currentProjectSchedule.utilization_window_end}`}
                />
              </label>
            </div>
            <label>
              Holiday dates
              <textarea
                bind:value={projectWorkCalendarHolidayText}
                placeholder="2026-07-10&#10;2026-07-28"
              ></textarea>
            </label>
            <button disabled={loading} on:click={handleSaveProjectWorkCalendar}
              >Save work calendar</button
            >
            <p class="panel-note">
              Reports and the month calendar now use this local schedule instead
              of the old fixed Monday-Friday, eight-hour assumption.
            </p>

            <div class="task-list compact">
              {#if teamMembers.length === 0}
                <p class="empty">
                  Add team members before saving member-specific capacity
                  overrides.
                </p>
              {:else}
                {#each teamMembers as member}
                  <div class="task-row stack">
                    <div>
                      <strong>{member.name}</strong>
                      <p>
                        {projectCapacityProfileFor(member.id)
                          ? "Custom override active"
                          : `Using default ${formatCapacityMinutes(
                              currentProjectSchedule.work_calendar
                                .default_daily_capacity_minutes,
                            )}/day`}
                      </p>
                    </div>
                    <div class="two-up">
                      <label>
                        Capacity minutes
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
                        Notes
                        <input
                          placeholder="Part-time or field-only allocation"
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
                        Save override
                      </button>
                      <button
                        class="secondary-button"
                        disabled={loading ||
                          !projectCapacityProfileFor(member.id)}
                        on:click={() =>
                          handleDeleteProjectCapacityOverride(member.id)}
                      >
                        Remove override
                      </button>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
          {/if}
        </article>

        <article class="panel">
          <p class="eyebrow">Recurring tasks</p>
          {#if !selectedProjectId}
            <p class="empty">
              Select a project to define recurring task rules.
            </p>
          {:else}
            <label>
              Title
              <input
                bind:value={recurrenceTitle}
                placeholder="Monthly donor narrative"
              />
            </label>
            <label>
              Description
              <textarea
                bind:value={recurrenceDescription}
                placeholder="Prepare the monthly evidence pack and draft."
              ></textarea>
            </label>
            <div class="two-up">
              <label>
                Frequency
                <select bind:value={recurrenceFrequency}>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
              <label>
                Interval
                <input
                  bind:value={recurrenceIntervalCount}
                  inputmode="numeric"
                />
              </label>
            </div>
            <div class="two-up">
              <label>
                Next run date
                <input bind:value={recurrenceNextRunDate} type="date" />
              </label>
              <label>
                Assignee
                <select bind:value={recurrenceAssigneeId}>
                  <option value="">Unassigned</option>
                  {#each teamMembers as member}
                    <option value={member.id}>{member.name}</option>
                  {/each}
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                Status
                <select bind:value={recurrenceStatus}>
                  {#each taskStatusOptions as option}
                    <option value={option.value}>{option.label}</option>
                  {/each}
                </select>
              </label>
              <label>
                Priority
                <select bind:value={recurrencePriority}>
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                </select>
              </label>
            </div>
            <div class="two-up">
              <label>
                Start offset days
                <input
                  bind:value={recurrenceStartOffsetDays}
                  inputmode="numeric"
                />
              </label>
              <label>
                Due offset days
                <input
                  bind:value={recurrenceDueOffsetDays}
                  inputmode="numeric"
                  placeholder="optional"
                />
              </label>
            </div>
            <label>
              Estimated minutes
              <input
                bind:value={recurrenceEstimatedMinutes}
                inputmode="numeric"
                placeholder="90"
              />
            </label>
            <button
              disabled={loading || !selectedProjectId}
              on:click={handleCreateRecurringRule}
            >
              Add recurring rule
            </button>
            <p class="panel-note">
              Rules create due tasks on workspace open and catch up overdue runs
              without duplicates.
            </p>
            {#if recurringTaskRules.length === 0}
              <p class="empty">
                Recurring rules appear here after the first saved cadence.
              </p>
            {:else}
              <div class="task-list compact">
                {#each recurringTaskRules as rule}
                  <div class="task-row">
                    <div>
                      <strong>{rule.title}</strong>
                      <p>{describeRecurringRule(rule)}</p>
                      <p>
                        Next {formatLocalizedDate(rule.next_run_date)} · Last {formatLocalizedDate(
                          rule.last_run_date,
                        )}
                      </p>
                    </div>
                    <button on:click={() => handleDeleteRecurringRule(rule.id)}
                      >Delete</button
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
          <p class="eyebrow">Reports</p>
          {#if !selectedProjectId || !projectReportSummary}
            <p class="empty">
              Select a project to review burndown, burnup, velocity, and
              utilization.
            </p>
          {:else}
            <div class="metric-grid">
              <div class="metric-tile">
                <span>Peak velocity</span>
                <strong
                  >{formatLocalizedNumber(
                    peakVelocity(projectReportSummary.velocity),
                  )} tasks/week</strong
                >
              </div>
              <div class="metric-tile">
                <span>Upcoming dated items</span>
                <strong
                  >{formatLocalizedNumber(upcomingReportEvents.length)}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Funded budget</span>
                <strong>
                  {projectReportSummary.budget_currency
                    ? formatBudgetMinor(
                        projectReportSummary.funded_minor,
                        projectReportSummary.budget_currency,
                      )
                    : formatLocalizedNumber(projectReportSummary.funded_minor)}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Actual spent</span>
                <strong>
                  {formatBudgetMinor(
                    projectReportSummary.actual_minor,
                    projectReportSummary.budget_currency,
                  )}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Budget variance</span>
                <strong>
                  {projectReportSummary.budget_variance_minor != null
                    ? formatBudgetMinor(
                        projectReportSummary.budget_variance_minor,
                        projectReportSummary.budget_currency,
                      )
                    : "Not set"}
                </strong>
              </div>
              <div class="metric-tile">
                <span>Funding variance</span>
                <strong>
                  {formatBudgetMinor(
                    projectReportSummary.funding_variance_minor,
                    projectReportSummary.budget_currency,
                  )}
                </strong>
              </div>
            </div>
            <p class="panel-note">
              Utilization uses {formatLocalizedNumber(
                projectReportSummary.schedule.working_day_count,
              )} working days from {formatWorkingWeekdayLabels(
                projectReportSummary.schedule.work_calendar.working_weekdays,
              )} with a default capacity of {formatCapacityMinutes(
                projectReportSummary.schedule.work_calendar
                  .default_daily_capacity_minutes,
              )}
              /day. Budget actuals currently include {formatLocalizedNumber(
                projectReportSummary.budget.expenses.length,
              )} expense entries, with {formatBudgetMinor(
                projectReportSummary.budget.donor_linked_actual_total_minor,
                projectReportSummary.budget_currency,
              )} donor-linked and {formatBudgetMinor(
                projectReportSummary.budget.unlinked_actual_total_minor,
                projectReportSummary.budget_currency,
              )} unlinked.
            </p>

            <div class="report-grid">
              <article class="report-card">
                <div class="report-card-header">
                  <strong>Burndown</strong>
                  <small
                    >{formatLocalizedNumber(latestBurndownRemaining)} remaining</small
                  >
                </div>
                {#if burndownPath}
                  <svg
                    aria-label="Burndown chart"
                    class="report-chart"
                    viewBox="0 0 220 72"
                  >
                    <path d={burndownPath} />
                  </svg>
                {:else}
                  <p class="empty">
                    Burndown appears after task history is recorded.
                  </p>
                {/if}
              </article>

              <article class="report-card">
                <div class="report-card-header">
                  <strong>Burnup</strong>
                  <small>
                    {formatLocalizedNumber(latestBurnupCompleted)} of
                    {formatLocalizedNumber(latestBurnupScope)} completed
                  </small>
                </div>
                {#if burnupCompletedPath && burnupScopePath}
                  <svg
                    aria-label="Burnup chart"
                    class="report-chart"
                    viewBox="0 0 220 72"
                  >
                    <path class="secondary" d={burnupScopePath} />
                    <path d={burnupCompletedPath} />
                  </svg>
                {:else}
                  <p class="empty">
                    Burnup appears after task history is recorded.
                  </p>
                {/if}
              </article>
            </div>

            <div class="two-up report-columns">
              <div class="task-list compact">
                {#each projectReportSummary.velocity as bucket}
                  <div class="task-row">
                    <div>
                      <strong
                        >{formatLocalizedDate(bucket.week_start)} to {formatLocalizedDate(
                          bucket.week_end,
                        )}</strong
                      >
                      <p>
                        {formatLocalizedNumber(bucket.completed_task_count)} tasks
                        ·
                        {formatLocalizedNumber(
                          bucket.completed_estimated_minutes,
                        )} estimated minutes
                      </p>
                    </div>
                  </div>
                {/each}
              </div>

              <div class="task-list compact">
                {#if projectReportSummary.utilization.length === 0}
                  <p class="empty">
                    Utilization populates after completed time entries exist.
                  </p>
                {:else}
                  {#each projectReportSummary.utilization as summary}
                    <div class="task-row">
                      <div class="utilization-block">
                        <strong>{summary.member_name}</strong>
                        <p>
                          {formatLocalizedNumber(summary.tracked_minutes)} tracked
                          /
                          {formatLocalizedNumber(summary.available_minutes)} available
                          minutes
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
          <p class="eyebrow">Calendar share</p>
          {#if !selectedProjectId || !projectReportSummary}
            <p class="empty">
              Select a project to prepare calendar-based exports and WhatsApp
              updates.
            </p>
          {:else}
            <label>
              {t("exports.reportCsvPath")}
              <div class="path-picker">
                <input
                  bind:value={reportCsvOutputPath}
                  placeholder="/path/to/project-report.csv"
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
                  No dated task or milestone events fall in the next 14 days.
                </p>
              {:else}
                {#each upcomingReportEvents as event}
                  <div class="task-row">
                    <div>
                      <strong>{event.title}</strong>
                      <p>
                        {formatLocalizedDate(event.date)} · {calendarEventLabel(
                          event.source_type,
                        )}
                      </p>
                      <p>
                        {event.assignee_name ?? "No assignee"} · {event.status}
                      </p>
                    </div>
                  </div>
                {/each}
              {/if}
            </div>
            <label>
              WhatsApp share preview
              <textarea readonly
                >{projectReportSummary.whatsapp_share_text}</textarea
              >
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
            <label>
              {t("settings.language")}
              <select bind:value={currentLocale}>
                {#each LOCALE_OPTIONS as option}
                  <option value={option.value}>{option.label}</option>
                {/each}
              </select>
            </label>
            <label class="checkbox">
              <input bind:checked={appLockEnabled} type="checkbox" />
              {t("settings.workspaceLock")}
            </label>
          </div>
          <p class="panel-note">{t("settings.languageHelp")}</p>
          <button
            disabled={loading || !status?.is_open}
            on:click={handleSaveLocale}>{t("common.save")}</button
          >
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
                  <strong>{setting.key}</strong>
                  <p>{setting.value}</p>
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
                bind:value={backupOutputPath}
                on:input={clearBackupReceipt}
                placeholder="/path/to/workspace.backup.sqlite"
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
              {t("transfer.backupReceipt")}: {formatLocalizedNumber(backupReceiptBytes)}.
              {t("transfer.backupReceiptNote")}
              {#if backupRecordingFailed}{reminderText.unrecorded}{/if}
            </p>
            <button
              class="secondary-button"
              disabled={loading}
              on:click={() => recoveryPanel.showBackup(backupOutputPath.trim(), !!status?.encrypted)}
            >{reminderText.verify}</button>
          {/if}
          <label>
            {t("transfer.supportBundlePath")}
            <div class="path-picker">
              <input
                bind:value={supportBundleOutputPath}
                placeholder="/path/to/workspace.support-bundle.json"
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
            Run integrity audit
          </button>
          {#if canRepairOrphanAttachmentBlobs(workspaceIntegrityReport)}
            <button
              class="secondary-button"
              disabled={loading || !status?.is_open}
              on:click={handleRepairOrphanAttachmentBlobs}
            >
              Prune orphan attachment blobs
            </button>
          {/if}
          {#if workspaceIntegrityReport}
            <div class="metric-grid">
              <div class="metric-tile">
                <span>Integrity status</span>
                <strong
                  >{workspaceIntegrityReport.healthy
                    ? "Healthy"
                    : "Issues found"}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Blocking findings</span>
                <strong
                  >{formatLocalizedNumber(
                    workspaceIntegrityReport.blocking_finding_count,
                  )}</strong
                >
              </div>
              <div class="metric-tile">
                <span>Repairable findings</span>
                <strong
                  >{formatLocalizedNumber(
                    workspaceIntegrityReport.repairable_finding_count,
                  )}</strong
                >
              </div>
            </div>
            <p class="panel-note">
              Generated {formatLocalizedDateTime(
                workspaceIntegrityReport.generated_at,
              )}. This audit is read-only; only deterministic orphan-blob
              cleanup is surfaced as an explicit repair action.
            </p>
            {#if lastWorkspaceIntegrityRepair}
              <p class="panel-note">
                Last repair ran `{lastWorkspaceIntegrityRepair.action}` and
                changed {formatLocalizedNumber(
                  lastWorkspaceIntegrityRepair.repaired_count,
                )} blob(s).
              </p>
            {/if}
            <div class="task-list compact">
              {#if workspaceIntegrityReport.findings.length === 0}
                <p class="empty">No integrity findings were detected.</p>
              {:else}
                {#each workspaceIntegrityReport.findings as finding}
                  <div class="task-row">
                    <div>
                      <strong>{formatIntegrityFindingCode(finding.code)}</strong
                      >
                      <p>{finding.message}</p>
                      <p>
                        {finding.level} · {finding.blocking
                          ? "blocking"
                          : "advisory"} · {formatIntegrityRepairAction(
                          finding.repair_action,
                        )}
                      </p>
                      <p>
                        {formatLocalizedNumber(finding.evidence.length)} reference
                        {finding.evidence.length === 1 ? "" : "s"}
                      </p>
                      {#each summarizeIntegrityEvidence(finding) as evidence}
                        <p>
                          {evidence.subject_type}
                          {evidence.subject_id}: {evidence.detail}
                        </p>
                      {/each}
                      {#if finding.evidence.length > 3}
                        <p>
                          Plus {formatLocalizedNumber(
                            finding.evidence.length - 3,
                          )} more references.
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
                bind:value={bundleOutputPath}
                placeholder="/path/to/project.900proj"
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
                value={bundleInputPath}
                on:input={(event) => setBundleInputPath(event.currentTarget.value)}
                placeholder="/path/to/project.900proj"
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
                bind:value={attachmentSourcePath}
                placeholder="/path/to/source/file.pdf"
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
              bind:value={attachmentFileName}
              placeholder="optional-visible-name.pdf"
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
                      <strong>{attachment.file_name}</strong>
                      <p>
                        {attachmentScopeLabel(attachment)} · {formatBytes(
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
                        {attachment.storage_path}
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
                        Delete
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
                                attachmentPreviewById[attachment.id].byte_size,
                              )} ·
                              {attachmentPreviewById[attachment.id]
                                .media_type ?? "application/octet-stream"}
                            </p>
                          </div>
                        </div>
                        {#if attachmentPreviewReasonLabel(attachmentPreviewById[attachment.id])}
                          <p
                            class="panel-note"
                            class:warning-note={attachmentPreviewById[
                              attachment.id
                            ].reason === "binary_text"}
                          >
                            {attachmentPreviewReasonLabel(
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
                    {templateSectorLabel(template) ?? "general"} ·
                    {templateDescription(template) ?? "No description"}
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
                    {lastImportReviewHandoffExport.path} · {formatBytes(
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
                    {formatLocalizedNumber(resolvedImportConflictCount)} / {formatLocalizedNumber(
                      lastImportResult.conflicts.length,
                    )}
                    {t("transfer.resolutionProgress")}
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
                        {formatImportResolutionStrategyLabel(summary.strategy)}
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
                      disabled={!hasImportConflictFocusFilters()}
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
                          {importConflictEntityTypeFilterLabel(option.value)} ({formatLocalizedNumber(
                            option.count,
                          )})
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
                            {formatLocalizedNumber(
                              hasImportConflictFocusFilters()
                                ? focusScopedUnresolvedGroupCount(group)
                                : group.unresolvedCount,
                            )}
                            {t("transfer.unresolvedInGroup")}
                            {#if (hasImportConflictFocusFilters() ? focusScopedResolvedGroupCount(group) : group.resolvedCount) > 0}
                              · {formatLocalizedNumber(
                                hasImportConflictFocusFilters()
                                  ? focusScopedResolvedGroupCount(group)
                                  : group.resolvedCount,
                              )}
                              {t("transfer.selectedInGroup")}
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
                            disabled={(hasImportConflictFocusFilters()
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
                                  {importConflictDisplayName(conflict)}
                                </strong>
                                <p class="task-meta">
                                  {translateImportConflictEntityType(
                                    currentLocale,
                                    conflict.entity_type,
                                  )} · {conflict.entity_id}
                                </p>
                                <p>{formatImportConflictVersions(conflict)}</p>
                                {#if selectedStrategy}
                                  <p class="task-meta">
                                    <span class="task-chip">
                                      {formatImportResolutionStrategyLabel(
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
                                          {formatImportConflictFieldLabel(diff)}
                                        </strong>
                                        <div class="conflict-diff-side">
                                          <span>{t("transfer.localValue")}</span
                                          >
                                          <p>
                                            {formatImportConflictFieldValue(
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
                                      conflict,
                                    )} ${t("transfer.detailsActionsLabel")}`}
                                  >
                                    {#if canFocusImportConflict(conflict)}
                                      <button
                                        class="secondary-button"
                                        type="button"
                                        disabled={loading}
                                        aria-label={`${t("transfer.focusRecord")}: ${importConflictAccessibleLabel(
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
                                          {#if attachmentPreviewReasonLabel(conflictLocalPreviewById[conflict.entity_id])}
                                            <p
                                              class="panel-note"
                                              class:warning-note={conflictLocalPreviewById[
                                                conflict.entity_id
                                              ].reason === "binary_text"}
                                            >
                                              {attachmentPreviewReasonLabel(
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
                                          {#if attachmentPreviewReasonLabel(conflictIncomingPreviewById[conflict.entity_id])}
                                            <p
                                              class="panel-note"
                                              class:warning-note={conflictIncomingPreviewById[
                                                conflict.entity_id
                                              ].reason === "binary_text"}
                                            >
                                              {attachmentPreviewReasonLabel(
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
                                        {#if attachmentPreviewReasonLabel(conflictLocalPreviewById[conflict.entity_id])}
                                          <p
                                            class="panel-note"
                                            class:warning-note={conflictLocalPreviewById[
                                              conflict.entity_id
                                            ].reason === "binary_text"}
                                          >
                                            {attachmentPreviewReasonLabel(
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
                                        {#if attachmentPreviewReasonLabel(conflictIncomingPreviewById[conflict.entity_id])}
                                          <p
                                            class="panel-note"
                                            class:warning-note={conflictIncomingPreviewById[
                                              conflict.entity_id
                                            ].reason === "binary_text"}
                                          >
                                            {attachmentPreviewReasonLabel(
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
          <p class="eyebrow">Team members</p>
          <div class="two-up">
            <label>
              Name
              <input bind:value={teamMemberName} />
            </label>
            <label>
              Email
              <input bind:value={teamMemberEmail} />
            </label>
          </div>
          <div class="two-up">
            <label>
              Role
              <select bind:value={teamMemberRole}>
                <option value="member">Member</option>
                <option value="manager">Manager</option>
                <option value="viewer">Viewer</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label>
              Color
              <input bind:value={teamMemberColor} type="color" />
            </label>
          </div>
          <button disabled={loading} on:click={handleCreateTeamMember}
            >Add member</button
          >
          <div class="task-list compact">
            {#each teamMembers as member}
              <div class="task-row">
                <div>
                  <strong>{member.name}</strong>
                  <p>{member.role} · {member.email ?? "No email"}</p>
                </div>
                <button on:click={() => handleDeleteTeamMember(member.id)}
                  >Delete</button
                >
              </div>
            {/each}
          </div>
        </article>

        <article class="panel">
          <p class="eyebrow">Labels</p>
          <div class="two-up">
            <label>
              Name
              <input bind:value={labelName} />
            </label>
            <label>
              Color
              <input bind:value={labelColor} type="color" />
            </label>
          </div>
          <button disabled={loading} on:click={handleCreateLabel}
            >Add label</button
          >
          <div class="task-list compact">
            {#each visibleLabels as label}
              <div class="task-row">
                <div>
                  <strong>{label.name}</strong>
                  <p>
                    {label.color}
                    {label.project_id ? "· project-scoped" : "· workspace"}
                  </p>
                </div>
                <button on:click={() => handleDeleteLabel(label.id)}
                  >Delete</button
                >
              </div>
            {/each}
          </div>
        </article>

        <article class="panel">
          <p class="eyebrow">Milestones</p>
          <label>
            Title
            <input bind:value={milestoneTitle} />
          </label>
          <div class="two-up">
            <label>
              Due date
              <input bind:value={milestoneDueDate} type="date" />
            </label>
            <label>
              Status
              <select bind:value={milestoneStatus}>
                <option value="pending">Pending</option>
                <option value="done">Done</option>
              </select>
            </label>
          </div>
          <button
            disabled={loading || !selectedProjectId}
            on:click={handleCreateMilestone}
          >
            Add milestone
          </button>
          <div class="task-list compact">
            {#each visibleMilestones as milestone}
              <div class="task-row">
                <div>
                  <strong>{milestone.title}</strong>
                  <p>
                    {milestone.status} · {milestone.due_date ?? "No due date"}
                  </p>
                </div>
                <button on:click={() => handleDeleteMilestone(milestone.id)}
                  >Delete</button
                >
              </div>
            {/each}
          </div>
        </article>
      </section>
    {/if}
  </main>
</div>
