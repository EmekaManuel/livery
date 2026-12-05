// The console signs with the owner's key, so it answers only to this machine's own names. Without this, a web page
// could point its domain here and act as the owner.
import { NextResponse, type NextRequest } from "next/server";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "");
  if (!LOCAL_HOSTS.has(host)) return new NextResponse("The console only answers on this machine.", { status: 403 });
  return NextResponse.next();
}
