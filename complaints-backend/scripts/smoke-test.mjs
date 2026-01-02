const API_BASE = (process.env.SMOKE_API_BASE || process.env.PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

function randomEmail(prefix = "smoke") {
  const rnd = Math.random().toString(16).slice(2, 10);
  return `${prefix}_${Date.now()}_${rnd}@example.com`;
}

function pickCookieValue(setCookie) {
  if (!setCookie) return "";
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  const part = String(first).split(";")[0] || "";
  return part.trim();
}

async function jsonRequest(path, { method = "GET", body, cookie } = {}) {
  const url = path.startsWith("http") ? path : `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
  const headers = { Accept: "application/json" };
  if (cookie) headers.Cookie = cookie;
  let payload;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const res = await fetch(url, { method, headers, body: payload });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  const setCookie =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie");

  return { ok: res.ok, status: res.status, data, setCookie };
}

async function formRequest(path, { method = "POST", form, cookie } = {}) {
  const url = path.startsWith("http") ? path : `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
  const headers = {};
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(url, { method, headers, body: form });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  return { ok: res.ok, status: res.status, data };
}

async function main() {
  const health = await jsonRequest("/api/health");
  if (!health.ok || !health.data?.ok) {
    fail(`health failed: status=${health.status} body=${JSON.stringify(health.data)}`);
    return;
  }

  const staffEmail = randomEmail("staff");
  const staffPassword = process.env.SMOKE_STAFF_PASSWORD || "Password123!";
  const staffCompany = process.env.SMOKE_STAFF_COMPANY || "Tanganyika Wilderness Camps Ltd";
  const staffLodge = process.env.SMOKE_STAFF_LODGE || `SMOKE_TEST_${Date.now()}`;

  const signup = await jsonRequest("/api/auth/signup", {
    method: "POST",
    body: {
      name: "Smoke Staff",
      email: staffEmail,
      password: staffPassword,
      role: "staff",
      company: staffCompany,
      lodge: staffLodge
    }
  });
  if (!signup.ok || !signup.data?.user?.id) {
    fail(`staff signup failed: status=${signup.status} body=${JSON.stringify(signup.data)}`);
    return;
  }

  const cookie = pickCookieValue(signup.setCookie);
  if (!cookie) {
    fail("staff signup did not set auth cookie");
    return;
  }

  const me = await jsonRequest("/api/auth/me", { cookie });
  if (!me.ok || !me.data?.user?.id) {
    fail(`me failed: status=${me.status} body=${JSON.stringify(me.data)}`);
    return;
  }

  const fd = new FormData();
  fd.append("title", "Smoke complaint with attachment");
  fd.append("description", "Smoke test complaint containing a file attachment.");
  fd.append("date", new Date().toISOString());
  fd.append("targetDepartment", "HR department");
  fd.append("files", new Blob(["hello attachment"], { type: "text/plain" }), "hello.txt");

  const createdComplaint = await formRequest("/api/complaints", { method: "POST", form: fd, cookie });
  if (!createdComplaint.ok || !Array.isArray(createdComplaint.data?.attachments) || createdComplaint.data.attachments.length < 1) {
    fail(`complaint create failed: status=${createdComplaint.status} body=${JSON.stringify(createdComplaint.data)}`);
    return;
  }

  const complaintId = createdComplaint.data?.id;
  if (!complaintId) {
    fail(`complaint create missing id: body=${JSON.stringify(createdComplaint.data)}`);
    return;
  }

  const fileUrl = createdComplaint.data.attachments[0]?.url;
  if (!fileUrl) {
    fail(`complaint attachment missing url: body=${JSON.stringify(createdComplaint.data)}`);
    return;
  }

  const fileRes = await fetch(fileUrl, { headers: { Cookie: cookie } });
  const fileText = await fileRes.text();
  if (!fileRes.ok || fileText.trim() !== "hello attachment") {
    fail(`attachment fetch failed: status=${fileRes.status} body=${fileText}`);
    return;
  }

  const taken = await jsonRequest(`/api/auth/taken-lodges?company=${encodeURIComponent(staffCompany)}`);
  if (!taken.ok || !Array.isArray(taken.data?.items)) {
    fail(`taken-lodges failed: status=${taken.status} body=${JSON.stringify(taken.data)}`);
    return;
  }

  const dup = await jsonRequest("/api/auth/signup", {
    method: "POST",
    body: {
      name: "Smoke Staff 2",
      email: randomEmail("staff2"),
      password: staffPassword,
      role: "staff",
      company: staffCompany,
      lodge: staffLodge
    }
  });
  if (dup.status !== 409) {
    fail(`duplicate lodge signup expected 409, got ${dup.status} body=${JSON.stringify(dup.data)}`);
    return;
  }

  const login = await jsonRequest("/api/auth/login", {
    method: "POST",
    body: {
      email: staffEmail,
      password: staffPassword,
      role: "staff"
    }
  });
  if (!login.ok || !login.data?.user?.id) {
    fail(`login failed: status=${login.status} body=${JSON.stringify(login.data)}`);
    return;
  }

  const hrEmail = randomEmail("hr");
  const hrPassword = process.env.SMOKE_HR_PASSWORD || "Password123!";
  const hrSignup = await jsonRequest("/api/auth/signup", {
    method: "POST",
    body: {
      name: "Smoke HR",
      email: hrEmail,
      password: hrPassword,
      role: "hr",
      department: "HR department"
    }
  });
  if (!hrSignup.ok || !hrSignup.data?.user?.id) {
    fail(`hr signup failed: status=${hrSignup.status} body=${JSON.stringify(hrSignup.data)}`);
    return;
  }

  const hrCookie = pickCookieValue(hrSignup.setCookie);
  if (!hrCookie) {
    fail("hr signup did not set auth cookie");
    return;
  }

  const respond = await jsonRequest(`/api/complaints/${encodeURIComponent(complaintId)}/responses`, {
    method: "POST",
    body: { text: "Smoke response from HR" },
    cookie: hrCookie
  });
  if (!respond.ok || !respond.data?.ok) {
    fail(`hr respond failed: status=${respond.status} body=${JSON.stringify(respond.data)}`);
    return;
  }

  const hrList = await jsonRequest(
    `/api/complaints?page=1&pageSize=20&search=${encodeURIComponent("Smoke complaint with attachment")}`,
    { cookie: hrCookie }
  );
  if (!hrList.ok || !Array.isArray(hrList.data?.items)) {
    fail(`hr list complaints failed: status=${hrList.status} body=${JSON.stringify(hrList.data)}`);
    return;
  }

  const found = hrList.data.items.find((c) => c?.id === complaintId);
  if (!found) {
    fail(`hr list did not include created complaint: id=${complaintId} body=${JSON.stringify(hrList.data)}`);
    return;
  }
  if (found.status !== "Solved") {
    fail(`complaint not solved after hr response: status=${found.status} complaint=${JSON.stringify(found)}`);
    return;
  }
  if (!found.responses?.["HR department"]?.text) {
    fail(`complaint missing HR response after respond: complaint=${JSON.stringify(found)}`);
    return;
  }

  process.stdout.write("smoke ok\n");
}

main().catch((err) => {
  fail(`smoke crashed: ${err?.stack || err}`);
});
