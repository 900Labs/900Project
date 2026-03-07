<script lang="ts">
  import { onMount } from "svelte";
  import {
    createProject,
    createTask,
    createWorkspace,
    listProjects,
    listTasks,
    openWorkspace,
    workspaceOverview,
    workspaceStatus
  } from "./lib/api";
  import { formatDateTime, formatNumber } from "./lib/format";
  import type {
    AppOverview,
    ProjectSummary,
    TaskSummary,
    WorkspaceStatus
  } from "./lib/types";

  let status: WorkspaceStatus | null = null;
  let overview: AppOverview | null = null;
  let projects: ProjectSummary[] = [];
  let selectedProjectId = "";
  let tasks: TaskSummary[] = [];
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
  let taskTitle = "";
  let taskDueDate = "";

  async function refreshStatus() {
    status = await workspaceStatus();
    if (status.is_open) {
      overview = await workspaceOverview();
      projects = await listProjects();

      if (selectedProjectId && projects.some((project) => project.id === selectedProjectId)) {
        tasks = await listTasks(selectedProjectId);
      } else if (projects[0]) {
        selectedProjectId = projects[0].id;
        tasks = await listTasks(selectedProjectId);
      } else {
        selectedProjectId = "";
        tasks = [];
      }
    } else {
      overview = null;
      projects = [];
      tasks = [];
      selectedProjectId = "";
    }
  }

  async function run(action: () => Promise<void>) {
    error = "";
    loading = true;

    try {
      await action();
      await refreshStatus();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      loading = false;
    }
  }

  async function handleCreateWorkspace() {
    await run(async () => {
      status = await createWorkspace({
        workspace_path: createPath,
        encrypted: createEncrypted,
        passphrase: createEncrypted ? createPassphrase : null
      });
      openPath = createPath;
      openEncrypted = createEncrypted;
    });
  }

  async function handleOpenWorkspace() {
    await run(async () => {
      status = await openWorkspace({
        workspace_path: openPath,
        encrypted: openEncrypted,
        passphrase: openEncrypted ? openPassphrase : null
      });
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
        description: projectDescription || null
      });

      projectName = "";
      projectDescription = "";
      selectedProjectId = project.id;
    });
  }

  async function handleLoadTasks(projectId: string) {
    await run(async () => {
      selectedProjectId = projectId;
      tasks = await listTasks(projectId);
    });
  }

  async function handleCreateTask() {
    if (!selectedProjectId) {
      error = "Create a project first.";
      return;
    }

    if (!taskTitle.trim()) {
      error = "Task title is required.";
      return;
    }

    await run(async () => {
      await createTask({
        project_id: selectedProjectId,
        title: taskTitle,
        due_date: taskDueDate || null
      });
      taskTitle = "";
      taskDueDate = "";
      tasks = await listTasks(selectedProjectId);
    });
  }

  onMount(async () => {
    await run(refreshStatus);
  });
</script>

<svelte:head>
  <title>900Project</title>
  <meta
    name="description"
    content="Offline-first project management for developing economies."
  />
</svelte:head>

<div class="shell">
  <aside class="sidebar">
    <div>
      <p class="eyebrow">900 Labs</p>
      <h1>900Project</h1>
      <p class="lede">
        Offline-first project management for SMEs, NGOs, and field teams operating with
        unreliable connectivity.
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
        <p class="eyebrow">Sprint 0 + Sprint 1</p>
        <h2>Bootstrap + workspace foundation</h2>
      </div>
      <div class="status-pill {status?.is_open ? 'open' : 'closed'}">
        {#if status?.is_open}
          Workspace open
        {:else}
          No workspace open
        {/if}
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
        <small>{status?.workspace_path ?? "Choose a workspace path to begin."}</small>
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
      <div class="stack">
        <article class="panel">
          <div class="section-header">
            <div>
              <p class="eyebrow">Projects</p>
              <h2>Seed the workspace</h2>
            </div>
          </div>
          <label>
            Project name
            <input bind:value={projectName} placeholder="Community health rollout" />
          </label>
          <label>
            Description
            <textarea
              bind:value={projectDescription}
              placeholder="Offline-first delivery plan for a distributed field team."
            ></textarea>
          </label>
          <button disabled={loading || !status?.is_open} on:click={handleCreateProject}>
            Add project
          </button>
        </article>

        <article class="panel">
          <div class="section-header">
            <div>
              <p class="eyebrow">Tasks</p>
              <h2>Vertical slice</h2>
            </div>
          </div>
          <label>
            Task title
            <input bind:value={taskTitle} placeholder="Draft implementation backlog" />
          </label>
          <label>
            Due date
            <input bind:value={taskDueDate} type="date" />
          </label>
          <button disabled={loading || !selectedProjectId} on:click={handleCreateTask}>
            Add task
          </button>
        </article>
      </div>

      <article class="panel data-panel">
        <div class="section-header">
          <div>
            <p class="eyebrow">Current state</p>
            <h2>Projects and tasks</h2>
          </div>
        </div>

        {#if projects.length === 0}
          <p class="empty">Open a workspace, then create the first project.</p>
        {:else}
          <div class="project-tabs">
            {#each projects as project}
              <button
                class:selected={project.id === selectedProjectId}
                on:click={() => handleLoadTasks(project.id)}
              >
                {project.name}
              </button>
            {/each}
          </div>

          {#if tasks.length === 0}
            <p class="empty">This project has no tasks yet.</p>
          {:else}
            <div class="task-list">
              {#each tasks as task}
                <div class="task-row">
                  <div>
                    <strong>{task.title}</strong>
                    <p>{task.status} · {task.priority}</p>
                  </div>
                  <small>{formatDateTime(task.updated_at)}</small>
                </div>
              {/each}
            </div>
          {/if}
        {/if}
      </article>
    </section>
  </main>
</div>
