// Real Codex concurrency/steering diagnostic using the configured sandbox. No saved task,
// external messages, settings changes, or filesystem mutations.
import { CodexAgent } from "../src/codex";

const agent = new CodexAgent(undefined, { ephemeral: true });
const parse = (result: {ok: boolean; text: string}) => {
  if (!result.ok) throw Error(result.text);
  return JSON.parse(result.text);
};
try {
  const a = parse(await agent.run("Integration diagnostic only. Use the terminal to run /bin/sleep 8 followed by /bin/date -u +%Y-%m-%dT%H:%M:%SZ. Report the timestamp, and include any follow-up marker requested during this task. Do not write files, modify settings, send messages, generate images or perform other work.", "multi-a"));
  const b = parse(await agent.control({action: "start", title: "Network diagnostic", request: "Read-only diagnostic. Use the local terminal to GET https://registry.npmjs.org/three with curl, discarding the response body and reporting only the HTTP status. Do not write files or do any other work."}, "multi-b"));
  if (a.thread_id === b.thread_id) throw Error("Independent tasks shared an ID");
  const steer = parse(await agent.control({action: "continue", thread_id: a.thread_id, request: "Include the marker FACETIME_STEER_VERIFIED in your final response."}, "multi-steer"));
  if (!steer.request_delivered) throw Error("Active-turn instruction was not accepted");
  console.log(JSON.stringify({distinctTasks:true, steerAccepted:true}));
  const completed = new Map<string, any>();
  const deadline = Date.now() + 150_000;
  let poll = 0;
  while (Date.now() < deadline && completed.size < 2) {
    for (const id of [a.thread_id, b.thread_id]) {
      if (completed.has(id)) continue;
      const state = parse(await agent.control({action:"status",thread_id:id},`poll-${++poll}`));
      if (state.status === "completed") completed.set(id,state);
      else if (state.status !== "running") throw Error(`Unexpected diagnostic status ${state.status}`);
    }
    if (completed.size < 2) await Bun.sleep(1000);
  }
  if (completed.size !== 2) throw Error("Both tasks did not complete");
  if (!completed.get(a.thread_id).result.includes("FACETIME_STEER_VERIFIED")) throw Error("Steered input absent from actual result");
  if (!completed.get(b.thread_id).result.includes("200")) throw Error("Network HTTP 200 not confirmed");
  console.log(JSON.stringify({ok:true,completedTasks:2,steerVerified:true,networkVerified:true,results:[...completed.values()].map(x=>x.result)}));
} finally { agent.close(); }
process.exit(0);
