/**
 * The only module that POSTs to FREDI_WAKE_URL.
 * The webhook key and callback secret are sent on that request and never logged.
 * Console output from a wake is the EventLogEntry row written by the store.
 */

import { timingSafeEqual } from "node:crypto";
import type { EventLogEntry, RequestedStatus, WakeEvent, WakePayload } from "./types";
import { getWakeContext, recordWakeResult } from "./store";

const WAKE_TIMEOUT_MS = 30_000;

export async function wakeFredi(input: {
  orderId: string;
  event: WakeEvent;
  requestedStatus?: RequestedStatus;
}): Promise<EventLogEntry> {
  const context = await getWakeContext(input.orderId);
  const callbackBase = readEnv("FREDI_PUBLIC_BASE_URL").replace(/\/+$/, "");
  const callbackUrl = callbackBase ? `${callbackBase}/api/fredi/callback` : "";
  const cannotCallBack = callbackUrl.length === 0;

  if (!context) {
    return await recordWakeResult({
      orderId: input.orderId,
      event: input.event,
      ok: false,
      detail: finishDetail("Wake failed: unknown order.", cannotCallBack, input.requestedStatus),
      statusAtSend: null,
    });
  }

  if (input.event === "delivery.updated" && !input.requestedStatus) {
    return await recordWakeResult({
      orderId: input.orderId,
      event: input.event,
      ok: false,
      detail: finishDetail(
        "Wake failed: delivery update is missing a requested status.",
        cannotCallBack,
        undefined,
      ),
      statusAtSend: context.status,
    });
  }

  const wakeUrl = readEnv("FREDI_WAKE_URL");
  if (!wakeUrl) {
    return await recordWakeResult({
      orderId: input.orderId,
      event: input.event,
      ok: false,
      detail: finishDetail(
        "Wake failed: FREDI_WAKE_URL is not set.",
        cannotCallBack,
        input.requestedStatus,
      ),
      statusAtSend: context.status,
    });
  }

  const fields = {
    order: context.order,
    availableDrivers: context.availableDrivers,
    callbackUrl,
    callbackSecret: readEnv("FREDI_CALLBACK_SECRET"),
  };
  const payload = buildWakePayload(input.event, input.requestedStatus, fields);
  if (!payload) {
    return await recordWakeResult({
      orderId: input.orderId,
      event: input.event,
      ok: false,
      detail: finishDetail(
        "Wake failed: delivery update is missing a requested status.",
        cannotCallBack,
        undefined,
      ),
      statusAtSend: context.status,
    });
  }
  const attempt = await postWake(wakeUrl, payload, `Sent ${input.event}.`);
  return await recordWakeResult({
    orderId: input.orderId,
    event: input.event,
    ok: attempt.ok,
    detail: finishDetail(attempt.detail, cannotCallBack, input.requestedStatus),
    statusAtSend: context.status,
  });
}

export function isCallbackAuthorized(authorization: string | null): boolean {
  const expected = readEnv("FREDI_CALLBACK_SECRET");
  if (!expected || !authorization) return false;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(authorization);
  if (!match?.[1]) return false;
  const provided = Buffer.from(match[1]);
  const required = Buffer.from(expected);
  if (provided.length !== required.length) return false;
  return timingSafeEqual(provided, required);
}

function buildWakePayload(
  event: WakeEvent,
  requestedStatus: RequestedStatus | undefined,
  fields: {
    order: WakePayload["order"];
    availableDrivers: WakePayload["availableDrivers"];
    callbackUrl: string;
    callbackSecret: string;
  },
): WakePayload | null {
  if (event === "delivery.updated") {
    if (!requestedStatus) return null;
    return buildDeliveryPayload({ ...fields, requestedStatus });
  }
  return buildDispatchPayload({ ...fields, event });
}

function buildDispatchPayload(input: {
  event: "order.placed" | "order.reassign";
  order: WakePayload["order"];
  availableDrivers: WakePayload["availableDrivers"];
  callbackUrl: string;
  callbackSecret: string;
}): WakePayload {
  return {
    event: input.event,
    order: input.order,
    availableDrivers: input.availableDrivers,
    callback_url: input.callbackUrl,
    callback_secret: input.callbackSecret,
  };
}

function buildDeliveryPayload(input: {
  order: WakePayload["order"];
  availableDrivers: WakePayload["availableDrivers"];
  callbackUrl: string;
  callbackSecret: string;
  requestedStatus: RequestedStatus;
}): WakePayload {
  return {
    event: "delivery.updated",
    order: input.order,
    availableDrivers: input.availableDrivers,
    requestedStatus: input.requestedStatus,
    callback_url: input.callbackUrl,
    callback_secret: input.callbackSecret,
  };
}

async function postWake(
  wakeUrl: string,
  payload: WakePayload,
  successDetail: string,
): Promise<{ ok: boolean; detail: string }> {
  try {
    const response = await fetch(wakeUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${readEnv("FREDI_WEBHOOK_SECRET")}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(WAKE_TIMEOUT_MS),
    });
    await discardBody(response);
    if (response.ok) return { ok: true, detail: successDetail };
    return { ok: false, detail: `Wake failed: HTTP ${response.status}.` };
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : "Network error";
    return { ok: false, detail: `Wake failed: ${message}.` };
  }
}

async function discardBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // The status line is the failure record. The body is never logged.
  }
}

function finishDetail(
  detail: string,
  cannotCallBack: boolean,
  requestedStatus: RequestedStatus | undefined,
): string {
  const parts = [detail.trim()];
  if (cannotCallBack) parts.push("Fredi cannot call back.");
  if (requestedStatus) parts.push(`Requested status ${requestedStatus}.`);
  return parts.join(" ");
}

function readEnv(name: string): string {
  return (process.env[name] ?? "").trim();
}
