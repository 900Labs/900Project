import { invoke } from "@tauri-apps/api/core";
export async function workspaceStatus() {
    return invoke("workspace_status");
}
export async function createWorkspace(request) {
    return invoke("workspace_create", { request });
}
export async function openWorkspace(request) {
    return invoke("workspace_open", { request });
}
export async function workspaceOverview() {
    return invoke("workspace_overview");
}
export async function listProjects() {
    return invoke("project_list");
}
export async function createProject(request) {
    return invoke("project_create", { request });
}
export async function listTasks(projectId) {
    return invoke("task_list", { projectId });
}
export async function createTask(request) {
    return invoke("task_create", { request });
}
//# sourceMappingURL=api.js.map