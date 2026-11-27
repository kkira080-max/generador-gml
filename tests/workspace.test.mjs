import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorkspace } from "../server/workspace.mjs";

test("cuentas, aislamiento, guardado, versiones, tareas, documentos y persistencia", async () => {
  const directory = mkdtempSync(join(tmpdir(), "gml-workspace-test-"));
  const filename = join(directory, "test.sqlite");
  let workspace = createWorkspace({ filename });
  let server;
  async function start() {
    server = createServer((req, res) =>
      workspace.middleware(req, res, () => {
        res.statusCode = 404;
        res.end();
      }),
    );
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return `http://127.0.0.1:${server.address().port}`;
  }
  let base = await start();
  let cookieA = "";
  let cookieB = "";
  async function call(
    path,
    method = "GET",
    body,
    cookie = cookieA,
    extraHeaders = {},
  ) {
    const r = await fetch(base + "/api" + path, {
      method,
      headers: {
        cookie,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...extraHeaders,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = r.headers.get("content-type")?.includes("application/json")
      ? await r.json()
      : await r.text();
    return {
      status: r.status,
      data,
      cookie: r.headers.get("set-cookie")?.split(";")[0],
    };
  }
  try {
    assert.equal((await call("/projects")).status, 401);
    const accountA = await call("/auth/register", "POST", {
      name: "Técnica A",
      email: "a@example.test",
      password: "test-password-A",
    });
    assert.equal(accountA.status, 201);
    cookieA = accountA.cookie;
    const guestCheck = await call('/validation/xsd','POST',{xml:'<invalid/>'},'');
    assert.equal(guestCheck.status,200);
    assert.equal(guestCheck.data.valid,false);
    assert.equal((await call('/projects','GET',undefined,'')).status,401);
    const schemaCheck = await call('/validation/xsd','POST',{xml:'<invalid/>'});
    assert.equal(schemaCheck.status,200);
    assert.equal(schemaCheck.data.valid,false);
    assert.ok(accountA.data.recoveryCode);
    assert.equal(
      (
        await call("/auth/register", "POST", {
          name: "Duplicada",
          email: "a@example.test",
          password: "test-password-A",
        })
      ).status,
      409,
    );
    const accountB = await call("/auth/register", "POST", {
      name: "Técnico B",
      email: "b@example.test",
      password: "test-password-B",
    });
    cookieB = accountB.cookie;
    const created = await call("/projects", "POST", {
      name: "Segregación",
      municipality: "Murcia",
    });
    assert.equal(created.status, 201);
    const id = created.data.id;
    const path = `/projects/${id}`;
    assert.equal(
      (
        await call(`${path}/snapshot`, "PUT", {
          revision: 0,
          snapshot: { rawParcels: [{}] },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await call(`${path}/tasks`, "POST", {
          title: "Fecha inválida",
          due: "2026-99-99",
          priority: "normal",
        })
      ).status,
      400,
    );
    assert.equal((await call(path, "GET", undefined, cookieB)).status, 404);
    assert.deepEqual(
      (await call("/projects", "GET", undefined, cookieB)).data,
      [],
    );
    assert.equal(
      (await call(path, "PATCH", { name: "Ataque", status: "listo" }, cookieB))
        .status,
      404,
    );
    assert.equal(
      (
        await call(path, "PATCH", { name: "CSRF", status: "listo" }, cookieA, {
          Origin: "https://external.example",
        })
      ).status,
      403,
    );
    const snapshot = {
      rawParcels: [],
      huso: "25830",
      areaUnit: "m2",
      visibleParcelIds: [],
    };
    const saved = await call(`${path}/snapshot`, "PUT", {
      revision: 0,
      snapshot,
      label: "Trabajo guardado",
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.revision, 1);
    assert.equal(
      (await call(`${path}/snapshot`, "PUT", { revision: 0, snapshot })).status,
      409,
    );
    const version = await call(`${path}/versions`, "POST", {
      label: "Primera versión",
    });
    assert.equal(version.data.versions.length, 1);
    const versionId = version.data.versions[0].id;
    assert.equal(
      (await call(`${path}/versions/${versionId}`, "GET", undefined, cookieB))
        .status,
      404,
    );
    assert.equal(
      (await call(`${path}/versions/${versionId}`)).data.snapshot.huso,
      "25830",
    );
    await call(`${path}/snapshot`, "PUT", {
      revision: 1,
      snapshot: { ...snapshot, huso: "25831" },
      label: "Sistema cambiado",
    });
    const restored = await call(`${path}/versions/${versionId}`, "POST", {
      revision: 2,
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.snapshot.huso, "25830");
    assert.equal(restored.data.versions.length, 2);
    assert.equal(
      (
        await call(
          `${path}/versions/${versionId}`,
          "POST",
          { revision: 3 },
          cookieB,
        )
      ).status,
      404,
    );
    const task = await call(`${path}/tasks`, "POST", {
      title: "Revisar lindero",
      due: "2026-12-01",
      priority: "alta",
    });
    assert.equal(task.status, 200);
    assert.equal(task.data.tasks[0].done, 0);
    assert.equal((await call("/projects")).data[0].pending, 1);
    await call(`${path}/tasks/${task.data.tasks[0].id}`, "PATCH", {
      done: true,
    });
    assert.equal((await call("/projects")).data[0].pending, 0);
    const doc = await call(`${path}/documents`, "POST", {
      name: "prueba.gml",
      mime: "text/xml",
      data: Buffer.from("<test/>").toString("base64"),
    });
    const docId = doc.data.documents[0].id;
    assert.equal((await call(`${path}/documents/${docId}`)).data, "<test/>");
    assert.equal(
      (await call(`${path}/documents/${docId}`, "GET", undefined, cookieB))
        .status,
      404,
    );
    await new Promise((resolve) => server.close(resolve));
    workspace.close();
    workspace = createWorkspace({ filename });
    base = await start();
    assert.equal((await call(path)).data.snapshot.huso, "25830");
    assert.equal((await call(path)).data.documents.length, 1);
    assert.equal((await call(path)).data.tasks[0].done, 1);
    const recovered = await call("/auth/recover", "POST", {
      email: "a@example.test",
      password: "new-password-A",
      recoveryCode: accountA.data.recoveryCode,
    });
    assert.equal(recovered.status, 200);
    assert.equal((await call(path)).status, 401); // Password recovery invalidates all previous sessions.
    cookieA = recovered.cookie;
    assert.equal((await call(path)).status, 200);
    await call("/auth/logout", "POST", {});
    assert.equal((await call(path)).status, 401);
    assert.equal(
      (
        await call("/auth/login", "POST", {
          email: "a@example.test",
          password: "test-password-A",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await call("/auth/login", "POST", {
          email: "a@example.test",
          password: "new-password-A",
        })
      ).status,
      200,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    workspace.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
