import express from "express";
import { indexEmail } from "../../elastic/indexer";
import { searchEmails } from "../../elastic/indexer";

const router = express.Router();

/**
 * Accepts a POSTed email payload and indexes it.
 * Body shape:
 * { id, accountId, folder, subject, body, date }
 */
router.post("/", async (req, res) => {
  try {
    const email = req.body;
    await indexEmail(email);
    return res.status(201).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "failed to index" });
  }
});

/**
 * Search endpoint:
 * /api/emails/search?q=hello&accountId=...&folder=...&page=1&size=20
 */
router.get("/search", async (req, res) => {
  try {
    const q = String(req.query.q || "");
    const accountId = req.query.accountId as string | undefined;
    const folder = req.query.folder as string | undefined;
    const page = Math.max(1, Number(req.query.page || 1));
    const size = Math.min(100, Number(req.query.size || 20));
    const results = await searchEmails({ q, accountId, folder, page, size });
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "search failed" });
  }
});

export default router;
