import { NextResponse } from "next/server";

interface RssItem {
  title: string;
  description: string;
  link: string;
  pubDate: string;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeEntity(entity: string, match: string): string {
  let value: string;
  let radix = 10;

  if (entity.startsWith("#x") || entity.startsWith("#X")) {
    value = entity.slice(2);
    radix = 16;
  } else if (entity.startsWith("#")) {
    value = entity.slice(1);
  } else {
    return NAMED_ENTITIES[entity] ?? match;
  }

  const codePoint = Number.parseInt(value, radix);
  if (
    !Number.isInteger(codePoint) ||
    codePoint < 0 ||
    codePoint > 0x10ffff
  ) {
    return match;
  }

  try {
    return String.fromCodePoint(codePoint);
  } catch {
    return match;
  }
}

function decodeXmlEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g,
    (match, entity: string) => decodeEntity(entity, match)
  );
}

function extractTag(xml: string, tag: string): string {
  const cdata = new RegExp(
    `<${tag}\\b[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`,
    "i"
  ).exec(xml);
  if (cdata) return cdata[1].trim();

  const plain = new RegExp(
    `<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`,
    "i"
  ).exec(xml);
  if (!plain) return "";

  return decodeXmlEntities(plain[1].trim());
}

function parseRssItems(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;

  for (const match of xml.matchAll(itemRegex)) {
    const itemXml = match[1];
    const title = extractTag(itemXml, "title");
    const description = extractTag(itemXml, "description");
    const link = extractTag(itemXml, "link");
    const pubDate =
      extractTag(itemXml, "pubDate") ||
      extractTag(itemXml, "dc:date") ||
      extractTag(itemXml, "published");

    if (!title || !link) continue;

    items.push({ title, description, link, pubDate });
  }

  return items;
}

export async function GET() {
  try {
    const res = await fetch("https://blog.sitrmoo.com/rss.xml", {
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json({ items: [] }, { status: 200 });
    }

    const xml = await res.text();
    const items = parseRssItems(xml).slice(0, 10);

    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ items: [] }, { status: 200 });
  }
}
