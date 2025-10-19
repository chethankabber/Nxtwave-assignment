import express from "express";
const router = express.Router();

// Placeholder: list accounts; in production this would come from DB
router.get("/", async (_req, res) => {
  res.json([{ id: "acct-1", email: "you@example.com" }]);
});

export default router;
