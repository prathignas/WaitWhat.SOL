// src/explainer.js
// Uses AI to convert parsed transaction data into plain English

require("dotenv").config();

/**
 * Generates a plain English explanation of a Solana transaction
 * Uses OpenAI GPT if API key is available, falls back to rule-based engine
 */
async function explainTransaction(parsedTx) {
  // Try AI explanation first
  if (process.env.OPENAI_API_KEY) {
    try {
      return await aiExplain(parsedTx);
    } catch (err) {
      console.warn("AI explanation failed, using rule-based fallback:", err.message);
    }
  }

  // Fall back to rule-based explanation
  return ruleBasedExplain(parsedTx);
}

/**
 * AI-powered explanation using OpenAI
 */
async function aiExplain(parsedTx) {
  const OpenAI = require("openai");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const prompt = `You are a Solana blockchain expert explaining transactions to non-technical users.

Here is a parsed Solana transaction. Explain it in 2-3 sentences of plain English that anyone can understand.
Be specific about what happened — who sent what, to where, using which protocol.
Do NOT use technical jargon like "lamports", "program invocation", or "instruction".
Do NOT mention the transaction signature.

Transaction Data:
- Status: ${parsedTx.status}
- Time: ${parsedTx.timestamp}
- Fee Payer: ${parsedTx.feePayer}
- Fee: ${parsedTx.fee}
- Programs Used: ${parsedTx.programsUsed.join(", ")}
- SOL Transfers: ${JSON.stringify(parsedTx.solTransfers)}
- Token Transfers: ${JSON.stringify(parsedTx.tokenTransfers)}
- Log Messages (first 3): ${parsedTx.logMessages.slice(0, 3).join(" | ")}

Respond with ONLY the plain English explanation. No bullet points. No headers.`;

  const response = await client.chat.completions.create({
    model: "gpt-3.5-turbo",
    messages: [{ role: "user", content: prompt }],
    max_tokens: 200,
    temperature: 0.3,
  });

  return response.choices[0].message.content.trim();
}

/**
 * Rule-based explanation fallback — no API key needed
 */
function ruleBasedExplain(parsedTx) {
  const { status, programsUsed, solTransfers, tokenTransfers, fee, timestamp } = parsedTx;

  const parts = [];

  // Status
  if (status.includes("FAILED")) {
    parts.push("This transaction FAILED and was not completed.");
  }

  // What protocol was used
  const protocols = programsUsed.filter(
    (p) => !p.includes("System Program") && !p.includes("Token Program") && !p.includes("Associated Token")
  );

  if (protocols.length > 0) {
    parts.push(`This was a ${protocols[0]} transaction.`);
  }

  // SOL movements
  const received = solTransfers.filter((t) => t.change > 0);
  const sent = solTransfers.filter((t) => t.change < 0);

  if (sent.length > 0) {
    const total = sent.reduce((sum, t) => sum + Math.abs(t.change), 0);
    parts.push(`${total.toFixed(4)} SOL was sent out.`);
  }

  if (received.length > 0) {
    const total = received.reduce((sum, t) => sum + t.change, 0);
    parts.push(`${total.toFixed(4)} SOL was received.`);
  }

  // Token movements
  if (tokenTransfers.length > 0) {
    const tokenIn = tokenTransfers.filter((t) => t.change > 0);
    const tokenOut = tokenTransfers.filter((t) => t.change < 0);

    if (tokenIn.length > 0 && tokenOut.length > 0) {
      parts.push(
        `Tokens were swapped: ${Math.abs(tokenOut[0].change).toFixed(4)} tokens sent, ${tokenIn[0].change.toFixed(4)} tokens received.`
      );
    } else if (tokenIn.length > 0) {
      parts.push(`${tokenIn[0].change.toFixed(4)} tokens were received.`);
    } else if (tokenOut.length > 0) {
      parts.push(`${Math.abs(tokenOut[0].change).toFixed(4)} tokens were sent.`);
    }
  }

  // If nothing specific found
  if (parts.length === 0) {
    parts.push(`A transaction was processed on Solana using: ${programsUsed.join(", ") || "unknown programs"}.`);
  }

  // Fee
  parts.push(`Transaction fee paid: ${fee}.`);

  // Status at end if successful
  if (!status.includes("FAILED")) {
    parts.push("Transaction completed successfully.");
  }

  return parts.join(" ");
}

module.exports = { explainTransaction };
