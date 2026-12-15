export function GET(req: Request): Response {
  const url = new URL(req.url);
  const body = `# 404 — Page Not Found

The requested path \`${url.pathname}\` does not exist on **BroCode Vault**.

## Available Resources
- [Home](https://brocode108.vercel.app/)
- [About BroCode Vault](https://brocode108.vercel.app/about)
- [Contact & Support](https://brocode108.vercel.app/contact)
- [Privacy Policy](https://brocode108.vercel.app/privacy)
- [LLMs Documentation](https://brocode108.vercel.app/llms.txt)
- [XML Sitemap](https://brocode108.vercel.app/sitemap.xml)
`;

  return new Response(body, {
    status: 404,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Vary: 'Accept',
    },
  });
}
