# Marketing: Events, Requests & Calendar

An event planner and materials tracker for a fictional company, Northvale Works. Staff plan events, share a QR registration page, watch a marketing calendar, and keep merch and borrowed event gear from running out or getting double-booked.

**Live demo:** [https://marketing.jmottram-ai.com](https://marketing.jmottram-ai.com)
**Portfolio:** [https://jmottram-ai.com](https://jmottram-ai.com)

Screenshot and demo media will be added later.

All events, people, registrations, and inventory counts are synthetic.

**$0 Demo Mode (no API key required)** · Optional Live AI with the visitor's own key, used once to rewrite social drafts and never stored. Nothing is emailed, texted, or posted to a real account.

## What it does

- **Event planner:** create an event, choose reminder dates, print a QR code, close or reopen registration, check people in, and export the roster.
- **Registration page:** phone-sized form with two optional reminder consents. A full or closed event accepts no new names.
- **Inventory:** merch is given away and stock drops on delivery. Tables, tents, displays, and other event resources are reserved for dates and marked returned afterward.
- **Calendar:** month view on wider screens and a list on phones, with events, reminder dates, and draft posts.
- **Social drafts:** three template posts per event. Demo Mode writes them from templates. Live AI can rewrite them. Publishing is simulated.

Visitor changes stay in the browser. **Reset demo data** restores the seed. The demo date is fixed so the sample events never go stale.

## Run it

```bash
npm install
npm test
npm run dev
```

Then open http://localhost:8787.

## Architecture

- Cloudflare Workers and static assets (`wrangler.jsonc`).
- Statuses, fields, and item types live in `public/config.js`.
- QR codes are drawn in the browser with a vendored MIT encoder. No external QR API.
- Tests use `node --test`.

---

*100% synthetic data for a fictional company. MIT License.*
