import { Router, type Request, type Response } from "express";
import { and, db, desc, designsTable, eq, sql } from "@workspace/db";
import { requireAdmin } from "../middleware/requireAuth.js";
import { getParam } from "../lib/params.js";

const router = Router();

router.get("/designs/categories", async (_req: Request, res: Response) => {
  try {
    const results = await db.selectDistinct({ category: designsTable.category }).from(designsTable);
    res.json(results.map(r => r.category));
  } catch {
    res.status(200).json([]);
  }
});

router.get("/designs/stats", async (_req: Request, res: Response) => {
  try {
    const [totals] = await db.select({
      total: sql<number>`count(*)`,
      featured: sql<number>`sum(case when featured then 1 else 0 end)`,
    }).from(designsTable);
    const categories = await db.select({ category: designsTable.category, count: sql<number>`count(*)` }).from(designsTable).groupBy(designsTable.category);
    const byCategory: Record<string, number> = {};
    categories.forEach(c => { byCategory[c.category] = Number(c.count); });
    res.json({ total: Number(totals?.total || 0), featured: Number(totals?.featured || 0), byCategory });
  } catch {
    res.status(200).json({ total: 0, featured: 0, byCategory: {} });
  }
});

router.get("/designs", async (req: Request, res: Response) => {
  try {
    const { category, featured, limit = "50", offset = "0" } = req.query as Record<string, string>;
    const conditions = [];
    if (category && category !== "All") conditions.push(eq(designsTable.category, category));
    if (featured === "true") conditions.push(eq(designsTable.featured, true));

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(designsTable).where(where);
    const designs = await db.select().from(designsTable)
      .where(where)
      .orderBy(desc(designsTable.created_at))
      .limit(Number(limit))
      .offset(Number(offset));
    res.json({ designs, total: Number(count) });
  } catch {
    res.status(200).json({ designs: [], total: 0 });
  }
});

router.get("/designs/:id", async (req: Request, res: Response) => {
  const id = getParam(req, "id");
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

  if (!isUuid) {
    res.status(400).json({ error: "Invalid design ID" });
    return;
  }

  try {
    const [design] = await db.select().from(designsTable).where(eq(designsTable.id, id));
    if (!design) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(design);
  } catch {
    // A database outage is not proof that the design does not exist.
    // Keep this distinct from a genuine 404 so clients can retain prerendered data.
    res.status(503).json({ error: "Design service temporarily unavailable" });
  }
});

router.post("/designs", requireAdmin, async (req: Request, res: Response) => {
  const [design] = await db.insert(designsTable).values(req.body).returning();
  res.status(201).json(design);
});

router.patch("/designs/:id", requireAdmin, async (req: Request, res: Response) => {
  const id = getParam(req, "id");
  const [design] = await db.update(designsTable).set({ ...req.body, updated_at: new Date() }).where(eq(designsTable.id, id)).returning();
  if (!design) { res.status(404).json({ error: "Not found" }); return; }
  res.json(design);
});

router.delete("/designs/:id", requireAdmin, async (req: Request, res: Response) => {
  const id = getParam(req, "id");
  await db.delete(designsTable).where(eq(designsTable.id, id));
  res.status(204).end();
});

export default router;
