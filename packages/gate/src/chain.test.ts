import { describe, expect, it, vi } from "vitest";
import { retrying } from "./chain.ts";

const dropped = Object.assign(new Error("read ECONNRESET"), { code: "UNAVAILABLE" });

describe("retrying reads", () => {
  it("asks again after a dropped connection", async () => {
    const read = vi.fn().mockRejectedValueOnce(dropped).mockResolvedValue("answer");
    expect(await retrying(read, 3, 0)).toBe("answer");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("gives up after three attempts, and at once on any other error", async () => {
    const down = vi.fn().mockRejectedValue(dropped);
    await expect(retrying(down, 3, 0)).rejects.toBe(dropped);
    expect(down).toHaveBeenCalledTimes(3);
    const wrong = vi.fn().mockRejectedValue(new Error("rejected"));
    await expect(retrying(wrong, 3, 0)).rejects.toThrow("rejected");
    expect(wrong).toHaveBeenCalledTimes(1);
  });
});
