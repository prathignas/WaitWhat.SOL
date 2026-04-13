// src/test.js
// Quick test to verify the fetcher works

require("dotenv").config();
const { fetchTransaction } = require("./fetcher");
const { explainTransaction } = require("./explainer");

// A known public Solana transaction for testing
const TEST_SIGNATURE =
  "2nBhEBYYvfaAe16UMNqRHre4YNSskvuYgx3M6E4JP1oDYvZEJHvoPzyUidNgNX5r9H9MBGWgs2x3gkHLTiMcraP";

async function runTest() {
  console.log("🧪 WaitWhat.sol — Test Runner\n");
  console.log("Testing with signature:", TEST_SIGNATURE.slice(0, 30) + "...\n");

  try {
    console.log("Step 1: Fetching transaction...");
    const parsed = await fetchTransaction(TEST_SIGNATURE);

    console.log("✅ Transaction fetched successfully!");
    console.log("   Status:", parsed.status);
    console.log("   Fee:", parsed.fee);
    console.log("   Programs:", parsed.programsUsed.join(", "));
    console.log("   Warnings:", parsed.suspiciousFlags.length || "None");

    console.log("\nStep 2: Generating explanation...");
    const explanation = await explainTransaction(parsed);

    console.log("✅ Explanation generated!\n");
    console.log("─".repeat(60));
    console.log("EXPLANATION:");
    console.log(explanation);
    console.log("─".repeat(60));

    if (parsed.suspiciousFlags.length > 0) {
      console.log("\n⚠️  WARNINGS:");
      parsed.suspiciousFlags.forEach((f) => console.log(" ", f));
    }
  } catch (err) {
    console.error("❌ Test failed:", err.message);
  }
}

runTest();
