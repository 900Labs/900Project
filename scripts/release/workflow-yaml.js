import yaml from "js-yaml";

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function normalizeEnv(env) {
  return Object.fromEntries(
    Object.entries(asObject(env)).map(([key, value]) => [
      key,
      value === null || value === undefined ? "" : String(value)
    ])
  );
}

export function parseWorkflowYaml(workflowText) {
  const document = yaml.load(workflowText, { json: false });
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    throw new Error("Release workflow must be a YAML mapping");
  }
  return document;
}

export function collectWorkflowDispatchInputNames(workflowText) {
  const workflow = parseWorkflowYaml(workflowText);
  const triggers = asObject(workflow.on ?? workflow[true]);
  const dispatch = asObject(triggers.workflow_dispatch);
  return Object.keys(asObject(dispatch.inputs));
}

export function collectWorkflowJobs(workflowText) {
  const workflow = parseWorkflowYaml(workflowText);
  const workflowEnv = normalizeEnv(workflow.env);
  return Object.entries(asObject(workflow.jobs)).map(([jobId, rawJob]) => {
    const job = asObject(rawJob);
    const jobEnv = normalizeEnv(job.env);
    const effectiveJobEnv = { ...workflowEnv, ...jobEnv };
    const steps = Array.isArray(job.steps)
      ? job.steps.map((rawStep, stepIndex) => {
          const step = asObject(rawStep);
          const declaredEnv = normalizeEnv(step.env);
          return {
            jobId,
            stepIndex,
            name: typeof step.name === "string" ? step.name : null,
            ifCondition:
              step.if === null || step.if === undefined ? null : String(step.if),
            run: typeof step.run === "string" ? step.run : null,
            declaredEnv,
            env: { ...effectiveJobEnv, ...declaredEnv }
          };
        })
      : [];
    return {
      jobId,
      workflowEnv,
      declaredEnv: jobEnv,
      env: effectiveJobEnv,
      steps
    };
  });
}

export function collectWorkflowStepsFromYaml(workflowText) {
  return collectWorkflowJobs(workflowText).flatMap((job) => job.steps);
}

function normalizeWorkflowScriptPath(scriptPath) {
  return scriptPath.replace(/^\.\//, "");
}

const NODE_OPTIONS_WITH_VALUES = new Set([
  "-C",
  "-e",
  "-p",
  "-r",
  "--conditions",
  "--diagnostic-dir",
  "--env-file",
  "--env-file-if-exists",
  "--eval",
  "--heap-prof-dir",
  "--icu-data-dir",
  "--import",
  "--inspect-port",
  "--loader",
  "--max-http-header-size",
  "--openssl-config",
  "--permission",
  "--print",
  "--redirect-warnings",
  "--report-directory",
  "--report-filename",
  "--require",
  "--stack-trace-limit",
  "--test-name-pattern",
  "--test-reporter",
  "--test-reporter-destination",
  "--test-shard",
  "--title",
  "--tls-cipher-list",
  "--trace-event-categories",
  "--trace-event-file-pattern",
  "--watch-path"
]);

const NODE_EVAL_OPTIONS = new Set(["-e", "-p", "--eval", "--print"]);

function tokenizeShellRun(run) {
  const tokens = [];
  let index = 0;
  while (index < run.length) {
    const character = run[index];
    if (/\s/.test(character)) {
      if (character === "\n") {
        tokens.push({ type: "operator", value: "\n", index });
      }
      index += 1;
      continue;
    }
    if (";|&(){}".includes(character)) {
      const pair = run.slice(index, index + 2);
      const value = pair === "&&" || pair === "||" ? pair : character;
      tokens.push({ type: "operator", value, index });
      index += value.length;
      continue;
    }

    const start = index;
    let value = "";
    let quote = null;
    while (index < run.length) {
      const current = run[index];
      if (quote) {
        if (current === quote) {
          quote = null;
          index += 1;
          continue;
        }
        if (current === "\\" && quote === '"' && index + 1 < run.length) {
          value += run[index + 1];
          index += 2;
          continue;
        }
        value += current;
        index += 1;
        continue;
      }
      if (current === '"' || current === "'") {
        quote = current;
        index += 1;
        continue;
      }
      if (current === "\\" && index + 1 < run.length) {
        value += run[index + 1];
        index += 2;
        continue;
      }
      if (/\s/.test(current) || ";|&(){}".includes(current)) {
        break;
      }
      value += current;
      index += 1;
    }
    if (value) {
      tokens.push({ type: "word", value, index: start });
    }
  }
  return tokens;
}

function isSafeRepoJavaScriptPath(value) {
  return /^[./A-Za-z0-9_+@-]+\.js$/.test(value);
}

function collectNodeInvocationScripts(tokens, nodeIndex) {
  const references = [];
  let skipOptionValue = false;
  let optionsEnabled = true;
  let evalMode = false;

  for (let index = nodeIndex + 1; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type === "operator") {
      break;
    }
    if (skipOptionValue) {
      if (!evalMode && isSafeRepoJavaScriptPath(token.value)) {
        references.push(token);
      }
      skipOptionValue = false;
      continue;
    }
    if (optionsEnabled && token.value === "--") {
      optionsEnabled = false;
      continue;
    }
    if (optionsEnabled && token.value.startsWith("-")) {
      const equalsIndex = token.value.indexOf("=");
      const optionName = equalsIndex === -1 ? token.value : token.value.slice(0, equalsIndex);
      if (NODE_EVAL_OPTIONS.has(optionName)) {
        evalMode = true;
      }
      if (
        equalsIndex !== -1 &&
        !evalMode &&
        NODE_OPTIONS_WITH_VALUES.has(optionName)
      ) {
        const optionValue = token.value.slice(equalsIndex + 1);
        if (isSafeRepoJavaScriptPath(optionValue)) {
          references.push({ ...token, value: optionValue });
        }
      }
      if (equalsIndex === -1 && NODE_OPTIONS_WITH_VALUES.has(optionName)) {
        skipOptionValue = true;
      }
      continue;
    }
    optionsEnabled = false;
    if (!evalMode && isSafeRepoJavaScriptPath(token.value)) {
      references.push(token);
    }
  }
  return references;
}

export function collectWorkflowNodeScripts(workflowText) {
  const references = [];
  for (const job of collectWorkflowJobs(workflowText)) {
    for (const step of job.steps) {
      if (!step.run) {
        continue;
      }
      const normalizedRun = step.run.replace(/\\\r?\n[ \t]*/g, " ");
      const tokens = tokenizeShellRun(normalizedRun);
      let commandStart = true;
      let commandPrefix = null;
      let skipPrefixOptionValue = false;
      for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        if (token.type === "operator") {
          commandStart = true;
          commandPrefix = null;
          skipPrefixOptionValue = false;
          continue;
        }
        if (!commandStart) {
          continue;
        }
        if (skipPrefixOptionValue) {
          skipPrefixOptionValue = false;
          continue;
        }
        if (
          /^[A-Za-z_][A-Za-z0-9_]*=/.test(token.value) &&
          (!commandPrefix || commandPrefix === "env")
        ) {
          continue;
        }
        if (commandPrefix && token.value === "--") {
          commandPrefix = null;
          continue;
        }
        if (commandPrefix && token.value.startsWith("-")) {
          const optionName = token.value.split("=", 1)[0];
          if (
            !token.value.includes("=") &&
            ((commandPrefix === "env" && ["-C", "-S", "-u", "--chdir", "--split-string", "--unset"].includes(optionName)) ||
              (commandPrefix === "exec" && optionName === "-a"))
          ) {
            skipPrefixOptionValue = true;
          }
          continue;
        }
        if (["env", "command", "exec", "builtin"].includes(token.value)) {
          commandPrefix = token.value;
          continue;
        }
        if (token.value === "node") {
          for (const scriptToken of collectNodeInvocationScripts(tokens, index)) {
            references.push({
              jobId: job.jobId,
              stepName: step.name,
              commandLine:
                normalizedRun.slice(0, scriptToken.index).split(/\r?\n/).length,
              command: `node ${scriptToken.value}`,
              scriptPath: normalizeWorkflowScriptPath(scriptToken.value)
            });
          }
        }
        commandStart = false;
        commandPrefix = null;
      }
    }
  }
  return references;
}
