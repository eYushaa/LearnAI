import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Custom LinguaPath geometric mascot (friendly green-and-gold owl-compass).
 * Used in headers, hero section, dashboard continue card, and lesson celebrations.
 */
export function Mascot({
  size = 40,
  mood = "happy",
  className,
}: {
  size?: number;
  mood?: "happy" | "celebrate" | "thinking";
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className={cn("shrink-0 select-none", className)}
    >
      {/* Ear tufts */}
      <path d="M22 28L16 14L34 22Z" fill="#46A302" />
      <path d="M74 28L80 14L62 22Z" fill="#46A302" />

      {/* Main body */}
      <rect x="16" y="18" width="64" height="64" rx="28" fill="#58CC02" />
      {/* Bottom shadow depth */}
      <path d="M22 66C28 76 68 76 74 66C70 76 60 82 48 82C36 82 26 76 22 66Z" fill="#46A302" />

      {/* Belly */}
      <ellipse cx="48" cy="65" rx="20" ry="13" fill="#89E219" />

      {/* Wings */}
      {mood === "celebrate" ? (
        <>
          <ellipse cx="14" cy="40" rx="8" ry="14" transform="rotate(-35 14 40)" fill="#46A302" />
          <ellipse cx="82" cy="40" rx="8" ry="14" transform="rotate(35 82 40)" fill="#46A302" />
        </>
      ) : (
        <>
          <ellipse cx="15" cy="54" rx="7" ry="14" transform="rotate(10 15 54)" fill="#46A302" />
          <ellipse cx="81" cy="54" rx="7" ry="14" transform="rotate(-10 81 54)" fill="#46A302" />
        </>
      )}

      {/* Eye patches */}
      <circle cx="35" cy="41" r="13" fill="#FFFFFF" />
      <circle cx="61" cy="41" r="13" fill="#FFFFFF" />

      {/* Pupils */}
      <circle cx={mood === "thinking" ? 37 : 36} cy={mood === "thinking" ? 39 : 41} r="6.5" fill="#2B2B2B" />
      <circle cx={mood === "thinking" ? 63 : 60} cy={mood === "thinking" ? 39 : 41} r="6.5" fill="#2B2B2B" />

      {/* Eye sparkles */}
      <circle cx="34" cy="38.5" r="2.2" fill="#FFFFFF" />
      <circle cx="58" cy="38.5" r="2.2" fill="#FFFFFF" />

      {/* Cheeks */}
      <ellipse cx="23" cy="51" rx="4.5" ry="2.6" fill="#FF9600" fillOpacity="0.45" />
      <ellipse cx="73" cy="51" rx="4.5" ry="2.6" fill="#FF9600" fillOpacity="0.45" />

      {/* Beak */}
      <path d="M43 47H53L48 55Z" fill="#FFC800" />
      <path d="M44.5 47H51.5L48 51Z" fill="#FF9600" />

      {/* Feet */}
      <ellipse cx="37" cy="84" rx="6" ry="3.5" fill="#FF9600" />
      <ellipse cx="59" cy="84" rx="6" ry="3.5" fill="#FF9600" />
    </svg>
  );
}
