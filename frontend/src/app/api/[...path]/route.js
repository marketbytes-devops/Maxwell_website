import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const HOP_BY_HOP_REQ_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "accept-encoding",
  "keep-alive",
]);

const HOP_BY_HOP_RES_HEADERS = new Set([
  "connection",
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "keep-alive",
]);

async function proxyRequest(request, context) {
  const { path = [] } = await context.params;
  const backendBase = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
  const pathStr = Array.isArray(path) ? path.join("/") : String(path || "");
  const targetUrl = `${backendBase}/api/${pathStr}${request.nextUrl.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_REQ_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  const method = request.method.toUpperCase();
  let bodyBuffer;
  if (method !== "GET" && method !== "HEAD") {
    bodyBuffer = await request.arrayBuffer();
  }

  const maxAttempts = method === "GET" || method === "HEAD" ? 2 : 1;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const upstreamRes = await fetch(targetUrl, {
        method,
        headers,
        body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(120000),
      });

      const resHeaders = new Headers();
      upstreamRes.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (lower !== "set-cookie" && !HOP_BY_HOP_RES_HEADERS.has(lower)) {
          resHeaders.set(key, value);
        }
      });

      if (typeof upstreamRes.headers.getSetCookie === "function") {
        for (const cookieVal of upstreamRes.headers.getSetCookie()) {
          resHeaders.append("set-cookie", cookieVal);
        }
      } else {
        const sc = upstreamRes.headers.get("set-cookie");
        if (sc) resHeaders.set("set-cookie", sc);
      }

      const resBuffer = await upstreamRes.arrayBuffer();
      return new NextResponse(resBuffer, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: resHeaders,
      });
    } catch (err) {
      lastError = err;
      const errCode = err?.cause?.code || err?.code || "";
      console.error(
        `[API Proxy Error] ${method} ${targetUrl} (attempt ${attempt}/${maxAttempts}) code=${errCode}:`,
        err?.message || err
      );
      if (attempt < maxAttempts) {
        continue;
      }
    }
  }

  const message =
    lastError?.name === "TimeoutError"
      ? "Backend request timed out after 120 seconds. Please try again."
      : `Backend connection failed (${lastError?.cause?.code || lastError?.message || "ECONNRESET"})`;

  return NextResponse.json({ detail: message, error: message }, { status: 502 });
}

export async function GET(request, context) {
  return proxyRequest(request, context);
}

export async function POST(request, context) {
  return proxyRequest(request, context);
}

export async function PUT(request, context) {
  return proxyRequest(request, context);
}

export async function PATCH(request, context) {
  return proxyRequest(request, context);
}

export async function DELETE(request, context) {
  return proxyRequest(request, context);
}

export async function OPTIONS(request, context) {
  return proxyRequest(request, context);
}

export async function HEAD(request, context) {
  return proxyRequest(request, context);
}
