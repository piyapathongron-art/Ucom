import { InlineAlert } from "./ui/InlineAlert";

// rose = system failure, yellow (tone="rule") = business rule. Message must already be Thai (see lib/errors.ts).
export function ErrorPanel({
  message,
  tone = "system",
  onRetry,
}: {
  message: string;
  tone?: "system" | "rule";
  onRetry?: () => void;
}) {
  return (
    <InlineAlert tone={tone === "system" ? "danger" : "warning"} onRetry={onRetry}>
      <span>{message}</span>
    </InlineAlert>
  );
}
