import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { saveApprovalRuleAction } from "@/lib/settings/approval-actions";
import type { ApprovalRule, ApproverChoice } from "@/lib/settings/approvals";

const KIND_LABEL = { leave: "Leave", regularisation: "Regularisation" } as const;

/** Per-branch approvers for leave and regularisation, one or two people. */
export function ApprovalRules({ rules, choices }: { rules: ApprovalRule[]; choices: ApproverChoice[] }) {
  const branches = [...new Map(rules.map((r) => [r.branchId, r.branchName])).entries()];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Choose who approves at each branch. With one approver, their decision is final. With two, the first approves and
        then the second; nothing is applied until the second approves. Either can reject. Leave goes to the doctor&rsquo;s
        Home Branch; a regularisation goes to the branch of the shift. Left on default, anyone marked Approver, or with
        leave or timesheet approval rights at the branch, decides. Entity admins can always decide. Only people marked
        Approver (under Users) or entity admins can be chosen.
      </p>
      {branches.map(([branchId, branchName]) => (
        <Card key={branchId}>
          <CardHeader>
            <CardTitle as="h2">{branchName}</CardTitle>
            <CardDescription>Approvers at this branch</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {rules
              .filter((r) => r.branchId === branchId)
              .map((r) => (
                <form
                  key={`${r.kind}:${r.firstId}:${r.secondId}`}
                  action={saveApprovalRuleAction.bind(null, r.branchId, r.kind)}
                  className="grid items-end gap-3 sm:grid-cols-[8rem_1fr_1fr_auto]"
                >
                  <div className="text-sm font-medium sm:pb-2">{KIND_LABEL[r.kind]}</div>
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="text-muted-foreground">First approver</span>
                    <Select name="first" defaultValue={r.firstId ?? ""} aria-label={`${KIND_LABEL[r.kind]} first approver`}>
                      <option value="">Default approvers</option>
                      {choices.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="text-muted-foreground">Second approver</span>
                    <Select name="second" defaultValue={r.secondId ?? ""} aria-label={`${KIND_LABEL[r.kind]} second approver`}>
                      <option value="">None (one-person)</option>
                      {choices.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <Button type="submit" variant="outline">
                    Save
                  </Button>
                </form>
              ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
