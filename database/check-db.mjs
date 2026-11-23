import fs from "node:fs";
import mysql from "mysql2/promise";

function loadEnvFile(file) {
    if (!fs.existsSync(file)) return {};
    const env = {};
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const index = trimmed.indexOf("=");
        if (index === -1) continue;
        env[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1).trim();
    }
    return env;
}

const fileEnv = { ...loadEnvFile(".env"), ...loadEnvFile(".env.local") };
const env = (key, fallback) => process.env[key] ?? fileEnv[key] ?? fallback;

const config = {
    host: env("DB_HOST", "127.0.0.1"),
    port: Number(env("DB_PORT", "3306")),
    user: env("DB_USER", "root"),
    password: env("DB_PASSWORD", ""),
    database: env("DB_NAME", "staff_salary_db"),
};

console.log(`Connecting to ${config.user}@${config.host}:${config.port}/${config.database} ...`);

let connection;
try {
    // 1) can we reach the server at all?
    connection = await mysql.createConnection({
        host: config.host,
        port: config.port,
        user: config.user,
        password: config.password,
        multipleStatements: true,
    });
    console.log("MySQL server reachable.");

    // 2) do we have create rights? create the database and the tables if needed
    const schema = fs.readFileSync("database/schema.sql", "utf8");
    await connection.query(schema);
    await connection.query(`USE \`${config.database}\``);
    console.log("Database and tables are ready.");

    // 3) do the demo rows exist?
    const [users] = await connection.query("SELECT COUNT(*) AS total FROM users");
    const [staff] = await connection.query("SELECT COUNT(*) AS total FROM staff");
    console.log(`Users: ${users[0].total}   Staff: ${staff[0].total}`);
    if (users[0].total === 0) {
        console.log(">> The users table is empty. Run:  npm run seed");
    } else {
        console.log("Everything is ready. Start the app with:  npm run dev");
    }
} catch (error) {
    console.error("");
    console.error("CONNECTION FAILED:", error.code || "", "-", error.message);
    console.error("");
    if (error.code === "ECONNREFUSED") {
        console.error("MySQL is not running (or the port is wrong).");
        console.error("XAMPP  -> start MySQL in the XAMPP Control Panel.");
        console.error("WAMP   -> click the tray icon -> MySQL -> Start.");
        console.error("Windows service -> services.msc -> MySQL80 -> Start.");
    } else if (error.code === "ER_ACCESS_DENIED_ERROR") {
        console.error("The username or password in .env.local is wrong.");
        console.error("XAMPP default: DB_USER=root and DB_PASSWORD= (leave it empty).");
    } else if (error.code === "ER_BAD_DB_ERROR") {
        console.error("The database name in .env.local does not exist.");
        console.error(`Create it once in phpMyAdmin, or set DB_NAME=staff_salary_db`);
    } else if (error.code === "ENOTFOUND" || error.code === "ETIMEDOUT") {
        console.error("DB_HOST cannot be reached. Locally it should be 127.0.0.1");
    }
    process.exitCode = 1;
} finally {
    if (connection) await connection.end().catch(() => {});
}
