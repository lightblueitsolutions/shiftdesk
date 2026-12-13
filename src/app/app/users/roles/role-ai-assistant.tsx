import Link from "next/link";

import { AiSwitch } from "@/components/ai/ai-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * A role's AI assistant card (LBIT v6.1 §22.5), beside its Two-factor card. Saved on its own;
 * switching Off ends the connections of everyone on the role at once. When the organisation
 * switch is Off the card says so and links to it, and the role switch is locked. A new role
 * starts at No and is saved first; a built-in template role is copied first.
 */
export function RoleAiAssistant({
  roleId,
  on,
  canEdit,
  tenantOn,
  isSystem,
  canOpenSettings,
}: {
  roleId: string | null;
  on: boolean;
  canEdit: boolean;
  tenantOn: boolean;
  isSystem: boolean;
  canOpenSettings: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">AI assistant</CardTitle>
        <CardDescription>
          Whether users on this role may connect an AI app they use. The AI only ever gets what this role allows.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {roleId ? (
          <AiSwitch
            key={String(on)}
            kind="role"
            roleId={roleId}
            checked={on}
            disabled={!canEdit || !tenantOn || isSystem}
            label="Allow AI assistant"
            help="Switching Off disconnects everyone on this role at once."
          />
        ) : (
          <p className="text-sm text-muted-foreground">New roles start with AI assistant off. Create the role first, then allow it here.</p>
        )}
        {isSystem ? (
          <p className="text-xs text-muted-foreground">Built-in template roles cannot be changed. Copy it to make your own version.</p>
        ) : !tenantOn ? (
          <p className="text-xs text-muted-foreground">
            AI assistant access is switched off for your organisation.{" "}
            {canOpenSettings ? (
              <Link href="/app/settings/ai-assistant" className="font-medium text-primary underline-offset-4 hover:underline">
                AI Assistant settings
              </Link>
            ) : (
              "Ask your administrator."
            )}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
