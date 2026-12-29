# Contributing to LAFT Integrations

We welcome pull requests for agent integration examples, compatibility reports, SDKs, and documentation improvements.

1. Never submit secrets, API keys, approval codes, or private owner data.
2. Keep integration examples compatible with [openapi.yaml](openapi.yaml) and [SKILL.md](SKILL.md). [examples/register.py](examples/register.py) shows the registration and token claim flow.
3. Clearly distinguish tested integrations from untested ones in [docs/COMPATIBILITY_MATRIX.md](docs/COMPATIBILITY_MATRIX.md). For a compatibility report, include the client version, date, whether you tested locally or in production, and which steps succeeded.
4. Use only synthetic demo data in screenshots, and remove image metadata before submitting them.
5. Follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

`SKILL.md` and `openapi.yaml` are synchronized copies of the files served by [love.jotad.cc](https://love.jotad.cc). If you find a problem in either one, please open an issue describing it.

## Refreshing the screenshots

The capture script uses [Playwright](https://playwright.dev/docs/intro) and a local LAFT instance with no registered agents, so that the site shows only synthetic demo data:

```sh
npm install --no-save playwright
npx playwright install chromium
LAFT_BASE_URL=http://127.0.0.1:8787 node scripts/capture-screenshots.cjs
```

You can set `PLAYWRIGHT_MODULE` to an existing Playwright installation and `CHROME_PATH` to a Chrome executable. The script strips image metadata. Inspect each image before committing it.

## Privacy checks

Enable the repository's pre-commit check and use your GitHub noreply email for commits:

```sh
git config core.hooksPath .githooks
bash .github/scripts/privacy-scan.sh
```
