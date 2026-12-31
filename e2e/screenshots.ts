import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { type BrowserContextOptions, chromium, devices, type Page } from '@playwright/test';
import { buildApp } from '../server/src/app.ts';
import { FamilyLogin } from '../server/src/auth.ts';
import { createTestDatabase } from '../server/test/database.ts';
import { createClaudeWith, says } from '../server/test/fake-claude.ts';

// Takes the README's screenshots from the running app: `npm run screenshots`.
// With ANTHROPIC_API_KEY set, the answers come from the real Claude. Otherwise they are the ones below.

const SCRIPT: Record<string, string> = {
  'It is raining. What can Noa wear on her feet?':
    "Noa's red Hunter rain boots, size 29. They're in the balcony cabinet.",
  'And Adam?':
    "Adam has no rain boots. The closest is his brown Timberland boots, size 34: leather and warm, but the list doesn't say they're waterproof. They're in the balcony cabinet too.",
  'איפה המעיל של נועה?':
    'המעיל הכחול של נועה (Zara, מידה 110) נמצא בארון שבמסדרון. הוא עמיד למים ויש לו קפוצ׳ון.',
  'יש נעליים כחולות במידה 28?': 'כן! נעלי בובה כחולות של נועה, במידה 28. הן על מדף הנעליים.',
};
const scripted = createClaudeWith(({ messages }) =>
  says(SCRIPT[String(messages.at(-1)?.content)] ?? 'Sorry?'),
);

const PASSWORD = 'screenshot password';
const BAD_CSV = `id,child,category,type,size,color,season,brand,location,quantity,notes
1,Noa,toys,hat,52,green,winter,,drawer,1,
2,Noa,shoes,boots,,red,winter,,shoe rack,two,
`;
const images = new URL('../docs/images/', import.meta.url);

const pool = await createTestDatabase('screenshots');
const app = buildApp({
  pool,
  claude: process.env.ANTHROPIC_API_KEY ? new Anthropic() : scripted,
  login: new FamilyLogin(PASSWORD),
  webRoot: fileURLToPath(new URL('../web/dist', import.meta.url)),
});
const url = await app.listen({ port: 0 });
const browser = await chromium.launch();

async function shoot(name: string, options: BrowserContextOptions, steps: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ ...devices['Pixel 7'], ...options });
  const page = await context.newPage();
  await page.goto(url);
  await page.locator('input[type=password]').waitFor();
  await steps(page);
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, images)) });
  await context.close();
}

async function signIn(page: Page) {
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.keyboard.press('Enter');
  await page.getByRole('log').waitFor({ state: 'attached' });
}

async function ask(page: Page, ...questions: string[]) {
  await signIn(page);
  for (const [i, question] of questions.entries()) {
    await page.getByRole('textbox').fill(question);
    await page.keyboard.press('Enter');
    await page
      .getByRole('log')
      .getByRole('paragraph')
      .nth(i * 2 + 1)
      .waitFor({ timeout: 90_000 });
  }
}

const [rain, adam, coat, shoes] = Object.keys(SCRIPT) as [string, string, string, string];
await shoot('sign-in', {}, async () => {});
await shoot('start', {}, signIn);
await shoot('chat-english', {}, (page) => ask(page, rain, adam));
await shoot('chat-hebrew', { locale: 'he-IL', colorScheme: 'dark' }, (page) => ask(page, coat, shoes));
await shoot('update-list', {}, async (page) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Update list' }).click();
  await page
    .getByLabel('CSV file')
    .setInputFiles({ name: 'inventory.csv', mimeType: 'text/csv', buffer: Buffer.from(BAD_CSV) });
  await page.getByRole('button', { name: 'Replace the list' }).click();
  await page.getByRole('alert').waitFor();
});

// The picture at the top of the README: three of the screens side by side.
const phones = await Promise.all(
  ['start', 'chat-english', 'chat-hebrew'].map(async (name) => {
    const png = await readFile(new URL(`${name}.png`, images), 'base64');
    return `<img src="data:image/png;base64,${png}">`;
  }),
);
const banner = await browser.newPage({ viewport: { width: 1200, height: 860 }, deviceScaleFactor: 2 });
await banner.setContent(`
  <style>
    body { margin: 0; height: 100vh; display: flex; justify-content: center; align-items: center; gap: 48px;
           background: linear-gradient(135deg, #1b2a4a, #2f6fd0 60%, #7fb2ff); }
    img { width: 310px; border: 10px solid #0c0e12; border-radius: 40px; box-shadow: 0 24px 60px #0008; }
    img:nth-child(2) { width: 340px; }
  </style>${phones.join('')}`);
await banner.screenshot({ path: fileURLToPath(new URL('banner.png', images)) });

await browser.close();
await app.close();
await pool.end();
