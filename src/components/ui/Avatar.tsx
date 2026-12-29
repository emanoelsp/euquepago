import { cn } from "@/lib/utils";

function initials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/** O nome vai sempre escrito ao lado: aqui são só as iniciais. */
export function Avatar({ name, isMe, className }: { name: string; isMe?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
        isMe ? "bg-paper text-ink" : "bg-brand-tint text-brand",
        className
      )}
    >
      {initials(name)}
    </span>
  );
}
