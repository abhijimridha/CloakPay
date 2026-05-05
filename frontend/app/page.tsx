import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PayrollEventStatus } from "@/components/payroll-event-status";

const flows = [
  {
    href: "/payroll",
    title: "Payroll",
    desc: "Employer funds a vault and posts a batch of hidden salaries. (Hero)",
  },
  {
    href: "/invoice",
    title: "Invoice",
    desc: "A contractor invoice as a single hidden-amount note.",
  },
  { href: "/claim", title: "Claim", desc: "An employee proves ownership and claims USDC." },
  {
    href: "/audit",
    title: "Audit",
    desc: "Prove a total to an auditor — without revealing line items.",
  },
];

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight">
          Deel, but nobody can see what anyone earns.
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Cloakpay settles salaries and contractor invoices in USDC on Stellar with the{" "}
          <strong>amounts hidden</strong> by zero-knowledge proofs. Either side can prove totals to
          an auditor — <em>“these salaries sum to exactly $X”</em>— without exposing any individual
          line item. Proofs are generated in your browser and verified on-chain via BLS12-381.
        </p>
      </section>
      <PayrollEventStatus />
      <section className="grid gap-4 sm:grid-cols-2">
        {flows.map((f) => (
          <Link key={f.href} href={f.href}>
            <Card className="h-full transition-colors hover:border-foreground/30">
              <CardHeader>
                <CardTitle>{f.title}</CardTitle>
                <CardDescription>{f.desc}</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Open {f.title.toLowerCase()} →
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>
    </div>
  );
}
