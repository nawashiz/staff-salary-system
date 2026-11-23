import { redirect } from "next/navigation";
import { Wallet, ShieldCheck, Users, CalendarCheck } from "lucide-react";
import SignUpForm from "@/components/SignUpForm";
import { getCurrentUser } from "@/lib/auth";

export default async function SignUpPage() {
    const user = await getCurrentUser();
    if (user) redirect(user.role === "admin" ? "/dashboard" : "/my-salary");

    return (
        <main className="flex min-h-screen flex-col lg:flex-row">
            {/* left side - branding */}
            <section className="flex flex-1 flex-col justify-between bg-sidebar px-8 py-10 text-white lg:px-14 lg:py-14">
                <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand">
                        <Wallet className="h-6 w-6" />
                    </span>
                    <div>
                        <p className="text-lg font-bold leading-tight">Upbright Payroll</p>
                        <p className="text-xs text-emerald-200">Staff Salary Management</p>
                    </div>
                </div>

                <div className="my-10 max-w-lg">
                    <h1 className="text-3xl font-bold leading-snug lg:text-4xl">
                        Create your account in a minute.
                    </h1>
                    <p className="mt-4 text-sm leading-6 text-emerald-100">
                        Sign up once and your payslips are always in the same place: every month,
                        with the allowances, EPF and ETF already calculated.
                    </p>

                    <ul className="mt-8 space-y-3 text-sm text-emerald-50">
                        <li className="flex items-center gap-3"><Users className="h-5 w-5 text-emerald-300" /> Your own staff record</li>
                        <li className="flex items-center gap-3"><CalendarCheck className="h-5 w-5 text-emerald-300" /> Monthly payslips in one click</li>
                        <li className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-emerald-300" /> Secure, private login</li>
                    </ul>
                </div>

                <p className="text-xs text-emerald-300">© 2026 Upbright Technologies (Pvt) Ltd</p>
            </section>

            {/* right side - sign up form */}
            <section className="flex flex-1 items-center justify-center px-6 py-12">
                <div className="w-full max-w-md rounded-card bg-white p-8 shadow-card">
                    <h2 className="text-2xl font-bold text-ink">Create an account</h2>
                    <p className="mt-1 text-sm text-slate-500">Sign up to see your salary details.</p>

                    <div className="mt-6">
                        <SignUpForm />
                    </div>

                    <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
                        <p className="font-semibold text-slate-700">How it works</p>
                        <p className="mt-1">
                            A new account is created with the <span className="font-semibold">staff</span> role and
                            an empty staff record, so you can sign in and see your own payslips immediately.
                            Your basic salary and allowances are added by an administrator.
                        </p>
                    </div>
                </div>
            </section>
        </main>
    );
}
