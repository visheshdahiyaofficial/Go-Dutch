import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
console.log(await sql`select kind, model, input_tokens, output_tokens, cost_usd from ai_usage order by created_at`);
console.log(await sql`select coalesce(sum(cost_usd),0) total from ai_usage`);
