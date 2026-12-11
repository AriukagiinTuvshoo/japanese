import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * `text-small`, `text-body-sm` гэх мэт өөрийн хэмжээсийн классуудыг
 * `text-white` зэрэг өнгөний классуудтай зөрчилдүүлэхгүй болгоно.
 * (tailwind-merge анхдагчаар эдгээрийг өнгө гэж таамаглаж, өнгийг устгадаг.)
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["small", "body-sm", "caption", "reading", "lead", "title", "display", "subhead", "body"] },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
