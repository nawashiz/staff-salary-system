import { getDb } from "@/lib/mysql";
import { createSession, clearSessionCookie, sessionCookie, hashPassword, verifyPassword, getSession } from "@/lib/user-auth";
import { getCurrentUser, logActivity } from "@/lib/auth";
import { intField, isEmail, isStrongPassword, textField } from "@/lib/validate";
import { ResultSetHeader, RowDataPacket } from "mysql2";

export const runtime = "nodejs";

type UserRow = RowDataPacket & {
    id: number;
    name: string;
    email: string;
    password_hash: string;
    role: "admin" | "staff";
    staff_id: number | null;
    staff_status: "active" | "inactive" | null;
};

// GET /api/auth  ->  who am I?
export async function GET() {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: "Not logged in." }, { status: 401 });
    return Response.json({ data: user });
}

// POST /api/auth  ->  sign in
export async function POST(request: Request) {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const value = body as Record<string, unknown> | null;
    const email = typeof value?.email === "string" ? value.email.trim().toLowerCase() : "";
    const password = typeof value?.password === "string" ? value.password : "";

    if (!isEmail(email)) return Response.json({ error: "Provide a valid email address." }, { status: 400 });
    if (password === "") return Response.json({ error: "Password is required." }, { status: 400 });

    try {
        const [rows] = await getDb().execute<UserRow[]>(
            `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.staff_id, s.status AS staff_status
             FROM users u
             LEFT JOIN staff s ON s.id = u.staff_id
             WHERE u.email = ? LIMIT 1`,
            [email]
        );
        const user = rows[0];

        // the same message for "no user" and "wrong password"
        if (!user || !verifyPassword(password, user.password_hash)) {
            return Response.json({ error: "Invalid email or password." }, { status: 401 });
        }
        if (user.staff_status === "inactive") {
            return Response.json({ error: "This staff account is inactive. Please contact the administrator." }, { status: 403 });
        }

        const response = Response.json({
            user: { id: user.id, name: user.name, email: user.email, role: user.role, staffId: user.staff_id },
        });
        response.headers.append("Set-Cookie", sessionCookie(createSession({ id: user.id, role: user.role })));
        await logActivity(user.id, "login", `${user.name} signed in to the system`);
        return response;
    } catch (error) {
        console.error("Login failed:", (error as { code?: string }).code ?? "", error);
        return Response.json({ error: "Unable to sign in. Check the MySQL connection and schema." }, { status: 503 });
    }
}

// PUT /api/auth  ->  sign up
//   a visitor creates an account (a staff record is created at the same time)
//   an admin creates a login for an existing staff member (sends staffId)
export async function PUT(request: Request) {
    const currentUser = await getCurrentUser();

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const value = body as Record<string, unknown> | null;
    const name = textField(value?.name, 120);
    const email = textField(value?.email, 254).toLowerCase();
    const password = typeof value?.password === "string" ? value.password : "";
    const givenStaffId = value?.staffId === null || value?.staffId === undefined ? null : intField(value?.staffId);

    if (name.length < 2) return Response.json({ error: "Name must be at least 2 characters." }, { status: 400 });
    if (!isEmail(email)) return Response.json({ error: "Provide a valid email address." }, { status: 400 });
    if (!isStrongPassword(password)) {
        return Response.json({ error: "Password must be 8-72 characters and include a letter and a number." }, { status: 400 });
    }

    // only an admin may attach an account to an existing staff member
    if (givenStaffId !== null && currentUser?.role !== "admin") {
        return Response.json({ error: "Only an admin can link an account to an existing staff member." }, { status: 403 });
    }

    const connection = await getDb().getConnection();
    try {
        await connection.beginTransaction();

        let staffId = givenStaffId;

        if (staffId === null) {
            // self sign-up: the person is not on the payroll yet, so create a staff record
            const departmentId = await firstDepartmentId(connection);
            if (departmentId === null) throw new Error("NO_DEPARTMENT");

            const staffCode = await nextStaffCode(connection);
            const [staffResult] = await connection.execute<ResultSetHeader>(
                `INSERT INTO staff (staff_code, full_name, email, phone, address, designation,
                    department_id, employment_type, join_date, basic_salary, status)
                 VALUES (?, ?, ?, ?, NULL, ?, ?, 'permanent', ?, 0, 'active')`,
                [staffCode, name, email, "-", "New employee", departmentId, new Date().toISOString().slice(0, 10)]
            );
            staffId = staffResult.insertId;
        } else {
            const [staffRows] = await connection.execute<(RowDataPacket & { id: number; email: string })[]>(
                "SELECT id, email FROM staff WHERE id = ? LIMIT 1",
                [staffId]
            );
            if (!staffRows[0]) {
                await connection.rollback();
                return Response.json({ error: "Staff member not found." }, { status: 404 });
            }
        }

        const [result] = await connection.execute<ResultSetHeader>(
            "INSERT INTO users (name, email, password_hash, role, staff_id) VALUES (?, ?, ?, 'staff', ?)",
            [name, email, hashPassword(password), staffId]
        );

        await connection.commit();

        const response = Response.json(
            { data: { id: result.insertId, name, email, staffId } },
            { status: 201 }
        );
        // sign the new user in straight away
        response.headers.append("Set-Cookie", sessionCookie(createSession({ id: result.insertId, role: "staff" })));
        await logActivity(result.insertId, "signup", `${name} created an account (${email})`);
        return response;
    } catch (error) {
        await connection.rollback();

        if (typeof error === "object" && error && "code" in error && error.code === "ER_DUP_ENTRY") {
            const message = String((error as { message?: string }).message ?? "");
            if (message.includes("uq_staff_email")) {
                return Response.json({ error: "A staff record with that email already exists." }, { status: 409 });
            }
            return Response.json({ error: "An account with that email already exists. Please sign in instead." }, { status: 409 });
        }
        if (error instanceof Error && error.message === "NO_DEPARTMENT") {
            return Response.json({ error: "No department exists yet. Run: npm run seed" }, { status: 409 });
        }
        console.error("Signup failed:", (error as { code?: string }).code ?? "", error);
        return Response.json({ error: "Unable to create the account." }, { status: 503 });
    } finally {
        connection.release();
    }
}

// ---- helpers used by the sign-up ----

type DbConnection = Awaited<ReturnType<ReturnType<typeof getDb>["getConnection"]>>;

async function firstDepartmentId(connection: DbConnection): Promise<number | null> {
    const [rows] = await connection.execute<(RowDataPacket & { id: number })[]>(
        "SELECT id FROM departments ORDER BY id LIMIT 1"
    );
    return rows[0]?.id ?? null;
}

// EMP001, EMP002, ... based on the highest code already stored
async function nextStaffCode(connection: DbConnection): Promise<string> {
    const [rows] = await connection.execute<(RowDataPacket & { staff_code: string })[]>(
        "SELECT staff_code FROM staff ORDER BY id DESC LIMIT 1"
    );
    const last = rows[0]?.staff_code ?? "";
    const number = Number(last.replace(/\D/g, "")) || 0;
    return `EMP${String(number + 1).padStart(3, "0")}`;
}

// DELETE /api/auth  ->  sign out
export async function DELETE() {
    const session = await getSession();
    if (session) {
        try {
            const [rows] = await getDb().execute<(RowDataPacket & { name: string })[]>(
                "SELECT name FROM users WHERE id = ? LIMIT 1",
                [session.id]
            );
            if (rows[0]) await logActivity(session.id, "logout", `${rows[0].name} signed out`);
        } catch (error) {
            console.error("Logout log failed", error);
        }
    }

    const response = Response.json({ message: "Logged out successfully." });
    response.headers.append("Set-Cookie", clearSessionCookie());
    return response;
}
