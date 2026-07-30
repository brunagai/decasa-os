import { beforeEach, describe, expect, it, vi } from "vitest";
import { LeadChannel } from "@prisma/client";
import { NextRequest } from "next/server";
import {
  isValidSaoPauloDateKey,
  saoPauloDateKeyToStartOfDay,
} from "@/lib/dates";

const {
  createLeadWithDealMock,
  updateLeadBasicInfoMock,
  rescheduleActivityMock,
} = vi.hoisted(() => ({
  createLeadWithDealMock: vi.fn(),
  updateLeadBasicInfoMock: vi.fn(),
  rescheduleActivityMock: vi.fn(),
}));

vi.mock("@/services/leadService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/leadService")>();
  return {
    ...actual,
    createLeadWithDeal: createLeadWithDealMock,
    updateLeadBasicInfo: updateLeadBasicInfoMock,
  };
});

vi.mock("@/services/followUpService", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/followUpService")>();
  return {
    ...actual,
    rescheduleActivity: rescheduleActivityMock,
  };
});

import { POST as createLeadRoute } from "@/app/api/leads/route";
import { PATCH as updateLeadRoute } from "@/app/api/leads/[id]/route";
import { PATCH as rescheduleFollowUpRoute } from "@/app/api/follow-ups/[id]/route";
import { normalizePhone } from "@/lib/phone";

// next.config.js is CommonJS — load via createRequire for Vitest/ESM.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const nextConfig = require("../../../next.config.js") as {
  headers: () => Promise<
    Array<{
      source: string;
      headers: Array<{ key: string; value: string }>;
    }>
  >;
};

function jsonRequest(url: string, method: string, body: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("HTTP security headers (next.config.js)", () => {
  it("applies hardening headers to all paths", async () => {
    expect(typeof nextConfig.headers).toBe("function");

    const rules = await nextConfig.headers();
    expect(rules.length).toBeGreaterThan(0);

    const globalRule = rules.find((rule) => rule.source === "/:path*");
    expect(globalRule).toBeDefined();

    const headerMap = Object.fromEntries(
      (globalRule?.headers ?? []).map((h) => [h.key, h.value])
    );

    expect(headerMap["X-Content-Type-Options"]).toBe("nosniff");
    expect(headerMap["X-Frame-Options"]).toBe("DENY");
    expect(headerMap["Referrer-Policy"]).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(headerMap["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=()"
    );
    expect(headerMap["X-DNS-Prefetch-Control"]).toBe("on");
  });

  it("does not weaken framing or MIME sniffing protections", async () => {
    const rules = await nextConfig.headers();
    const headers = rules.flatMap((rule) => rule.headers);

    const frame = headers.find((h) => h.key === "X-Frame-Options");
    const nosniff = headers.find((h) => h.key === "X-Content-Type-Options");

    expect(frame?.value).not.toMatch(/ALLOW-FROM/i);
    expect(frame?.value).toBe("DENY");
    expect(nosniff?.value).toBe("nosniff");
  });
});

describe("POST /api/leads — Zod input sanitization", () => {
  beforeEach(() => {
    createLeadWithDealMock.mockReset();
  });

  it("rejects empty phone and never calls the service", async () => {
    const response = await createLeadRoute(
      jsonRequest("http://localhost/api/leads", "POST", {
        name: "Maria",
        phone: "   ",
        channel: LeadChannel.WHATSAPP,
        userId: "user-1",
      })
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Validation failed");
    expect(body.details.phone).toBeDefined();
    expect(createLeadWithDealMock).not.toHaveBeenCalled();
  });

  it("rejects missing name / empty name after trim", async () => {
    const response = await createLeadRoute(
      jsonRequest("http://localhost/api/leads", "POST", {
        name: "   ",
        phone: "11999998888",
        channel: LeadChannel.WHATSAPP,
        userId: "user-1",
      })
    );

    expect(response.status).toBe(400);
    expect(createLeadWithDealMock).not.toHaveBeenCalled();
  });

  it("rejects invalid channel values (unexpected injection-like tokens)", async () => {
    const response = await createLeadRoute(
      jsonRequest("http://localhost/api/leads", "POST", {
        name: "Maria",
        phone: "11999998888",
        channel: "WHATSAPP; DROP TABLE Lead;--",
        userId: "user-1",
      })
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Validation failed");
    expect(body.details.channel).toBeDefined();
    expect(createLeadWithDealMock).not.toHaveBeenCalled();
  });

  it("rejects invalid email formats", async () => {
    const response = await createLeadRoute(
      jsonRequest("http://localhost/api/leads", "POST", {
        name: "Maria",
        phone: "11999998888",
        channel: LeadChannel.GOOGLE,
        userId: "user-1",
        email: "not-an-email",
      })
    );

    expect(response.status).toBe(400);
    expect(createLeadWithDealMock).not.toHaveBeenCalled();
  });

  it("rejects wrong types (phone as number, name as object)", async () => {
    const response = await createLeadRoute(
      jsonRequest("http://localhost/api/leads", "POST", {
        name: { $gt: "" },
        phone: 11999998888,
        channel: LeadChannel.WHATSAPP,
        userId: "user-1",
      })
    );

    expect(response.status).toBe(400);
    expect(createLeadWithDealMock).not.toHaveBeenCalled();
  });

  it("rejects invalid JSON body", async () => {
    const request = new NextRequest("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });

    const response = await createLeadRoute(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({ error: "Invalid JSON body" });
    expect(createLeadWithDealMock).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/leads/[id] — Zod input sanitization", () => {
  beforeEach(() => {
    updateLeadBasicInfoMock.mockReset();
  });

  const context = { params: { id: "lead-1" } };

  it("rejects empty phone on update", async () => {
    const response = await updateLeadRoute(
      jsonRequest("http://localhost/api/leads/lead-1", "PATCH", {
        name: "Maria",
        phone: "",
      }),
      context
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Validation failed");
    expect(updateLeadBasicInfoMock).not.toHaveBeenCalled();
  });

  it("rejects empty name on update", async () => {
    const response = await updateLeadRoute(
      jsonRequest("http://localhost/api/leads/lead-1", "PATCH", {
        name: "  ",
        phone: "11999998888",
      }),
      context
    );

    expect(response.status).toBe(400);
    expect(updateLeadBasicInfoMock).not.toHaveBeenCalled();
  });

  it("rejects prototype-pollution style payloads for required fields", async () => {
    const response = await updateLeadRoute(
      jsonRequest("http://localhost/api/leads/lead-1", "PATCH", {
        name: ["__proto__"],
        phone: { toString: "11999998888" },
      }),
      context
    );

    expect(response.status).toBe(400);
    expect(updateLeadBasicInfoMock).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/follow-ups/[id] — dueDate validation", () => {
  beforeEach(() => {
    rescheduleActivityMock.mockReset();
  });

  const context = { params: { id: "activity-1" } };

  it("rejects empty dueDate", async () => {
    const response = await rescheduleFollowUpRoute(
      jsonRequest("http://localhost/api/follow-ups/activity-1", "PATCH", {
        dueDate: "   ",
      }),
      context
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Validation failed");
    expect(rescheduleActivityMock).not.toHaveBeenCalled();
  });

  it("rejects non-string dueDate payloads", async () => {
    const response = await rescheduleFollowUpRoute(
      jsonRequest("http://localhost/api/follow-ups/activity-1", "PATCH", {
        dueDate: { $ne: null },
      }),
      context
    );

    expect(response.status).toBe(400);
    expect(rescheduleActivityMock).not.toHaveBeenCalled();
  });

  it("returns 400 when dueDate format is invalid (service guard)", async () => {
    const { rescheduleActivity, InvalidDueDateError } = await vi.importActual<
      typeof import("@/services/followUpService")
    >("@/services/followUpService");

    await expect(
      rescheduleActivity("activity-1", "29/07/2026")
    ).rejects.toBeInstanceOf(InvalidDueDateError);

    await expect(
      rescheduleActivity("activity-1", "2026-02-30")
    ).rejects.toBeInstanceOf(InvalidDueDateError);

    await expect(
      rescheduleActivity("activity-1", "<script>2026-07-30</script>")
    ).rejects.toBeInstanceOf(InvalidDueDateError);

    expect(isValidSaoPauloDateKey("2026-07-30")).toBe(true);
    expect(isValidSaoPauloDateKey("not-a-date")).toBe(false);
  });

  it("accepts a valid YYYY-MM-DD and forwards to the service", async () => {
    rescheduleActivityMock.mockResolvedValue({
      id: "activity-1",
      dueDate: saoPauloDateKeyToStartOfDay("2026-08-01"),
    });

    const response = await rescheduleFollowUpRoute(
      jsonRequest("http://localhost/api/follow-ups/activity-1", "PATCH", {
        dueDate: "2026-08-01",
      }),
      context
    );

    expect(response.status).toBe(200);
    expect(rescheduleActivityMock).toHaveBeenCalledWith(
      "activity-1",
      "2026-08-01"
    );
  });
});

describe("Phone sanitization (normalize + business rules)", () => {
  it("strips non-digits so injection-like phone text cannot pass as digits", () => {
    expect(normalizePhone("11abc9999<script>")).toBe("119999");
    expect(normalizePhone("'; DROP TABLE Lead;--")).toBe("");
  });

  it("updateLeadBasicInfo rejects phones with fewer than 8 digits after sanitize", async () => {
    const { updateLeadBasicInfo, InvalidLeadInputError } =
      await vi.importActual<typeof import("@/services/leadService")>(
        "@/services/leadService"
      );

    await expect(
      updateLeadBasicInfo("lead-1", {
        name: "Maria",
        phone: "<script>alert(1)</script>",
      })
    ).rejects.toBeInstanceOf(InvalidLeadInputError);
  });
});
