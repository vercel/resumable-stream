import { describe, expect, it, vi } from "vitest";
import type { Cluster, Redis } from "ioredis";
import { createPublisherAdapter } from "../ioredis-adapters";

function fakeClient(isCluster: boolean, evalResult: () => Promise<unknown> = async () => 1) {
  const client = {
    isCluster,
    eval: vi.fn(evalResult),
    publish: vi.fn(async () => 1),
  };
  return { client, adapter: createPublisherAdapter(client as unknown as Redis | Cluster) };
}

describe("ioredis publisher adapter", () => {
  it("should publish with a plain PUBLISH on a single node", async () => {
    const { client, adapter } = fakeClient(false);

    await adapter.publish("channel", "message");

    expect(client.publish).toHaveBeenCalledWith("channel", "message");
    expect(client.eval).not.toHaveBeenCalled();
  });

  it("should route a cluster publish by its channel so one channel keeps one route", async () => {
    const { client, adapter } = fakeClient(true);

    await adapter.publish("channel", "message");

    expect(client.eval).toHaveBeenCalledWith(expect.any(String), 1, "channel", "message");
    expect(client.publish).not.toHaveBeenCalled();
  });

  it("should fall back to a plain PUBLISH when the cluster refuses the script", async () => {
    const { client, adapter } = fakeClient(true, async () => {
      throw new Error("NOPERM");
    });

    await expect(adapter.publish("channel", "message")).resolves.toBe(1);
    expect(client.publish).toHaveBeenCalledWith("channel", "message");
  });
});
