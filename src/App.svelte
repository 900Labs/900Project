<script lang="ts">
  import { onMount } from "svelte";
  import {
    archiveProject,
    createLabel,
    createMilestone,
    createProject,
    createTask,
    createTeamMember,
    createWorkspace,
    deleteLabel,
    deleteMilestone,
    deleteProject,
    deleteTask,
    deleteTeamMember,
    listLabels,
    listMilestones,
    listProjects,
    listTasks,
    listTeamMembers,
    openWorkspace,
    searchTasks,
    taskTree,
    updateProject,
    updateTask,
    workspaceOverview,
    workspaceStatus
  } from "./lib/api";
  import { formatDateTime, formatNumber } from "./lib/format";
  import type {
    AppOverview,
    LabelSummary,
    MilestoneSummary,
    ProjectSummary,
    TaskSummary,
    TaskTreeNode,
    TeamMemberSummary,
    WorkspaceStatus
  } from "./lib/types";

  let status: WorkspaceStatus | null = null;
  let overview: AppOverview | null = null;
  let projects: ProjectSummary[] = [];
  let selectedProjectId = "";
  let selectedTaskId = "";
  let tasks: TaskSummary[] = [];
  let taskTreeRows: TaskTreeNode[] = [];
  let searchResults: TaskSummary[] = [];
  let teamMembers: TeamMemberSummary[] = [];
  let labels: LabelSummary[] = [];
  let milestones: MilestoneSummary[] = [];
  let error = "";
  let loading = false;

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

  let taskTitle = "";
  let taskDescription = "";
  let taskStatus = "backlog";
  let taskPriority = "medium";
  let taskDueDate = "";
  let taskParentId = "";
  let taskAssigneeId = "";
  let taskEstimatedMinutes = "";

  let searchQuery = "";

  let teamMemberName = "";
  let teamMemberEmail = "";
  let teamMemberRole = "member";
  let teamMemberColor = "#2aa7b5";

  let labelName = "";
  let labelColor = "#7ecfbe";

  let milestoneTitle = "";
  let milestoneDueDate = "";
  let milestoneStatus = "pending";

  async function run(action: () => Promise<void>) {
    error = "";
    loading = true;

    try {
      await action();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      loading = false;
    }
  }

  async function refreshStatus() {
    status = await workspaceStatus();
  }

  async function refreshWorkspaceData() {
    await refreshStatus();

    if (!status?.is_open) {
      overview = null;
      projects = [];
      tasks = [];
      taskTreeRows = [];
      searchResults = [];
      teamMembers = [];
      labels = [];
      milestones = [];
      selectedProjectId = "";
      selectedTaskId = "";
      return;
    }

    overview = await workspaceOverview();
    projects = await listProjects();
    teamMembers = await listTeamMembers();
    labels = await listLabels();
    milestones = await listMilestones();

    if (selectedProjectId && projects.some((project) => project.id === selectedProjectId)) {
      await refreshProjectData(selectedProjectId);
    } else if (projects[0]) {
      selectedProjectId = projects[0].id;
      await refreshProjectData(selectedProjectId);
    } else {
      selectedProjectId = "";
      selectedTaskId = "";
      tasks = [];
      taskTreeRows = [];
      searchResults = [];
    }
  }

  async function refreshProjectData(projectId: string) {
    selectedProjectId = projectId;
    tasks = await listTasks(projectId);
    taskTreeRows = await taskTree(projectId);
    milestones = (await listMilestones()).filter((milestone) => milestone.project_id === projectId);

    if (searchQuery.trim()) {
      searchResults = await searchTasks({ query: searchQuery, project_id: projectId });
    } else {
      searchResults = [];
    }

    if (!tasks.some((task) => task.id === selectedTaskId)) {
      selectedTaskId = "";
    }
  }

  async function handleCreateWorkspace() {
    await run(async () => {
      await createWorkspace({
        workspace_path: createPath,
        encrypted: createEncrypted,
        passphrase: createEncrypted ? createPassphrase : null
      });
      openPath = createPath;
      openEncrypted = createEncrypted;
      await refreshWorkspaceData();
    });
  }

  async function handleOpenWorkspace() {
    await run(async () => {
      await openWorkspace({
        workspace_path: openPath,
        encrypted: openEncrypted,
        passphrase: openEncrypted ? openPassphrase : null
      });
      await refreshWorkspaceData();
    });
  }

  async function handleCreateProject() {
    if (!projectName.trim()) {
      error = "Project name is required.";
      return;
    }

    await run(async () => {
      const project = await createProject({
        name: projectName,
        description: projectDescription || null,
        budget_amount: projectBudgetAmount ? Number(projectBudgetAmount) : null,
        budget_currency: projectBudgetAmount ? projectBudgetCurrency : null
      });
      projectName = "";
      projectDescription = "";
      projectBudgetAmount = "";
      selectedProjectId = project.id;
      await refreshWorkspaceData();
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
        budget_currency: project.budget_currency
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
      await createTask({
        project_id: selectedProjectId,
        parent_id: taskParentId || null,
        title: taskTitle,
        description: taskDescription || null,
        status: taskStatus,
        priority: taskPriority,
        assignee_id: taskAssigneeId || null,
        due_date: taskDueDate || null,
        estimated_minutes: taskEstimatedMinutes ? Number(taskEstimatedMinutes) : null
      });
      taskTitle = "";
      taskDescription = "";
      taskDueDate = "";
      taskEstimatedMinutes = "";
      taskParentId = "";
      await refreshProjectData(selectedProjectId);
      await refreshStatus();
    });
  }

  async function handleAdvanceTask(task: TaskSummary) {
    const nextStatus =
      task.status === "backlog"
        ? "todo"
        : task.status === "todo"
          ? "in_progress"
          : task.status === "in_progress"
            ? "review"
            : "done";

    await run(async () => {
      await updateTask({
        id: task.id,
        project_id: task.project_id,
        parent_id: task.parent_id,
        title: task.title,
        description: task.description,
        status: nextStatus,
        priority: task.priority,
        assignee_id: task.assignee_id,
        start_date: task.start_date,
        due_date: task.due_date,
        estimated_minutes: task.estimated_minutes
      });
      await refreshProjectData(task.project_id);
      await refreshStatus();
    });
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

  async function handleSearch() {
    if (!selectedProjectId) {
      return;
    }

    await run(async () => {
      searchResults = searchQuery.trim()
        ? await searchTasks({ query: searchQuery, project_id: selectedProjectId })
        : [];
    });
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
        avatar_color: teamMemberColor || null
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
        project_id: selectedProjectId || null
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
        status: milestoneStatus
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

  function projectTaskSummary(projectId: string) {
    if (projectId === selectedProjectId) {
      return `${tasks.length} loaded`;
    }

    return "Select to load";
  }

  onMount(async () => {
    await run(refreshWorkspaceData);
  });
</script>

<svelte:head>
  <title>900Project</title>
  <meta name="description" content="Offline-first project management for developing economies." />
</svelte:head>

<div class="shell">
  <aside class="sidebar">
    <div>
      <p class="eyebrow">900 Labs</p>
      <h1>900Project</h1>
      <p class="lede">
        Sprint 2 extends the workspace foundation into real core entities: projects, hierarchical
        tasks, search, team members, labels, and milestones.
      </p>
    </div>

    <section class="panel">
      <h2>Create workspace</h2>
      <label>
        SQLite path
        <input bind:value={createPath} placeholder="/path/to/workspace/900project.sqlite" />
      </label>
      <label class="checkbox">
        <input bind:checked={createEncrypted} type="checkbox" />
        Encrypt with SQLCipher
      </label>
      {#if createEncrypted}
        <label>
          Passphrase
          <input bind:value={createPassphrase} type="password" />
        </label>
      {/if}
      <button disabled={loading} on:click={handleCreateWorkspace}>Create</button>
    </section>

    <section class="panel">
      <h2>Open workspace</h2>
      <label>
        SQLite path
        <input bind:value={openPath} placeholder="/path/to/workspace/900project.sqlite" />
      </label>
      <label class="checkbox">
        <input bind:checked={openEncrypted} type="checkbox" />
        Encrypted workspace
      </label>
      {#if openEncrypted}
        <label>
          Passphrase
          <input bind:value={openPassphrase} type="password" />
        </label>
      {/if}
      <button disabled={loading} on:click={handleOpenWorkspace}>Open</button>
    </section>

    {#if error}
      <section class="panel danger">
        <h2>Last error</h2>
        <p>{error}</p>
      </section>
    {/if}
  </aside>

  <main class="content">
    <section class="hero">
      <div>
        <p class="eyebrow">Sprint 2</p>
        <h2>Core entities and search</h2>
      </div>
      <div class:open={status?.is_open} class="status-pill">
        {status?.is_open ? "Workspace open" : "No workspace open"}
      </div>
    </section>

    <section class="grid overview">
      <article class="card">
        <h3>Device ID</h3>
        <p>{status?.device_id ?? "Loading..."}</p>
      </article>
      <article class="card">
        <h3>Workspace</h3>
        <p>{status?.workspace_name ?? "Not open"}</p>
        <small>{status?.workspace_path ?? "Create or open a workspace to start."}</small>
      </article>
      <article class="card">
        <h3>Projects</h3>
        <p>{overview ? formatNumber(overview.total_projects) : "0"}</p>
      </article>
      <article class="card">
        <h3>Tasks</h3>
        <p>{overview ? formatNumber(overview.total_tasks) : "0"}</p>
      </article>
    </section>

    <section class="workspace-panel">
      <article class="panel data-panel">
        <div class="section-header">
          <div>
            <p class="eyebrow">Projects</p>
            <h2>Project roster</h2>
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
                <p>{project.status} · {projectTaskSummary(project.id)}</p>
                <p>Updated {formatDateTime(project.updated_at)}</p>
              </div>
              <div class="row-actions">
                <button on:click={() => handleArchiveProject(project.id)}>Archive</button>
                <button on:click={() => handleUpdateProject(project)}>Refresh</button>
                <button on:click={() => handleDeleteProject(project.id)}>Delete</button>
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
            <input bind:value={projectName} placeholder="Community health rollout" />
          </label>
          <label>
            Description
            <textarea bind:value={projectDescription}></textarea>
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
          <button disabled={loading} on:click={handleCreateProject}>Add project</button>
        </article>

        <article class="panel">
          <p class="eyebrow">Search tasks</p>
          <label>
            Query
            <input bind:value={searchQuery} placeholder="kickoff donor review" />
          </label>
          <button disabled={loading || !selectedProjectId} on:click={handleSearch}>Search</button>
          {#if searchResults.length > 0}
            <div class="task-list compact">
              {#each searchResults as task}
                <div class="task-row">
                  <div>
                    <strong>{task.title}</strong>
                    <p>{task.status} · {task.priority}</p>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </article>
      </div>
    </section>

    <section class="workspace-panel">
      <article class="panel data-panel">
        <div class="section-header">
          <div>
            <p class="eyebrow">Tasks</p>
            <h2>Hierarchy and workflow</h2>
          </div>
        </div>

        {#if taskTreeRows.length === 0}
          <p class="empty">Create a project and add the first task.</p>
        {:else}
          <div class="task-list">
            {#each taskTreeRows as row}
              <div class="task-row">
                <div style={`padding-left: ${row.depth * 1.25}rem`}>
                  <strong>{row.title}</strong>
                  <p>{row.status} · {row.priority} {row.due_date ? `· due ${row.due_date}` : ""}</p>
                </div>
                <div class="row-actions">
                  <button
                    on:click={() => {
                      selectedTaskId = row.id;
                    }}
                  >
                    Select
                  </button>
                  {@const matchingTask = tasks.find((task) => task.id === row.id)}
                  {#if matchingTask}
                    <button on:click={() => handleAdvanceTask(matchingTask)}>Advance</button>
                    <button on:click={() => handleDeleteTask(row.id)}>Delete</button>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </article>

      <article class="panel">
        <p class="eyebrow">Create task</p>
        <label>
          Title
          <input bind:value={taskTitle} placeholder="Draft donor reporting backlog" />
        </label>
        <label>
          Description
          <textarea bind:value={taskDescription}></textarea>
        </label>
        <div class="two-up">
          <label>
            Status
            <select bind:value={taskStatus}>
              <option value="backlog">Backlog</option>
              <option value="todo">Todo</option>
              <option value="in_progress">In Progress</option>
              <option value="review">Review</option>
              <option value="done">Done</option>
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
            Due date
            <input bind:value={taskDueDate} type="date" />
          </label>
          <label>
            Estimated minutes
            <input bind:value={taskEstimatedMinutes} inputmode="numeric" />
          </label>
        </div>
        <button disabled={loading || !selectedProjectId} on:click={handleCreateTask}>Add task</button>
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
        <button disabled={loading} on:click={handleCreateTeamMember}>Add member</button>
        <div class="task-list compact">
          {#each teamMembers as member}
            <div class="task-row">
              <div>
                <strong>{member.name}</strong>
                <p>{member.role} · {member.email ?? "No email"}</p>
              </div>
              <button on:click={() => handleDeleteTeamMember(member.id)}>Delete</button>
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
        <button disabled={loading} on:click={handleCreateLabel}>Add label</button>
        <div class="task-list compact">
          {#each labels as label}
            <div class="task-row">
              <div>
                <strong>{label.name}</strong>
                <p>{label.color} {label.project_id ? "· project-scoped" : "· workspace"}</p>
              </div>
              <button on:click={() => handleDeleteLabel(label.id)}>Delete</button>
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
        <button disabled={loading || !selectedProjectId} on:click={handleCreateMilestone}>
          Add milestone
        </button>
        <div class="task-list compact">
          {#each milestones as milestone}
            <div class="task-row">
              <div>
                <strong>{milestone.title}</strong>
                <p>{milestone.status} · {milestone.due_date ?? "No due date"}</p>
              </div>
              <button on:click={() => handleDeleteMilestone(milestone.id)}>Delete</button>
            </div>
          {/each}
        </div>
      </article>
    </section>
  </main>
</div>
