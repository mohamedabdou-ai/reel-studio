import type { EditManifest } from "../../prepared-edit/schema.ts";
import type { Figure } from "../library/content.ts";
import { EDGE_AR, type Edge } from "../library/place.ts";
import type { Click } from "../library/session.ts";
import { spotOf, type Target } from "../library/target.ts";
import { formatClock } from "../shell/format.ts";

/** The strings of the scene library, in neutral Arabic. */
export const LIBRARY_TEXT = {
  title: "مكتبة المشاهد",
  box: "جملتك",
  placeholder: "اكتب جملتك وشاهدها في كل الأشكال",
  earlier: "المشهد السابق",
  later: "المشهد التالي",
  word: "كلمتك",
  number: "الرقم",
  writeClearly: "اكتب",
  clearly: "بوضوح:",
  or: "أو",
  all: "الكل",
  meanings: "نوع الفكرة",
  short: "هذا المشهد أقصر من أغلب الأشكال",
  own: "مصمّمة لستايلك",
  moves: "كلمتك تتحرك",
  general: "أشكال عامة",
  generalNote: "شكلها أبسط وليست مصمّمة لستايلك",
  show: "اعرضها",
  hide: "أخفِها",
  use: "استخدمه هنا",
  inVideo: "✓ في الفيديو",
  missing: "ينقصه سطر",
  back: "أعد المشهد السابق",
  remove: "احذف المشهد المضاف",
  close: "إغلاق",
  own_scene: "مشهد خاص بهذا الفيديو",
  whole: "هذا المشهد هو الفيديو كله، عدّله من تبويب المشاهد",
  full: "لا مكان لمشهد جديد في هذا الفيديو",
  swap: "بدّل شكل المشهد",
  swapTitle: "افتح مكتبة المشاهد على هذا المشهد",
} as const;

/** Said when the chosen meaning has no shape of this style. The general shapes may stand right below, so then it speaks only of the style. */
export const noShapes = (general: number): string => (general ? "لا توجد أشكال مصمّمة لستايلك من هذا النوع" : "لا توجد أشكال من هذا النوع لهذا المشهد");

const WORDS = {
  ready: ["شكل جاهز", "شكلان جاهزان", "أشكال جاهزة", "شكلًا جاهزًا"],
  points: ["نقطة واحدة", "نقطتان", "نقاط", "نقطة"],
} as const;
/** A count with its noun: Arabic has a form for one, for two, for three to ten and for more. */
export function countText(n: number, what: keyof typeof WORDS): string {
  const [one, two, few, many] = WORDS[what];
  return n === 1 ? one : n === 2 ? two : `${n} ${n <= 10 ? few : many}`;
}

export function targetLine(edit: EditManifest, target: Target): { title: string; time: string; note: string | null } | null {
  const spot = spotOf(edit, target), { fps } = edit.source;
  if (!spot) return null;
  return {
    title: spot.old ? `تبديل المشهد ${spot.index + 1} من ${edit.scenes.length}` : "إضافة هنا",
    time: `${formatClock(spot.from / fps)} – ${formatClock((spot.from + spot.room) / fps)}`,
    note: spot.old?.family === "project-scene" ? LIBRARY_TEXT.own_scene : null,
  };
}

const listed = (edges: readonly Edge[]): string => edges.map((edge) => EDGE_AR[edge]).join(" و");
export const clickLine = (edit: EditManifest, { id, original, removed, sounds }: Click): string =>
  [`${original ? "تم تبديل" : "تمت إضافة"} المشهد ${edit.scenes.findIndex((scene) => scene.id === id) + 1}`, ...(removed.length ? [`أزلنا ${listed(removed)}`] : []), ...(sounds ? ["راجع المؤثرات داخله"] : [])].join(" · ");
export const leftLine = (left: readonly Edge[]): string | null => (left.length ? `رجع المشهد. تعذّر إرجاع ${listed(left)} لأن ما حوله تغيّر.` : null);

/** A number on its chip: as it was typed, with what it counts. */
export const amountLabel = ({ raw, unit }: Figure): string => (!unit || unit === "%" || raw.includes(unit) ? raw : `${raw} ${unit}`);
