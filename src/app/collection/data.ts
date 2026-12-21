import { hardwareSection, hardwareQuery, nsCode, nsText } from "../nsCode";
import type { Product } from "../catalog";
export const TOTAL = 23735;
export type Entry = {
  sku: string;
  name: string;
  category: string;
  sub: string;
  unit: string;
  description: string;
  price: number | null;
  mrp: number | null;
  photo: number | null;
  stock: "check" | "sold" | "available";
  design: boolean;
};
export type State = "draft" | "hidden" | "live";
export type Change = Pick<Product, "sku"> &
  Partial<Product> & { status?: State };
export type Row = Entry & {
  text: string;
  status?: State;
  image?: string;
  id?: string;
};
type Encoded = [
  string,
  string,
  number,
  number,
  number | null,
  number | null,
  number | null,
  0 | 1 | 2,
  string,
  string,
  0 | 1,
];
type Snapshot = { categories: string[]; sub: string[]; rows: Encoded[] };
const version = "ns-20261220-v9";
const root = "/ns-catalogue/";
const aliases: Record<string, string> = {
  मंदिर: "mandir",
  मन्दिर: "mandir",
  मंदीर: "mandir",
  मंडिर: "mandir",
  सोफा: "sofa",
  सोफ़ा: "sofa",
  कुर्सी: "chair",
  टेबल: "table",
  मेज: "table",
  बेड: "bed",
  पलंग: "bed",
  लाइट: "light",
  लैंप: "lamp",
  अलमारी: "wardrobe",
  फर्नीचर: "furniture",
  फर्निचर: "furniture",
  फर्नीचर्: "furniture",
  हार्डवेयर: "hardware",
  गद्दा: "mattress",
  घड़ी: "clock",
  घडी: "clock",
  आइना: "mirror",
  शीशा: "mirror",
  वॉल: "wall",
  लैमिनेट: "laminate",
  लेमिनेट: "laminate",
  दरवाजा: "door",
  पूजा: "pooja",
  हैंडल: "handle",
  किचन: "kitchen",
  सफेद: "white",
  लाल: "red",
  काला: "black",
  चेयर: "chair",
  लकड़ी: "wood",
  डाइनिंग: "dining",
  पैनल: "panel",
  इंच: "inch",
  लॉकर: "lock",
  हेटिच: "hettich",
  हेटिक: "hettich",
  हेटीच: "hettich",
  फ्रेक्स: "phrex",
  हिंज: "hinge",
  कब्जा: "hinge",
  कब्जे: "hinge",
  फर्निशिंग: "furnishing",
  झूमर: "chandelier",
  किचनवेयर: "kitchen",
  फोटॉफ्रेम: "frame",
  मंदिरों: "mandir",
  kursi: "chair",
  almari: "wardrobe",
  mandap: "mandir",
  mandir: "mandir",
  pooja: "pooja",
  sofas: "sofa",
  chairs: "chair",
  tables: "table",
  beds: "bed",
  lamps: "lamp",
  laminates: "laminate",
  temple: "mandir",
  sofe: "sofa",
};
const normal = (v: string) =>
  v
    .toLowerCase()
    .replaceAll("é", "e")
    .replace(/[^\p{L}\p{M}\d]+/gu, " ")
    .trim();
export function terms(v: string) {
  return hardwareQuery(normal(v)
    .split(/\s+/)
    .filter(Boolean)
    .map((s) => (Object.hasOwn(aliases, s) ? aliases[s] : s)));
}
function index(e: Entry): Row {
  return {
    ...e,
    name: nsText(e.name),
    description: nsText(e.description),
    text: normal(
      [
        hardwareSection(e.sku),
        nsCode(e.sku),
        e.sku,
        e.sku.replace(/-/g, ""),
        e.name,
        e.category,
        e.sub,
        e.unit,
        e.description,
      ].join(" "),
    ),
  };
}
let result: Promise<Row[]> | undefined;
// Version the index and the photo packs together. Only customer fields are included.
export function source() {
  if (!result)
    result = fetch(root + "index.json?v=" + version)
      .then(async (res) => {
        if (!res.ok) throw Error("index");
        const { categories, sub, rows }: Snapshot = await res.json();
        if (rows.length !== TOTAL) throw Error("incomplete");
        return rows.map(
          ([sku, name, c, s, price, mrp, photo, st, unit, description, d]) =>
            index({
              sku,
              name,
              category: categories[c],
              sub: sub[s],
              price,
              mrp,
              unit,
              photo,
              description,
              stock: st === 2 ? "sold" : st === 1 ? "check" : "available",
              design: !!d,
            }),
        );
      })
      .catch((e) => {
        result = undefined;
        throw e;
      });
  return result;
}
export function merge(source: Row[], changes: Change[], admin: boolean): Row[] {
  if (!changes.length) return source;
  const map = new Map(changes.map((p) => [p.sku.toUpperCase(), p]));
  const items: Row[] = [];
  for (const x of source) {
    const live = map.get(x.sku.toUpperCase());
    if (!live) {
      items.push(x);
      continue;
    }
    map.delete(x.sku.toUpperCase());
    const status = live.status || "live";
    if (status !== "live") {
      if (admin) items.push({ ...x, status });
      continue;
    }
    items.push({
      ...index({
        ...x,
        name: live.name || x.name,
        category: live.category || x.category,
        description: live.description || "",
        unit: live.unit || "",
        price: live.price ?? null,
        mrp: live.mrp ?? null,
        stock: "available",
      }),
      id: live.id,
      image: live.image,
      status,
    });
  }
  // Manually added products with no workbook row are part of the same shop.
  // The API supplies owner changes only. Show only complete, live rows.
  if (!admin) {
    const additional: Row[] = [];
    for (const p of map.values()) {
      if (p.status !== "live" || !p.id || !p.name || !p.category || !p.price)
        continue;
      additional.push({
        ...index({
          sku: p.sku,
          name: p.name,
          category: p.category,
          sub: "",
          unit: p.unit || "",
          description: p.description || "",
          price: p.price,
          mrp: p.mrp ?? null,
          photo: null,
          stock: "available",
          design: false,
        }),
        id: p.id,
        image: p.image,
        status: "live",
      });
    }
    return [...additional, ...items];
  }
  return items;
}
// A single request for up to 24 consecutive photos. Keep at most 20 packs in memory.
const packs = new Map<number, Promise<ArrayBuffer>>();
export async function photoBlob(id: number) {
  const batch = Math.floor(id / 24),
    pos = (id % 24) * 4;
  let data = packs.get(batch);
  if (!data) {
    data = fetch(root + "photo/" + batch + ".bin?v=" + version)
      .then(async (res) => {
        if (!res.ok) throw Error("pack");
        return res.arrayBuffer();
      })
      .catch((e) => {
        packs.delete(batch);
        throw e;
      });
    if (packs.size >= 20) packs.delete(packs.keys().next().value!);
  }
  packs.delete(batch);
  packs.set(batch, data);
  const buf = await data;
  const view = new DataView(buf),
    start = view.getUint32(pos, true),
    end = view.getUint32(pos + 4, true);
  if (
    start < 100 ||
    end > buf.byteLength ||
    start >= end ||
    view.getUint32(start) !== 0x52494646
  )
    throw Error("photo");
  return new Blob([buf.slice(start, end)], { type: "image/webp" });
}
