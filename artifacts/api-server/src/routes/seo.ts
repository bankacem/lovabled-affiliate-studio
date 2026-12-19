import { Router, type Request, type Response } from "express";
import { and, articleTemplatesTable, autoLinkKeywordsTable, db, desc, eq, generationBatchesTable } from "@workspace/db";
import { requireAdmin } from "../middleware/requireAuth.js";
import { getParam } from "../lib/params.js";

export function createSeoRouter(dbClient: typeof db = db) {
  const router = Router();

  router.get("/seo/auto-link-keywords", async (_req: Request, res: Response) => {
    try {
      const kw = await dbClient.select().from(autoLinkKeywordsTable).where(eq(autoLinkKeywordsTable.is_active, true)).orderBy(desc(autoLinkKeywordsTable.priority));
      res.json(kw);
    } catch {
      res.status(200).json([]);
    }
  });

  router.post("/seo/auto-link-keywords", requireAdmin, async (req: Request, res: Response) => {
    const data = { ...req.body };
    if (data.target_post_id === "") delete data.target_post_id;
    const [kw] = await dbClient.insert(autoLinkKeywordsTable).values(data)
      .onConflictDoUpdate({ target: [autoLinkKeywordsTable.keyword, autoLinkKeywordsTable.target_post_id], set: { priority: data.priority, is_active: data.is_active ?? true } })
      .returning();
    res.status(201).json(kw);
  });

  router.delete("/seo/auto-link-keywords/:id", requireAdmin, async (req: Request, res: Response) => {
    const id = getParam(req, "id");
    await dbClient.delete(autoLinkKeywordsTable).where(eq(autoLinkKeywordsTable.id, id));
    res.status(204).end();
  });

  router.get("/seo/article-templates", async (_req: Request, res: Response) => {
    try {
      const templates = await dbClient.select().from(articleTemplatesTable).orderBy(desc(articleTemplatesTable.created_at));
      res.json(templates);
    } catch (err) {
      console.error("[seo] failed to load article templates:", err instanceof Error ? err.message : err);
      res.status(503).json({ error: "Database temporarily unavailable" });
    }
  });

  router.post("/seo/article-templates", requireAdmin, async (req: Request, res: Response) => {
    const [t] = await dbClient.insert(articleTemplatesTable).values(req.body).returning();
    res.status(201).json(t);
  });

  router.get("/seo/generation-batches", async (_req: Request, res: Response) => {
    try {
      const batches = await dbClient.select().from(generationBatchesTable).orderBy(desc(generationBatchesTable.created_at));
      res.json(batches);
    } catch (err) {
      console.error("[seo] failed to load generation batches:", err instanceof Error ? err.message : err);
      res.status(503).json({ error: "Database temporarily unavailable" });
    }
  });

  router.post("/seo/generation-batches", requireAdmin, async (req: Request, res: Response) => {
    const [batch] = await dbClient.insert(generationBatchesTable).values(req.body).returning();
    res.status(201).json(batch);
  });

  return router;
}

export default createSeoRouter();
