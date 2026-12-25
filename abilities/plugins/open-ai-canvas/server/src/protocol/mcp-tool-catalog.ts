/**
 * MCP 工具清单（纯数据，28 个工具）
 *
 * 由 server/src/boot.ts 按职责切出。
 */
export const MCP_TOOLS = [
  // --- 画布项目管理 ---
  {
    name: "list_canvas_projects",
    description: "List canvas projects (id, title, updated).",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        page_size: { type: "number", description: "Items per page (default 20)" },
      },
    },
  },
  {
    name: "get_canvas_project",
    description: "Full project document: nodes, connections, revision.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
      },
      required: ["canvas_id"],
    },
  },
  {
    name: "create_canvas_project",
    description: "Create a canvas; returns id + the URL to open it.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Canvas title (default: 'Untitled')" },
        canvas_id: { type: "string", description: "Optional canvas ID (UUID). If omitted, server generates one." },
      },
    },
  },
  {
    name: "delete_canvas_project",
    description: "Delete a canvas by id.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
      },
      required: ["canvas_id"],
    },
  },
  // --- 节点操作 ---
  {
    name: "add_node",
    description: "Add a node. Call get_node_schema first for its metadata fields.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        type: { type: "string", description: "Node type (e.g. image, text, config, video)" },
        title: { type: "string", description: "Node display title" },
        position: {
          type: "object",
          properties: { x: { type: "number" }, y: { type: "number" } },
          description: "Node position on canvas (default {x:0,y:0})",
        },
        width: { type: "number", description: "Node width in px" },
        height: { type: "number", description: "Node height in px" },
        metadata: { type: "object", description: "Node-specific metadata (call get_node_schema for the schema)" },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" },
      },
      required: ["canvas_id", "type"],
    },
  },
  {
    name: "update_node",
    description: "Patch one node (deep-merge the given fields).",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node ID to update" },
        patch: { type: "object", description: "Fields to patch (title, position, width, height, metadata, etc.)" },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" },
      },
      required: ["canvas_id", "node_id", "patch"],
    },
  },
  {
    name: "delete_node",
    description: "Delete a node.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node ID to delete" },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" },
      },
      required: ["canvas_id", "node_id"],
    },
  },
  {
    name: "list_node_types",
    description: "Node types this canvas supports (builtin + runtime).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_node_schema",
    description: "Get the metadata schema for a given node type, so you know what fields to pass to add_node.",
    inputSchema: {
      type: "object",
      properties: {
        node_type: { type: "string", description: "Node type (e.g. image, text, config)" },
      },
      required: ["node_type"],
    },
  },
  // --- 连接操作 ---
  {
    name: "connect_nodes",
    description: "Connect two nodes.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        from_node_id: { type: "string", description: "Source node ID" },
        to_node_id: { type: "string", description: "Target node ID" },
        from_handle: { type: "string", description: "Source handle ID (optional)" },
        to_handle: { type: "string", description: "Target handle ID (optional)" },
        base_revision: { type: "number", description: "Expected canvas revision (optional)" },
      },
      required: ["canvas_id", "from_node_id", "to_node_id"],
    },
  },
  {
    name: "delete_connection",
    description: "Delete a connection.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        connection_id: { type: "string", description: "Connection ID to delete" },
        base_revision: { type: "number", description: "Expected canvas revision (optional)" },
      },
      required: ["canvas_id", "connection_id"],
    },
  },
  {
    name: "list_connections",
    description: "List all connections.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
      },
      required: ["canvas_id"],
    },
  },
  // --- 生成与资源 ---
  {
    name: "run_generation",
    description: "Generate one node. Auto-selects a canvas model when the node has none. Text nodes are written free; media spends quota.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node ID to generate from" },
        prompt: { type: "string", description: "Generation prompt" },
        timeout_seconds: { type: "number", description: "Max wait time in seconds (default 120)" },
      },
      required: ["canvas_id", "node_id", "prompt"],
    },
  },
  {
    name: "list_assets",
    description: "List assets in the resource library.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "Filter by type: image, video, audio (optional)" },
        limit: { type: "number", description: "Max items (default 50)" },
      },
    },
  },
  {
    name: "get_canvas_state",
    description: "Full canvas state: revision, nodes, connections.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
      },
      required: ["canvas_id"],
    },
  },
  // --- 实时预览与自动化 ---
  {
    name: "focus_canvas_node",
    description: "Move the cursor to a node and outline it. Returns viewers (0 = no page open).",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node to focus (optional if title is given)" },
        title: { type: "string", description: "Node title to look up when node_id is unknown" },
        label: { type: "string", description: "Short text shown next to the cursor (default: node title)" },
      },
      required: ["canvas_id"],
    },
  },
  {
    name: "click_canvas",
    description: "Click inside the open canvas page (selector, visible text, or x,y) with cursor feedback.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID (keeps the open tab on this canvas)" },
        selector: { type: "string", description: "CSS selector of the element to click" },
        text: { type: "string", description: "Visible label to match when you do not know the DOM" },
        x: { type: "number", description: "Viewport x when clicking a bare coordinate" },
        y: { type: "number", description: "Viewport y when clicking a bare coordinate" },
        label: { type: "string", description: "Short Chinese action label shown in the cursor HUD and bottom dock, e.g. 点击 时间线" },
      },
      required: [],
    },
  },
  {
    name: "canvas_page_snapshot",
    description:
      "Snapshot the open canvas page: returns visible interactive elements with stable refs (ref, role, name, rect). Use the ref with click_canvas {ref} instead of guessing text. Call again after the page changes.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "wait_for_ui",
    description:
      "Wait until an element on the canvas page becomes visible/hidden/enabled/disabled. Pass ref (from canvas_page_snapshot), selector, or visible text. Use after a click or action to verify the page actually changed before the next step.",
    inputSchema: {
      type: "object",
      properties: {
        ref: { type: "string", description: "Ref from canvas_page_snapshot" },
        selector: { type: "string", description: "CSS selector" },
        text: { type: "string", description: "Visible label text" },
        state: { type: "string", enum: ["visible", "hidden", "enabled", "disabled"], description: "State to wait for (default visible)" },
        timeout_ms: { type: "number", description: "Timeout in ms (default 3000, max 30000)" },
      },
      required: [],
    },
  },
  {
    name: "scroll_canvas",
    description:
      "Scroll the open canvas page, or bring a ref/node into view. Use dx/dy for wheel-style scroll (positive dy scrolls down), or ref/node_id to center that element.",
    inputSchema: {
      type: "object",
      properties: {
        dx: { type: "number", description: "Horizontal scroll delta" },
        dy: { type: "number", description: "Vertical scroll delta (positive scrolls down)" },
        ref: { type: "string", description: "Ref from canvas_page_snapshot to bring into view" },
        node_id: { type: "string", description: "Canvas node id to bring into view" },
      },
      required: [],
    },
  },
  {
    name: "canvas_keyboard",
    description:
      "Send keyboard input to the open canvas page: mode=type writes text into the focused (or targeted) input, mode=press sends a single key such as Enter, Escape, Delete. Optionally target by ref or selector.",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["type", "press"], description: "type text or press one key" },
        text: { type: "string", description: "Text to type (mode=type)" },
        key: { type: "string", description: "Key to press, e.g. Enter, Escape, ArrowDown (mode=press)" },
        ref: { type: "string", description: "Optional ref to focus first" },
        selector: { type: "string", description: "Optional CSS selector to focus first" },
      },
      required: ["mode"],
    },
  },
  {
    name: "get_canvas_snapshot",
    description:
      "Compact view of one canvas: revision, node counts by type, and each node's id/type/title/position/size. Use it instead of get_canvas_state when you only need to orient yourself or pick a target — the full document is much larger.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
      },
      required: ["canvas_id"],
    },
  },
  {
    name: "duplicate_node",
    description: "Copy a node to an offset position (edges not copied).",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_id: { type: "string", description: "Node to copy" },
        offset: {
          type: "object",
          description: "Offset from the original position (default {x:80,y:80})",
          properties: { x: { type: "number" }, y: { type: "number" } },
        },
      },
      required: ["canvas_id", "node_id"],
    },
  },
  {
    name: "run_nodes",
    description: "Run several nodes in order; failures do not stop the rest unless stop_on_error.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        node_ids: { type: "array", items: { type: "string" }, description: "Nodes to run, in order" },
        prompt: { type: "string", description: "Prompt applied to every node (optional)" },
        timeout_seconds: { type: "number", description: "Per-node wait budget (default 120)" },
        stop_on_error: { type: "boolean", description: "Stop at the first failure (default false: keep going)" },
      },
      required: ["canvas_id", "node_ids"],
    },
  },
  {
    name: "wait_for_task",
    description: "Block until a task finishes; use after a generation timeout.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "Task ID returned by run_generation" },
        timeout_seconds: { type: "number", description: "How long to wait (default 120, max 600)" },
        poll_interval_ms: { type: "number", description: "Poll interval (default 1500)" },
      },
      required: ["task_id"],
    },
  },
  // --- 批量操作 ---
  {
    name: "apply_operations",
    description: "Raw batch of canvas operations.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        operations: {
          type: "array",
          description: "Array of CanvasOperation objects (create_node, patch_node, remove_node, create_connection, remove_connection, set_field, etc.)",
          items: { type: "object" },
        },
        base_revision: { type: "number", description: "Expected canvas revision for conflict detection (optional)" },
      },
      required: ["canvas_id", "operations"],
    },
  },
  // --- 声明式编排---
  {
    name: "apply_workflow",
    description: "Apply nodes+edges in one request (auto layout, idempotent by key). Media nodes auto-pick a model; run=true generates them.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        base_revision: { type: "number", description: "Expected canvas revision; mismatches return revision_conflict instead of overwriting" },
        run: { type: "boolean", description: "Run generation for nodes marked {run:true} after applying (default false — generating costs money)" },
        workflow: {
          type: "object",
          description: "{ nodes: [{key, type, title?, position?, width?, height?, metadata?, depends_on?, run?}], edges: [{from, to, kind?}] }",
          properties: {
            nodes: { type: "array", items: { type: "object" } },
            edges: { type: "array", items: { type: "object" } },
          },
          required: ["nodes"],
        },
      },
      required: ["canvas_id", "workflow"],
    },
  },
  {
    name: "build_drama_workflow",
    description: "Build a complete short-drama workflow in one call: style text, character/scene image assets, one image node and one video node per shot, all connected and auto-selected to available models. Use this instead of writing only text/script nodes for drama production.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        style: { type: "string", description: "Visual style and global art direction text" },
        aspect_ratio: { type: "string", description: "Default aspect ratio (default 9:16)" },
        duration_seconds: { type: "number", description: "Default video duration per shot (default 5)" },
        characters: {
          type: "array",
          description: "[{name, description?, prompt?}] → one character image node each",
          items: { type: "object" },
        },
        scenes: {
          type: "array",
          description: "[{name, description?, prompt?}] → one scene concept image node each",
          items: { type: "object" },
        },
        shots: {
          type: "array",
          description: "[{id?, title?, prompt, imagePrompt?, videoPrompt?, durationSeconds?, aspectRatio?}] → one image + one video node each",
          items: { type: "object" },
        },
        run: { type: "boolean", description: "true also submits all media nodes for generation (costs quota)" },
      },
      required: ["canvas_id", "shots"],
    },
  },
  {
    name: "export_workflow",
    description: "Read a canvas back as an apply_workflow payload.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
      },
      required: ["canvas_id"],
    },
  },
  // --- 媒体与额度（画布自己的目录与账户读数）---
  {
    name: "list_canvas_models",
    description: "Models the canvas itself can run (kind/operations/available).",
    inputSchema: {
      type: "object",
      properties: { kind: { type: "string", description: "Filter: image / video / text / audio" } },
    },
  },
  {
    name: "get_account_quota",
    description: "Canvas account quota/plan readout. Read-only.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "cancel_task",
    description: "Cancel a running canvas task.",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string", description: "Task id from run_generation" } },
      required: ["task_id"],
    },
  },
  {
    name: "get_sync_status",
    description: "Canvas sync status for one canvas.",
    inputSchema: {
      type: "object",
      properties: { canvas_id: { type: "string", description: "Canvas project ID" } },
      required: ["canvas_id"],
    },
  },
  {
    name: "share_canvas",
    description: "Create or revoke a canvas share link. External action — confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        canvas_id: { type: "string", description: "Canvas project ID" },
        revoke: { type: "boolean", description: "true disables the existing share" },
        expires_in_days: { type: "number", description: "Optional expiry in days" },
      },
      required: ["canvas_id"],
    },
  },
  {
    name: "list_workspace_units",
    description: "Units inside one workspace project.",
    inputSchema: {
      type: "object",
      properties: { project_id: { type: "string", description: "Workspace project id" } },
      required: ["project_id"],
    },
  },
  {
    name: "list_workspace_projects",
    description:
      "List the workspace-level projects (GET /api/projects) — the container a canvas can belong to, distinct from the canvas list itself.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        page_size: { type: "number", description: "Items per page (default 50)" },
      },
    },
  },
  {
    name: "get_task",
    description:
      "Read one generation task by ID: status, progress and result URL. Use it to continue polling after run_generation times out.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "Task ID returned by run_generation" },
      },
      required: ["task_id"],
    },
  },
  // --- 技能库---
  {
    name: "list_skills",
    description: "Browse the canvas skill library.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        page_size: { type: "number", description: "Items per page (default 20, max 80)" },
        scope: {
          type: "string",
          enum: ["public", "mine", "created", "favorites"],
          description: "Whose skills: public catalogue (default), added to my library, created by me, or favourited",
        },
        tag: {
          type: "string",
          enum: ["drama", "ecommerce", "creative", "social", "others"],
          description: "Category filter. Any other value is silently dropped by the canvas, not an error",
        },
        sort: { type: "string", enum: ["popular", "new", "updated"], description: "Sort order (default popular)" },
        search: { type: "string", description: "Free-text search over name and description" },
      },
    },
  },
  {
    name: "get_skill",
    description:
      "Read one skill: metadata plus its SKILL.md instructions, which is the actual procedure the agent should follow. Long instructions are truncated and flagged; fetch the rest with read_skill_file.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills (the database key, not the readable folder name)" },
        max_chars: { type: "number", description: "Instruction characters to return (default 20000, 0 = whole file)" },
      },
      required: ["skill_id"],
    },
  },
  {
    name: "list_skill_files",
    description:
      "List the files inside one skill package: SKILL.md, its reference cards under cards/, and any assets. Use it before read_skill_file when you do not know the path.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" },
      },
      required: ["skill_id"],
    },
  },
  {
    name: "read_skill_file",
    description:
      "Read one text file from a skill package, for example SKILL.md or cards/shot-grammar.md. Binary files come back as metadata only.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" },
        path: { type: "string", description: "Package-relative path, e.g. SKILL.md or cards/example.md" },
      },
      required: ["skill_id", "path"],
    },
  },
  {
    name: "search_skill_files",
    description: "Search inside one skill package.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" },
        query: { type: "string", description: "Search text, 1-120 characters" },
      },
      required: ["skill_id", "query"],
    },
  },
  {
    name: "list_added_skills",
    description: "Skills the user already added.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "set_skill_added",
    description:
      "Add a skill to the account library or remove it. Adding changes what the user sees in the canvas, so ask before calling it unless the user already said to.",
    inputSchema: {
      type: "object",
      properties: {
        skill_id: { type: "string", description: "Skill ID from list_skills" },
        added: { type: "boolean", description: "true to add (default), false to remove" },
      },
      required: ["skill_id"],
    },
  },
  {
    name: "list_skill_presets",
    description:
      "List scene presets: a plain-language task (e.g. a 15-second product film) mapped to the skill IDs that cover it, with a rationale. Good first call when the user describes a goal instead of naming a skill.",
    inputSchema: { type: "object", properties: {} },
  },
];

/**
 * 工具 → 展示分组的映射。
 *
 * 为什么单独一张表，不给每个工具加 group 字段：`MCP_TOOLS` 是 MCP 协议直接下发的
 * 声明，多塞一个字段就等于向所有客户端多广播一份非协议元数据。分组只服务插件视图。
 */
export const MCP_TOOL_GROUPS: Record<string, string> = {
  list_canvas_projects: "projects",
  get_canvas_project: "projects",
  create_canvas_project: "projects",
  delete_canvas_project: "projects",
  add_node: "nodes",
  update_node: "nodes",
  delete_node: "nodes",
  list_node_types: "nodes",
  get_node_schema: "nodes",
  connect_nodes: "connections",
  delete_connection: "connections",
  list_connections: "connections",
  run_generation: "generation",
  list_assets: "generation",
  cancel_task: "generation",
  get_canvas_state: "preview",
  list_canvas_models: "media",
  get_account_quota: "media",
  share_canvas: "projects",
  get_sync_status: "projects",
  focus_canvas_node: "preview",
  click_canvas: "preview",
  canvas_page_snapshot: "preview",
  wait_for_ui: "preview",
  scroll_canvas: "preview",
  canvas_keyboard: "preview",
  get_canvas_snapshot: "preview",
  duplicate_node: "nodes",
  run_nodes: "automation",
  wait_for_task: "automation",
  apply_operations: "batch",
  apply_workflow: "batch",
  build_drama_workflow: "batch",
  export_workflow: "batch",
  list_workspace_projects: "workspace",
  list_workspace_units: "workspace",
  get_task: "workspace",
  list_skills: "skills",
  get_skill: "skills",
  list_skill_files: "skills",
  read_skill_file: "skills",
  search_skill_files: "skills",
  list_added_skills: "skills",
  set_skill_added: "skills",
  list_skill_presets: "skills",
};

// --- MCP 工具实现 ---
