// src/index.js
// WaitWhat.sol — Main server entry point

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { fetchTransaction } = require("./fetcher");
const { explainTransaction } = require("./explainer");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static("public")); // serve frontend

// ─── Health Check ────────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({ status: "ok", project: "WaitWhat.sol", version: "1.0.0" });
});

// ─── Main API: Explain a Transaction ─────────────────────────────────────────
app.get("/api/explain/:signature", async (req, res) => {
  const { signature } = req.params;

  // Basic validation
  if (!signature || signature.length < 80) {
    return res.status(400).json({
      error: "Invalid signature. Please provide a valid Solana transaction signature.",
    });
  }

  try {
    console.log(`📥 New request for signature: ${signature.slice(0, 20)}...`);

    // Step 1: Fetch and parse the transaction
    const parsedTx = await fetchTransaction(signature);

    // Step 2: Generate AI explanation
    const explanation = await explainTransaction(parsedTx);

    // Step 3: Return structured response
    const response = {
      signature,
      status: parsedTx.status,
      timestamp: parsedTx.timestamp,
      explanation,
      details: {
        feePayer: parsedTx.feePayer,
        fee: parsedTx.fee,
        programsUsed: parsedTx.programsUsed,
        solTransfers: parsedTx.solTransfers,
        tokenTransfers: parsedTx.tokenTransfers,
      },
      warnings: parsedTx.suspiciousFlags,
    };

    console.log(`✅ Successfully explained transaction`);
    res.json(response);
  } catch (error) {
    console.error(`❌ Error: ${error.message}`);
    res.status(500).json({
      error: error.message || "Failed to explain transaction",
    });
  }
});

// ─── POST version (for larger payloads) ──────────────────────────────────────
app.post("/api/explain", async (req, res) => {
  const { signature } = req.body;
  if (!signature) {
    return res.status(400).json({ error: "Missing signature in request body" });
  }
  req.params = { signature };
  return app._router.handle(
    { ...req, url: `/api/explain/${signature}`, path: `/api/explain/${signature}`, method: "GET" },
    res,
    () => {}
  );
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
  ██╗    ██╗ █████╗ ██╗████████╗██╗    ██╗██╗  ██╗ █████╗ ████████╗    ███████╗ ██████╗ ██╗
  ██║    ██║██╔══██╗██║╚══██╔══╝██║    ██║██║  ██║██╔══██╗╚══██╔══╝    ██╔════╝██╔═══██╗██║
  ██║ █╗ ██║███████║██║   ██║   ██║ █╗ ██║███████║███████║   ██║       ███████╗██║   ██║██║
  ██║███╗██║██╔══██║██║   ██║   ██║███╗██║██╔══██║██╔══██║   ██║       ╚════██║██║   ██║██║
  ╚███╔███╔╝██║  ██║██║   ██║   ╚███╔███╔╝██║  ██║██║  ██║   ██║       ███████║╚██████╔╝███████╗
   ╚══╝╚══╝ ╚═╝  ╚═╝╚═╝   ╚═╝    ╚══╝╚══╝ ╚═╝  ╚═╝╚═╝  ╚═╝   ╚═╝       ╚══════╝ ╚═════╝ ╚══════╝

  🚀 WaitWhat.sol is running on http://localhost:${PORT}
  📖 API: GET /api/explain/:signature
  💡 Built for Solana Frontier Hackathon 2026
  `);
});

module.exports = app;
