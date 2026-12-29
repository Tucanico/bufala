import { describe, expect, test, vi } from "vitest";
import { downloadImage, GRAPH, sendText } from "../src/lib/whatsapp/meta";

const ENV = { WHATSAPP_ACCESS_TOKEN: "tok", WHATSAPP_PHONE_NUMBER_ID: "111" };
const calls = (fetcher: ReturnType<typeof vi.fn>) => fetcher.mock.calls as unknown as [string, RequestInit][];

describe("sending the answer", () => {
  test("to a number, as plain text without a link preview", async () => {
    const fetcher = vi.fn(async () => Response.json({ messages: [{ id: "wamid.out" }] }));
    expect(await sendText({ phone: "39333", userId: "IT.1" }, "Ciao", { fetcher, env: ENV })).toBe("sent");
    const [url, init] = calls(fetcher)[0];
    expect(url).toBe(`${GRAPH}/111/messages`);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
    expect(JSON.parse(String(init.body))).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "39333",
      type: "text",
      text: { body: "Ciao", preview_url: false },
    });
  });

  test("to someone with only a user ID", async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    await sendText({ userId: "IT.1" }, "Ciao", { fetcher, env: ENV });
    const body = JSON.parse(String(calls(fetcher)[0][1].body));
    expect(body.recipient).toBe("IT.1");
    expect(body).not.toHaveProperty("to");
  });

  test("a refusal says why with Meta's code, and only that is logged; nothing is sent until set up", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendText({ phone: "39333" }, "Ciao", { fetcher: async () => new Response("no", { status: 401 }), env: ENV })).toEqual({
      failed: "http_401",
    });
    expect(error).toHaveBeenCalledWith("WhatsApp reply failed: http_401");
    const payment = Response.json({ error: { message: "(#131042) Business eligibility payment issue", code: 131042 } }, { status: 400 });
    expect(await sendText({ phone: "39333" }, "Ciao", { fetcher: async () => payment, env: ENV })).toEqual({ failed: "http_400_code_131042" });
    const lost = async () => {
      throw new TypeError("fetch failed");
    };
    expect(await sendText({ phone: "39333" }, "Ciao", { fetcher: lost, env: ENV })).toEqual({ failed: "unreachable" });
    const fetcher = vi.fn();
    expect(await sendText({ phone: "39333" }, "Ciao", { fetcher, env: { ...ENV, WHATSAPP_ACCESS_TOKEN: "" } })).toBe("not_set_up");
    expect(fetcher).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("downloading a screenshot", () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const meta = (about: object, image: Response = new Response(PNG)) =>
    vi.fn(async (url: string | URL | Request) => (String(url).startsWith(GRAPH) ? Response.json(about) : image));

  test("asks Meta where the image is, then fetches it with the token", async () => {
    const fetcher = meta({ url: "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=9", mime_type: "image/png", file_size: 7 });
    const image = await downloadImage("media-9", { fetcher, env: ENV });
    expect(image).toBeInstanceOf(Blob);
    expect(new Uint8Array(await (image as Blob).arrayBuffer())).toEqual(PNG);
    expect(calls(fetcher).map(([url]) => url)).toEqual([`${GRAPH}/media-9`, "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=9"]);
    for (const [, init] of calls(fetcher)) expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
  });

  test("never sends the token to an address that isn't Meta's", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const url of ["https://evil.example/x", "http://lookaside.fbsbx.com/x", "https://fbsbx.com.evil.example/x", "nonsense"]) {
      const fetcher = meta({ url, file_size: 7 });
      expect(await downloadImage("media-9", { fetcher, env: ENV })).toBe("failed");
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
    error.mockRestore();
  });

  test("an image over the site's limit isn't downloaded", async () => {
    const fetcher = meta({ url: "https://lookaside.fbsbx.com/x", file_size: 5 * 1024 * 1024 });
    expect(await downloadImage("media-9", { fetcher, env: ENV })).toBe("too_big");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test("a failed lookup or download is a failure, without the token nothing is asked", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await downloadImage("m", { fetcher: async () => new Response("", { status: 404 }), env: ENV })).toBe("failed");
    const lost = meta({ url: "https://lookaside.fbsbx.com/x" }, new Response("", { status: 404 }));
    expect(await downloadImage("m", { fetcher: lost, env: ENV })).toBe("failed");
    const fetcher = vi.fn();
    expect(await downloadImage("m", { fetcher, env: {} })).toBe("failed");
    expect(fetcher).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
