import { expect, test } from "bun:test";
import { CodexAgent, parseCodexControl, type CodexRpc } from "../src/codex";

// Only the external Codex process is replaced. Exercise the bridge's real
// routing, lifecycle, deduplication and approval decisions.
function fixture(options: { ephemeral?: boolean; sandbox?: "read-only" | "workspace-write" | "danger-full-access" } = {}) {
  const requests: { method: string; params: any }[] = [];
  const replies: any[] = [];
  const listeners = new Set<(message: any) => void>();
  let count = 0;
  const rpc: CodexRpc = {
    onMessage(fn) { listeners.add(fn); return () => {listeners.delete(fn);}; },
    respond(id, result) { replies.push({ id, result }); },
    async request(method, params: any) {
      requests.push({ method, params });
      if (method === "thread/start") return { thread: { id: `thread-${++count}` } };
      if (method === "thread/read") return { thread: { id: params.threadId, status: { type: "idle" }, turns: [] } };
      if (method === "turn/start") return { turn: { id: `turn-${count}`, status: "inProgress" } };
      if (method === "turn/steer") return { turnId: params.expectedTurnId };
      if (method === "thread/list") return { data: [{ id: "old-thread", name: "Existing task", status: { type: "idle" } }] };
      return {};
    },
  };
  const agent = new CodexAgent(rpc, { waitMs: 1, ...options });
  return { agent, rpc, requests, replies, emit: (message: any) => {for(const listener of [...listeners]) listener(message);} };
}

test("voice tasks default to workspace-write and retain on-request approvals and deduplicate dispatch", async () => {
  const f = fixture();
  const result = await f.agent.run("Check the project", "call-1");
  expect(result.ok).toBe(true);
  expect(result.text).toContain("thread-1");
  await f.agent.run("Check the project", "call-1");
  expect(f.requests.filter(x => x.method === "turn/start")).toHaveLength(1);
  const start = f.requests.find(x => x.method === "thread/start")!.params;
  expect(start.modelProvider).toBe("openai");
  expect(start.model).toBeUndefined();
  expect(start.sandbox).toBe("workspace-write");
  expect(start.approvalPolicy).toBe("on-request");
  expect(start.ephemeral).toBe(false);
  f.agent.close();
});

test("new instructions reach the active turn without starting duplicate work", async () => {
  const f = fixture();
  await f.agent.run("First task", "call-1");
  const pending = await f.agent.run("Also add a reset button", "call-2");
  expect(pending.text).toContain("running");
  expect(f.requests.filter(x => x.method === "turn/start")).toHaveLength(1);
  expect(f.requests.find(x => x.method === "turn/steer")?.params).toEqual({threadId: "thread-1", expectedTurnId: "turn-1", input: [{type: "text", text: "Also add a reset button", text_elements: []}]});
  f.emit({ method: "item/completed", params: { threadId: "thread-1", turnId: "turn-1", item: { type: "agentMessage", phase: "final_answer", text: "Verified result: 42" } } });
  f.emit({ method: "turn/completed", params: { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } } });
  const done = await f.agent.control({ action: "status", thread_id: "thread-1" }, "status-1");
  expect(done.text).toContain("Verified result: 42");
  expect(done.text).toContain("completed");
  f.agent.close();
});

test("concurrent first requests share a session and deliver both inputs", async () => {
  const f = fixture();
  await Promise.all([f.agent.run("First", "a"), f.agent.run("Second detail", "b")]);
  expect(f.requests.filter(x => x.method === "thread/start")).toHaveLength(1);
  expect(f.requests.filter(x => x.method === "turn/start")).toHaveLength(1);
  expect(f.requests.filter(x => x.method === "turn/steer")).toHaveLength(1);
  f.agent.close();
});

test("parallel task controls steer only the selected task and preserve both task results", async () => {
  const f = fixture();
  await f.agent.run("First task", "first");
  await f.agent.control({action: "start", request: "Second task", title: "Second task"} as any, "second");
  await f.agent.control({action: "continue", thread_id: "thread-2", request: "Make it blue"}, "detail");
  expect(f.requests.find(x => x.method === "turn/steer")?.params.threadId).toBe("thread-2");
  f.emit({method: "turn/completed", params: {threadId: "thread-2", turn: {id:"turn-2",status:"completed"}}});
  const list = JSON.parse((await f.agent.control({action: "list"}, "list")).text);
  expect(list.threads.find((t:any)=>t.id==="thread-1").status).toBe("running");
  expect(list.threads.find((t:any)=>t.id==="thread-2").status).toBe("completed");
  f.agent.close();
});

test("cancel interrupts exactly the selected running task and waits for completion evidence", async () => {
  const f = fixture();
  await f.agent.run("First task", "first");
  await f.agent.control({action: "start", request: "Second task"}, "second");
  const result = await f.agent.control({action: "cancel", thread_id: "thread-2"} as any, "cancel");
  expect(result.ok).toBe(true);
  expect(f.requests.filter(x=>x.method==="turn/interrupt").map(x=>x.params)).toEqual([{threadId:"thread-2",turnId:"turn-2"}]);
  expect(result.text).toContain("cancel_requested");
  expect((await f.agent.control({action:"status",thread_id:"thread-1"},"check")).text).toContain("running");
  f.agent.close();
});

test("completed turn events from an older turn cannot finish newer work", async () => {
  const f = fixture();
  await f.agent.run("Task", "first");
  f.emit({method:"turn/completed",params:{threadId:"thread-1",turn:{id:"obsolete",status:"completed"}}});
  expect((await f.agent.control({action:"status",thread_id:"thread-1"},"check")).text).toContain("running");
  f.agent.close();
});

test("read-only diagnostics remain read-only with an explicit override", async () => {
  const f = fixture({sandbox:"read-only"});
  await f.agent.run("Inspect", "read");
  expect(f.requests.find(x=>x.method==="thread/start")?.params.sandbox).toBe("read-only");
  f.agent.close();
});

test("a later authorized call can resume control of work that survived hangup", async () => {
  const f = fixture();
  await f.agent.run("Long task", "first");
  f.agent.close();
  const next = new CodexAgent(f.rpc, {waitMs:1});
  await next.control({action:"status",thread_id:"thread-1"},"discover");
  const result = await next.control({action:"continue",thread_id:"thread-1",request:"Add the new detail"},"followup");
  expect(result.ok).toBe(true);
  expect(f.requests.filter(x=>x.method==="turn/start")).toHaveLength(1);
  expect(f.requests.find(x=>x.method==="turn/steer")?.params.expectedTurnId).toBe("turn-1");
  f.emit({id:55,method:"item/commandExecution/requestApproval",params:{threadId:"thread-1",turnId:"turn-1",command:"specific-command"}});
  expect(f.replies).toHaveLength(0);
  expect((await next.control({action:"status",thread_id:"thread-1"},"approval")).text).toContain("needs_approval");
  next.close();
  expect(f.replies).toEqual([{id:55,result:{decision:"decline"}}]);
});

test("selecting a saved task routes the next request there with the configured sandbox", async () => {
  const f = fixture();
  await f.agent.control({action:"list"},"list");
  await f.agent.control({action:"select",thread_id:"old-thread"},"select");
  await f.agent.run("Continue this task", "work");
  expect(f.requests.find(x=>x.method==="thread/resume")?.params.sandbox).toBe("workspace-write");
  expect(f.requests.find(x=>x.method==="turn/start")?.params.threadId).toBe("old-thread");
  expect(f.requests.filter(x=>x.method==="thread/start")).toHaveLength(0);
  f.agent.close();
});

test("approval is bound to this call and one request, never accepted for a whole session", async () => {
  const f = fixture();
  await f.agent.run("Task", "call-1");
  f.emit({ id: 123, method: "item/commandExecution/requestApproval", params: { threadId: "thread-1", turnId: "turn-1", command: "some-command", reason: "Needs approval" } });
  expect(f.replies).toHaveLength(0);
  const status = await f.agent.control({ action: "status", thread_id: "thread-1" }, "status-1");
  const approval = JSON.parse(status.text).approval;
  expect(approval.command).toBe("some-command");
  expect((await f.agent.control({ action: "approve", approval_id: "wrong", approve: true }, "bad")).ok).toBe(false);
  expect(f.replies).toHaveLength(0);
  await f.agent.control({ action: "approve", approval_id: approval.id, approve: true }, "approve-1");
  expect(f.replies).toEqual([{ id: 123, result: { decision: "accept" } }]);
  await f.agent.control({ action: "approve", approval_id: approval.id, approve: true }, "approve-2");
  expect(f.replies).toHaveLength(1);
  f.agent.close();
});

test("hangup declines pending approvals and refuses new work", async () => {
  const f = fixture();
  await f.agent.run("Task", "call-1");
  f.emit({ id: 12, method: "item/commandExecution/requestApproval", params: { threadId: "thread-1", turnId: "turn-1", command: "test" } });
  f.agent.close();
  expect(f.replies).toEqual([{ id: 12, result: { decision: "decline" } }]);
  expect((await f.agent.run("Do more", "call-2")).ok).toBe(false);
});

test("listing is read-only and explicitly starting a separate task creates a distinct thread", async () => {
  const f = fixture();
  expect((await f.agent.control({ action: "list" }, "list-1")).text).toContain("Existing task");
  expect(f.requests.some(x => x.method === "thread/start")).toBe(false);
  await f.agent.run("First", "call-1");
  await f.agent.control({ action: "start", request: "Second" }, "call-2");
  expect(f.requests.filter(x => x.method === "thread/start")).toHaveLength(2);
  f.agent.close();
});

test("malformed task controls cannot add shell flags, permissions or ambiguous approvals", () => {
  expect(parseCodexControl('{"action":"list"}')).toEqual({ action: "list" });
  for (const data of [{ action: "start" }, { action: "start", request: "task", shell: "sh" },
    { action: "approve", approval_id: "x", approve: "yes" }, { action: "status" },
    { action: "list", request: "hidden work" }, { action: "start", request: "x", cwd: "/" }]) {
    expect(() => parseCodexControl(JSON.stringify(data))).toThrow();
  }
});

test("ephemeral diagnostics never request unsupported persisted metadata", async () => {
  const f = fixture({ ephemeral: true });
  await f.agent.run("Read-only check", "test-1");
  expect(f.requests.some(x => x.method === "thread/name/set")).toBe(false);
  expect(f.requests.some(x => x.method === "turn/start")).toBe(true);
  f.agent.close();
});

test("disconnect marks dispatched work uncertain and does not automatically repeat it", async () => {
  const f = fixture();
  await f.agent.run("Update a file", "call-1");
  f.emit({ method: "bridge/disconnected" });
  const result = await f.agent.run("Is it done?", "call-2");
  expect(result.text).toContain("uncertain");
  expect(f.requests.filter(x => x.method === "turn/start")).toHaveLength(1);
  f.agent.close();
});

test("hangup during initialization prevents a later turn from being dispatched", async () => {
  const f = fixture();
  const pending = f.agent.run("Do work", "call-1");
  f.agent.close();
  await pending;
  expect(f.requests.filter(x => x.method === "turn/start")).toHaveLength(0);
});

test("unreviewable file and root permission requests require desktop review, not blind voice approval", async () => {
  const f = fixture();
  await f.agent.run("Task", "call-1");
  f.emit({ id: 99, method: "item/fileChange/requestApproval", params: { threadId: "thread-1", turnId: "turn-1", reason: "Write outside workspace" } });
  expect(f.replies).toEqual([{ id: 99, result: { decision: "decline" } }]);
  expect((await f.agent.control({ action: "status", thread_id: "thread-1" }, "status-1")).text).toContain("Codex");
  f.agent.close();
});
