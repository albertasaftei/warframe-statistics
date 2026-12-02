import { searchHistoryItems } from "@/lib/history-queries";

export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (term.length < 2 || term.length > 100) {
    return Response.json({ error: "Enter between 2 and 100 characters." }, { status: 400 });
  }
  return Response.json(await searchHistoryItems(term));
}
