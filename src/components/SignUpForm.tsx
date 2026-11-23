"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderIcon, Lock, Mail, User, UserPlus } from "lucide-react";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Feedback = { type: "error" | "success"; text: string } | null;

export default function SignUpForm() {
    const router = useRouter();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [feedback, setFeedback] = useState<Feedback>(null);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setFeedback(null);

        const trimmedName = name.trim();
        const trimmedEmail = email.trim().toLowerCase();

        // front-end validation (the API checks everything again)
        if (trimmedName.length < 2) {
            setFeedback({ type: "error", text: "Please enter your full name." });
            return;
        }
        if (!EMAIL_PATTERN.test(trimmedEmail)) {
            setFeedback({ type: "error", text: "Please enter a valid email address." });
            return;
        }
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
            setFeedback({ type: "error", text: "Password needs at least 8 characters, one letter and one number." });
            return;
        }
        if (password !== confirm) {
            setFeedback({ type: "error", text: "The two passwords do not match." });
            return;
        }

        setLoading(true);
        try {
            const response = await fetch("/api/auth", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: trimmedName, email: trimmedEmail, password }),
            });
            const body = await response.json();

            if (!response.ok) {
                setFeedback({ type: "error", text: body.error ?? "Sign up failed. Please try again." });
                setLoading(false);
                return;
            }

            setFeedback({ type: "success", text: "Account created. Opening your dashboard..." });
            router.replace("/my-salary");
            router.refresh();
        } catch {
            setFeedback({ type: "error", text: "Cannot reach the server. Please check your connection." });
            setLoading(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
                <label htmlFor="name" className="mb-1 block text-sm font-medium text-slate-700">Full name</label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus-within:border-brand">
                    <User className="h-5 w-5 text-slate-400" />
                    <input
                        id="name"
                        type="text"
                        autoComplete="name"
                        placeholder="Your full name"
                        className="w-full bg-transparent text-sm outline-none"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                    />
                </div>
            </div>

            <div>
                <label htmlFor="signup-email" className="mb-1 block text-sm font-medium text-slate-700">Email address</label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus-within:border-brand">
                    <Mail className="h-5 w-5 text-slate-400" />
                    <input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@company.com"
                        className="w-full bg-transparent text-sm outline-none"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                    />
                </div>
            </div>

            <div>
                <label htmlFor="signup-password" className="mb-1 block text-sm font-medium text-slate-700">Password</label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus-within:border-brand">
                    <Lock className="h-5 w-5 text-slate-400" />
                    <input
                        id="signup-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                        className="w-full bg-transparent text-sm outline-none"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                    />
                    <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((value) => !value)}
                        className="cursor-pointer text-slate-400 hover:text-slate-600"
                    >
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                </div>
                <p className="mt-1 text-xs text-slate-400">8 or more characters, with a letter and a number.</p>
            </div>

            <div>
                <label htmlFor="signup-confirm" className="mb-1 block text-sm font-medium text-slate-700">Confirm password</label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 focus-within:border-brand">
                    <Lock className="h-5 w-5 text-slate-400" />
                    <input
                        id="signup-confirm"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Type the password again"
                        className="w-full bg-transparent text-sm outline-none"
                        value={confirm}
                        onChange={(event) => setConfirm(event.target.value)}
                    />
                </div>
            </div>

            <button
                type="submit"
                disabled={loading}
                className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-white transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
                {loading ? <><LoaderIcon className="h-5 w-5 animate-spin" /> Creating account...</> : <><UserPlus className="h-5 w-5" /> Create account</>}
            </button>

            <p
                role="status"
                className={`min-h-5 text-center text-sm font-semibold ${feedback?.type === "error" ? "text-red-600" : "text-emerald-600"}`}
            >
                {feedback?.text}
            </p>

            <p className="text-center text-sm text-slate-500">
                Already have an account?{" "}
                <Link href="/" className="font-semibold text-brand hover:underline">Sign in</Link>
            </p>
        </form>
    );
}
