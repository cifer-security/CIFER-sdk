import Link from "next/link"
import { Container, Section } from "@/components/ui/container"
import { UserPlus, KeyRound, ShieldCheck, Trash2, ArrowLeft } from "lucide-react"

const pages = [
  {
    name: "Register",
    description:
      "Create a new account with email and password. Verify via OTP and register an Ed25519 key for session signing.",
    href: "/v1/register",
    icon: UserPlus,
    tag: "web2.auth",
    functions: ["register", "verifyEmail", "registerKey", "resendOtp"],
  },
  {
    name: "Reset Password",
    description:
      "Forgot your password? Request a password-reset OTP via email, then verify the OTP and set a new password.",
    href: "/v1/reset-password",
    icon: KeyRound,
    tag: "web2.auth",
    functions: ["forgotPassword", "resetPassword"],
  },
  {
    name: "Delete Account",
    description:
      "Delete your account (soft-delete / dormant). Confirm via emailed OTP. Re-register with the same email to reactivate and restore your secrets.",
    href: "/v1/delete-account",
    icon: Trash2,
    tag: "web2.auth",
    functions: ["requestAccountDeletion", "confirmAccountDeletion"],
  },
  {
    name: "Verify Credentials",
    description:
      "Web2 only: confirm email + password against the Blackbox principal store. Does not create a session.",
    href: "/v1/verify-credentials",
    icon: ShieldCheck,
    tag: "web2.auth",
    functions: ["verifyCredentials"],
  },
]

export default function V1AuthPage() {
  return (
    <div className="page-bg min-h-screen">
      <Section>
        <Container>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#00ff9d] transition-colors mb-8"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="text-center max-w-3xl mx-auto mb-16">
            <p className="text-sm font-mono text-zinc-500 mb-4 tracking-wider uppercase">
              web2.auth
            </p>
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-6">
              V1 <span className="text-accent">Auth</span>
            </h1>
            <p className="text-lg text-zinc-400 leading-relaxed">
              The original email flows. Register still generates a device key and calls registerKey.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {pages.map((page) => (
              <Link key={page.name} href={page.href} className="group">
                <div className="glow-card p-6 h-full flex flex-col">
                  <div className="h-12 w-12 rounded-lg bg-zinc-800 flex items-center justify-center mb-4 group-hover:bg-[rgba(0,255,157,0.1)] transition-colors">
                    <page.icon className="h-6 w-6 text-zinc-400 group-hover:text-[#00ff9d] transition-colors" />
                  </div>
                  <span className="text-xs font-mono text-zinc-500 mb-2">{page.tag}</span>
                  <h2 className="text-xl font-semibold text-white mb-3">{page.name}</h2>
                  <p className="text-sm text-zinc-400 leading-relaxed flex-1">{page.description}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {page.functions.map((fn) => (
                      <span
                        key={fn}
                        className="text-[10px] font-mono text-zinc-500 bg-zinc-800/50 px-1.5 py-0.5 rounded"
                      >
                        {fn}()
                      </span>
                    ))}
                  </div>
                  <div className="mt-4 text-sm font-medium text-[#00ff9d] group-hover:text-white transition-colors">
                    View Example &rarr;
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </Section>
    </div>
  )
}
