// The lines the scene library writes where the creator has not written yet; a few of them stand in the kit templates too. They live in a file of
// their own, with no imports, so ops/demo.ts and through it both export gates read the exact phrases the cards write.
export const ASK = {
  point: ["اكتب النقطة الأولى", "اكتب النقطة الثانية", "اكتب النقطة الثالثة", "اكتب النقطة الرابعة"],
  detail: "اكتب تفصيلها",
  subtitle: "اكتب سطرًا توضيحيًا",
  source: "اكتب المصدر",
  numberSource: "اكتب مصدر الرقم",
  explain: "اكتب شرحك",
  reply: "اكتب الرد",
  notification: "اكتب الإشعار الثاني",
  author: "اكتب الاسم",
  terms: "اكتب شروط العرض",
  offer: "اكتب قيمة العرض",
  speaker: "اكتب اسم المتحدث",
  role: "اكتب صفته",
  footer: "اكتب السطر الأخير",
  verdict: "اكتب الحكم",
  unit: "اكتب الوحدة",
  prompt: "اكتب طلبك من المشاهد",
} as const;

export const PLACEHOLDERS: ReadonlySet<string> = new Set(Object.values(ASK).flat());

/** Where a scene's data still shows one of these lines. The whole field must be that line: a creator's own sentence may start the same way. */
export function placeholderFields(data: unknown): string[] {
  const out: string[] = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === "string") { if (PLACEHOLDERS.has(value.trim())) out.push(path); }
    else if (value !== null && typeof value === "object") for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
  };
  walk(data, "");
  return out;
}
