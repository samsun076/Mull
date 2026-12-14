import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Tell tailwind-merge about every font size in theme.css (utils.test.ts checks none is missing), so `text-button` is a size, not a colour.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["ui", "read", "hero", "paste", "button", "hint", "meta", "note", "card-title", "hub-title", "error-title", "details", "crumb", "ehead", "ehead-meta", "tab", "section", "label", "who", "time-chip", "chapter", "lock", "ask", "bubble", "chat-empty", "chat-status", "chat-foot", "avatar", "tab-count", "keep", "moment", "moment-head", "tip", "kept-q", "kept", "stopped", "theme", "kind", "mention", "starter", "verdict", "stamp", "stamp-sm", "stamp-loud", "stamp-quiet", "logo", "shelf", "label-big", "row-title", "show-chip", "how", "tip-title", "badge", "search-input", "kbd", "hit-title", "hit", "settings-title", "settings-group", "settings-small", "prompt", "setup-title", "setup-lead", "cmd"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
