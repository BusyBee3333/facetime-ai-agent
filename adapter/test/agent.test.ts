import { expect, test } from "bun:test";
import { parseAgentRequest } from "../src/agent";

test("agent requests accept task text but no execution flags or malformed envelopes", () => {
  expect(parseAgentRequest('{"request":"  Find the meeting  "}')).toBe("Find the meeting");
  for (const raw of ["null", "[]", "not json", "{}", '{"request":5}', '{"request":""}',
    '{"request":"task","shell":"sh"}', JSON.stringify({ request: "x".repeat(12001) })]) {
    expect(() => parseAgentRequest(raw)).toThrow();
  }
});
