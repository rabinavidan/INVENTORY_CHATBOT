import { createInterface } from 'node:readline/promises';
import Anthropic from '@anthropic-ai/sdk';
import { type ChatMessage, chat } from '../chat.ts';
import { createPool } from '../db.ts';

const pool = createPool();
const claude = new Anthropic();
const messages: ChatMessage[] = [];
const terminal = createInterface({ input: process.stdin, output: process.stdout, prompt: '\nYou: ' });

console.log("Ask about the kids' clothes and shoes. Press Ctrl+D to stop.");
terminal.prompt();
for await (const line of terminal) {
  if (line.trim()) {
    messages.push({ role: 'user', text: line });
    try {
      const reply = await chat(claude, pool, messages);
      messages.push({ role: 'assistant', text: reply });
      console.log(`\nBot: ${reply}`);
    } catch (error) {
      messages.pop();
      console.error(`\nThat didn't work: ${error instanceof Error ? error.message : error}`);
    }
  }
  terminal.prompt();
}
await pool.end();
