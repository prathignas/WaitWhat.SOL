// src/fetcher.js
// Fetches and parses raw Solana transaction data using @solana/web3.js

const { Connection, PublicKey, clusterApiUrl } = require("@solana/web3.js");
require("dotenv").config();

const RPC_URL = process.env.SOLANA_RPC_URL || clusterApiUrl("mainnet-beta");
const connection = new Connection(RPC_URL, "confirmed");

// Known program IDs mapped to human-readable names
const KNOWN_PROGRAMS = {
  "11111111111111111111111111111111": "System Program (SOL Transfer)",
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: "Token Program (SPL Token)",
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJe1bSX: "Associated Token Account",
  "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin": "Serum DEX v3",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM",
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: "Jupiter Aggregator",
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca Whirlpools",
  MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD: "Marinade Finance",
  MagicEden: "Magic Eden NFT Marketplace",
  metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s: "Metaplex Token Metadata",
};

/**
 * Fetches a Solana transaction by signature
 * @param {string} signature - The transaction signature
 * @returns {object} Parsed transaction data
 */
async function fetchTransaction(signature) {
  try {
    console.log(`\n🔍 Fetching transaction: ${signature}\n`);

    const tx = await connection.getTransaction(signature, {
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    });

    if (!tx) {
      throw new Error("Transaction not found. It may be too old or invalid.");
    }

    return parseTransaction(tx, signature);
  } catch (error) {
    throw new Error(`Failed to fetch transaction: ${error.message}`);
  }
}

/**
 * Parses raw transaction into structured readable data
 */
function parseTransaction(tx, signature) {
  const { meta, transaction, blockTime } = tx;
  const { message } = transaction;

  // Get accounts involved
  const accounts = message.staticAccountKeys || message.accountKeys || [];
  const accountAddresses = accounts.map((key) => key.toString());

  // Get fee payer (first account)
  const feePayer = accountAddresses[0];

  // Calculate SOL transfers from balance changes
  const preBalances = meta?.preBalances || [];
  const postBalances = meta?.postBalances || [];
  const solTransfers = [];

  for (let i = 0; i < accountAddresses.length; i++) {
    const diff = (postBalances[i] - preBalances[i]) / 1e9; // lamports to SOL
    if (Math.abs(diff) > 0.000001 && i !== 0) {
      // skip fee payer for transfers
      solTransfers.push({
        account: accountAddresses[i],
        change: diff,
        direction: diff > 0 ? "received" : "sent",
      });
    }
  }

  // Identify programs used
  const programsUsed = [];
  const instructions = message.instructions || [];

  instructions.forEach((ix) => {
    const programIndex = ix.programIdIndex;
    const programId = accountAddresses[programIndex];
    const programName = KNOWN_PROGRAMS[programId] || `Unknown Program (${programId?.slice(0, 8)}...)`;
    if (!programsUsed.includes(programName)) {
      programsUsed.push(programName);
    }
  });

  // Get transaction fee
  const fee = (meta?.fee || 0) / 1e9;

  // Get token transfers if any
  const tokenTransfers = [];
  const preTokenBalances = meta?.preTokenBalances || [];
  const postTokenBalances = meta?.postTokenBalances || [];

  postTokenBalances.forEach((post) => {
    const pre = preTokenBalances.find(
      (p) => p.accountIndex === post.accountIndex && p.mint === post.mint
    );
    if (pre) {
      const preAmount = parseFloat(pre.uiTokenAmount?.uiAmountString || "0");
      const postAmount = parseFloat(post.uiTokenAmount?.uiAmountString || "0");
      const diff = postAmount - preAmount;
      if (Math.abs(diff) > 0) {
        tokenTransfers.push({
          mint: post.mint,
          account: accountAddresses[post.accountIndex],
          change: diff,
          decimals: post.uiTokenAmount?.decimals,
        });
      }
    }
  });

  // Check for suspicious activity
  const suspiciousFlags = detectSuspiciousActivity(
    programsUsed,
    solTransfers,
    tokenTransfers,
    accountAddresses
  );

  return {
    signature,
    status: meta?.err ? "❌ FAILED" : "✅ SUCCESS",
    timestamp: blockTime ? new Date(blockTime * 1000).toISOString() : "Unknown",
    feePayer: feePayer,
    fee: `${fee.toFixed(6)} SOL`,
    programsUsed,
    solTransfers,
    tokenTransfers,
    suspiciousFlags,
    logMessages: meta?.logMessages || [],
    raw: tx, // keep raw for AI context
  };
}

/**
 * Detects suspicious activity patterns
 */
function detectSuspiciousActivity(programs, solTransfers, tokenTransfers, accounts) {
  const flags = [];

  // Unknown programs
  const unknownPrograms = programs.filter((p) => p.includes("Unknown Program"));
  if (unknownPrograms.length > 0) {
    flags.push(`⚠️ Unknown program(s) interacted with your wallet: ${unknownPrograms.join(", ")}`);
  }

  // Large SOL drain
  const largeDrains = solTransfers.filter((t) => t.change < -1);
  if (largeDrains.length > 0) {
    flags.push(`⚠️ Large SOL movement detected: ${largeDrains.map((d) => d.change.toFixed(4) + " SOL").join(", ")}`);
  }

  // Too many accounts (potential attack vector)
  if (accounts.length > 15) {
    flags.push(`⚠️ Unusually high number of accounts involved (${accounts.length}). Review carefully.`);
  }

  return flags;
}

module.exports = { fetchTransaction, connection };
