const dotenv = require("dotenv");
dotenv.config();

const mysql = require("mysql2/promise");

function getDbNameFromUrl(databaseUrl) {
  const u = new URL(databaseUrl);
  const p = (u.pathname || "/").replace(/^\//, "");
  return p ? decodeURIComponent(p) : "";
}

async function createDatabase({ host, port, user, password, databaseName }) {
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true
  });

  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
  );

  const [rows] = await conn.query("SHOW DATABASES LIKE ?", [databaseName]);
  await conn.end();

  return Array.isArray(rows) && rows.length > 0;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL || "";
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing. Create a .env file and set DATABASE_URL.");
  }

  const url = new URL(databaseUrl);
  const databaseName = process.env.DB_NAME || getDbNameFromUrl(databaseUrl) || "complaints-DB";

  const host = url.hostname || "127.0.0.1";
  const port = url.port ? Number(url.port) : 3306;
  const user = decodeURIComponent(url.username || "root");
  const password = decodeURIComponent(url.password || "");

  const okPrimary = await createDatabase({ host, port, user, password, databaseName }).catch(() => false);
  if (okPrimary) {
    process.stdout.write(`created_or_exists:${databaseName}\n`);
    return;
  }

  const okFallback = password
    ? await createDatabase({ host, port, user, password: "", databaseName }).catch(() => false)
    : false;

  if (okFallback) {
    process.stdout.write(`created_or_exists:${databaseName}\n`);
    process.stdout.write("note: empty_password_worked_update_DATABASE_URL_if_needed\n");
    return;
  }

  throw new Error(
    "Could not connect to MySQL to create the database. Check host/port/user/password in DATABASE_URL."
  );
}

main().catch((err) => {
  process.stderr.write(String(err?.message || err) + "\n");
  process.exit(1);
});

