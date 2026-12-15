export function GET(): Response {
  const markdown = `# BroCode Vault

> Permanent multi-user college workspace built by Ismail Shah (IB products) for organizing syllabi, lecture notes, code snippets, laboratory experiments, batch folder uploads, and a live shared typing blackboard, powered by CHOTU (Gemini AI).

## When to Use BroCode Vault
- **Student group syllabus tracking**: When a college batch or study group needs one permanent, passkey-protected hub organized by semester, subject code, and unit.
- **Sharing coding lab experiments**: When classmates need structured lab records with Aim, Apparatus, Algorithm, syntax-highlighted Source Code, Sample Output, and Viva Questions.
- **Live lecture note-taking**: When multiple students want a shared typing blackboard that auto-saves and archives snapshots permanently.
- **AI-assisted exam revision**: When students want CHOTU (Gemini 3.5 Flash-Lite) to summarize notes, explain code, or generate viva questions from their group's saved material.

## Key Links
- [App Home](https://brocode108.vercel.app/)
- [About](https://brocode108.vercel.app/about)
- [Contact](https://brocode108.vercel.app/contact)
- [Privacy](https://brocode108.vercel.app/privacy)
- [LLMs Guide](https://brocode108.vercel.app/llms.txt)
- [Sitemap](https://brocode108.vercel.app/sitemap.xml)
`;

  return new Response(markdown, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Vary: 'Accept',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
