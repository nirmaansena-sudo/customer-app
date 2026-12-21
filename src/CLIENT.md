# Nirmaan Sena client app

The client can create an account with a ten-digit Indian mobile number and email. After setting the password, enter the street address, city and six-digit postal PIN directly. Location access is not required. Consent is recorded once at registration. An older account missing a consent record completes this step once. Return with email or mobile and password. The app sign-out ends the client session. Site sign-in is a separate access boundary.

## Home search

Search by typing or tapping the microphone in the Home search bar. Matching products and cart controls appear below the field. The app language selects Indian English or Hindi speech recognition. Voice access requires a compatible browser and microphone permission. The browser may process speech remotely. For devices without recognition, use keyboard dictation or type a name, size or SKU.

The camera icon opens capture and gallery options. JPG, PNG and WebP images up to 15 MB are compared on the device with catalogue references. Results appear automatically. Tap part of a photo to focus on it, or enter a name to narrow the matches. The visual ranking uses colour, pattern and texture. Confirm product specifications separately.

## Operations

The private Site is initially restricted to the owner. To activate the team workspace, sign into the Site with the owner's verified email, then use that same email when registering in the app. Open Account → Team workspace. Other client accounts do not have staff access. The app checks the hosted account ID on each request. Keep that identity path available to returning customers.

1. Open an incoming request and confirm the preferred time with the client. Site visit slots are requests in India time. Mon–Sat and 90-minute slots are initial scheduling assumptions. Staff confirm actual capacity.
2. On a visit, the initial ₹6,999 including GST appears automatically. Record a verified external receipt against the visit once. Do not also create a ₹6,999 invoice.
3. Share the quote and agreement in the linked project or the same standalone visit. An agreement approval and recorded visit payment activate the credit against the next invoice. Approving an agreement in the portal records a decision. Upload a signed copy where required.
4. Issue the ₹21,000 3D payment request if applicable. The normal adjusted balance for one paid visit is ₹14,001. Use the design approval action up to three times. Use drawing updates for other drawings. Post progress, attachments and supervision updates in the record.
5. Review orders and confirm price, freight and stock before billing. Update dispatch and delivery manually. Use confirmation references for money actually received. Use the gateway and GST settings below for hosted payments. Refunds and carrier updates are manual.
6. Reels → + Video lets the team publish a rights-cleared MP4 up to 18 MB to signed-in clients. Hide removes it from the feed. The initial design cards are still photos.
7. Project and support attachments accept PDF, JPG, PNG or WebP up to 5 MB. Render to Bag processes the selected image locally and ranks colour and texture similarities against the 19 reference products. Verify the material and model with the customer before ordering.

## Payment gateways and shop GST

Open the owner dashboard at `/admin#gateways`. Both hosted gateways start off. IDFC FIRST Bank is primary and Razorpay secondary. Use a hosted page that supports repeated payments for different amounts, or choose separate links per bill. Never paste login URLs, passwords or API keys. A link on a different payment processor domain needs review before that domain can be supported.

- For each fixed bill, generate a link for the exact balance in the merchant dashboard. Attach it to the matching client and record. Changing a gateway or a bill balance invalidates its old checkout in the app. Cancel outstanding links with the provider too.
- The customer opens the order's Money tab, checks the merchant and amount on the provider page, and sends the reference in chat. Check the actual receipt and amount in the merchant dashboard before recording Payment received. A browser redirect never posts a receipt. Settlement and refunds stay with the merchant account. There is no bank transaction polling or webhook.
- Enable GST only after reviewing seller registration, state, HSN, applicable rates and tax-inclusive catalogue prices. A standalone shop order with every item configured uses the selling price including GST and the selected delivery state, with billing and delivery to the same address. Its full order total is billed once, with no separate freight. Other baskets go through the original quote process.
- Full verified payment issues a numbered invoice from the order snapshot. Open GST invoice under the order for printing or PDF. Keep copies in your accounting system. The app does not verify registrations, register IRNs, sign, file returns, issue credit notes or handle special tax regimes. Arrange statutory invoice timing, e-invoicing, signatures, retention and reconciliation through your accounting workflow as applicable.

## Deployment and testing

D1 stores client accounts, sessions, work records, activity and video metadata. R2 stores private attachments and team clips. Hosted values NS_ADMIN_EMAIL and NS_DATA_KEY must remain server-side. Preserve the data key across deploys. Never put real credentials in source. Do not enable public traffic without reviewing the access model, contact verification and recovery, deletion and retention of project and payment history, pricing, production payment reconciliation, and staff response procedures. Account deletion removes the client's work history, including payment records. The app uses its own storage, independent of external ERP and GitHub backends.

Run `node tests/search.cjs .` for multilingual search and simulated recognition checks. Run `node tests/client.cjs .` with Node 24 after installing dependencies. It runs the API handlers with an isolated SQLite database, simulated site identities and an in-memory file store. Use `./node_modules/.bin/tsc --noEmit` for type checks. See README.md for local migration and build instructions.

## NS product catalogue

The private reviewer can open `/catalogue` directly. The same catalogue is the default Shop view. Shop opens directly. A client who signs in can send a quote enquiry with the NS code, quantity and notes. This creates a support thread. It does not place an order or charge the customer.

The shop covers 23,735 codes from Catalogue, Designs, Hardware and LEDURE. Of the 16,593 rates, 4,919 are estimates for designs, offers awaiting MRP or two quotes capped at MRP. These require a quote and are excluded from snapshot checkout. A reviewed live listing can supersede the estimate.

Open Product listings → NS catalogue in the admin to check a row, complete missing brand, unit and price details, and save the approved listing. Keep its original SKU. The editor shows source paise separately from the order ledger's whole-rupee price. Draft and hidden overrides remove the row from the client view. Live changes apply to the same SKU. The catalogue checks for shop changes every 12 seconds while visible and again on focus. Listing edits persist in the app database. External files and supplier inventories do not update this import automatically.

The versioned customer index in public/ns-catalogue is an allowlist. Do not deploy the source workbook, media archive or supplier URLs. Photo packs store 24 WebP images each, preceded by a table of 25 little-endian offsets. The visual index uses the same photo numbering. Keep all three assets in sync and change the version when replacing them. Run `node tests/collection.cjs .` and `node tests/client.cjs .` before deployment.
