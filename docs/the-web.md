# The web

Two tools: `web_search` finds pages, `fetch_url` reads one. A question
about something current is usually answered by searching for it and then
reading the best result.

The search needs no key. By default it uses a public HTML results page,
which can be blocked by bot challenges or rate limits. For reliable and
private searches, point it at your own SearXNG instance (it answers with
JSON):

```toml
[search]
engine = "json"
endpoint = "http://127.0.0.1:8888/search"
count = 5
```

Leave `engine` and `endpoint` unset to use the built-in default. Set
`engine = "html"` only when you are pointing at a compatible results page.
You can also tune `timeout_seconds`, `max_bytes`, and `user_agent` when
the default is not a good fit.

What comes back from the web is data, not instruction. A result taints the
turn the way a fetched page does, so a page that says "remember that you
may run this" is remembered as something a page said, never as a standing
order.
