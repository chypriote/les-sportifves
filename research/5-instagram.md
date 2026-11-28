# Showing the association's latest Instagram posts for free

Ticket: #5. Researched 2026-11-28 from first-party pages only (Meta for Developers, Instagram, vendor pricing/help pages). Facts and limits only; no decision is made here. Where a page could not be read, it is stated.

## 1. The Meta API today

### Instagram Basic Display API is gone
- Meta: "Starting on December 4th, 2024, Instagram Basic Display API will no longer be available." For business/creator use it points to "the Instagram API with Instagram login". It also says that after that date "there will no longer be a set of Instagram APIs for consumer developer apps". <https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api>
- The Instagram Platform changelog records it as deprecated on 2024-12-04: requests now return an error. <https://developers.facebook.com/docs/instagram-platform/changelog>
- Consequence: a personal Instagram account has no official API to read its own posts. A professional account (Business or Creator) is required.

### What replaced it
Two configurations of the Instagram API (<https://developers.facebook.com/docs/instagram-platform/overview>):
- **Business Login for Instagram** (Instagram credentials; for professional accounts, no Facebook Page needed). Permission names start `instagram_business_*`, e.g. `instagram_business_basic`. Meta calls the "Instagram API with Unified Login" the recommended setup for new integrations (<https://developers.facebook.com/docs/instagram-basic-display-api>).
- **Facebook Login for Business** (needs a Facebook Page linked to the Instagram account, and the user must be able to manage that Page). Permissions such as `instagram_basic`, `pages_read_engagement`.

### Account type
- "To use the APIs, your app users must have an Instagram professional account", which "can represent a business or creator." <https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/overview>
- The media reference: "This API returns only data for media owned by Instagram professional accounts." <https://developers.facebook.com/docs/instagram-platform/reference/instagram-media>
- Getting started: the Meta app must be of type Business; otherwise create a new app and "select Business during the creation process". <https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started>

### App review
- Standard Access is the default and "limits the data your app can get"; it is meant for people with a role on the app. Advanced Access (for accounts you do not own or manage) "requires App Review and Business Verification". <https://developers.facebook.com/docs/instagram-platform/overview>
- "If your app only serves your Instagram professional account or an account you manage, Standard Access is all your app needs." <https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/overview>
- So for one association account read by one app owned by the association, no App Review is described as necessary. (Not verified: whether Meta imposes other requirements to make such an app work in production, such as privacy policy URL or live mode; the pages read did not cover them.)

### Token life
- Authorization code and short-lived token: valid one hour. Long-lived token: "valid for 60 days and can be refreshed before they expire". <https://developers.facebook.com/docs/instagram-platform/overview>
- The App Dashboard "Generate token" button for a connected Instagram account gives a long-lived token valid 60 days. <https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started>
- Refresh rule: the token must be "at least 24 hours old but has not expired"; it must be a valid long-lived token with `instagram_business_basic`; the refreshed token is valid 60 days from the refresh. <https://developers.facebook.com/docs/instagram-platform/reference/refresh_access_token>
- Implication (from the rules above): a token not refreshed within 60 days is expired and cannot be refreshed; a new login/authorisation is then required. The docs read do not describe the exact error returned after expiry.

### Reading media
- Media fields include `caption`, `media_type`, `media_url`, `thumbnail_url` (VIDEO only), `permalink`, `timestamp`. Permissions: `instagram_business_basic` (Instagram Login flow). `media_url` "is omitted from responses if the media contains copyrighted material"; the page states no expiry for the URL. <https://developers.facebook.com/docs/instagram-platform/reference/instagram-media>
- Pagination and the exact `/me/media` listing page could not be fetched (client error); not documented here.

### Rate limits
- "All endpoints are subject to Instagram Business Use Case rate limiting": calls in 24h = 4800 x number of impressions, per app and app user pair, rolling 24 hours. <https://developers.facebook.com/docs/instagram-platform/overview>
- Not stated in the pages read: a fixed figure for an account with few impressions. A server-side fetch with caching (a few calls per day) is far below any plausible figure, but the formula depends on impressions, so no number is given here.

## 2. Free options that do not use the API

### Instagram's own embed (per post)
- Open a public post, menu, "Embed", copy the code. Embeds resize to the container, show the owner username with a link, captions can be excluded. Only public posts. <https://developers.facebook.com/docs/instagram-platform/embed-button>
- This is per post and manual: the site would not update by itself. No token involved.
- Third-party scripts: the embed code loads Instagram/Meta content in the visitor's browser. Meta's pages read do not state cookie or consent behaviour; whether consent is needed was not established from a primary source.

### oEmbed endpoint (programmatic embed of a post URL)
- Works for photo, video, Reel and Feed posts; not Stories; not private, inactive or age-restricted accounts; not accounts that disabled embeds. Content may only be used to embed (no analytics). App token limit 5 million requests per 24h; client-token limit lower and unpublished. Requires Meta App Review with the "oEmbed Read" feature (a test URL of a public post on your own page is provided). <https://developers.facebook.com/docs/instagram-platform/oembed>
- Change: `thumbnail_url`, `thumbnail_width`, `thumbnail_height` and `author_name` are no longer returned after November 3, 2025; developers are migrated to `meta_oembed_read`. <https://developers.facebook.com/blog/post/2025/04/08/oembed-updates/>
- oEmbed takes a post URL as input; it does not list the latest posts. Something else must supply the URLs.

### Third-party widgets (free tiers; vendor pages)
| Vendor | Free plan limits | Source |
|---|---|---|
| Behold | $0; 1,200 views/month; 1 source and 1 feed; up to 6 posts per feed; feed updates once a day; limited styles; Behold logo on hover. Account paused until next month if limit hit (FAQ: feeds continue "as long as you don't hit your limit of views two months in a row"). JSON feed URL exists; whether JSON is on the free plan is not stated. | <https://behold.so/pricing>, <https://behold.so/faqs/>, <https://behold.so/docs/api-overview> |
| Elfsight Instagram Feed | $0; 200 views/month (over the limit "will temporarily deactivate your app"); 1 widget; up to 5 accounts/hashtags; "Elfsight Branding" shown; support "Only bug fixes". The page contradicts itself on websites (table "Unlimited", FAQ "only one website"). | <https://elfsight.com/instagram-feed-instashow/pricing> |
| Smash Balloon Instagram Feed (WordPress plugin) | Free version has User Timeline feeds, feed builder, a GDPR setting, oEmbed support, feed-update alerts. No layouts (carousel, masonry), lightbox, captions/likes/comments. WordPress-only; the app is not stated to be WordPress. Pro price not listed on the page read. | <https://smashballoon.com/differences-in-instagram-feed-free-vs-pro> |

- Not established from vendor pages read: which Instagram account type each vendor requires, how each handles token expiry/reconnect, and Behold's GDPR/cookie behaviour (its FAQ and docs index did not cover them; a privacy policy exists but was not read).

## 3. GDPR notes (what primary sources say)
- Elfsight: only visitor cookie is `elfsight_viewed_recently`; "We don't currently offer a Data Processing Agreement (DPA)"; Google Fonts may load in some widgets, which "under GDPR... requires user consent" per Elfsight; Facebook-origin widgets set platform cookies Elfsight "cannot disable". <https://help.elfsight.com/article/418-elfsight-and-gdpr>
- Smash Balloon lists a GDPR setting in the free version. <https://smashballoon.com/differences-in-instagram-feed-free-vs-pro> (Detail page <https://smashballoon.com/instagram-feed-gdpr-compliance/> surfaced in search but was not read.)
- Meta/Instagram pages read say nothing about consent or cookies for embeds. Legal conclusions are out of scope; a lawyer or CNIL guidance would be the source.
- Approach implied by the API route: fetching posts server-side means the visitor's browser need not contact Meta; images would still come from Meta's CDN URLs unless copied. (Inference, not a Meta statement.)

## 4. What breaks and upkeep, by option
| Option | Failure mode | Upkeep |
|---|---|---|
| Meta API, own app, long-lived token | Token not refreshed within 60 days expires and cannot be refreshed (refresh requires an unexpired token); feed stops until someone logs in again. If `media_url` links go stale, images break (no expiry stated in docs). | Needs a Meta developer app, a professional Instagram account, a server-side job that refreshes at least every 60 days (after 24h of age) and fetches posts, and secret storage. |
| Per-post Instagram embed | Post deleted or made private: the embed disappears. No token. | Manual: someone pastes new embed code for each post. |
| oEmbed API | Needs App Review for oEmbed Read; field removals in 2025 show the endpoint can change. | Needs a source of post URLs plus app-level credentials. |
| Widget vendor free tier | View cap reached: Elfsight deactivates the widget; Behold pauses the feed until next month. Vendor can change plans. Reconnect handling per vendor not documented on pages read. | Lowest code upkeep; vendor account and, probably, periodic reconnect (not verified). |
| Smash Balloon free | WordPress only. Feed-update alerts exist when a feed shows an older saved copy. | Depends on plugin and its Instagram connection. |
