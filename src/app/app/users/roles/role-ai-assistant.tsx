import { Lock } from "lucide-react";

import { AiSwitch } from "@/components/ai/ai-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * A role's one AI item, "AI assistant (MCP)" (LBIT v6.1 §22.5), beside its Two-factor card.
 * There is no organisation-wide switch: this tick decides who sees AI Assistant in their own
 * profile, where each user then switches it on for themselves. Saved on its own; switching Off
 * ends the connections of everyone on the role at once. Off for every role, new and copied
 * included. When the plan does not include AI the tick is locked (§22.4 add-on lock) and the
 * database refuses it too. A new role is saved first; a built-in template role is copied first.
 */
export function RoleAiAssistant({
  roleId,
  on,
  canEdit,
  planOk,
  isSystem,
}: {
  roleId: string | null;
  on: boolean;
  canEdit: boolean;
  planOk: boolean;
  isSystem: boolean;
}) {
  // A tick already on can still be turned off when the plan no longer includes AI.
  const locked = !planOk && !on;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">AI assistant (MCP)</CardTitle>
        <CardDescription>
          Lets users on this role connect an AI app they use, such as Claude or ChatGPT. Each user still switches it on for
          themselves. The AI only ever gets what this role allows.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {roleId ? (
          <AiSwitch
            key={String(on)}
            kind="role"
            roleId={roleId}
            checked={on}
            disabled={!canEdit || isSystem || locked}
            label="AI assistant (MCP)"
            help="Off by default. Switching Off disconnects everyone on this role at once."
          />
        ) : (
          <p className="text-sm text-muted-foreground">New roles start with AI assistant (MCP) off. Create the role first, then turn it on here.</p>
        )}
        {isSystem ? (
          <p className="text-xs text-muted-foreground">Built-in template roles cannot be changed. Copy it to make your own version.</p>
        ) : !planOk ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Lock aria-hidden className="size-3.5 shrink-0" />
            Your plan does not include AI assistant (MCP). To add it, ask about an upgrade from Settings, Subscription.
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">The Super Admin always has it.</p>
      </CardContent>
    </Card>
  );
}
