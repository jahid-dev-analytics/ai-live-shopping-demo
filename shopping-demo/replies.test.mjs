import test from "node:test";
import assert from "node:assert/strict";
import { answerFor, matchTopics, replyTo } from "./replies.mjs";

test("price and delivery questions use the right catalog fields", async () => {
  assert.deepEqual(matchTopics("How much is delivery?"), ["delivery"]);
  assert.match(await replyTo("দাম কত?"), /1,290 taka/);
  assert.match(await replyTo("is it in stock?"), /12 units/);
});

test("unknown and missing facts get an explicit fallback", () => {
  assert.match(answerFor([]), /What would you like to know/);
  assert.match(answerFor(["warranty"]), /details yet/);
});

test("Ollama can select only known catalog fields", async () => {
  const fetcher = async () => Response.json({
    message: { content: '{"topics":["stock","stock","bad"]}' },
  });
  assert.equal(await replyTo("test", { useOllama: true, fetcher }), answerFor(["stock"]));
});
