# Hotel Pumerai guest reviews

A private website for the owner of Hotel Pumerai. It collects new guest reviews every hour, sorts them into good and bad by topic, and shows today first and the past below. It runs by itself on Cloudflare. It does not use Claude, and no computer has to stay on.

**No guest's words, phone number, email address or password is in this code.** The reviews stay in the owner's private Cloudflare storage, and the numbers and keys stay in Cloudflare's private settings. Keep it that way: never write one of them in a file here.

## The agents

| Agent | File | Its job |
|---|---|---|
| Clock | `wrangler.jsonc` | Wakes the others 7 minutes past every hour, day and night. |
| Google agent | `src/agents/google.js` | Opens the hotel's public Google reviews page in a real browser and reads the newest reviews. Guests' names are not saved. |
| Sorting agent | `src/agents/sorter.js` | Puts the words into topics (rooms, food, staff, NH 66 road and more), good or bad. |
| Updating agent | `src/agents/updater.js` | Adds each review once, notices changed stars and new replies, and keeps the count for each day. |
| Message agent | `src/agents/messenger.js` | Sends one email and one WhatsApp message when new reviews come. Each is off until you set it up. |
| Other sites | `src/agents/sites.js` | Sites that are switched off, each with its reason. |

If Google cannot be read, the page keeps the last good numbers and says so. It never guesses a number.

## Set it up

You need this repository and a free Cloudflare account.

1. In Cloudflare, open **Workers & Pages**, press **Create application**, then **GitHub**. Let Cloudflare see this repository, `Hotel-pomerai`, and pick it. Type `hotel-pumerai-reviews` as the project name, keep everything else as it is, and press **Save and Deploy**.
2. Open the new worker, then **Settings**, **Variables and Secrets**, **Add**. Choose type **Secret**, name `OWNER_PASSWORD`, and type a password of 12 or more letters and numbers. Press **Deploy**.
3. Open the link that ends in `workers.dev`, sign in, and open **More** and press **Check Google now**. The first visit brings in up to 60 of the newest reviews, and then the page shows the time of this check.
4. Give the owner the link and the password, in two separate messages.

### The icon on the owner's phone

Open the link in Chrome on the phone and sign in once. Tap the three dots, then **Add to Home screen**. An icon with the hotel's lotus appears, and one tap opens the dashboard. The phone stays signed in for 90 days. On an iPhone, use Safari, the Share button and **Add to Home Screen**.

### The password

The owner changes it with **Change password** under **More**. That signs every other phone out. Only a slow fingerprint of the password is saved in Cloudflare's storage, never the password.

- **Forgotten:** set `OWNER_PASSWORD` as in step 2. It always wins over the password chosen on the page, so remove it later if the page should decide again.
- **Setup link:** instead of step 2, whoever runs the Cloudflare account can save an entry named `setup` in the worker's storage: `{"is": "<SHA-256 of a long random code>", "until": <time in milliseconds>}`. The address `https://<the link>/#setup=<the code>` then lets the owner choose the first password. It works once, only before that time, and only while no password is set. The code stands after the `#`, so it is never sent in an address or written to a log.

When Cloudflare is connected to this repository as in step 1, every change saved here goes live by itself.

## What it costs

| Part | Each month | Source |
|---|---|---|
| Website, clock, browser and storage | ₹0, inside Cloudflare's free plan | Cloudflare's documentation, read 1 January 2027 |
| Sorting | ₹0, no AI bill | It runs inside the worker |
| Email, only if you switch it on | ₹0 for up to 100 emails a day | Resend's documentation, read 1 January 2027 |
| WhatsApp, only if you switch it on | about ₹0.115 a message, so 60 messages are about ₹7 | chatmaxima.com, read 1 January 2027 |

The free plan gives 10 browser minutes a day. A visit took about 5 seconds on 1 January 2027, so 24 visits need about 2 minutes. A visit that does not work is stopped after 20 seconds, so even a day of bad visits stays inside. If the system ever needs more, Cloudflare's paid plan is $5 a month, about ₹470.

## Sites that are switched off

| Site | Why | What would switch it on |
|---|---|---|
| ixigo | Its rules forbid programs. | A written yes from ixigo |
| Agoda | It does not show its reviews to programs. | The hotel's own Agoda login |
| Tripadvisor | Its official feed may not be saved or mixed with other sites. | An agreement with Tripadvisor |
| Booking.com | It asks programs to prove that they are human. | The hotel's booking system, if that is a Booking.com partner |
| Hotels.com | Its rules forbid programs. | The hotel's booking system, if that is an Expedia partner |
| MakeMyTrip and Goibibo | Their pages did not open for a program. | The hotel's own MakeMyTrip login |

Scores that the page shows for these sites were taken on 1 January 2027 and carry that date. The agents never get round a login, a human check or a block.

Google's official connection for hotel owners is the safest way for the long term. It needs the owner to make you a manager of the Google listing, and then Google's approval. That agent is not built yet.

## Switch on the email (optional)

1. Make a free account at Resend with the Gmail address that should get the emails. Without a website address of your own, Resend sends only to that address.
2. In Resend, open **API Keys**, press **Create API Key**, choose **Sending access**, and copy the key.
3. Open the dashboard, then **More**, **Emails about new reviews**. Type the Gmail address, paste the key and press **Save and send a test email**. Look in Spam too.

The key is kept in the worker's private storage and is never shown again. Instead of step 3, you can add two secrets in Cloudflare next to `OWNER_PASSWORD`: `EMAIL_KEY` and `EMAIL_TO`. They win over what was typed on the page.

An email comes only after an hour that brought new reviews.

## Switch on WhatsApp (optional)

In Meta's WhatsApp Manager, make a template named `new_reviews`, category Utility, language English, with this text:

> New guest reviews for Hotel Pumerai: {{1}} good and {{2}} bad. Newest: {{3}} Open the dashboard to read more.

Then add three secrets in Cloudflare, next to `OWNER_PASSWORD`:

- `WHATSAPP_TOKEN`: the access token from Meta
- `WHATSAPP_FROM`: the phone number ID from Meta
- `WHATSAPP_TO`: the number that gets the messages, with +91 in front

## Change the look

Only `src/page.html` draws the page. The system puts its data where that file says `/*DATA*/`; `pageData` in `src/agents/updater.js` lists what is in it. A new design replaces `src/page.html`, and its pictures go in `public/`.

## What was tested

- On real data: the 20 newest Google reviews, read on 1 January 2027, went through the whole system on a copy of Google's page layout. A second round added nothing twice. An empty system filled itself with 60 reviews and then sent one email text for 2 new ones, to a stand-in mail service.
- Sorting: checked against 87 reviews that Claude had sorted by reading them. Of the topics it gave, 95% were right, and it found 92% of all topics. Three came out as good where they should be bad, or the other way round.
- On the live Google page, from Cloudflare, on 1 January 2027: it opened with no human check, put the newest first and read 30 reviews in about 5 seconds. If Google ever shows a human check, the page says so, and the reading has to move to another place or to Google's official connection.
- Not tested yet: a real email or WhatsApp message.

Run the checks with `npm install` and `npm test`.
