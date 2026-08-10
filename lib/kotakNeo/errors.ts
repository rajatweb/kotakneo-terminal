import "server-only";
import { NextResponse } from "next/server";
import { KotakApiError } from "./client";

export function jsonError(error: unknown, fallbackStatus = 500) {
  if (error instanceof KotakApiError) {
    return NextResponse.json(
      { error: error.message, details: error.body, requestUrl: error.requestUrl },
      { status: error.status }
    );
  }
  const message = error instanceof Error ? error.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: fallbackStatus });
}
