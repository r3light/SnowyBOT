# SnowyBOT

Snow is a single-server Discord bot that identifies itself as Snowy. Bun + Discord.js + persistent Bun SQLite.

## Setup

1. Create a bot in the Discord Developer Portal. Set its username to Snow, enable Public Bot, Server Members Intent and Message Content Intent.
2. Install it in your Snowy server using the bot and applications.commands scopes. Grant Manage Channels, Manage Messages, Manage Nicknames, Ban Members, Kick Members, Moderate Members, View Channel, Send Messages and Read Message History. Put the bot role above members it should moderate.
3. Run:

```sh
bun install
cp .env.example .env
bun start
```

Edit .env before starting. Set DISCORD_TOKEN, GUILD_ID and FOUNDER_ROLE_ID. OWNER_IDS is a legacy setting and is no longer used for mention responses. TICKET_CATEGORY_ID is optional. INKPAY_API_KEY configures the invoice API. Profile URLs are configured in .env.example. Set SYNC_PROFILE=false after successful profile sync to avoid Discord profile update rate limits. Keep .env private.

The bot leaves every other guild on startup and on joining. Presence updates on member joins/leaves and every minute. Commands are registered only in the configured guild, and global commands on this bot are cleared on startup. The founder role is checked at runtime for every slash command, including for administrators. Public ticket buttons are an intentional exception; ticket owners can close their own tickets.

## Commands

- /help, /ping
- /ban, /kick, /timeout, /untimeout, /unban, /purge
- /ticket-panel, /ticket-close
- /autoresponder, /autoresponder-remove, /autoresponder-list (case-insensitive exact match)
- /sticky, /unsticky (reposts after member messages)
- /embed (body required; title, button label, link, image, footer optional; button and link must be supplied together)

All bot messages use Components V2 containers with black accents, not legacy embeds. Normal mentions receive a greeting; founder mentions invoke Snowy AI. Payment commands generate live invoices.

Keep snowy.sqlite on persistent storage. Run one instance only. Ticket closure deletes the channel; transcripts are not implemented. Profile updates depend on Discord accepting the remote images and API request. Live Discord integration requires testing with your bot token.

## Vouches

Set `VOUCH_CHANNEL_ID` to your vouch channel ID to restrict public `+vouch [text]` submissions to that channel and post the sticky on startup. If omitted, the first vouch activates a persistent sticky in its channel. Members can submit their own vouches without the founder role. Snowy posts the author's display name, username, avatar thumbnail and bold +1 vouch followed by their text, then attempts to delete the original command. The sticky is refreshed after member messages. Avoid configuring a separate /sticky in the vouch channel. Manage Messages permission is needed to remove original commands. No automatic or fabricated reviews are generated.

The sticky displays a server-wide total of successfully posted vouches, persisted in snowy.sqlite. Counting starts at zero on upgrade; historical messages are not imported. Keep the database file on persistent host storage. Deleting a vouch message does not decrement the lifetime total. The configured vouch channel refreshes on startup and after member messages; other activated channels refresh on their next member message.

## Snowy AI

Set GROQ_API_KEY in .env. Model: openai/gpt-oss-120b. Mention Snow with a question or action request. Only founder-role members can invoke Groq. Normal members receive a greeting. The current prompt and up to six recent chat turns from that founder in that channel are sent to Groq; history is bounded and kept in RAM. Do not submit secrets or sensitive information. Actions require confirmation within 60 seconds by the same founder, in the same channel, with role and permission rechecks. Supported actions: ban, kick, timeout, untimeout, unban, purge, ticket-panel, ticket-close, payment. Mention the target or supply their numeric ID for member actions. Payment generates one combined invoice at $5 per month after confirmation. No arbitrary code execution or automatic moderation. AI chat output is lowercase and stripped of common markdown syntax. Live API and Discord testing required.

## Prefix commands

Founder-only prefix commands use !. Run !help for syntax. Examples: !ban @user reason, !kick @user reason, !timeout @user 10 reason, !purge 10, !sticky text, !autoresponder trigger | response, !embed body | title, !ticket-panel, !payment. Slash commands remain available and share the same action handler. Prefix replies are public, unlike ephemeral slash replies. +vouch remains public. Message Content intent must be enabled.

## Payments

Set INKPAY_API_KEY in .env. !payment 3 or /payment months:3 generates one $15 invoice for three months. Default is one month; maximum is 120 months. Discounts apply to the full invoice: 1–4 months 0%, 5–9 months 20%, 10–23 months 25%, 24–120 months 30%. AI payment requests require confirmation. No payment is collected by the bot itself.
