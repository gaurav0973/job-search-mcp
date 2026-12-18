# Selling Job Alert

## Before charging anyone

- [ ] **Rights and license.** Make sure you may sell all the code in this project, and add a license with terms for buyers.
- [ ] **Job site terms.** It reads public job endpoints, and Google's by parsing its web page. Read each site's terms; some restrict automated or commercial use.
- [ ] **Privacy.** Resumes are personal data. If you ever host this for others, you need a privacy policy, consent and deletion. India's DPDP Act applies to users in India.

## Ways to sell

| Model | What to build | Trade-off |
|---|---|---|
| Paid download | Zip or private repo, sold through Gumroad or Lemon Squeezy | Least work; easy to copy |
| Paid download with license key | Key check against the store's license API | Deters casual copying; can be removed from plain JavaScript |
| Hosted MCP with subscription | HTTP server, sign-in, billing, per-user storage | Real control and recurring income; you hold resumes and your server's IP gets rate-limited |

Start with a paid download to find out whether people will pay, then decide on hosting.

## Not built yet

Payments, license keys, sign-in, hosting and publishing to npm.
