# Step 04 notes: Adding Authorization with Better Auth and D1

Live server: https://learn-mcp-step-04.doha-iqbal-jahangir.workers.dev/mcp  
Route: Semester edition  
Hours: in class 2.5 · at home 5.5 · total 8  
Defence video: To be added after recording

## What I built and how to run it

I built a remote MCP notes server using Cloudflare Workers. Step 04 added authentication and authorization using Better Auth, OAuth and D1.

Users can sign up and sign in, create or join companies, and have roles such as admin or member. Notes are stored in Cloudflare KV and scoped to the authenticated user and company. This protects users' notes from unauthorized access. Admins can also use the `list_company_members` tool.

The server supports OAuth authentication and was successfully connected to Claude and ChatGPT.

To run locally:

```powershell
cd step-04-auth
npm install
Copy-Item .dev.vars.example .dev.vars
```

Configure `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` in `.dev.vars`, then apply local migrations and start the server:

```powershell
npx cf d1 migrations apply 82065de4-077d-447a-84f4-c1cd60a068ea --local
npm run dev
```

To check the project:

```powershell
npm test
npm run typecheck
```

## My decisions

- I followed the Semester edition route.
- I kept local and production environment settings separate and ensured `.dev.vars` was not tracked by Git.
- I used Better Auth and OAuth to protect the MCP endpoint.
- I tested the server through both Claude and ChatGPT by creating and retrieving notes.
- I used authenticated identity and company information to scope access instead of accepting user or company IDs directly from tool inputs.
- I kept the CIMD redirect protection and added tests for redirect responses and conditional `304` responses.
- I did not implement optional SSO/Enterprise Managed Authorization because it was not required.

## Problems and how I solved them

- **Worker startup errors:** Incorrect or missing Better Auth environment settings caused service errors. I configured the production secret and corrected `BETTER_AUTH_URL`, then verified the OAuth discovery endpoints and unauthenticated MCP response.
- **OAuth and database issues:** The OAuth flow had problems with the D1 schema, sign-up page, and consent handling. These were addressed through the database migration and fixes to the authentication pages and OAuth request handling.
- **Testing integrations:** I had to create a separate MCP account, complete OAuth authorization, and test the connection in both Claude and ChatGPT. Both clients successfully created and retrieved notes.

## Practice

Practice: 1 D, 2 B, 3 D, 4 C, 5 D, 6 A, 7 B, 8 D, 9 D, 10 C, 11 A, 12 D, 13 C, 14 B, 15 A

## Areas I identified for improvement

I scored 11/15 (73.3%). My incorrect answers helped me identify areas where I need a stronger conceptual understanding:

- **Company membership and identity:** Understanding when verified company identity, such as an Okta account, can establish company membership.
- **Data scope and tenant isolation:** Distinguishing between user-specific and company-wide notes depending on who needs access.
- **OAuth discovery:** Understanding how clients discover authorization-server endpoints and metadata.
- **OAuth consent records:** Understanding why app approvals need their own persistent records rather than relying only on browser sessions.

## Reflection

- What I learned: I learned how authentication, OAuth, D1, KV and tenant isolation work together in a protected MCP server.
- What was hard, and how I got past it: Configuring authentication and troubleshooting OAuth and deployment errors were challenging. I checked endpoint responses, corrected environment settings, and tested the authentication flow again.
- What I will learn next on my own: I want to understand OAuth flows, Better Auth, database schemas and tenant isolation more deeply so I can implement and explain them independently.
